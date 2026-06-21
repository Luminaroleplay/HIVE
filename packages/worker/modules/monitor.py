"""
Hive Worker - Módulo de Monitoramento de Recursos
==================================================
Monitora CPU, RAM e temperatura em tempo real para garantir que o worker
nunca sobrecarregue o PC do usuário. Implementa o watchdog de temperatura.

Licença: Apache 2.0
"""

import time
import threading
import platform
from dataclasses import dataclass, asdict
from typing import Optional, Callable


try:
    import psutil
except ImportError:
    raise ImportError("Execute: pip install psutil")


# ─── Configuração de Limites por Nível ────────────────────────────────────────

RESOURCE_LEVELS = {
    "eco":         {"cpu_limit": 10.0, "ram_limit_mb": 512,  "temp_max": 60.0},
    "balanced":    {"cpu_limit": 25.0, "ram_limit_mb": 1024, "temp_max": 70.0},
    "performance": {"cpu_limit": 50.0, "ram_limit_mb": 2048, "temp_max": 75.0},
    "max":         {"cpu_limit": 90.0, "ram_limit_mb": 4096, "temp_max": 82.0},
}

# Limite de temperatura absoluto. Nunca pode ser ultrapassado, independente do nível.
ABSOLUTE_TEMP_LIMIT = 82.0

# Intervalo de monitoramento em segundos
MONITOR_INTERVAL = 2.0


@dataclass
class ResourceSnapshot:
    """Snapshot de recursos em um dado momento."""
    timestamp: float
    cpu_percent: float        # Uso global da CPU (%)
    ram_used_mb: float        # RAM usada pelo sistema (MB)
    ram_available_mb: float   # RAM disponível (MB)
    cpu_temp_celsius: float   # Temperatura da CPU (°C), -1 se não disponível
    gpu_temp_celsius: float   # Temperatura da GPU (°C), -1 se não disponível
    worker_cpu_percent: float # Uso da CPU pelo processo worker (%)
    worker_ram_mb: float      # RAM usada pelo processo worker (MB)
    is_safe: bool             # True se dentro dos limites configurados


