// Hive — Servidor de Créditos (Fastify + Supabase)
// Gerencia autenticação, saldo de créditos e audit log dos nós da rede.
// Licença: Apache 2.0

import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import "dotenv/config";

const fastify = Fastify({ logger: true });

// ─── Plugins ──────────────────────────────────────────────────────────────────

await fastify.register(cors, {
  origin: ["http://localhost:1420", "tauri://localhost"], // Apenas o app Tauri
});

await fastify.register(jwt, {
  secret: process.env.JWT_SECRET || "hive-alpha-secret-change-in-production",
});

await fastify.register(rateLimit, {
  max: 100,
  timeWindow: "1 minute",
});

// ─── Banco de Dados (em memória para Alpha — substitua por Supabase) ──────────

// Estrutura simplificada para o Alpha fechado.
// Em produção: migrar para Supabase com audit_log e transações atômicas.
const db = {
  users: new Map(),          // nodeId -> { nodeId, publicKey, balance, reputation, createdAt }
  transactions: [],          // Array de todas as transações para audit log
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getOrCreateUser(nodeId, publicKey) {
  if (!db.users.has(nodeId)) {
    db.users.set(nodeId, {
      nodeId,
      publicKey,
      balance: 0.0,        // Saldo de créditos
      reputation: 0,       // 0-100
      totalEarned: 0.0,
      totalSpent: 0.0,
      mode: "datauser",    // datauser | userseed
      createdAt: new Date().toISOString(),
      lastSeen: new Date().toISOString(),
    });
    fastify.log.info(`[DB] Novo nó registrado: ${nodeId}`);
  }
  return db.users.get(nodeId);
}

function logTransaction(type, nodeId, amount, details = {}) {
  const tx = {
    id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,         // "earn" | "spend" | "bonus"
    nodeId,
    amount,
    details,
    timestamp: new Date().toISOString(),
  };
  db.transactions.push(tx);

  // Em produção: INSERT no Supabase com constraints de unicidade para evitar duplo crédito
  fastify.log.info(`[AUDIT] ${type.toUpperCase()} | node=${nodeId} | amount=${amount} | ${JSON.stringify(details)}`);
  return tx;
}

// ─── Middleware de Autenticação ────────────────────────────────────────────────

async function authenticate(request, reply) {
  try {
    await request.jwtVerify();
  } catch (err) {
    reply.code(401).send({ ok: false, error: "Token inválido ou expirado" });
  }
}

// ─── Rotas Públicas ───────────────────────────────────────────────────────────

fastify.get("/health", async () => ({
  ok: true,
  service: "Hive Credits Server",
  version: "0.1.0-alpha",
  nodes: db.users.size,
  timestamp: new Date().toISOString(),
}));

// Registro e Login do Nó
// O nó se autentica enviando seu nodeId e publicKey. 
// Em produção: verificar assinatura Ed25519 do challenge para autenticação real.
fastify.post("/auth/login", {
  schema: {
    body: {
      type: "object",
      required: ["nodeId", "publicKey"],
      properties: {
        nodeId: { type: "string", minLength: 10, maxLength: 64 },
        publicKey: { type: "string", minLength: 32 },
      },
    },
  },
}, async (request, reply) => {
  const { nodeId, publicKey } = request.body;

  const user = getOrCreateUser(nodeId, publicKey);
  user.lastSeen = new Date().toISOString();

  // Gera JWT com validade de 24h
  const token = fastify.jwt.sign(
    { nodeId, publicKey },
    { expiresIn: "24h" }
  );

  return {
    ok: true,
    token,
    user: {
      nodeId: user.nodeId,
      balance: user.balance,
      reputation: user.reputation,
      mode: user.mode,
      totalEarned: user.totalEarned,
    },
  };
});

// ─── Rotas Autenticadas ───────────────────────────────────────────────────────

// Reportar trabalho computacional e ganhar créditos
fastify.post("/credits/earn", {
  preHandler: authenticate,
  config: { rateLimit: { max: 30, timeWindow: "1 minute" } }, // Máx 30 reportes/min
  schema: {
    body: {
      type: "object",
      required: ["level", "duration_seconds", "mode"],
      properties: {
        level: { type: "string", enum: ["eco", "balanced", "performance", "max"] },
        duration_seconds: { type: "number", minimum: 1, maximum: 120 },
        mode: { type: "string", enum: ["datauser", "userseed"] },
        challenge_response: { type: "string" }, // Para Fase 2: Proof-of-Work
      },
    },
  },
}, async (request, reply) => {
  const { nodeId } = request.user;
  const { level, duration_seconds, mode } = request.body;

  const user = db.users.get(nodeId);
  if (!user) return reply.code(404).send({ ok: false, error: "Nó não encontrado" });

  // Atualiza o modo do nó
  user.mode = mode;

  // Calcula créditos: rate por segundo * duração
  // UserSeed ganha 3x mais por ter modelo local contribuindo com a rede
  const rates = {
    eco:         { datauser: 0.01, userseed: 0.03 },
    balanced:    { datauser: 0.025, userseed: 0.075 },
    performance: { datauser: 0.05, userseed: 0.15 },
    max:         { datauser: 0.10, userseed: 0.30 },
  };

  const rate = rates[level]?.[mode] ?? 0.01;
  const earned = parseFloat((rate * duration_seconds).toFixed(6));

  // Aplica créditos atomicamente
  user.balance = parseFloat((user.balance + earned).toFixed(6));
  user.totalEarned = parseFloat((user.totalEarned + earned).toFixed(6));
  user.lastSeen = new Date().toISOString();

  // Aumenta reputação gradualmente (máx 100)
  if (user.reputation < 100) {
    user.reputation = Math.min(100, user.reputation + 0.1);
  }

  const tx = logTransaction("earn", nodeId, earned, { level, duration_seconds, mode });

  return {
    ok: true,
    earned,
    balance: user.balance,
    reputation: user.reputation,
    transaction_id: tx.id,
  };
});

// Gastar créditos (ao usar o Chat)
fastify.post("/credits/spend", {
  preHandler: authenticate,
  schema: {
    body: {
      type: "object",
      required: ["amount", "reason"],
      properties: {
        amount: { type: "number", minimum: 0.001 },
        reason: { type: "string" },
        model: { type: "string" },
      },
    },
  },
}, async (request, reply) => {
  const { nodeId } = request.user;
  const { amount, reason, model } = request.body;

  const user = db.users.get(nodeId);
  if (!user) return reply.code(404).send({ ok: false, error: "Nó não encontrado" });

  if (user.balance < amount) {
    return reply.code(402).send({
      ok: false,
      error: "Saldo insuficiente",
      balance: user.balance,
      required: amount,
    });
  }

  user.balance = parseFloat((user.balance - amount).toFixed(6));
  user.totalSpent = parseFloat((user.totalSpent + amount).toFixed(6));

  const tx = logTransaction("spend", nodeId, -amount, { reason, model });

  return {
    ok: true,
    spent: amount,
    balance: user.balance,
    transaction_id: tx.id,
  };
});

// Saldo e perfil do nó
fastify.get("/me", { preHandler: authenticate }, async (request) => {
  const { nodeId } = request.user;
  const user = db.users.get(nodeId);

  if (!user) return { ok: false, error: "Nó não encontrado" };

  // Histórico das últimas 20 transações
  const history = db.transactions
    .filter((t) => t.nodeId === nodeId)
    .slice(-20)
    .reverse();

  return {
    ok: true,
    user: {
      nodeId: user.nodeId,
      balance: user.balance,
      reputation: user.reputation,
      mode: user.mode,
      totalEarned: user.totalEarned,
      totalSpent: user.totalSpent,
      createdAt: user.createdAt,
      lastSeen: user.lastSeen,
    },
    history,
  };
});

// Estatísticas globais da rede (público)
fastify.get("/network/stats", async () => {
  const users = Array.from(db.users.values());
  const totalCreditsEarned = users.reduce((s, u) => s + u.totalEarned, 0);
  const seeds = users.filter((u) => u.mode === "userseed").length;

  return {
    ok: true,
    stats: {
      total_nodes: users.length,
      userseed_nodes: seeds,
      datauser_nodes: users.length - seeds,
      total_credits_earned: parseFloat(totalCreditsEarned.toFixed(2)),
      total_transactions: db.transactions.length,
    },
  };
});

// ─── Inicialização ────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3737;
const HOST = process.env.HOST || "127.0.0.1"; // Apenas localhost no Alpha

try {
  await fastify.listen({ port: PORT, host: HOST });
  console.log(`\n🐝 Hive Credits Server rodando em http://${HOST}:${PORT}\n`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
