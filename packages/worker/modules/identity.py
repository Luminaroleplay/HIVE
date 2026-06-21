"""
Hive Worker - Módulo de Identidade do Nó
=========================================
Gera e gerencia o par de chaves criptográficas Ed25519 que identifica
este nó na rede Hive. A chave privada nunca sai do PC do usuário.

Licença: Apache 2.0
"""

import os
import json
import base64
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization


# Onde a identidade do nó é armazenada localmente (fora do projeto)
IDENTITY_DIR = Path.home() / ".hive"
IDENTITY_FILE = IDENTITY_DIR / "node_identity.json"


def generate_node_identity() -> dict:
    """
    Gera um novo par de chaves Ed25519 para este nó.
    Retorna um dicionário com a chave pública (para compartilhar)
    e a chave privada (apenas local, nunca sai do PC).
    """
    private_key = Ed25519PrivateKey.generate()
    public_key = private_key.public_key()

    private_bytes = private_key.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption()
    )

    public_bytes = public_key.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw
    )

    return {
        "private_key": base64.b64encode(private_bytes).decode("utf-8"),
        "public_key": base64.b64encode(public_bytes).decode("utf-8"),
        "node_id": base64.b64encode(public_bytes).decode("utf-8")[:32]  # ID legível curto
    }


def load_or_create_identity() -> dict:
    """
    Carrega a identidade existente do nó, ou cria uma nova se não existir.
    SEGURANÇA: O arquivo de identidade só tem permissão de leitura do dono.
    """
    IDENTITY_DIR.mkdir(parents=True, exist_ok=True)

    if IDENTITY_FILE.exists():
        with open(IDENTITY_FILE, "r") as f:
            identity = json.load(f)
        print(f"[Identity] Nó existente carregado. ID: {identity['node_id']}")
        return identity

    print("[Identity] Primeira execução. Gerando identidade criptográfica do nó...")
    identity = generate_node_identity()

    with open(IDENTITY_FILE, "w") as f:
        json.dump(identity, f, indent=2)

    # Restringe permissões: apenas o dono pode ler (Linux/Mac)
    # No Windows, o arquivo fica protegido na pasta do usuário
    os.chmod(IDENTITY_FILE, 0o600)

    print(f"[Identity] OK - Nova identidade criada. ID do No: {identity['node_id']}")
    return identity


def sign_message(message: bytes, private_key_b64: str) -> str:
    """
    Assina uma mensagem com a chave privada do nó.
    Usado para provar que uma mensagem veio deste nó específico.
    """
    private_bytes = base64.b64decode(private_key_b64)
    private_key = Ed25519PrivateKey.from_private_bytes(private_bytes)
    signature = private_key.sign(message)
    return base64.b64encode(signature).decode("utf-8")


def verify_signature(message: bytes, signature_b64: str, public_key_b64: str) -> bool:
    """
    Verifica se uma assinatura é válida para uma mensagem e chave pública.
    Usado para autenticar mensagens de outros nós.
    """
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    from cryptography.exceptions import InvalidSignature

    try:
        public_bytes = base64.b64decode(public_key_b64)
        signature = base64.b64decode(signature_b64)
        public_key = Ed25519PublicKey.from_public_bytes(public_bytes)
        public_key.verify(signature, message)
        return True
    except InvalidSignature:
        return False


if __name__ == "__main__":
    # Teste de sanidade
    identity = load_or_create_identity()
    
    msg = b"Hive Network - Teste de Assinatura"
    signature = sign_message(msg, identity["private_key"])
    is_valid = verify_signature(msg, signature, identity["public_key"])
    
    print(f"[Identity] Teste de assinatura: {'✅ OK' if is_valid else '❌ FALHOU'}")
    print(f"[Identity] Public Key: {identity['public_key'][:32]}...")