class ResourceMonitor:
    """
    Monitora recursos do sistema e aciona callbacks quando limites são atingidos.
    Thread-safe. Roda em background sem bloquear o worker.
    """

    def __init__(
        self,
        level: str = "eco",
        on_overheat: Optional[Callable] = None,
        on_safe: Optional[Callable] = None,
    ):
        self.level = level
        self.limits = RESOURCE_LEVELS.get(level, RESOURCE_LEVELS["eco"])
        self.on_overheat = on_overheat   # Callback quando temperatura critica
        self.on_safe = on_safe           # Callback quando volta ao normal
        self._running = False
        self._thread: Optional[threading.Thread] = None
        self._last_snapshot: Optional[ResourceSnapshot] = None
        self._overheated = False
        self._lock = threading.Lock()

    def set_level(self, level: str):
        """Muda o nível de recursos dinamicamente (sem reiniciar o monitor)."""
        if level in RESOURCE_LEVELS:
            with self._lock:
                self.level = level
                self.limits = RESOURCE_LEVELS[level]
            print(f"[Monitor] Nível alterado para: {level.upper()}")

    def _get_cpu_temperature(self) -> float:
        """
        Tenta obter a temperatura da CPU.
        Retorna -1 se não for possível (nem todas as plataformas suportam).
        """
        try:
            temps = psutil.sensors_temperatures()
            if not temps:
                return -1.0

            # Tenta diferentes fontes de temperatura (Linux/Mac)
            for key in ["coretemp", "cpu_thermal", "k10temp", "zenpower"]:
                if key in temps:
                    readings = temps[key]
                    if readings:
                        return max(r.current for r in readings)

            # Pega qualquer temperatura disponível
            for readings in temps.values():
                if readings:
                    return max(r.current for r in readings)
        except (AttributeError, NotImplementedError):
            pass
        return -1.0

    def _get_gpu_temperature(self) -> float:
        """Tenta obter a temperatura da GPU via nvidia-smi ou similar."""
        try:
            import subprocess
            result = subprocess.run(
                ["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader,nounits"],
                capture_output=True, text=True, timeout=2
            )
            if result.returncode == 0:
                return float(result.stdout.strip())
        except Exception:
            pass
        return -1.0

    def snapshot(self) -> ResourceSnapshot:
        """Captura o estado atual dos recursos do sistema."""
        current_process = psutil.Process()

        # RAM do processo worker
        worker_mem = current_process.memory_info()
        worker_ram_mb = worker_mem.rss / (1024 * 1024)

        # CPU do processo worker (intervalo de 0.1s para ser responsivo)
        worker_cpu = current_process.cpu_percent(interval=0.1)

        # Recursos do sistema
        cpu_global = psutil.cpu_percent(interval=0.1)
        ram = psutil.virtual_memory()

        cpu_temp = self._get_cpu_temperature()
        gpu_temp = self._get_gpu_temperature()

        # Determina se está dentro dos limites seguros
        temp_limit = self.limits["temp_max"]
        effective_temp = max(t for t in [cpu_temp, gpu_temp] if t > 0) if any(t > 0 for t in [cpu_temp, gpu_temp]) else 0

        is_safe = (
            worker_cpu <= self.limits["cpu_limit"] and
            worker_ram_mb <= self.limits["ram_limit_mb"] and
            (effective_temp == 0 or effective_temp <= temp_limit)
        )

        snap = ResourceSnapshot(
            timestamp=time.time(),
            cpu_percent=cpu_global,
            ram_used_mb=ram.used / (1024 * 1024),
            ram_available_mb=ram.available / (1024 * 1024),
            cpu_temp_celsius=cpu_temp,
            gpu_temp_celsius=gpu_temp,
            worker_cpu_percent=worker_cpu,
            worker_ram_mb=worker_ram_mb,
            is_safe=is_safe
        )

        with self._lock:
            self._last_snapshot = snap

        return snap

    def _monitor_loop(self):
        """Loop de monitoramento que roda em background."""
        print(f"[Monitor] 🟢 Iniciado no nível '{self.level}'. Temperatura máxima: {self.limits['temp_max']}°C")

        while self._running:
            try:
                snap = self.snapshot()

                # Verifica superaquecimento
                temps = [snap.cpu_temp_celsius, snap.gpu_temp_celsius]
                max_temp = max(t for t in temps if t > 0) if any(t > 0 for t in temps) else 0

                if max_temp > ABSOLUTE_TEMP_LIMIT and not self._overheated:
                    self._overheated = True
                    print(f"[Monitor] 🔴 SUPERAQUECIMENTO! Temp: {max_temp:.1f}°C. Worker pausado automaticamente.")
                    if self.on_overheat:
                        self.on_overheat(snap)

                elif max_temp <= ABSOLUTE_TEMP_LIMIT - 5 and self._overheated:
                    # Só retoma se a temperatura cair 5°C abaixo do limite
                    self._overheated = False
                    print(f"[Monitor] 🟢 Temperatura normalizada ({max_temp:.1f}°C). Worker retomando.")
                    if self.on_safe:
                        self.on_safe(snap)

            except Exception as e:
                print(f"[Monitor] Erro: {e}")

            time.sleep(MONITOR_INTERVAL)

    def start(self):
        """Inicia o monitoramento em background."""
        self._running = True
        self._thread = threading.Thread(target=self._monitor_loop, daemon=True)
        self._thread.start()

    def stop(self):
        """Para o monitoramento."""
        self._running = False
        if self._thread:
            self._thread.join(timeout=5)
        print("[Monitor] 🛑 Monitoramento encerrado.")

    @property
    def is_overheated(self) -> bool:
        return self._overheated

    @property
    def last_snapshot(self) -> Optional[ResourceSnapshot]:
        with self._lock:
            return self._last_snapshot

    def to_dict(self) -> dict:
        """Serializa o último snapshot para JSON (para enviar para a UI via WebSocket)."""
        with self._lock:
            if self._last_snapshot:
                return asdict(self._last_snapshot)
        return {}


if __name__ == "__main__":
    def on_overheat(snap):
        print(f"  → AÇÃO: Pausando worker! CPU: {snap.cpu_temp_celsius}°C")

    def on_safe(snap):
        print(f"  → AÇÃO: Retomando worker! CPU: {snap.cpu_temp_celsius}°C")

    monitor = ResourceMonitor(level="eco", on_overheat=on_overheat, on_safe=on_safe)
    monitor.start()

    print("Monitorando recursos por 10 segundos...")
    for i in range(5):
        time.sleep(2)
        snap = monitor.last_snapshot
        if snap:
            print(f"\n[{i+1}] CPU: {snap.cpu_percent:.1f}% | RAM Livre: {snap.ram_available_mb:.0f}MB | "
                  f"Temp CPU: {snap.cpu_temp_celsius:.1f}°C | Seguro: {'✅' if snap.is_safe else '❌'}")

    monitor.stop()
