"""
Hive Worker - Servidor WebSocket Local
=======================================
Expõe uma API WebSocket em localhost para comunicar o worker com a UI do Tauri.
Transmite métricas em tempo real e recebe comandos da interface gráfica.

SEGURANÇA: Aceita conexões APENAS de localhost. Nunca de IPs externos.

Licença: Apache 2.0
"""

import asyncio
import json
import time
import threading
from pathlib import Path
from typing import Optional

try:
    import websockets
    import psutil
except ImportError:
    raise ImportError("Execute: pip install websockets psutil")

from modules.identity import load_or_create_identity
from modules.monitor import ResourceMonitor, RESOURCE_LEVELS
from modules.model_verify import find_local_models, list_approved_models

# Porta do WebSocket local (somente localhost)
WS_PORT = 49152  # Porta dinâmica alta, pouco usada
WS_HOST = "127.0.0.1"  # APENAS localhost — nunca 0.0.0.0


class HiveWorker:
    """
    Núcleo do worker Hive. Gerencia:
    - Identidade criptográfica do nó
    - Monitoramento de recursos
    - Modo atual (UserSeed / DataUser)
    - Servidor WebSocket para comunicar com a UI
    - Contagem de créditos da sessão
    """

    def __init__(self):
        self.identity = load_or_create_identity()
        self.is_active = False          # Worker está cedendo processamento?
        self.level = "eco"              # Nível de recursos atual
        self.mode = "datauser"          # "userseed" ou "datauser"
        self.session_credits = 0.0      # Créditos ganhos nesta sessão
        self.credits_per_second = 0.0   # Taxa atual de ganho
        self.local_models: list = []    # Modelos locais encontrados
        self.connected_nodes = 0        # Nós conectados à rede

        self.monitor = ResourceMonitor(
            level=self.level,
            on_overheat=self._on_overheat,
            on_safe=self._on_safe
        )

        self._clients: set = set()      # Clientes WebSocket conectados (a UI)
        self._paused_by_heat = False

    def _on_overheat(self, snap):
        """Callback: desativa o worker quando a temperatura é crítica."""
        self._paused_by_heat = True
        self.is_active = False
        self._broadcast_sync({
            "event": "worker_paused",
            "reason": "overheat",
            "temp_cpu": snap.cpu_temp_celsius,
            "temp_gpu": snap.gpu_temp_celsius
        })

    def _on_safe(self, snap):
        """Callback: notifica a UI quando a temperatura normaliza."""
        self._paused_by_heat = False
        self._broadcast_sync({
            "event": "temperature_safe",
            "temp_cpu": snap.cpu_temp_celsius
        })

    def _broadcast_sync(self, data: dict):
        """Envia mensagem para todos os clientes WebSocket (thread-safe)."""
        message = json.dumps(data)
        asyncio.run_coroutine_threadsafe(
            self._broadcast(message),
            self._loop
        )

    async def _broadcast(self, message: str):
        """Envia mensagem para todos os clientes conectados."""
        if self._clients:
            disconnected = set()
            for client in self._clients:
                try:
                    await client.send(message)
                except Exception:
                    disconnected.add(client)
            self._clients -= disconnected

    def _calculate_credit_rate(self) -> float:
        """
        Calcula a taxa de créditos por segundo baseada no nível e modo.
        UserSeed ganha ~3x mais que DataUser por ter modelo local.
        """
        base_rates = {
            "eco":         {"datauser": 0.01, "userseed": 0.03},
            "balanced":    {"datauser": 0.025, "userseed": 0.075},
            "performance": {"datauser": 0.05, "userseed": 0.15},
            "max":         {"datauser": 0.10, "userseed": 0.30},
        }
        return base_rates.get(self.level, {}).get(self.mode, 0.01)

    async def _metrics_loop(self):
        """Envia métricas para a UI a cada 2 segundos."""
        while True:
            if self.is_active and not self._paused_by_heat:
                rate = self._calculate_credit_rate()
                self.credits_per_second = rate
                self.session_credits += rate * 2  # 2 segundos de intervalo

            snap = self.monitor.last_snapshot
            metrics = {
                "event": "metrics_update",
                "timestamp": time.time(),
                "worker": {
                    "is_active": self.is_active,
                    "level": self.level,
                    "mode": self.mode,
                    "paused_by_heat": self._paused_by_heat,
                },
                "resources": {
                    "cpu_percent": snap.cpu_percent if snap else 0,
                    "ram_available_mb": snap.ram_available_mb if snap else 0,
                    "cpu_temp": snap.cpu_temp_celsius if snap else -1,
                    "gpu_temp": snap.gpu_temp_celsius if snap else -1,
                    "worker_cpu": snap.worker_cpu_percent if snap else 0,
                    "worker_ram_mb": snap.worker_ram_mb if snap else 0,
                    "is_safe": snap.is_safe if snap else True,
                },
                "credits": {
                    "session": round(self.session_credits, 4),
                    "rate_per_second": round(self.credits_per_second, 4),
                    "rate_per_hour": round(self.credits_per_second * 3600, 2),
                },
                "network": {
                    "connected_nodes": self.connected_nodes,
                    "node_id": self.identity["node_id"],
                    "mode": self.mode,
                }
            }

            await self._broadcast(json.dumps(metrics))
            await asyncio.sleep(2)

    async def _handle_command(self, data: dict) -> dict:
        """Processa comandos recebidos da UI."""
        cmd = data.get("command")

        if cmd == "start_worker":
            if self._paused_by_heat:
                return {"ok": False, "error": "Worker pausado por superaquecimento. Aguarde resfriamento."}
            self.is_active = True
            print(f"[Worker] ✅ Iniciado no nível '{self.level}'")
            return {"ok": True, "message": f"Worker iniciado no nível {self.level}"}

        elif cmd == "stop_worker":
            self.is_active = False
            self.credits_per_second = 0
            print("[Worker] 🛑 Parado pelo usuário")
            return {"ok": True, "message": "Worker parado"}

        elif cmd == "set_level":
            new_level = data.get("level", "eco")
            if new_level not in RESOURCE_LEVELS:
                return {"ok": False, "error": f"Nível inválido: {new_level}"}
            self.level = new_level
            self.monitor.set_level(new_level)
            return {"ok": True, "message": f"Nível alterado para {new_level}"}

        elif cmd == "scan_models":
            self.local_models = find_local_models()
            self.mode = "userseed" if self.local_models else "datauser"
            return {
                "ok": True,
                "mode": self.mode,
                "models": self.local_models,
                "approved_models": list_approved_models()
            }

        elif cmd == "get_identity":
            return {
                "ok": True,
                "node_id": self.identity["node_id"],
                "public_key": self.identity["public_key"],
                "mode": self.mode,
            }

        elif cmd == "ping":
            return {"ok": True, "pong": True, "timestamp": time.time()}

        return {"ok": False, "error": f"Comando desconhecido: {cmd}"}

    async def _ws_handler(self, websocket):
        """Gerencia uma conexão WebSocket com a UI."""
        # SEGURANÇA: Rejeita conexões de IPs externos
        remote_addr = websocket.remote_address
        if remote_addr and remote_addr[0] not in ("127.0.0.1", "::1", "localhost"):
            await websocket.close(1008, "Apenas conexões locais permitidas")
            print(f"[WS] ⛔ Conexão rejeitada de IP externo: {remote_addr[0]}")
            return

        self._clients.add(websocket)
        print(f"[WS] 🔗 UI conectada ({len(self._clients)} cliente(s))")

        try:
            async for raw_message in websocket:
                try:
                    data = json.loads(raw_message)
                    response = await self._handle_command(data)
                    await websocket.send(json.dumps(response))
                except json.JSONDecodeError:
                    await websocket.send(json.dumps({"ok": False, "error": "JSON inválido"}))
        except Exception:
            pass
        finally:
            self._clients.discard(websocket)
            print(f"[WS] 🔌 UI desconectada ({len(self._clients)} cliente(s))")

    async def run(self):
        """Inicia o worker e o servidor WebSocket."""
        self._loop = asyncio.get_event_loop()

        print(f"""
╔══════════════════════════════════════════╗
║         🐝 HIVE WORKER - Iniciando       ║
║                                          ║
║  Node ID : {self.identity['node_id'][:20]}...  ║
║  Modo    : {self.mode.upper():<34}║
║  WS      : ws://{WS_HOST}:{WS_PORT}       ║
╚══════════════════════════════════════════╝
        """)

        # Inicia monitor de recursos em background
        self.monitor.start()

        # Escaneia modelos locais para definir o modo
        print("[Worker] Escaneando modelos locais...")
        self.local_models = find_local_models()
        self.mode = "userseed" if self.local_models else "datauser"
        print(f"[Worker] Modo detectado: {'🌱 UserSeed' if self.mode == 'userseed' else '📡 DataUser'}")

        # Inicia o loop de métricas em background
        asyncio.create_task(self._metrics_loop())

        # Inicia o servidor WebSocket local
        print(f"[WS] Servidor iniciado em ws://{WS_HOST}:{WS_PORT}")
        async with websockets.serve(self._ws_handler, WS_HOST, WS_PORT):
            await asyncio.Future()  # Roda indefinidamente


def main():
    worker = HiveWorker()
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
