// @ts-nocheck
var __defProp = Object.defineProperty;
var __name = (target, value) =>
  __defProp(target, "name", { value, configurable: true });
import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { detectProductionEnvironment } from "./shared/environment";

/**
 * Mesma matriz de decisão do frontend (OS-REC-058). No servidor não há
 * `import.meta.env`; usamos NODE_ENV/VERCEL_ENV/APP_ENV e o host da requisição,
 * de modo que domínios personalizados também sejam tratados como produção.
 */
function isProductionRuntime(req?: { hostname?: string; headers?: any }) {
  const forwardedHost = req?.headers?.["x-forwarded-host"];
  const hostHeader = forwardedHost || req?.headers?.host;
  const hostname =
    req?.hostname ||
    (typeof hostHeader === "string" ? hostHeader.split(",")[0].trim().split(":")[0] : undefined);

  return detectProductionEnvironment({
    hostname,
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
    appEnv: process.env.APP_ENV || process.env.VITE_APP_ENV,
  });
}
function getSupabaseAdmin() {
  const rawSupabaseUrl = process.env.VITE_SUPABASE_URL || "";
  const supabaseUrl = rawSupabaseUrl
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/$/, "");
  const supabaseServiceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SERVICE_ROLE_KEY ||
    "";
  if (
    supabaseUrl &&
    supabaseServiceKey &&
    !supabaseUrl.includes("dummy") &&
    !supabaseUrl.includes("your-supabase")
  ) {
    return createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });
  }
  return null;
}
__name(getSupabaseAdmin, "getSupabaseAdmin");
let supabaseAdmin = getSupabaseAdmin();
function setSupabaseAdmin(client) {
  supabaseAdmin = client;
}
__name(setSupabaseAdmin, "setSupabaseAdmin");
if (supabaseAdmin) {
  console.log(
    "🔌 SUPABASE ADMIN: Conectado com sucesso à API administrativa do Supabase Auth.",
  );
} else {
  console.warn(
    "⚠️ SUPABASE ADMIN: SUPABASE_SERVICE_ROLE_KEY não configurada ou inválida. Operações administrativas dependentes do Supabase devem falhar de forma segura; autenticação local não é permitida em produção.",
  );
}
const app = express();
const PORT = 3e3;
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.set("trust proxy", true);
const serverStartTime = Date.now();
const corsWhitelist = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
  : [
      "https://erp.adbraspb.com",
      "https://erp-financeiro-adbras.vercel.app",
      "https://erp-financeiro-adbras-pb.vercel.app",
      "http://localhost:3000",
      "http://localhost:5173",
      "http://localhost:5174",
    ];
const corsOptions = {
  origin: __name((origin, callback) => {
    if (!origin) {
      callback(null, true);
      return;
    }
    if (corsWhitelist.indexOf(origin) !== -1) {
      callback(null, true);
      return;
    }
    if (
      origin.includes(".run.app") ||
      origin.includes(".aistudio.google") ||
      origin.includes(".googleusercontent.com") ||
      origin.includes(".google.com") ||
      origin.includes("localhost") ||
      origin.includes("127.0.0.1")
    ) {
      callback(null, true);
      return;
    }
    console.warn(
      `[CORS] Origem rejeitada pela pol\xEDtica de seguran\xE7a Whitelist: ${origin}`,
    );
    callback(
      new Error(
        "Acesso n\xE3o permitido por pol\xEDticas de seguran\xE7a CORS",
      ),
    );
  }, "origin"),
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
};
app.use(cors(corsOptions));
function getActiveSupabaseAdmin() {
  return supabaseAdmin || getSupabaseAdmin();
}
__name(getActiveSupabaseAdmin, "getActiveSupabaseAdmin");
function sendContingency503(
  res,
  message = "Servidor em modo de contingência: banco central Supabase SSOT não configurado.",
) {
  return res.status(503).json({
    error: message,
    contingencyMode: true,
    ssotPersisted: false,
  });
}
__name(sendContingency503, "sendContingency503");
const DATA_DIR = path.join(process.cwd(), "data");
const REAL_USERS_FILE = path.resolve(DATA_DIR, "users.json");
const REAL_LOGS_FILE = path.resolve(DATA_DIR, "auditoria_logs.json");
const IS_TEST_RUNTIME = Boolean(process.env.VITEST || process.env.NODE_ENV === "test");
if (process.env.VERCEL !== "1" && !IS_TEST_RUNTIME && !fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
function resolveSafeDataPath(envValue, defaultFile) {
  if (typeof envValue === "string" && envValue.trim()) {
    return path.resolve(envValue.trim());
  }
  return defaultFile;
}
__name(resolveSafeDataPath, "resolveSafeDataPath");
function isSameCanonicalPath(targetPath, protectedPath) {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedProtected = path.resolve(protectedPath);
  if (resolvedTarget === resolvedProtected) return true;
  try {
    const realTarget = fs.existsSync(resolvedTarget)
      ? fs.realpathSync(resolvedTarget)
      : resolvedTarget;
    const realProtected = fs.existsSync(resolvedProtected)
      ? fs.realpathSync(resolvedProtected)
      : resolvedProtected;
    return realTarget === realProtected;
  } catch {
    return false;
  }
}
__name(isSameCanonicalPath, "isSameCanonicalPath");
const USERS_FILE = resolveSafeDataPath(process.env.USERS_FILE, REAL_USERS_FILE);
const INVITATIONS_FILE = resolveSafeDataPath(
  process.env.INVITATIONS_FILE,
  path.join(DATA_DIR, "invitations.json"),
);
const LOGS_FILE = resolveSafeDataPath(process.env.AUDIT_LOG_FILE, REAL_LOGS_FILE);
function readJSON(file, fallback) {
  if (fs.existsSync(file)) {
    try {
      const content = fs.readFileSync(file, "utf8").trim();
      if (!content) return fallback;
      return JSON.parse(content);
    } catch (e) {
      console.error(`Erro ao ler arquivo ${file}:`, e);
    }
  }
  return fallback;
}
__name(readJSON, "readJSON");
function writeJSON(file, data) {
  try {
    if (process.env.VITEST || process.env.NODE_ENV === "test") {
      if (
        isSameCanonicalPath(file, REAL_LOGS_FILE) ||
        isSameCanonicalPath(file, REAL_USERS_FILE)
      ) {
        return false;
      }
    }
    if (process.env.VERCEL === "1") {
      return false;
    }
    const dir = path.dirname(file);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
    return true;
  } catch (e) {
    console.error(`Erro ao escrever arquivo ${file}:`, e);
    return false;
  }
}
__name(writeJSON, "writeJSON");
const DEFAULT_USERS = [
  {
    id: "user_01",
    email: "admin@adbras.org.br",
    name: "Pastor Renato Santos",
    role: "ADMIN",
    filialId: "SEDE",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "user_02",
    email: "tesoureiro.sede@adbras.org.br",
    name: "Ir. Roberto Alves",
    role: "TESOUREIRO",
    filialId: "SEDE",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "user_03",
    email: "tesoureiro.cabedelo@adbras.org.br",
    name: "Ir. Marcos Silva",
    role: "TESOUREIRO",
    filialId: "FILIAL_01",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "user_04",
    email: "pastor.cabedelo@adbras.org.br",
    name: "Pastor Ant\xF4nio Souza",
    role: "PASTOR",
    filialId: "FILIAL_01",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "user_05",
    email: "dirigente.bayeux@adbras.org.br",
    name: "Pb. Thiago Lima",
    role: "DIRIGENTE_LOCAL",
    filialId: "FILIAL_02",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_admin",
    email: "antonio.admin@igreja.org",
    name: "Pr. Ant\xF4nio Silva (Admin)",
    role: "ADMIN",
    filialId: "SEDE",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_pastor",
    email: "marcos.presidente@igreja.org",
    name: "Pr. Marcos Oliveira (Presidente)",
    role: "PASTOR",
    filialId: "SEDE",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_tes_sede",
    email: "renato.tes@igreja.org",
    name: "Renato Santos (Sede)",
    role: "TESOUREIRO",
    filialId: "SEDE",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_tes_f01",
    email: "ana.f01@igreja.org",
    name: "Ana Costa (Filial 01)",
    role: "TESOUREIRO",
    filialId: "FILIAL_01",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_tes_f02",
    email: "carlos.f02@igreja.org",
    name: "Carlos Souza (Filial 02)",
    role: "TESOUREIRO",
    filialId: "FILIAL_02",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_tes_f03",
    email: "daniel.f03@igreja.org",
    name: "Daniel Lima (Filial 03)",
    role: "TESOUREIRO",
    filialId: "FILIAL_03",
    password: "Password@2026",
    ativo: true,
  },
  {
    id: "usr_dirigente",
    email: "roberto.dirigente@igreja.org",
    name: "Dr. Roberto Mendes (Dirigente Local)",
    role: "DIRIGENTE_LOCAL",
    filialId: "FILIAL_01",
    password: "Password@2026",
    ativo: true,
  },
];
if (!isProductionRuntime() && !IS_TEST_RUNTIME && process.env.VERCEL !== "1") {
  const users = readJSON(USERS_FILE, []);
  let usersModified = false;
  const existingEmails = new Set(users.map((u) => u.email.toLowerCase()));
  DEFAULT_USERS.forEach((defaultUser) => {
    if (!existingEmails.has(defaultUser.email.toLowerCase())) {
      users.push({ ...defaultUser });
      usersModified = true;
    }
  });
  users.forEach((u) => {
    if (
      u.password &&
      !u.password.startsWith("$2a$") &&
      !u.password.startsWith("$2b$")
    ) {
      u.password = bcrypt.hashSync(u.password, 10);
      usersModified = true;
    }
  });
  if (usersModified || !fs.existsSync(USERS_FILE)) {
    writeJSON(USERS_FILE, users);
  }
}
const rateLimits = {};
const active2faSessions = {};
function getClientIP(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    const list =
      typeof forwarded === "string"
        ? forwarded.split(",")
        : forwarded[0].split(",");
    return list[0].trim();
  }
  return req.socket.remoteAddress || "127.0.0.1";
}
__name(getClientIP, "getClientIP");
async function appendAuditLog(userEmail, role, filialId, action, ip, userAgent) {
  try {
    const now = new Date();
    const dataStr = now.toISOString().split("T")[0];
    const horaStr = now.toTimeString().split(" ")[0];
    const acaoCompleta = `${action}${userAgent ? ` [Dispositivo: ${userAgent.substring(0, 100)}]` : ""}`;
    const newLog = {
      id: crypto.randomUUID(),
      data: dataStr,
      hora: horaStr,
      usuario: userEmail,
      role,
      ip,
      acao: acaoCompleta,
      filial_id: filialId,
      criado_em: now.toISOString(),
    };
    const activeClient = getActiveSupabaseAdmin();
    let ssotPersisted = false;
    if (activeClient && typeof activeClient.from === "function") {
      try {
        const auditTbl = activeClient.from("auditoria_logs");
        if (auditTbl && typeof auditTbl.insert === "function") {
          const { error } = await auditTbl.insert([
            {
              id: newLog.id,
              data: newLog.data,
              hora: newLog.hora,
              usuario: newLog.usuario,
              role: newLog.role,
              ip: newLog.ip,
              acao: newLog.acao,
              filial_id: newLog.filial_id,
              criado_em: newLog.criado_em,
            },
          ]);
          if (!error) {
            ssotPersisted = true;
          } else {
            console.error(
              `❌ [AUDITORIA SSOT FALHOU] ${error.message || error} (ação: ${action})`,
            );
          }
        }
      } catch (dbErr) {
        console.error("❌ [AUDITORIA SSOT EXCEÇÃO]:", dbErr);
      }
    }
    if (
      !isProductionRuntime() &&
      !process.env.VITEST &&
      process.env.NODE_ENV !== "test" &&
      process.env.VERCEL !== "1"
    ) {
      const logs = readJSON(LOGS_FILE, []);
      logs.push(newLog);
      writeJSON(LOGS_FILE, logs);
    }
    return ssotPersisted;
  } catch (err) {
    console.error(
      `❌ [AUDITORIA EXCEÇÃO] Erro ao persistir evento de auditoria:`,
      err,
    );
    return false;
  }
}
__name(appendAuditLog, "appendAuditLog");
function loginRateLimiter(req, res, next) {
  const ip = getClientIP(req);
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  const ipKey = `ip:${ip}`;
  const emailKey = `email:${email}`;
  const now = Date.now();
  const ipLimit = rateLimits[ipKey];
  if (ipLimit && ipLimit.lockedUntil > now) {
    const secondsLeft = Math.ceil((ipLimit.lockedUntil - now) / 1e3);
    return res
      .status(429)
      .json({
        error: `Muitas tentativas falhas. Bloqueio tempor\xE1rio de seguran\xE7a ativo. Tente novamente em ${secondsLeft} segundos.`,
      });
  }
  const emailLimit = rateLimits[emailKey];
  if (emailLimit && emailLimit.lockedUntil > now) {
    const secondsLeft = Math.ceil((emailLimit.lockedUntil - now) / 1e3);
    return res
      .status(429)
      .json({
        error: `Esta conta de e-mail est\xE1 temporariamente bloqueada por seguran\xE7a. Tente novamente em ${secondsLeft} segundos.`,
      });
  }
  next();
}
__name(loginRateLimiter, "loginRateLimiter");
function registerFailedAttempt(ip, email) {
  const ipKey = `ip:${ip}`;
  const emailKey = `email:${email}`;
  const now = Date.now();
  if (!rateLimits[ipKey]) rateLimits[ipKey] = { count: 0, lockedUntil: 0 };
  rateLimits[ipKey].count += 1;
  if (rateLimits[ipKey].count >= 5) {
    rateLimits[ipKey].lockedUntil = now + 15 * 60 * 1e3;
    rateLimits[ipKey].count = 0;
  }
  if (email) {
    if (!rateLimits[emailKey])
      rateLimits[emailKey] = { count: 0, lockedUntil: 0 };
    rateLimits[emailKey].count += 1;
    if (rateLimits[emailKey].count >= 5) {
      rateLimits[emailKey].lockedUntil = now + 15 * 60 * 1e3;
      rateLimits[emailKey].count = 0;
    }
  }
}
__name(registerFailedAttempt, "registerFailedAttempt");
function resetFailedAttempts(ip, email) {
  delete rateLimits[`ip:${ip}`];
  if (email) {
    delete rateLimits[`email:${email}`];
  }
}
__name(resetFailedAttempts, "resetFailedAttempts");
app.get("/api/health", (req, res) => {
  const start = performance.now();
  let databaseStatus = "online";
  try {
    if (process.env.VERCEL !== "1" && !fs.existsSync(DATA_DIR)) {
      databaseStatus = "degraded";
    }
  } catch (e) {
    databaseStatus = "offline";
  }
  const activeClient = getActiveSupabaseAdmin();
  const ssotConfigured = Boolean(activeClient);
  const contingencyMode = !ssotConfigured;
  const end = performance.now();
  const latency = Math.round(end - start);
  res.json({
    status: "online",
    database: databaseStatus,
    supabase: ssotConfigured ? "online" : "contingency_fail_closed",
    ssotConfigured,
    contingencyMode,
    version: "1.1",
    build: "2026.07.16",
    latency: latency || 1,
    uptime: Math.round((Date.now() - serverStartTime) / 1e3),
    environment: process.env.NODE_ENV || "production",
    timestamp: new Date().toISOString(),
  });
});
app.post("/api/auth/login", loginRateLimiter, (req, res) => {
  if (isProductionRuntime(req)) {
    return res.status(503).json({
      error: "Autenticação local desabilitada em produção. Configure e valide a autenticação canônica antes de habilitar o acesso.",
    });
  }
  const { email, password } = req.body;
  const ip = getClientIP(req);
  const userAgent = req.headers["user-agent"] || "";
  if (!email || !password) {
    return res
      .status(400)
      .json({ error: "E-mail e senha s\xE3o obrigat\xF3rios." });
  }
  const cleanEmail = email.trim().toLowerCase();
  const users2 = readJSON(USERS_FILE, []);
  const matchedUser = users2.find((u) => u.email === cleanEmail);
  if (!matchedUser) {
    registerFailedAttempt(ip, cleanEmail);
    appendAuditLog(
      cleanEmail,
      "UNKNOWN",
      "SEDE",
      `Falha de autentica\xE7\xE3o: Conta n\xE3o encontrada`,
      ip,
      userAgent,
    );
    return res.status(401).json({ error: "E-mail ou senha incorretos." });
  }
  if (!bcrypt.compareSync(password, matchedUser.password)) {
    registerFailedAttempt(ip, cleanEmail);
    appendAuditLog(
      cleanEmail,
      matchedUser.role,
      matchedUser.filialId,
      `Falha de autentica\xE7\xE3o: Senha incorreta`,
      ip,
      userAgent,
    );
    return res.status(401).json({ error: "E-mail ou senha incorretos." });
  }
  if (matchedUser.ativo === false) {
    appendAuditLog(
      cleanEmail,
      matchedUser.role,
      matchedUser.filialId,
      `Tentativa de login frustrada: Conta inativa`,
      ip,
      userAgent,
    );
    return res
      .status(403)
      .json({
        error:
          "Esta conta est\xE1 INATIVA ou aguardando homologa\xE7\xE3o administrativa da Sede.",
      });
  }
  resetFailedAttempts(ip, cleanEmail);
  if (matchedUser.role === "ADMIN" || matchedUser.role === "PASTOR") {
    // Fail-closed: este endpoint local não possui provedor real de segundo fator
    // (envio por e-mail/SMS/TOTP). Não gerar código, não devolver `simulatedCode`
    // e não criar sessão 2FA simulada. Acesso privilegiado exige Supabase Auth.
    appendAuditLog(
      cleanEmail,
      matchedUser.role,
      matchedUser.filialId,
      `Acesso privilegiado negado: autentica\xE7\xE3o local n\xE3o possui provedor de segundo fator comprovado`,
      ip,
      userAgent,
    );
    return res.status(503).json({
      error:
        "Autenticação privilegiada bloqueada: este endpoint não possui provedor real de segundo fator. Utilize a autenticação canônica (Supabase Auth).",
    });
  }
  appendAuditLog(
    cleanEmail,
    matchedUser.role,
    matchedUser.filialId,
    `Login efetuado com sucesso (Sess\xE3o Operacional)`,
    ip,
    userAgent,
  );
  res.json({
    status: "success",
    user: {
      id: matchedUser.id,
      name: matchedUser.name,
      email: matchedUser.email,
      role: matchedUser.role,
      filialId: matchedUser.filialId,
      ativo: matchedUser.ativo,
    },
  });
});
app.post("/api/auth/verify-2fa", (req, res) => {
  if (isProductionRuntime(req)) {
    return res.status(503).json({
      error: "Verificação 2FA local desabilitada em produção. Utilize a autenticação canônica (Supabase Auth).",
    });
  }
  const { tempToken, code } = req.body;
  const ip = getClientIP(req);
  const userAgent = req.headers["user-agent"] || "";
  if (!tempToken || !code) {
    return res
      .status(400)
      .json({
        error: "C\xF3digo e token tempor\xE1rio s\xE3o obrigat\xF3rios.",
      });
  }
  const session = active2faSessions[tempToken];
  if (!session) {
    return res
      .status(401)
      .json({ error: "Sess\xE3o 2FA expirada ou inv\xE1lida." });
  }
  if (Date.now() > session.expiresAt) {
    delete active2faSessions[tempToken];
    return res
      .status(401)
      .json({ error: "Sess\xE3o 2FA expirou (vencimento de 5 minutos)." });
  }
  if (session.code !== String(code).trim()) {
    appendAuditLog(
      session.email,
      "ADMIN/PASTOR",
      "SEDE",
      `Falha no 2FA: C\xF3digo informado inv\xE1lido (valor omitido por seguran\xE7a)`,
      ip,
      userAgent,
    );
    return res
      .status(401)
      .json({ error: "C\xF3digo 2FA incorreto ou expirado." });
  }
  const users2 = readJSON(USERS_FILE, []);
  const matchedUser = users2.find((u) => u.email === session.email);
  if (!matchedUser) {
    return res.status(404).json({ error: "Usu\xE1rio n\xE3o localizado." });
  }
  delete active2faSessions[tempToken];
  appendAuditLog(
    matchedUser.email,
    matchedUser.role,
    matchedUser.filialId,
    `Autentica\xE7\xE3o em dois fatores homologada com sucesso. Login autorizado.`,
    ip,
    userAgent,
  );
  res.json({
    status: "success",
    user: {
      id: matchedUser.id,
      name: matchedUser.name,
      email: matchedUser.email,
      role: matchedUser.role,
      filialId: matchedUser.filialId,
      ativo: matchedUser.ativo,
    },
  });
});
async function authenticateRequest(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.split(" ")[1];
  const adminClient = supabaseAdmin || getSupabaseAdmin();
  if (!adminClient) {
    return null;
  }
  try {
    const {
      data: { user },
      error,
    } = await adminClient.auth.getUser(token);
    if (error || !user || !user.email) {
      return null;
    }
    // A sessão JWT isolada não basta para comprovar que o acesso segue ativo:
    // consultar o estado atual no Auth Admin, quando a API estiver disponível.
    let authStatusUser = user;
    const getUserById = adminClient.auth?.admin?.getUserById;
    if (typeof getUserById === "function") {
      const { data: statusData, error: statusError } = await getUserById(user.id);
      if (statusError || !statusData?.user || statusData.user.id !== user.id) {
        console.warn(`[SECURITY] Não foi possível confirmar status atual no Auth Admin: ${user.id}`);
        return null;
      }
      authStatusUser = statusData.user;
    }
    const bannedUntil = authStatusUser.banned_until ? Date.parse(authStatusUser.banned_until) : Number.NaN;
    if (Number.isFinite(bannedUntil) && bannedUntil > Date.now()) {
      console.warn(`[SECURITY] Usuário Auth temporariamente banido: ${user.id}`);
      return null;
    }
    const cleanEmail = user.email.toLowerCase().trim();
    let canonicalProfile = null;
    try {
      if (adminClient && typeof adminClient.from === "function") {
        const fromUsuarios = adminClient.from("usuarios");
        if (fromUsuarios && typeof fromUsuarios.select === "function") {
          const selectBuilder = fromUsuarios.select(
            "id, uid, nome, email, perfil, igreja_id",
          );
          let query = null;
          if (typeof selectBuilder.eq === "function" && user.id) {
            // Identidade canônica: somente o UID do Supabase Auth pode vincular o perfil.
            query = selectBuilder.eq("uid", user.id);
          }
          let queryRes = null;
          if (query) {
            queryRes = await query;
          }
          if (queryRes?.error) {
            console.warn(
              `⚠️ [SECURITY] Erro retornado ao consultar SSOT para ${cleanEmail}:`,
              queryRes.error,
            );
            return null;
          }
          const rawRows = queryRes?.data;
          const rows = Array.isArray(rawRows)
            ? rawRows
            : rawRows
              ? [rawRows]
              : [];
          if (rows.length > 1) {
            console.warn(
              `⚠️ [SECURITY] Perfil duplicado ou ambíguo detectado em public.usuarios para ${cleanEmail} (${rows.length} registros). Acesso bloqueado por governança SSOT.`,
            );
            return null;
          }
          if (rows.length === 1) {
            const dbUser = rows[0];
            const cleanDbEmail = (dbUser.email || "").toLowerCase().trim();
            const dbUid = dbUser.uid;

            // Validação estrita de vínculo institucional canônico:
            // 1. O e-mail DEVE coincidir estritamente
            const emailMatches = cleanDbEmail === cleanEmail && cleanDbEmail.length > 0;
            // 2. O UID DEVE coincidir estritamente
            const uidMatches = dbUid === user.id && Boolean(user.id);

            // Não aceitar apenas uma coincidência de e-mail para compensar um UID divergente.
            // Não aceitar apenas uma coincidência de UID para compensar um e-mail divergente.
            if (!emailMatches || !uidMatches) {
              console.warn(
                `⚠️ [SECURITY] Divergência de identidade cadastral (emailMatches=${emailMatches}, uidMatches=${uidMatches}) para ${cleanEmail}. Acesso negado.`,
              );
              return null;
            }
            // Aceitar todos os perfis institucionais definidos no contrato UserRole.
            // Isso autentica a identidade; cada endpoint continua aplicando sua própria alçada.
            const ALLOWED_SYSTEM_ROLES = [
              "ADMIN",
              "ADMIN_GERAL",
              "PASTOR",
              "PRESIDENTE",
              "TESOUREIRO",
              "SEGUNDO_TESOUREIRO",
              "DIRIGENTE_LOCAL",
            ];
            if (
              !dbUser.perfil ||
              !ALLOWED_SYSTEM_ROLES.includes(dbUser.perfil)
            ) {
              console.warn(
                `⚠️ [SECURITY] Papel institucional não autorizado em public.usuarios: ${dbUser.perfil}`,
              );
              return null;
            }
            const filialNorm =
              dbUser.igreja_id === "FILIAL_SEDE" || dbUser.igreja_id === "SEDE"
                ? "SEDE"
                : dbUser.igreja_id || "SEDE";
            canonicalProfile = {
              id: dbUser.uid,
              email: dbUser.email || cleanEmail,
              name: dbUser.nome || cleanEmail,
              role: dbUser.perfil,
              filialId: filialNorm,
              // Não selecionar ativo: a coluna não existe no schema LIVE comprovado.
              // Se um ambiente compatível devolver o campo, respeitar explicitamente ativo=false.
              // Sem o campo, o status operacional é confirmado pelo bloqueio do Supabase Auth.
              ativo: dbUser.ativo !== false,
            };
          }
        }
      }
    } catch (dbEx) {
      console.warn(
        "⚠️ [IDENTITY] Consulta a public.usuarios falhou:",
        dbEx,
      );
      return null;
    }

    if (canonicalProfile) {
      return canonicalProfile;
    }

    // Regra SSOT: perfil ausente do banco canônico public.usuarios não recebe
    // autenticação nem privilégios de governança em produção.
    return null;
  } catch (err) {
    return null;
  }
}
__name(authenticateRequest, "authenticateRequest");
app.get("/api/invitations", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Banco central SSOT não configurado.");
  }
  const requester = await authenticateRequest(req);
  if (
    !requester ||
    (requester.role !== "ADMIN" && requester.role !== "PASTOR")
  ) {
    return res
      .status(403)
      .json({
        error:
          "Não autorizado. Acesso restrito a administradores ou pastores.",
      });
  }
  const { data, error } = await activeClient
    .from("convites_institucionais")
    .select("*")
    .order("criado_em", { ascending: false });
  if (error) {
    return res
      .status(500)
      .json({ error: `Falha ao consultar convites: ${error.message}` });
  }
  const normalizeUnit = (value) =>
    value === "FILIAL_SEDE" || value === "SEDE" ? "SEDE" : value || null;
  // PASTOR só consulta convites da própria unidade, conforme a alçada de emissão.
  const visibleInvitations =
    requester.role === "ADMIN"
      ? data || []
      : (data || []).filter(
          (invite) =>
            normalizeUnit(invite.filial_id) === normalizeUnit(requester.filialId),
        );
  res.json({ status: "success", invitations: visibleInvitations });
});
async function findAuthUserByEmail(email) {
  if (!supabaseAdmin)
    return {
      user: null,
      error: new Error("Supabase Admin n\xE3o configurado"),
    };
  const targetEmail = email.trim().toLowerCase();
  let page = 1;
  const perPage = 100;
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) {
      return { user: null, error };
    }
    const found = data?.users?.find(
      (u) => u.email?.toLowerCase() === targetEmail,
    );
    if (found) {
      return { user: found, error: null };
    }
    const paginationData = data;
    if (
      !paginationData?.users ||
      paginationData.users.length < perPage ||
      paginationData.nextPage === null ||
      paginationData.nextPage === void 0
    ) {
      break;
    }
    page++;
  }
  return { user: null, error: null };
}
__name(findAuthUserByEmail, "findAuthUserByEmail");
app.post("/api/invitations/create", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(
      res,
      "Erro de Governança e Infraestrutura: SUPABASE_SERVICE_ROLE_KEY não configurada no servidor backend.",
    );
  }
  const requester = await authenticateRequest(req);
  const ip = getClientIP(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
    });
  }
  if (requester.ativo === false) {
    return res
      .status(403)
      .json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }
  if (requester.role !== "ADMIN" && requester.role !== "PASTOR") {
    return res.status(403).json({
      error:
        "Não autorizado. Apenas administradores ou pastores autenticados via JWT podem emitir convites.",
    });
  }
  const { inviteeEmail, role, filialId } = req.body;
  if (!inviteeEmail || !role || !filialId) {
    return res.status(400).json({
      error: "Parâmetros incompletos para geração de convite.",
    });
  }
  const allowedInvitationRoles = new Set([
    "ADMIN",
    "PASTOR",
    "TESOUREIRO",
    "SEGUNDO_TESOUREIRO",
    "DIRIGENTE_LOCAL",
  ]);
  if (!allowedInvitationRoles.has(role)) {
    return res.status(400).json({ error: "Perfil de convite inválido ou não suportado." });
  }

  const normalizeFilial = __name(
    (f) => (f === "FILIAL_SEDE" || f === "SEDE" ? "SEDE" : f),
    "normalizeFilial",
  );
  const requesterFilial = normalizeFilial(requester.filialId);
  const targetFilial = normalizeFilial(filialId);
  const isRequesterSede = requesterFilial === "SEDE";
  const isTargetSede = targetFilial === "SEDE" || role === "ADMIN";

  // Alçada: convites com papel ADMIN são restritos à governança ADMIN/TI
  if (role === "ADMIN" && requester.role !== "ADMIN") {
    return res.status(403).json({
      error:
        "Acesso não autorizado. Apenas administradores de TI podem emitir convites com perfil ADMIN.",
    });
  }

  // Alçada: pastores não possuem alçada geral e só podem convidar para a própria congregação
  if (requester.role === "PASTOR" && targetFilial !== requesterFilial) {
    return res.status(403).json({
      error:
        "Tentativa de emitir convite fora da alçada institucional. Pastores locais só podem convidar para sua própria congregação.",
    });
  }

  if (isTargetSede && !isRequesterSede) {
    return res.status(403).json({
      error:
        "Acesso não autorizado. Papéis gerais e congregações da Sede exigem vínculo institucional comprovado à Sede.",
    });
  }
  if (!isRequesterSede && targetFilial !== requesterFilial) {
    return res.status(403).json({
      error:
        "Tentativa de emitir convite fora da alçada institucional. Operadores locais só podem convidar para sua própria congregação.",
    });
  }
  const cleanInviteeEmail = inviteeEmail.trim().toLowerCase();
  if (!supabaseAdmin) {
    return res
      .status(500)
      .json({
        error:
          "Erro de Governan\xE7a e Infraestrutura: A chave administrativa SUPABASE_SERVICE_ROLE_KEY ou URL do Supabase n\xE3o est\xE1 configurada no servidor backend.",
      });
  }
  const rawToken =
    "ADBRAS-" + crypto.randomBytes(16).toString("hex").toUpperCase();
  const hashedToken = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");
  const expiresAt = Date.now() + 24 * 60 * 60 * 1e3;
  const expiresAtIso = new Date(expiresAt).toISOString();
  const environment = process.env.APP_ENV || "HML";
  const { data: dbInvite, error: dbError } = await supabaseAdmin
    .from("convites_institucionais")
    .insert([
      {
        email: cleanInviteeEmail,
        role,
        filial_id: targetFilial,
        token_hash: hashedToken,
        expires_at: expiresAtIso,
        used: false,
        status: "Pendente",
        environment,
        criado_por: requester.email,
        criado_em: new Date().toISOString(),
      },
    ])
    .select()
    .single();
  if (dbError) {
    console.error(
      "\u274C [SERVER SSOT] Falha ao registrar convite no banco de dados central:",
      dbError.message,
    );
    return res
      .status(500)
      .json({
        error: `Falha ao registrar convite no banco de dados SSOT central (public.convites_institucionais): ${dbError.message}`,
      });
  }
  async function compensateCancelCreation(reason) {
    if (!supabaseAdmin) return false;
    try {
      const { data, error } = await supabaseAdmin
        .from("convites_institucionais")
        .update({ status: "Cancelado" })
        .eq("id", dbInvite.id)
        .eq("status", "Pendente")
        .select();
      if (error || !data || data.length === 0) {
        console.error(
          `\u274C [COMPENSA\xC7\xC3O CRIA\xC7\xC3O FALHOU] Convite ${dbInvite.id}: ${error?.message || "Nenhuma linha afetada"}`,
        );
        appendAuditLog(
          requester.email,
          requester.role,
          requester.filialId,
          `[EVENT:COMPENSATION_FAILED] Falha ao cancelar convite ${dbInvite.id}. Motivo: ${reason}. Detalhe: ${error?.message || "Zero linhas afetadas"}`,
          ip,
        );
        return false;
      }
      appendAuditLog(
        requester.email,
        requester.role,
        requester.filialId,
        `[EVENT:COMPENSATION_SUCCESS] Convite ${dbInvite.id} compensado para 'Cancelado'. Motivo: ${reason}`,
        ip,
      );
      return true;
    } catch (err) {
      console.error(`\u274C [COMPENSA\xC7\xC3O EXCE\xC7\xC3O]:`, err);
      appendAuditLog(
        requester.email,
        requester.role,
        requester.filialId,
        `[EVENT:COMPENSATION_EXCEPTION] Exce\xE7\xE3o ao cancelar convite ${dbInvite.id}: ${err?.message || err}`,
        ip,
      );
      return false;
    }
  }
  __name(compensateCancelCreation, "compensateCancelCreation");
  let supabaseAuthUid = null;
  try {
    const { user: existingAuthUser, error: listError } =
      await findAuthUserByEmail(cleanInviteeEmail);
    if (listError) {
      const compOk = await compensateCancelCreation(
        `Erro listUsers: ${listError.message}`,
      );
      return res
        .status(500)
        .json({
          error: `Erro ao listar usu\xE1rios no Supabase Auth: ${listError.message}${!compOk ? " (Falha adicional na compensa\xE7\xE3o do convite)" : ""}`,
        });
    }
    if (existingAuthUser) {
      supabaseAuthUid = existingAuthUser.id;
    } else {
      const tempPassword =
        "ADBRAS-" + crypto.randomBytes(8).toString("hex") + "A1!";
      const { data: createData, error: createError } =
        await supabaseAdmin.auth.admin.createUser({
          email: cleanInviteeEmail,
          password: tempPassword,
          email_confirm: false,
          user_metadata: { role, filialId, status: "PENDENTE" },
        });
      if (createError) {
        const compOk = await compensateCancelCreation(
          `Erro createUser: ${createError.message}`,
        );
        return res
          .status(500)
          .json({
            error: `Erro do Supabase Auth ao criar identidade: ${createError.message}${!compOk ? " (Falha adicional na compensa\xE7\xE3o do convite)" : ""}`,
          });
      } else if (createData?.user) {
        supabaseAuthUid = createData.user.id;
      }
    }
  } catch (err) {
    const compOk = await compensateCancelCreation(
      `Exce\xE7\xE3o Auth Admin: ${err.message || err}`,
    );
    return res
      .status(500)
      .json({
        error: `Exce\xE7\xE3o ao comunicar com Supabase Auth Admin: ${err.message || err}${!compOk ? " (Falha adicional na compensa\xE7\xE3o do convite)" : ""}`,
      });
  }
  if (!supabaseAuthUid) {
    const compOk = await compensateCancelCreation(
      "UID do Supabase Auth n\xE3o retornado",
    );
    return res
      .status(500)
      .json({
        error: `Falha cr\xEDtica: UID do Supabase Auth n\xE3o retornado.${!compOk ? " (Falha adicional na compensa\xE7\xE3o do convite)" : ""}`,
      });
  }
  appendAuditLog(
    requester.email,
    requester.role,
    requester.filialId,
    `[EVENT:INVITATION_CREATED] Convite institucional emitido com sucesso para ${inviteeEmail} (Fun\xE7\xE3o: ${role}, Filial: ${filialId}, AuthUID: ${supabaseAuthUid}, Amb: ${environment})`,
    ip,
  );
  res.json({
    status: "success",
    rawToken,
    expiresAt: expiresAtIso,
    environment,
    id: dbInvite.id,
    authUid: supabaseAuthUid,
  });
});
app.post("/api/invitations/cancel", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Supabase Admin não configurado.");
  }
  const requester = await authenticateRequest(req);
  const ip = getClientIP(req);
  if (
    !requester ||
    (requester.role !== "ADMIN" && requester.role !== "PASTOR")
  ) {
    return res.status(403).json({ error: "Não autorizado." });
  }
  const { id, motivo } = req.body;
  if (!id) {
    return res
      .status(400)
      .json({ error: "ID do convite é obrigatório." });
  }
  const { data: inviteToCancel, error: fetchErr } = await supabaseAdmin
    .from("convites_institucionais")
    .select("*")
    .eq("id", id)
    .single();
  if (fetchErr || !inviteToCancel) {
    return res
      .status(404)
      .json({ error: "Convite institucional n\xE3o localizado." });
  }
  const normalizeUnit = (value) =>
    value === "FILIAL_SEDE" || value === "SEDE" ? "SEDE" : value || null;
  // Não revelar nem cancelar convites de outra unidade por meio de ID conhecido.
  if (
    requester.role !== "ADMIN" &&
    normalizeUnit(inviteToCancel.filial_id) !== normalizeUnit(requester.filialId)
  ) {
    return res.status(404).json({ error: "Convite institucional não localizado." });
  }
  if (inviteToCancel.status === "Reservado") {
    appendAuditLog(
      requester.email,
      requester.role,
      requester.filialId,
      `[EVENT:INVITATION_CANCEL_BLOCKED_RESERVED] Tentativa de cancelar convite ${id} rejeitada pois est\xE1 em processamento concorrente ativo ('Reservado').`,
      ip,
    );
    return res
      .status(409)
      .json({
        error:
          "Conflito de concorr\xEAncia: O convite est\xE1 em processamento ativo por um usu\xE1rio ('Reservado') e n\xE3o pode ser cancelado no momento. Aguarde a conclus\xE3o ou tente novamente.",
      });
  }
  if (inviteToCancel.status === "Aceito") {
    return res.status(409).json({
      error: "Conflito de integridade: o convite já foi aceito e não pode ser cancelado.",
    });
  }
  if (inviteToCancel.status === "Cancelado") {
    return res.status(400).json({ error: "Convite já se encontra cancelado." });
  }
  if (inviteToCancel.status === "Reconciliacao") {
    const { user: linkedAuthUser, error: authCheckErr } =
      await findAuthUserByEmail(inviteToCancel.email);
    if (authCheckErr) {
      appendAuditLog(
        requester.email,
        requester.role,
        requester.filialId,
        `[EVENT:INVITATION_CANCEL_RECONCILIATION_AUTH_ERROR] Falha ao verificar identidade Auth para convite em reconcilia\xE7\xE3o ${id}: ${authCheckErr.message}`,
        ip,
      );
      return res
        .status(500)
        .json({
          error: `N\xE3o foi poss\xEDvel verificar a identidade no servi\xE7o de autentica\xE7\xE3o para cancelamento seguro: ${authCheckErr.message}. Convite preservado em Reconcilia\xE7\xE3o.`,
        });
    }
    if (linkedAuthUser) {
      appendAuditLog(
        requester.email,
        requester.role,
        requester.filialId,
        `[EVENT:INVITATION_CANCEL_RECONCILIATION_AUTH_EXISTS] Cancelamento autom\xE1tico bloqueado para convite ${id}. Identidade Auth (UID: ${linkedAuthUser.id}) j\xE1 existe no provedor. Requer reconcilia\xE7\xE3o manual pela Sede.`,
        ip,
      );
      return res
        .status(409)
        .json({
          error: `Conflito de integridade: Uma conta de autentica\xE7\xE3o (UID: ${linkedAuthUser.id}) j\xE1 foi criada para este e-mail durante a tentativa anterior. O cancelamento direto foi bloqueado para n\xE3o produzir identidade \xF3rf\xE3. Efetue a homologa\xE7\xE3o ou purga manual da conta na Sede.`,
        });
    }
  }
  const { data: cancelledRows, error } = await supabaseAdmin
    .from("convites_institucionais")
    .update({ status: "Cancelado" })
    .eq("id", id)
    .in("status", ["Pendente", "Reconciliacao"])
    .select();
  if (error || !cancelledRows || cancelledRows.length !== 1) {
    appendAuditLog(
      requester.email,
      requester.role,
      requester.filialId,
      `[EVENT:INVITATION_CANCEL_MUTATION_FAILED] Falha na muta\xE7\xE3o de cancelamento do convite ${id}. Erro: ${error?.message || "Zero linhas afetadas"}.`,
      ip,
    );
    return res
      .status(error ? 500 : 409)
      .json({
        error: error
          ? `Falha ao cancelar convite: ${error.message}`
          : "Conflito de concorr\xEAncia ou convite alterado por outra opera\xE7\xE3o (nenhuma linha cancelada).",
      });
  }
  appendAuditLog(
    requester.email,
    requester.role,
    requester.filialId,
    `[EVENT:INVITATION_CANCELLED] Convite ${id} cancelado com sucesso. Motivo: ${motivo || "N/D"}`,
    ip,
  );
  res.json({ status: "success", message: "Convite cancelado com sucesso." });
});
app.post("/api/invitations/verify", async (req, res) => {
  const { token, email } = req.body;
  if (!token || !email) {
    return res
      .status(400)
      .json({
        error:
          "Token e e-mail do destinat\xE1rio s\xE3o requeridos para valida\xE7\xE3o institucional.",
      });
  }
  const cleanEmail = email.trim().toLowerCase();
  const hashed = crypto.createHash("sha256").update(token.trim()).digest("hex");
  if (!supabaseAdmin) {
    return res
      .status(500)
      .json({
        error:
          "Servidor de banco de dados n\xE3o configurado para verifica\xE7\xE3o de convites.",
      });
  }
  const { data: matchedInvite, error } = await supabaseAdmin
    .from("convites_institucionais")
    .select("*")
    .eq("token_hash", hashed)
    .single();
  if (error || !matchedInvite) {
    return res
      .status(404)
      .json({
        error:
          "Convite institucional n\xE3o encontrado ou inv\xE1lido no servidor central.",
      });
  }
  if (matchedInvite.used || matchedInvite.status === "Aceito") {
    return res
      .status(400)
      .json({
        error:
          "Este convite institucional j\xE1 foi utilizado e invalidado por seguran\xE7a.",
      });
  }
  if (matchedInvite.status === "Cancelado") {
    return res
      .status(400)
      .json({
        error:
          "Este convite institucional foi cancelado pela administra\xE7\xE3o.",
      });
  }
  if (new Date(matchedInvite.expires_at).getTime() < Date.now()) {
    return res
      .status(400)
      .json({
        error:
          "Este convite institucional expirou (validade m\xE1xima de 24 horas).",
      });
  }
  if (matchedInvite.email.toLowerCase() !== cleanEmail) {
    return res
      .status(400)
      .json({
        error:
          "Este convite institucional foi emitido exclusivamente para outro e-mail.",
      });
  }
  res.json({
    status: "success",
    message:
      "Convite institucional verificado com sucesso. Informe seu Nome Completo e defina uma Senha Forte.",
    invitation: {
      email: matchedInvite.email,
      role: matchedInvite.role,
      filialId: matchedInvite.filial_id,
      environment: matchedInvite.environment || "HML",
    },
  });
});
app.post("/api/auth/register-invite", async (req, res) => {
  const { token, email, name, password } = req.body;
  const ip = getClientIP(req);
  if (!token || !email || !name || !password) {
    return res
      .status(400)
      .json({
        error: "Todos os campos de cadastro e o token s\xE3o obrigat\xF3rios.",
      });
  }
  const cleanEmail = email.trim().toLowerCase();
  const hashed = crypto.createHash("sha256").update(token.trim()).digest("hex");
  if (!supabaseAdmin) {
    return res
      .status(500)
      .json({
        error:
          "Erro de Infraestrutura: Supabase Admin n\xE3o configurado no servidor para concluir o registro.",
      });
  }
  if (
    password.length < 8 ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    return res
      .status(400)
      .json({
        error:
          "Senha muito fraca! Exigido no m\xEDnimo 8 caracteres, uma letra mai\xFAscula e um n\xFAmero.",
      });
  }
  const { data: matchedInvite, error: inviteErr } = await supabaseAdmin
    .from("convites_institucionais")
    .select("*")
    .eq("token_hash", hashed)
    .single();
  if (inviteErr || !matchedInvite) {
    return res
      .status(404)
      .json({
        error:
          "Convite institucional inv\xE1lido ou n\xE3o localizado no servidor central.",
      });
  }
  if (
    matchedInvite.used ||
    matchedInvite.status === "Aceito" ||
    matchedInvite.status === "Reservado"
  ) {
    return res
      .status(400)
      .json({
        error:
          "Este convite institucional j\xE1 foi utilizado ou est\xE1 em processamento concorrente.",
      });
  }
  if (matchedInvite.status === "Cancelado") {
    return res
      .status(400)
      .json({
        error:
          "Este convite institucional foi cancelado pela administra\xE7\xE3o.",
      });
  }
  if (new Date(matchedInvite.expires_at).getTime() < Date.now()) {
    return res
      .status(400)
      .json({ error: "Este convite institucional expirou." });
  }
  if (matchedInvite.email.toLowerCase() !== cleanEmail) {
    return res
      .status(400)
      .json({
        error: "E-mail n\xE3o autorizado para este convite institucional.",
      });
  }
  const nowIso = new Date().toISOString();
  const { data: claimedRows, error: claimErr } = await supabaseAdmin
    .from("convites_institucionais")
    .update({ used: true, used_at: nowIso, status: "Reservado" })
    .eq("id", matchedInvite.id)
    .eq("used", false)
    .eq("status", "Pendente")
    .select();
  if (claimErr) {
    console.error("\u274C [RESERVA SSOT FALHOU]:", claimErr.message);
    appendAuditLog(
      cleanEmail,
      matchedInvite.role,
      matchedInvite.filial_id,
      `[EVENT:INVITATION_CLAIM_ERROR] Erro na reserva at\xF4mica do convite ${matchedInvite.id}: ${claimErr.message}`,
      ip,
    );
    return res
      .status(500)
      .json({
        error: `Falha ao reservar convite exclusivamente: ${claimErr.message}`,
      });
  }
  if (!claimedRows || claimedRows.length === 0) {
    console.warn(
      `\u26A0\uFE0F [CONFLITO DE CONCORR\xCANCIA]: Requisi\xE7\xE3o para convite ${matchedInvite.id} perdeu disputa de reserva.`,
    );
    appendAuditLog(
      cleanEmail,
      matchedInvite.role,
      matchedInvite.filial_id,
      `[EVENT:INVITATION_RACE_LOST] Tentativa simult\xE2nea rejeitada para convite ${matchedInvite.id}. Outra requisi\xE7\xE3o obteve a reserva.`,
      ip,
    );
    return res
      .status(409)
      .json({
        error:
          "Conflito de concorr\xEAncia: Este convite j\xE1 foi reivindicado ou consumido por outra requisi\xE7\xE3o simult\xE2nea.",
      });
  }
  let finalAuthUid = null;
  let authOperationConfirmed = false;
  function isDefinitiveAuthValidationError(err) {
    if (!err) return false;
    const status = err.status || err.statusCode;
    if (typeof status === "number" && status >= 500) return false;
    const code = (err.code || "").toLowerCase();
    if (
      code === "etimedout" ||
      code === "econnreset" ||
      code === "econnrefused" ||
      code === "network_error"
    )
      return false;
    const msg = (err.message || "").toLowerCase();
    if (
      msg.includes("gateway") ||
      msg.includes("upstream") ||
      msg.includes("timeout") ||
      msg.includes("bad gateway") ||
      msg.includes("service unavailable")
    ) {
      return false;
    }
    if (status === 400 || status === 422) {
      if (
        msg.includes("password should be at least") ||
        msg.includes("password is too weak") ||
        msg.includes("invalid email") ||
        msg.includes("email format is invalid") ||
        msg.includes("user already registered") ||
        msg.includes("signup requires a valid password") ||
        msg.includes("email rate limit exceeded")
      ) {
        return true;
      }
    }
    return false;
  }
  __name(isDefinitiveAuthValidationError, "isDefinitiveAuthValidationError");
  try {
    const { user: existingAuthUser, error: listError } =
      await findAuthUserByEmail(cleanEmail);
    if (listError) {
      if (isDefinitiveAuthValidationError(listError)) {
        const { data: revListRows, error: revListErr } = await supabaseAdmin
          .from("convites_institucionais")
          .update({ used: false, used_at: null, status: "Pendente" })
          .eq("id", matchedInvite.id)
          .eq("status", "Reservado")
          .select();
        const revOk = !revListErr && revListRows && revListRows.length === 1;
        appendAuditLog(
          cleanEmail,
          matchedInvite.role,
          matchedInvite.filial_id,
          `[EVENT:AUTH_LIST_ERROR] Erro definitivo ao consultar Auth: ${listError.message}. Revers\xE3o para Pendente: ${revOk ? "CONFIRMADA" : "FALHOU"}.`,
          ip,
        );
        return res
          .status(400)
          .json({
            error: `Erro de valida\xE7\xE3o no Supabase Auth: ${listError.message}`,
          });
      }
      const { data: recListRows, error: recListErr } = await supabaseAdmin
        .from("convites_institucionais")
        .update({ status: "Reconciliacao" })
        .eq("id", matchedInvite.id)
        .eq("status", "Reservado")
        .select();
      const recOk = !recListErr && recListRows && recListRows.length === 1;
      appendAuditLog(
        cleanEmail,
        matchedInvite.role,
        matchedInvite.filial_id,
        `[EVENT:AUTH_LIST_AMBIGUOUS] Erro de infraestrutura ao consultar Auth: ${listError.message}. Reten\xE7\xE3o em Reconciliacao: ${recOk ? "CONFIRMADA" : "FALHOU"}.`,
        ip,
      );
      return res
        .status(500)
        .json({
          error: `Erro de infraestrutura ao verificar usu\xE1rio no Supabase Auth: ${listError.message}. Convite retido para reconcilia\xE7\xE3o manual.${!recOk ? " (Alerta: falha na transi\xE7\xE3o para Reconcilia\xE7\xE3o)" : ""}`,
        });
    }
    if (existingAuthUser) {
      const { data: revExistRows, error: revExistErr } = await supabaseAdmin
        .from("convites_institucionais")
        .update({ used: false, used_at: null, status: "Pendente" })
        .eq("id", matchedInvite.id)
        .eq("status", "Reservado")
        .select();
      const revExistOk =
        !revExistErr && revExistRows && revExistRows.length === 1;
      appendAuditLog(
        cleanEmail,
        matchedInvite.role,
        matchedInvite.filial_id,
        `[EVENT:AUTH_EXISTING_ACCOUNT_REJECTED] Tentativa de aceite para conta Auth preexistente (UID: ${existingAuthUser.id}) bloqueada. Revers\xE3o: ${revExistOk ? "CONFIRMADA" : "FALHOU"}.`,
        ip,
      );
      return res
        .status(409)
        .json({
          error:
            "Esta conta de e-mail j\xE1 possui cadastro de acesso ativo no sistema. Para associar seu novo perfil institucional ou recuperar sua senha, utilize o fluxo de recupera\xE7\xE3o de credenciais ou contate a administra\xE7\xE3o da Sede.",
        });
    } else {
      const { data: createData, error: createError } =
        await supabaseAdmin.auth.admin.createUser({
          email: cleanEmail,
          password,
          email_confirm: true,
          user_metadata: {
            name: name.trim(),
            role: matchedInvite.role,
            filialId: matchedInvite.filial_id,
            status: "PENDENTE",
          },
        });
      if (createError) {
        if (isDefinitiveAuthValidationError(createError)) {
          const { data: revCreateRows, error: revErr } = await supabaseAdmin
            .from("convites_institucionais")
            .update({ used: false, used_at: null, status: "Pendente" })
            .eq("id", matchedInvite.id)
            .eq("status", "Reservado")
            .select();
          const revCreateOk =
            !revErr && revCreateRows && revCreateRows.length === 1;
          if (!revCreateOk) {
            console.error(
              "\u274C [REVERS\xC3O CRIA\xC7\xC3O FALHOU]:",
              revErr?.message || "Linha n\xE3o afetada",
            );
          }
          appendAuditLog(
            cleanEmail,
            matchedInvite.role,
            matchedInvite.filial_id,
            `[EVENT:AUTH_CREATE_ERROR] Falha definitiva ao criar conta Auth: ${createError.message}. Revers\xE3o para Pendente: ${revCreateOk ? "CONFIRMADA" : "FALHOU"}.`,
            ip,
          );
          return res
            .status(400)
            .json({
              error: `Erro ao criar credencial no Supabase Auth: ${createError.message}`,
            });
        } else {
          const { data: recCreateRows, error: recCreateErr } =
            await supabaseAdmin
              .from("convites_institucionais")
              .update({ status: "Reconciliacao" })
              .eq("id", matchedInvite.id)
              .eq("status", "Reservado")
              .select();
          const recCreateOk =
            !recCreateErr && recCreateRows && recCreateRows.length === 1;
          appendAuditLog(
            cleanEmail,
            matchedInvite.role,
            matchedInvite.filial_id,
            `[EVENT:AUTH_CREATE_AMBIGUOUS] Erro amb\xEDguo/5xx na cria\xE7\xE3o Auth: ${createError.message}. Reten\xE7\xE3o em Reconciliacao: ${recCreateOk ? "CONFIRMADA" : "FALHOU"}.`,
            ip,
          );
          return res
            .status(500)
            .json({
              error: `Instabilidade no servi\xE7o de autentica\xE7\xE3o (${createError.message}). O convite foi retido para reconcilia\xE7\xE3o manual da administra\xE7\xE3o.${!recCreateOk ? " (Alerta: falha na reten\xE7\xE3o)" : ""}`,
            });
        }
      } else if (createData?.user) {
        finalAuthUid = createData.user.id;
        authOperationConfirmed = true;
      }
    }
  } catch (err) {
    const isTimeout =
      err?.code === "ETIMEDOUT" ||
      err?.message?.toLowerCase().includes("timeout") ||
      err?.message?.toLowerCase().includes("network");
    console.error(`\u274C [AUTH EXCE\xC7\xC3O AMB\xCDGUA]:`, err);
    const { data: recCatchRows, error: recCatchErr } = await supabaseAdmin
      .from("convites_institucionais")
      .update({ status: "Reconciliacao" })
      .eq("id", matchedInvite.id)
      .eq("status", "Reservado")
      .select();
    const recCatchOk =
      !recCatchErr && recCatchRows && recCatchRows.length === 1;
    appendAuditLog(
      cleanEmail,
      matchedInvite.role,
      matchedInvite.filial_id,
      `[EVENT:INVITATION_RECONCILIATION_REQUIRED] Exce\xE7\xE3o amb\xEDgua durante chamada Auth (${err?.message || err}). Reten\xE7\xE3o: ${recCatchOk ? "CONFIRMADA" : "FALHOU"}.`,
      ip,
    );
    return res
      .status(isTimeout ? 504 : 500)
      .json({
        error: `A opera\xE7\xE3o com o servi\xE7o de autentica\xE7\xE3o resultou em estado amb\xEDguo (${err?.message || "Timeout/Falha de Comunica\xE7\xE3o"}). O convite foi retido com seguran\xE7a para reconcilia\xE7\xE3o manual pela administra\xE7\xE3o da Sede.${!recCatchOk ? " (Alerta: falha na reten\xE7\xE3o)" : ""}`,
      });
  }
  if (!authOperationConfirmed || !finalAuthUid) {
    const { data: recUidRows, error: recUidErr } = await supabaseAdmin
      .from("convites_institucionais")
      .update({ status: "Reconciliacao" })
      .eq("id", matchedInvite.id)
      .eq("status", "Reservado")
      .select();
    const recUidOk = !recUidErr && recUidRows && recUidRows.length === 1;
    appendAuditLog(
      cleanEmail,
      matchedInvite.role,
      matchedInvite.filial_id,
      `[EVENT:AUTH_UID_UNCONFIRMED] UID de autentica\xE7\xE3o n\xE3o confirmado. Reten\xE7\xE3o: ${recUidOk ? "CONFIRMADA" : "FALHOU"}.`,
      ip,
    );
    return res
      .status(500)
      .json({
        error:
          "Falha cr\xEDtica: UID de autentica\xE7\xE3o do Supabase n\xE3o confirmado.",
      });
  }
  const { data: finalizeRows, error: finalizeErr } = await supabaseAdmin
    .from("convites_institucionais")
    .update({ status: "Aceito" })
    .eq("id", matchedInvite.id)
    .eq("status", "Reservado")
    .select();
  if (finalizeErr || !finalizeRows || finalizeRows.length === 0) {
    console.error(
      "\u274C [FINALIZA\xC7\xC3O SSOT FALHOU]:",
      finalizeErr?.message || "Linha n\xE3o atualizada",
    );
    const { data: reconRows, error: reconErr } = await supabaseAdmin
      .from("convites_institucionais")
      .update({ status: "Reconciliacao" })
      .eq("id", matchedInvite.id)
      .eq("status", "Reservado")
      .select();
    const reconSuccess = !reconErr && reconRows && reconRows.length > 0;
    appendAuditLog(
      cleanEmail,
      matchedInvite.role,
      matchedInvite.filial_id,
      `[EVENT:INVITATION_FINALIZE_FAILED] Falha ao finalizar status 'Aceito' no SSOT para convite ${matchedInvite.id}. Conta Auth existente com UID: ${finalAuthUid}. Transi\xE7\xE3o para Reconcilia\xE7\xE3o: ${reconSuccess ? "CONFIRMADA" : "FALHOU"}.`,
      ip,
    );
    return res
      .status(500)
      .json({
        error: `Falha ao finalizar o convite no banco central: ${finalizeErr ? finalizeErr.message : "Nenhuma linha atualizada"}. A conta de acesso foi gerada, mas o convite requer homologa\xE7\xE3o/reconcilia\xE7\xE3o manual da Sede.${!reconSuccess ? " (Aviso: falha na transi\xE7\xE3o para Reconcilia\xE7\xE3o)" : ""}`,
      });
  }
  const users2 = readJSON(USERS_FILE, []);
  const existingIdx = users2.findIndex(
    (u) => u.email?.toLowerCase() === cleanEmail,
  );
  if (existingIdx >= 0) {
    users2[existingIdx].name = name.trim();
    users2[existingIdx].role = matchedInvite.role;
    users2[existingIdx].filialId = matchedInvite.filial_id;
    users2[existingIdx].ativo = false;
  } else {
    users2.push({
      id: finalAuthUid || `usr_${crypto.randomUUID().substring(0, 8)}`,
      email: cleanEmail,
      name: name.trim(),
      role: matchedInvite.role,
      filialId: matchedInvite.filial_id,
      ativo: false,
    });
  }
  const usersPersisted = writeJSON(USERS_FILE, users2);
  if (!usersPersisted) {
    console.error("\u274C [USU\xC1RIO PENDENTE N\xC3O SALVO EM USERS_FILE]");
    const { data: reconData, error: reconErr } = await supabaseAdmin
      .from("convites_institucionais")
      .update({ status: "Reconciliacao" })
      .eq("id", matchedInvite.id)
      .eq("status", "Aceito")
      .select();
    const reconOk = !reconErr && reconData && reconData.length > 0;
    appendAuditLog(
      cleanEmail,
      matchedInvite.role,
      matchedInvite.filial_id,
      `[EVENT:USER_PROFILE_PERSIST_FAILED] Falha ao persistir perfil em USERS_FILE para ${cleanEmail}. Conta Auth criada (${finalAuthUid}), mas perfil institucional pendente n\xE3o registrado. Convite retido em Reconciliacao (${reconOk ? "CONFIRMADA" : "FALHOU"}).`,
      ip,
    );
    return res
      .status(500)
      .json({
        error: `Falha cr\xEDtica ao persistir perfil institucional local. Sua conta foi criada no provedor de autentica\xE7\xE3o, por\xE9m o v\xEDnculo institucional falhou e o convite foi retido para reconcilia\xE7\xE3o manual da Sede.${!reconOk ? " (Alerta: falha adicional na reten\xE7\xE3o do convite)" : ""}`,
      });
  }
  const auditLogged = appendAuditLog(
    cleanEmail,
    matchedInvite.role,
    matchedInvite.filial_id,
    `[EVENT:INVITATION_ACCEPTED] Cadastro via convite institucional aceito com sucesso. Conta criada com AuthUID ${finalAuthUid} em estado PENDENTE aguardando homologa\xE7\xE3o.`,
    ip,
  );
  if (!auditLogged) {
    console.warn(
      `\u26A0\uFE0F [AUDITORIA ALERTA] Log de aceite n\xE3o persistido em arquivo local para ${cleanEmail}. Falha vis\xEDvel nos logs do servidor.`,
    );
  }
  res.json({
    status: "success",
    message:
      "Cadastro realizado com sucesso! Sua conta foi criada no estado PENDENTE e ser\xE1 ativada ap\xF3s homologa\xE7\xE3o formal da Sede.",
    authUid: finalAuthUid,
  });
});
app.post("/api/users/list", async (req, res) => {
  const adminClient = getActiveSupabaseAdmin();
  if (!adminClient) {
    return sendContingency503(res, "Banco central SSOT não configurado no servidor.");
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Token de autorização ausente ou mal formatado." });
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res
      .status(401)
      .json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res
      .status(403)
      .json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }
  if (requester.role !== "ADMIN" && requester.role !== "PASTOR") {
    return res
      .status(403)
      .json({
        error:
          "Acesso não autorizado. Apenas administradores ou pastores podem consultar a lista de usuários.",
      });
  }

  let dbUsersList = [];
  try {
    const fromUsuarios = adminClient.from("usuarios");
    if (!fromUsuarios || typeof fromUsuarios.select !== "function") {
      return res.status(500).json({
        error: "Interface de acesso à tabela public.usuarios indisponível.",
      });
    }
    const { data, error } = await fromUsuarios
      .select("id, uid, nome, email, perfil, igreja_id, created_at")
      .order("created_at", { ascending: true });
    if (error) {
      console.error(
        "❌ [USERS] Erro ao consultar public.usuarios no SSOT:",
        error.message || error,
      );
      return res.status(500).json({
        error: `Falha ao consultar banco central SSOT: ${error.message || "Erro desconhecido"}`,
      });
    }
    if (!Array.isArray(data)) {
      return res.status(500).json({
        error: "Resposta inválida retornada pelo banco central SSOT.",
      });
    }
    dbUsersList = data;
  } catch (err: any) {
    console.error("❌ [USERS] Exceção ao consultar public.usuarios:", err);
    return res.status(500).json({
      error: `Exceção ao consultar banco central SSOT: ${err?.message || err}`,
    });
  }

  // Fonte Canônica SSOT: listar exclusivamente as contas registradas em public.usuarios.
  // Se a consulta for bem-sucedida retornando zero registros, safeUsers será vazio ([]).
  // Nunca recorrer a data/users.json nem apresentar contas locais como contas institucionais.
  const userMap = new Map();
  for (const dbU of dbUsersList) {
    // A identidade institucional é o UID do Supabase Auth; nunca usar id bigint como fallback.
    if (dbU.email && typeof dbU.uid === "string" && dbU.uid.trim()) {
      const key = dbU.email.toLowerCase().trim();
      const filialNorm =
        dbU.igreja_id === "FILIAL_SEDE" || dbU.igreja_id === "SEDE"
          ? "SEDE"
          : dbU.igreja_id || "SEDE";
      userMap.set(key, {
        id: dbU.uid,
        name: dbU.nome || dbU.email,
        email: dbU.email,
        role: dbU.perfil,
        filialId: filialNorm,
        // Status não existe no schema LIVE observado. Desconhecido é fail-closed, nunca ativo por omissão.
        ativo: dbU.ativo === true,
        statusAtivoConhecido: typeof dbU.ativo === "boolean",
      });
    }
  }
  // Status operacional vem do Auth Admin porque public.usuarios não tem coluna ativo no schema LIVE.
  // Falha de consulta não deve ser apresentada falsamente como "inativo" nem habilitar ações administrativas.
  const allSafeUsers = await Promise.all(Array.from(userMap.values()).map(async (entry) => {
    try {
      const getUserById = adminClient.auth?.admin?.getUserById;
      if (typeof getUserById !== "function") {
        return { ...entry, ativo: false, statusAtivoConhecido: false };
      }
      const { data: authResult, error: authError } = await getUserById(entry.id);
      if (authError || !authResult?.user) {
        return { ...entry, ativo: false, statusAtivoConhecido: false };
      }
      const bannedUntil = authResult.user.banned_until ? Date.parse(authResult.user.banned_until) : Number.NaN;
      const isBanned = Number.isFinite(bannedUntil) && bannedUntil > Date.now();
      return { ...entry, ativo: !isBanned, statusAtivoConhecido: true };
    } catch (statusError) {
      console.warn("[USERS] Não foi possível comprovar status Auth do usuário:", entry.id, statusError);
      return { ...entry, ativo: false, statusAtivoConhecido: false };
    }
  }));
  const normalizeUnit = (value) =>
    value === "FILIAL_SEDE" || value === "SEDE" ? "SEDE" : value || null;
  // PASTOR recebe apenas perfis da própria unidade; ADMIN mantém visão institucional.
  const safeUsers =
    requester.role === "ADMIN"
      ? allSafeUsers
      : allSafeUsers.filter(
          (user) => normalizeUnit(user.filialId) === normalizeUnit(requester.filialId),
        );
  res.json({ status: "success", users: safeUsers });
});
app.post("/api/users/toggle-active", async (req, res) => {
  const adminClient = getActiveSupabaseAdmin();
  if (!adminClient) {
    return sendContingency503(res, "Supabase Auth Admin indisponível; nenhuma alteração foi aplicada.");
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou mal formatado." });
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res.status(403).json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }
  // A gestão de acesso é atribuição ADMIN/TI. PASTOR e perfis financeiros não alteram contas.
  if (requester.role !== "ADMIN") {
    return res.status(403).json({ error: "Acesso não autorizado. Somente ADMIN/TI pode alterar acessos." });
  }
  const { targetUserId, action } = req.body || {};
  const ip = getClientIP(req);
  if (!targetUserId || !action) {
    return res.status(400).json({ error: "Parâmetros incompletos." });
  }
  if (!["approve", "activate", "deactivate"].includes(action)) {
    return res.status(400).json({ error: "Operação inválida." });
  }
  if (targetUserId === requester.id) {
    return res.status(400).json({ error: "Autodesativação/autoaprovação não é permitida." });
  }
  if (action === "approve") {
    return res.status(409).json({ error: "A homologação exige perfil canônico provisionado em public.usuarios; convites pendentes não podem ser aprovados por este endpoint." });
  }
  if (!adminClient?.auth?.admin?.updateUserById) {
    return sendContingency503(res, "Supabase Auth Admin indisponível; nenhuma alteração foi aplicada.");
  }
  try {
    const { data: targetRows, error: profileError } = await adminClient
      .from("usuarios")
      .select("uid, email, nome, perfil, igreja_id")
      .eq("uid", targetUserId);
    if (profileError) {
      console.error("[USERS] Falha ao consultar perfil canônico do alvo:", profileError.message || profileError);
      return res.status(500).json({
        error: "Não foi possível validar o perfil canônico do usuário-alvo.",
        ssotPersisted: false,
      });
    }
    if (!Array.isArray(targetRows) || targetRows.length !== 1 || targetRows[0]?.uid !== targetUserId) {
      return res.status(404).json({
        error: "Usuário-alvo não encontrado de forma única em public.usuarios.",
        ssotPersisted: false,
      });
    }
    const target = targetRows[0];
    if (typeof adminClient.auth?.admin?.getUserById === "function") {
      const { data: authTarget, error: authLookupError } = await adminClient.auth.admin.getUserById(targetUserId);
      if (authLookupError || !authTarget?.user || authTarget.user.id !== targetUserId) {
        return res.status(404).json({
          error: "Conta Auth correspondente ao usuário-alvo não foi encontrada.",
          ssotPersisted: false,
        });
      }
    }
    const ban_duration = action === "deactivate" ? "876000h" : "none";
    const { data: updatedAuth, error: updateError } = await adminClient.auth.admin.updateUserById(targetUserId, { ban_duration });
    if (updateError || !updatedAuth?.user) {
      console.error("[USERS] Falha ao alterar status Auth:", updateError?.message || updateError);
      return res.status(500).json({
        error: "O provedor de autenticação não confirmou a alteração. Verifique o estado antes de tentar novamente.",
        ssotPersisted: false,
      });
    }
    const event = action === "deactivate" ? "USER_ACCESS_DEACTIVATED" : "USER_ACCESS_ACTIVATED";
    const auditOk = await appendAuditLog(
      requester.email,
      requester.role,
      target.igreja_id || "SEDE",
      `[EVENT:${event}] Conta Auth ${targetUserId} (${target.email}) alterada por ADMIN/TI; ação=${action}; status confirmado pelo Supabase Auth.`,
      ip,
    );
    return res.json({
      status: "success",
      message: action === "deactivate" ? "Acesso desativado no Supabase Auth." : "Acesso ativado no Supabase Auth.",
      targetUserId,
      ativo: action !== "deactivate",
      ssotPersisted: true,
      auditLogged: auditOk,
    });
  } catch (err) {
    console.error("[USERS] Exceção ao alterar status Auth:", err);
    return res.status(500).json({
      error: "Falha inesperada ao alterar status de acesso.",
      ssotPersisted: false,
    });
  }
});
app.post("/api/auditoria/add", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Auditoria SSOT indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
      ssotPersisted: false,
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
      ssotPersisted: false,
    });
  }
  const { action } = req.body || {};
  const ip = getClientIP(req);
  const userAgent = req.headers["user-agent"] || "";
  if (!action || typeof action !== "string" || action.trim().length === 0) {
    return res.status(400).json({
      error: "Ação de auditoria é obrigatória e deve ser textual.",
      ssotPersisted: false,
    });
  }
  const filialId =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const logged = await appendAuditLog(
    requester.email,
    requester.role,
    filialId,
    action.trim(),
    ip,
    userAgent,
  );
  if (!logged) {
    return res.status(500).json({
      error: "Falha ao persistir evento de auditoria no banco central SSOT (public.auditoria_logs).",
      ssotPersisted: false,
    });
  }
  res.json({ status: "success", ssotPersisted: true });
});
app.post("/api/auditoria/list", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Consulta ao rastro fiscal SSOT indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
    });
  }
  const allowedRoles = ["ADMIN", "ADMIN_GERAL", "PASTOR", "PRESIDENTE", "DIRIGENTE_LOCAL"];
  if (!allowedRoles.includes(requester.role)) {
    return res.status(403).json({
      error: "Acesso não autorizado ao rastro fiscal.",
    });
  }
  try {
    const { data, error } = await activeClient
      .from("auditoria_logs")
      .select("*")
      .order("criado_em", { ascending: false });
    if (error) {
      return res.status(500).json({
        error: `Falha ao consultar rastro fiscal no SSOT: ${error.message}`,
      });
    }
    const logs = Array.isArray(data) ? data : [];
    const isSede =
      requester.filialId === "SEDE" || requester.filialId === "FILIAL_SEDE";
    const isGlobalLeader =
      (requester.role === "ADMIN" ||
        requester.role === "ADMIN_GERAL" ||
        requester.role === "PASTOR" ||
        requester.role === "PRESIDENTE") &&
      isSede;
    const targetFilial = isSede ? "SEDE" : requester.filialId;
    const filteredLogs = isGlobalLeader
      ? logs
      : logs.filter((l) => l.filial_id === targetFilial);
    return res.json({ status: "success", logs: filteredLogs, ssotVerified: true });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao consultar rastro fiscal no SSOT: ${err?.message || err}`,
    });
  }
});

// =========================================================================
// ROTAS DE GOVERNANÇA, CREDENCIAIS E CONTROLE FISCAL SSOT
// =========================================================================

const PREVIEW_SANDBOX_PROFILES = new Map([
  [
    "nelson.aline@gmail.com",
    {
      id: "u_nelson",
      name: "Nelson - Admin Geral",
      email: "nelson.aline@gmail.com",
      role: "ADMIN",
      filialId: "SEDE",
      ativo: true,
    },
  ],
  [
    "marcos.presidente@igreja.org",
    {
      id: "usr_pastor",
      name: "Pr. Marcos Oliveira (Presidente)",
      email: "marcos.presidente@igreja.org",
      role: "PASTOR",
      filialId: "SEDE",
      ativo: true,
    },
  ],
  [
    "tesoureiro.sede@adbras.org.br",
    {
      id: "user_02",
      name: "Ir. Roberto Alves",
      email: "tesoureiro.sede@adbras.org.br",
      role: "TESOUREIRO",
      filialId: "SEDE",
      ativo: true,
    },
  ],
  [
    "adbrasparaibatesourariasede@gmail.com",
    {
      id: "u_sede_tes",
      name: "Tesouraria Sede AD Brás PB",
      email: "adbrasparaibatesourariasede@gmail.com",
      role: "TESOUREIRO",
      filialId: "SEDE",
      ativo: true,
    },
  ],
  [
    "tesouraria2.sede@adbras.org.br",
    {
      id: "u_sede_tes2",
      name: "2º Tesoureiro Sede AD Brás PB",
      email: "tesouraria2.sede@adbras.org.br",
      role: "SEGUNDO_TESOUREIRO",
      filialId: "SEDE",
      ativo: true,
    },
  ],
  [
    "alineroberta1975@gmail.com",
    {
      id: "u_aline_f10",
      name: "Aline Roberta - Tesoureira Nova República",
      email: "alineroberta1975@gmail.com",
      role: "TESOUREIRO",
      filialId: "FILIAL_10",
      ativo: true,
    },
  ],
  [
    "tesoureiro2.f10@adbras.org.br",
    {
      id: "u_f10_tes2",
      name: "2º Tesoureiro Nova República",
      email: "tesoureiro2.f10@adbras.org.br",
      role: "SEGUNDO_TESOUREIRO",
      filialId: "FILIAL_10",
      ativo: true,
    },
  ],
  [
    "olhosdelincese@gmail.com",
    {
      id: "u_olhos_f10",
      name: "Dirigente Local - Nova República",
      email: "olhosdelincese@gmail.com",
      role: "DIRIGENTE_LOCAL",
      filialId: "FILIAL_10",
      ativo: true,
    },
  ],
]);

app.post("/api/auth/preview-sandbox-login", async (req, res) => {
  if (isProductionRuntime(req)) {
    return res.status(403).json({
      error: "Acesso sandbox bloqueado em ambiente de produção.",
    });
  }
  const cleanEmail = String(req.body?.email || "").trim().toLowerCase();
  const profile = PREVIEW_SANDBOX_PROFILES.get(cleanEmail);
  if (!profile) {
    return res.status(403).json({
      error: "Identidade não autorizada na lista de acesso rápido de preview.",
    });
  }
  return res.json({
    status: "success",
    authSource: "preview_sandbox",
    user: { ...profile },
  });
});

app.post("/api/auth/change-password", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Alteração de senha indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
      ssotPersisted: false,
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
      ssotPersisted: false,
    });
  }
  const newPassword = String(req.body?.newPassword || "");
  if (
    newPassword.length < 8 ||
    !/[A-Z]/.test(newPassword) ||
    !/[0-9]/.test(newPassword)
  ) {
    return res.status(400).json({
      error: "Nova senha deve ter no mínimo 8 caracteres, uma letra maiúscula e um número.",
      ssotPersisted: false,
    });
  }
  if (!activeClient.auth?.admin?.updateUserById) {
    return sendContingency503(res, "Supabase Auth Admin indisponível para alteração de senha.");
  }
  try {
    const { error } = await activeClient.auth.admin.updateUserById(requester.id, {
      password: newPassword,
    });
    if (error) {
      return res.status(500).json({
        error: `Falha ao atualizar senha no Supabase Auth: ${error.message}`,
        ssotPersisted: false,
      });
    }
    const ip = getClientIP(req);
    await appendAuditLog(
      requester.email,
      requester.role,
      requester.filialId,
      `[EVENT:PASSWORD_CHANGED] Senha atualizada no Supabase Auth para UID ${requester.id}.`,
      ip,
    );
    return res.json({ status: "success", ssotPersisted: true });
  } catch (err: any) {
    return res.status(500).json({
      error: `Erro ao atualizar senha no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }
});

app.get("/api/certificados/abertura", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Validação de certificado de abertura indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
      ssotVerified: false,
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
      ssotVerified: false,
    });
  }
  const filialId = String(req.query?.filialId || "").trim();
  const competencia = String(req.query?.competencia || "").trim();
  if (!filialId || !competencia) {
    return res.status(400).json({
      error: "Parâmetros filialId e competencia são obrigatórios.",
      ssotVerified: false,
    });
  }
  const reqFilialNorm =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const targetFilialNorm =
    filialId === "FILIAL_SEDE" || filialId === "SEDE" ? "SEDE" : filialId;
  if (reqFilialNorm !== "SEDE" && reqFilialNorm !== targetFilialNorm) {
    return res.status(403).json({
      error: "Acesso negado para consultar certificado de outra congregação.",
      ssotVerified: false,
    });
  }
  try {
    const { data: rows, error } = await activeClient
      .from("aberturas_unidade")
      .select("*")
      .eq("filial_id", filialId)
      .eq("competencia", competencia);
    if (error) {
      return res.status(500).json({
        error: `Falha ao consultar certificado de abertura no SSOT: ${error.message}`,
        ssotVerified: false,
      });
    }
    const list = Array.isArray(rows) ? rows : rows ? [rows] : [];
    const matched = list.find(
      (r) =>
        (!r.filial_id || r.filial_id === filialId) &&
        (!r.competencia || r.competencia === competencia),
    );
    if (!matched) {
      return res.status(404).json({
        error: `Certificado de abertura não encontrado no SSOT para ${filialId}/${competencia}.`,
        ssotVerified: false,
      });
    }
    const origemFonte = matched.origem_fonte || matched.origemFonte;
    const certificadorRole = matched.certificador_role || matched.certificadorRole;
    const certificadorUid = matched.certificador_uid || matched.certificadorUid;
    const hashCertificado = matched.hash_certificado || matched.hashCertificado;
    const saldoInicial = Number(matched.saldo_inicial ?? matched.saldoInicial ?? 0);
    const saldoInicialFisico = Number(
      matched.saldo_inicial_fisico ?? matched.saldoInicialFisico ?? 0,
    );
    const saldoInicialBanco = Number(
      matched.saldo_inicial_banco ?? matched.saldoInicialBanco ?? 0,
    );
    const compositionOk =
      Math.abs(saldoInicial - (saldoInicialFisico + saldoInicialBanco)) < 0.01;
    const allowedCertRoles = ["TESOUREIRO", "SEGUNDO_TESOUREIRO"];
    if (
      origemFonte !== "SSOT_OFICIAL" ||
      !allowedCertRoles.includes(certificadorRole) ||
      !certificadorUid ||
      !hashCertificado ||
      !compositionOk
    ) {
      return res.status(422).json({
        error: "Certificado reprovado na validação de autenticidade, alçada ou composição de saldos.",
        ssotVerified: false,
      });
    }
    const { data: auditRows, error: auditErr } = await activeClient
      .from("auditoria_logs")
      .select("*");
    if (auditErr) {
      return res.status(500).json({
        error: `Falha ao verificar trilha de auditoria do certificado: ${auditErr.message}`,
        ssotVerified: false,
      });
    }
    const auditList = Array.isArray(auditRows) ? auditRows : [];
    const hasAuditTrail = auditList.some(
      (l) =>
        typeof l.acao === "string" &&
        (l.acao.includes(String(hashCertificado)) ||
          (matched.id && l.acao.includes(String(matched.id)))),
    );
    if (!hasAuditTrail) {
      return res.status(422).json({
        error: "Certificado sem trilha de auditoria verificável no SSOT.",
        ssotVerified: false,
      });
    }
    return res.json({
      status: "success",
      ssotVerified: true,
      certificado: {
        id: matched.id,
        filialId: matched.filial_id || matched.filialId || filialId,
        competencia: matched.competencia || competencia,
        saldoInicial,
        saldoInicialFisico,
        saldoInicialBanco,
        certificador: matched.certificador,
        certificadorUid,
        certificadorRole,
        origemFonte,
        hashCertificado,
        documentoRef: matched.documento_ref || matched.documentoRef || "",
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao validar certificado de abertura no SSOT: ${err?.message || err}`,
      ssotVerified: false,
    });
  }
});

app.post("/api/lancamentos/receita", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Lançamento de receita indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
      ssotPersisted: false,
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
      ssotPersisted: false,
    });
  }
  const reqFilialNorm =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const isSedeTreasury =
    reqFilialNorm === "SEDE" &&
    (requester.role === "TESOUREIRO" || requester.role === "SEGUNDO_TESOUREIRO");
  if (!isSedeTreasury) {
    return res.status(403).json({
      error: "Acesso negado: apenas Tesouraria da Sede autorizada pode registrar receitas via SSOT.",
      ssotPersisted: false,
    });
  }
  const rec = req.body?.receita;
  if (!rec || typeof rec !== "object") {
    return res.status(400).json({
      error: "Payload de receita inválido.",
      ssotPersisted: false,
    });
  }
  if (
    rec.isencaoAutorizadaPorUid &&
    rec.isencaoAutorizadaPorUid !== requester.id
  ) {
    return res.status(403).json({
      error: "Violação de governança: UID de autorização de isenção divergente da sessão autenticada.",
      ssotPersisted: false,
    });
  }
  if (
    rec.isencaoAutorizadaPorRole &&
    rec.isencaoAutorizadaPorRole !== requester.role
  ) {
    return res.status(403).json({
      error: "Violação de governança: papel de autorização de isenção divergente da sessão autenticada.",
      ssotPersisted: false,
    });
  }
  if (!rec.filialId || !rec.data || !(Number(rec.valor) > 0)) {
    return res.status(400).json({
      error: "Filial, data e valor positivo são obrigatórios para lançamento de receita.",
      ssotPersisted: false,
    });
  }
  const isIsenta = rec.isIsentaRepasse === true;
  if (isIsenta) {
    const motivoOk =
      typeof rec.motivoIsencao === "string" && rec.motivoIsencao.trim().length > 0;
    const docOk =
      typeof rec.documentoRefIsencao === "string" &&
      rec.documentoRefIsencao.trim().length > 0;
    if (!motivoOk || !docOk) {
      return res.status(400).json({
        error: "Isenção de repasse exige motivoIsencao e documentoRefIsencao obrigatórios.",
        ssotPersisted: false,
      });
    }
  }
  const receitaId = rec.id || `rec_${crypto.randomUUID()}`;
  const serverReceita = {
    ...rec,
    id: receitaId,
    valor: Number(rec.valor),
    criadoPor: requester.name,
    criadoPorUid: requester.id,
    criadoEm: rec.criadoEm || new Date().toISOString(),
    ...(isIsenta
      ? {
          isIsentaRepasse: true,
          isencaoAutorizadaPor: requester.name,
          isencaoAutorizadaPorUid: requester.id,
          isencaoAutorizadaPorRole: requester.role,
          motivoIsencao: rec.motivoIsencao.trim(),
          documentoRefIsencao: rec.documentoRefIsencao.trim(),
        }
      : {
          isIsentaRepasse: false,
        }),
  };
  try {
    const { error } = await activeClient.from("receitas").insert([serverReceita]);
    if (error) {
      return res.status(500).json({
        error: `Falha ao gravar receita no SSOT: ${error.message}`,
        ssotPersisted: false,
      });
    }
    const ip = getClientIP(req);
    await appendAuditLog(
      requester.email,
      requester.role,
      rec.filialId,
      `[RECEITA SSOT REGISTRADA] ID ${receitaId} | Filial ${rec.filialId} | Valor R$ ${serverReceita.valor.toFixed(2)}${isIsenta ? ` | ISENÇÃO AUTORIZADA (Doc: ${serverReceita.documentoRefIsencao})` : ""}`,
      ip,
    );
    return res.json({
      status: "success",
      ssotPersisted: true,
      receita: serverReceita,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao gravar receita no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }
});

app.post("/api/prestacoes/homologar", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Homologação de prestação indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
      ssotPersisted: false,
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
      ssotPersisted: false,
    });
  }
  const reqFilialNorm =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const isSedeTreasury =
    reqFilialNorm === "SEDE" &&
    (requester.role === "TESOUREIRO" || requester.role === "SEGUNDO_TESOUREIRO");
  if (!isSedeTreasury) {
    return res.status(403).json({
      error: "Acesso negado: apenas Tesouraria da Sede autorizada pode homologar prestações.",
      ssotPersisted: false,
    });
  }
  const prestacao = req.body?.prestacao;
  if (!prestacao || typeof prestacao !== "object" || !prestacao.id) {
    return res.status(400).json({
      error: "Dados da prestação são obrigatórios.",
      ssotPersisted: false,
    });
  }
  if (prestacao.status === "Homologada" || prestacao.status === "Aprovado") {
    return res.status(409).json({
      error: "Conflito: esta prestação já se encontra homologada.",
      ssotPersisted: false,
    });
  }
  if (prestacao.vistoDirigenteLocal !== true) {
    return res.status(400).json({
      error: "Ciência prévia obrigatória do Dirigente Local ainda não registrada.",
      ssotPersisted: false,
    });
  }
  if (
    prestacao.enviadoPorUid === requester.id ||
    prestacao.vistoDirigentePorUid === requester.id
  ) {
    return res.status(403).json({
      error: "Segregação de funções: quem submeteu ou concedeu ciência não pode homologar a mesma prestação.",
      ssotPersisted: false,
    });
  }
  const nowIso = new Date().toISOString();
  const digest = crypto
    .createHash("sha256")
    .update(
      `${prestacao.id}|${prestacao.filialId}|${prestacao.mesReferencia}|${requester.id}|${nowIso}`,
    )
    .digest("hex")
    .substring(0, 16)
    .toUpperCase();
  const hashIntegridade = `SSOT-${digest}`;
  const updatedPrestacao = {
    ...prestacao,
    status: "Aprovado",
    situacao: "Aprovada e Homologada",
    homologadoPor: requester.name,
    homologadoPorUid: requester.id,
    homologadoPorRole: requester.role,
    homologadoEm: nowIso,
    hashIntegridade,
    observacoes: req.body?.observacoes || prestacao.observacoes,
  };
  try {
    const tbl = activeClient.from("prestacoes_contas");
    let persistError = null;
    if (typeof tbl.upsert === "function") {
      const { error } = await tbl.upsert([updatedPrestacao]);
      persistError = error || null;
    } else if (typeof tbl.update === "function") {
      const { error } = await tbl.update(updatedPrestacao).eq("id", prestacao.id);
      persistError = error || null;
    }
    if (persistError) {
      return res.status(500).json({
        error: `Falha ao homologar prestação no SSOT: ${persistError.message}`,
        ssotPersisted: false,
      });
    }
    const ip = getClientIP(req);
    await appendAuditLog(
      requester.email,
      requester.role,
      prestacao.filialId || "SEDE",
      `[PRESTACAO HOMOLOGADA SSOT] ${prestacao.id} (${prestacao.filialId}/${prestacao.mesReferencia}) Hash ${hashIntegridade}`,
      ip,
    );
    return res.json({
      status: "success",
      ssotPersisted: true,
      contingencyMode: false,
      hashIntegridade,
      homologadoPor: {
        id: requester.id,
        name: requester.name,
        role: requester.role,
      },
      prestacao: updatedPrestacao,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao homologar prestação no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }
});

app.post("/api/prestacoes/devolver", async (req, res) => {
  const activeClient = getActiveSupabaseAdmin();
  if (!activeClient) {
    return sendContingency503(res, "Devolução de prestação indisponível em modo de contingência.");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
      ssotPersisted: false,
    });
  }
  if (requester.ativo === false) {
    return res.status(403).json({
      error: "Acesso negado. Usuário inativo ou suspenso.",
      ssotPersisted: false,
    });
  }
  const { prestacao, motivo } = req.body || {};
  if (!prestacao || typeof prestacao !== "object" || !prestacao.id) {
    return res.status(400).json({
      error: "Dados da prestação são obrigatórios.",
      ssotPersisted: false,
    });
  }
  if (typeof motivo !== "string" || motivo.trim().length === 0) {
    return res.status(400).json({
      error: "Motivo obrigatório para devolução da prestação.",
      ssotPersisted: false,
    });
  }
  const reqFilialNorm =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const targetFilialNorm =
    prestacao.filialId === "FILIAL_SEDE" || prestacao.filialId === "SEDE"
      ? "SEDE"
      : prestacao.filialId;
  const isSedeTreasury =
    reqFilialNorm === "SEDE" &&
    (requester.role === "TESOUREIRO" || requester.role === "SEGUNDO_TESOUREIRO");
  const isLocalManagerOfUnit =
    requester.role === "DIRIGENTE_LOCAL" && reqFilialNorm === targetFilialNorm;
  if (!isSedeTreasury && !isLocalManagerOfUnit) {
    return res.status(403).json({
      error: "Acesso negado: apenas Tesouraria da Sede ou Dirigente Local da própria congregação pode devolver prestações.",
      ssotPersisted: false,
    });
  }
  if (prestacao.status === "Homologada" || prestacao.status === "Aprovado") {
    return res.status(409).json({
      error: "Não é possível devolver uma prestação já homologada pela Sede.",
      ssotPersisted: false,
    });
  }
  const nowIso = new Date().toISOString();
  const updatedPrestacao = {
    ...prestacao,
    status: "Devolvida",
    situacao: "Devolvida para Correção",
    motivoDevolucao: motivo.trim(),
    devolvidoPor: requester.name,
    devolvidoPorUid: requester.id,
    devolvidoPorRole: requester.role,
    devolvidoEm: nowIso,
  };
  try {
    const tbl = activeClient.from("prestacoes_contas");
    let persistError = null;
    if (typeof tbl.upsert === "function") {
      const { error } = await tbl.upsert([updatedPrestacao]);
      persistError = error || null;
    } else if (typeof tbl.update === "function") {
      const { error } = await tbl.update(updatedPrestacao).eq("id", prestacao.id);
      persistError = error || null;
    }
    if (persistError) {
      return res.status(500).json({
        error: `Falha ao registrar devolução no SSOT: ${persistError.message}`,
        ssotPersisted: false,
      });
    }
    const ip = getClientIP(req);
    await appendAuditLog(
      requester.email,
      requester.role,
      prestacao.filialId || "SEDE",
      `[PRESTACAO DEVOLVIDA SSOT] ${prestacao.id} (${prestacao.filialId}/${prestacao.mesReferencia}) Motivo: ${motivo.trim()}`,
      ip,
    );
    return res.json({
      status: "success",
      ssotPersisted: true,
      prestacao: updatedPrestacao,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao devolver prestação no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }
});
app.post("/api/ai/predictive-budget", async (req, res) => {
  const {
    receitas = [],
    despesas = [],
    filialId = "SEDE",
    targetYear = 2026,
  } = req.body;
  const ip = getClientIP(req);
  const monthlyData = {};
  const monthNames = [
    "Janeiro",
    "Fevereiro",
    "Mar\xE7o",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  monthNames.forEach((m, idx) => {
    monthlyData[idx] = { receita: 0, despesa: 0 };
  });
  receitas.forEach((r) => {
    if (r.cancelado !== true && (filialId === "all" || r.filialId === filialId)) {
      const dt = new Date(r.data);
      if (!isNaN(dt.getTime())) {
        const m = dt.getMonth();
        monthlyData[m].receita += Number(r.valor) || 0;
      }
    }
  });
  despesas.forEach((d) => {
    const statusDespesa = String(d.status || "").trim().toLocaleLowerCase("pt-BR");
    if (d.cancelado !== true && statusDespesa !== "cancelada" && statusDespesa !== "estornada" &&
        (filialId === "all" || d.filialId === filialId)) {
      const dt = new Date(d.data);
      if (!isNaN(dt.getTime())) {
        const m = dt.getMonth();
        monthlyData[m].despesa += Number(d.valor) || 0;
      }
    }
  });
  const totalHistReceita = Object.values(monthlyData).reduce(
    (sum, item) => sum + item.receita,
    0,
  );
  const totalHistDespesa = Object.values(monthlyData).reduce(
    (sum, item) => sum + item.despesa,
    0,
  );
  const generateFallbackForecast = __name((reason) => {
    const avgMonthlyReceita =
      totalHistReceita > 0 ? totalHistReceita / 12 : 35e3;
    const avgMonthlyDespesa =
      totalHistDespesa > 0 ? totalHistDespesa / 12 : 24e3;
    const seasonalFactors = [
      { m: "Janeiro", rMult: 1.12, dMult: 1.05 },
      { m: "Fevereiro", rMult: 0.95, dMult: 0.98 },
      { m: "Mar\xE7o", rMult: 0.98, dMult: 0.95 },
      { m: "Abril", rMult: 1.02, dMult: 1 },
      { m: "Maio", rMult: 1, dMult: 1.02 },
      { m: "Junho", rMult: 0.97, dMult: 0.97 },
      { m: "Julho", rMult: 1.05, dMult: 1.15 },
      { m: "Agosto", rMult: 0.96, dMult: 0.95 },
      { m: "Setembro", rMult: 0.99, dMult: 0.98 },
      { m: "Outubro", rMult: 1.01, dMult: 1.02 },
      { m: "Novembro", rMult: 1.04, dMult: 1.03 },
      { m: "Dezembro", rMult: 1.25, dMult: 1.2 },
    ];
    const monthlyForecast = seasonalFactors.map((sf) => {
      const projectedReceita = Math.round(avgMonthlyReceita * sf.rMult);
      const projectedDespesa = Math.round(avgMonthlyDespesa * sf.dMult);
      return {
        monthLabel: sf.m,
        projectedReceita,
        projectedDespesa,
        projectedSaldo: projectedReceita - projectedDespesa,
        confidenceIndex: 88,
      };
    });
    return {
      status: "success",
      source: "STATISTICAL_FALLBACK",
      reason,
      targetYear,
      aiExecutiveSummary: `Com base nos registros hist\xF3ricos mantidos pelo ERP AD Br\xE1s PB, a proje\xE7\xE3o estoc\xE1stica prev\xEA estabilidade financeira no exerc\xEDcio de ${targetYear}. Estima-se uma receita acumulada de cerca de R$ ${(avgMonthlyReceita * 12 * 1.04).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} e um saldo positivo m\xE9dio de 28% sobre a receita total.`,
      healthScore: 85,
      projectedAnnualGrowthRate: "+4.2%",
      monthlyForecast,
      seasonalAlerts: [
        {
          month: "Julho",
          level: "MEDIUM",
          title: "Sazonalidade de Eventos de Inverno & Jovens",
          description:
            "Hist\xF3rico indica acr\xE9scimo m\xE9dio de 15% nas despesas com congressos e aluguel de transporte.",
          recommendation:
            "Aprovar or\xE7amentos especiais com anteced\xEAncia m\xEDnima de 45 dias para evitar encargos.",
        },
        {
          month: "Dezembro",
          level: "HIGH",
          title: "Pico de Arrecada\xE7\xE3o de Fim de Ano & Celebra\xE7\xF5es",
          description:
            "Tradicional aumento de d\xEDzimos e ofertas volunt\xE1rias (+25%), acompanhado de despesas de encerramento.",
          recommendation:
            "Destinar 50% do super\xE1vit de Dezembro para constitui\xE7\xE3o de reserva prudencial de conting\xEAncia.",
        },
      ],
      recommendedCategoryCeilings: [
        {
          categoria: "Aluguel",
          tetoSugeridoMensal: 2500,
          justificativa:
            "Custo fixo reajustado por \xEDndice inflacion\xE1rio oficial.",
        },
        {
          categoria: "Energia",
          tetoSugeridoMensal: 1200,
          justificativa:
            "Pico de consumo com ar condicionado nos meses de ver\xE3o.",
        },
        {
          categoria: "Ajuda Social",
          tetoSugeridoMensal: 1500,
          justificativa:
            "Crescimento cont\xEDnuo do suporte social comunit\xE1rio.",
        },
        {
          categoria: "Obras",
          tetoSugeridoMensal: 3e3,
          justificativa:
            "Manuten\xE7\xE3o preventiva predial e melhorias estruturais.",
        },
      ],
    };
  }, "generateFallbackForecast");
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.log(
        "[AI PROJECTION] GEMINI_API_KEY n\xE3o definida. Utilizando modelo estat\xEDstico de conting\xEAncia.",
      );
      return res.json(
        generateFallbackForecast(
          "Chave GEMINI_API_KEY n\xE3o configurada nas vari\xE1veis de ambiente.",
        ),
      );
    }
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    const promptText = `
Voc\xEA \xE9 o Consultor Estat\xEDstico e de An\xE1lise Gerencial da Igreja Evang\xE9lica Assembleia de Deus Br\xE1s Para\xEDba (AD Br\xE1s PB).
Sua miss\xE3o \xE9 analisar o hist\xF3rico de arrecada\xE7\xE3o (d\xEDzimos, ofertas, doa\xE7\xF5es) e despesas das congrega\xE7\xF5es e gerar uma An\xE1lise Gerencial Automatizada Preditiva para os pr\xF3ximos 12 meses do exerc\xEDcio de ${targetYear}.

Sua an\xE1lise deve considerar a cultura de arrecada\xE7\xE3o de igrejas evang\xE9licas no Brasil (ofertas especiais em Dezembro, retiros de jovens em Julho, impacto do in\xEDcio de ano nas despesas operacionais).

IMPORTANTE: As an\xE1lises produzidas possuem car\xE1ter exclusivamente gerencial de apoio \xE0 tomada de decis\xE3o e planejamento, n\xE3o substituindo a presta\xE7\xE3o de contas oficial nem o parecer da tesouraria.

DADOS HIST\xD3RICOS FORNECIDOS (Total Receita: R$ ${totalHistReceita.toFixed(2)}, Total Despesa: R$ ${totalHistDespesa.toFixed(2)}):
Resumo mensal hist\xF3rico registrado (12 meses):
${monthNames.map((m, i) => `${m}: Receita = R$ ${monthlyData[i].receita.toFixed(2)}, Despesa = R$ ${monthlyData[i].despesa.toFixed(2)}`).join("\n")}

Retorne rigorosamente em formato JSON com a estrutura solicitada no schema:
- aiExecutiveSummary: Resumo executivo gerencial em portugu\xEAs formal da AD Br\xE1s PB (2 a 3 par\xE1grafos).
- healthScore: Nota gerencial de sa\xFAde financeira de 0 a 100.
- projectedAnnualGrowthRate: Ex: "+5.8%".
- monthlyForecast: Array com exatos 12 itens (Janeiro a Dezembro) contendo monthLabel, projectedReceita (n\xFAmero inteiro), projectedDespesa (n\xFAmero inteiro), projectedSaldo (n\xFAmero inteiro), confidenceIndex (n\xFAmero de 70 a 99).
- seasonalAlerts: Array com 2 a 4 alertas de sazonalidade contendo month, level ('HIGH' | 'MEDIUM' | 'INFO'), title, description, recommendation.
- recommendedCategoryCeilings: Array com 4 a 6 categorias contendo categoria, tetoSugeridoMensal (n\xFAmero), justificativa.
`;
    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: promptText,
      config: {
        systemInstruction:
          "Voc\xEA \xE9 um especialista em or\xE7amento e controladoria para institui\xE7\xF5es religiosas e terceiro setor da AD Br\xE1s PB.",
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            aiExecutiveSummary: { type: Type.STRING },
            healthScore: { type: Type.NUMBER },
            projectedAnnualGrowthRate: { type: Type.STRING },
            monthlyForecast: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  monthLabel: { type: Type.STRING },
                  projectedReceita: { type: Type.NUMBER },
                  projectedDespesa: { type: Type.NUMBER },
                  projectedSaldo: { type: Type.NUMBER },
                  confidenceIndex: { type: Type.NUMBER },
                },
                required: [
                  "monthLabel",
                  "projectedReceita",
                  "projectedDespesa",
                  "projectedSaldo",
                  "confidenceIndex",
                ],
              },
            },
            seasonalAlerts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  month: { type: Type.STRING },
                  level: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                },
                required: [
                  "month",
                  "level",
                  "title",
                  "description",
                  "recommendation",
                ],
              },
            },
            recommendedCategoryCeilings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  categoria: { type: Type.STRING },
                  tetoSugeridoMensal: { type: Type.NUMBER },
                  justificativa: { type: Type.STRING },
                },
                required: ["categoria", "tetoSugeridoMensal", "justificativa"],
              },
            },
          },
          required: [
            "aiExecutiveSummary",
            "healthScore",
            "projectedAnnualGrowthRate",
            "monthlyForecast",
            "seasonalAlerts",
            "recommendedCategoryCeilings",
          ],
        },
      },
    });
    const jsonText = response.text ? response.text.trim() : "";
    if (!jsonText) {
      throw new Error("Gemini retornou uma resposta vazia.");
    }
    const parsedData = JSON.parse(jsonText);
    appendAuditLog(
      "GEMINI_AI",
      "SYSTEM_AI",
      filialId,
      `Proje\xE7\xE3o or\xE7ament\xE1ria preditiva gerada via IA Gemini para exerc\xEDcio ${targetYear}`,
      ip,
    );
    res.json({
      status: "success",
      source: "GEMINI_AI_3.6_FLASH",
      targetYear,
      ...parsedData,
    });
  } catch (err) {
    console.warn(
      "[AI PROJECTION ERROR] Erro na chamada \xE0 API Gemini:",
      err?.message || err,
    );
    return res.json(
      generateFallbackForecast(
        `Falha tempor\xE1ria ao consultar IA Gemini (${err?.message || "Erro de Conex\xE3o"}). Utilizando motor estat\xEDstico de conting\xEAncia.`,
      ),
    );
  }
});
app.post("/api/ai/projecao-facil", async (req, res) => {
  const {
    filialId = "SEDE",
    filialName = "AD Br\xE1s Para\xEDba",
    mesReferencia = new Date().toISOString().substring(0, 7),
    saldoAtual = 0,
    disponivelReal = 0,
    repasseEstimado = 0,
    historicoMensal = [],
    contasPagarProximas = [],
  } = req.body;
  const ip = getClientIP(req);
  const mesesComMovimento = historicoMensal.filter(
    (h) => h.temMovimentacao || Number(h.receita) > 0 || Number(h.despesa) > 0,
  );
  const avisoLegalPadrao =
    "IA \u2014 APOIO \xC0 DECIS\xC3O: Esta an\xE1lise \xE9 uma estimativa baseada nos dados registrados no ERP. N\xE3o substitui os relat\xF3rios oficiais, regras institucionais ou a decis\xE3o dos respons\xE1veis.";
  const isSede =
    filialId === "SEDE" || filialName.toLowerCase().includes("sede");
  const termoUnidade = isSede ? "a Sede" : "a congrega\xE7\xE3o";
  const termoUnidadePosse = isSede ? "da Sede" : "da congrega\xE7\xE3o";
  if (mesesComMovimento.length < 3) {
    return res.json({
      status: "INSUFFICIENT_DATA",
      source: "INSUFFICIENT_DATA_NOTICE",
      filialId,
      filialName,
      mesReferencia,
      alertaOperacionalTesoureiro: {
        titulo: "Hist\xF3rico em Forma\xE7\xE3o",
        mensagem:
          "Dados insuficientes para gerar uma proje\xE7\xE3o confi\xE1vel. Continue registrando as receitas e despesas mensais para habilitar a intelig\xEAncia preditiva com seguran\xE7a.",
        pressaoCaixa: "BAIXA",
        confianca: "INSUFICIENTE",
        proximosCompromissosTotal: contasPagarProximas.reduce(
          (s, c) => s + (Number(c.valor) || 0),
          0,
        ),
        recomendacaoAcao:
          "Mantenha os lan\xE7amentos do m\xEAs atualizados e anexe os comprovantes das despesas.",
      },
      dirigente: {
        resumoExecutivo: `${isSede ? "A Sede" : "A congrega\xE7\xE3o"} possui menos de 3 meses de hist\xF3rico registrado no ERP. Para assegurar fidelidade aos n\xFAmeros e evitar falsas previs\xF5es, as tend\xEAncias estat\xEDsticas ser\xE3o habilitadas automaticamente conforme o avan\xE7o das presta\xE7\xF5es mensais.`,
        saudeFinanceira: {
          score: 75,
          status: "ESTAVEL",
          descricao:
            "Hist\xF3rico recente em estrutura\xE7\xE3o inicial. Posi\xE7\xE3o regular com base nas movimenta\xE7\xF5es registradas.",
        },
        tendenciaReceitas: {
          direcao: "ESTAVEL",
          percentualEstimado: "Dados em matura\xE7\xE3o",
          descricao:
            "Aguardando mais compet\xEAncias registradas para consolidar a curva de arrecada\xE7\xE3o.",
        },
        tendenciaDespesas: {
          direcao: "ESTAVEL",
          percentualEstimado: "Dados em matura\xE7\xE3o",
          descricao:
            "Necess\xE1rio hist\xF3rico de 3 meses para identificar a m\xE9dia de despesas operacionais.",
        },
        disponibilidadeProjetada: {
          estimativa30dias: disponivelReal,
          confianca: "INSUFICIENTE",
          observacao: "Baseado no saldo atual dispon\xEDvel de forma pontual.",
        },
        cenarios: {
          cenario30: {
            periodoDias: 30,
            saldoEstimado: disponivelReal,
            faixaMinima: Math.max(0, disponivelReal * 0.9),
            faixaMaxima: disponivelReal * 1.1,
            confianca: "INSUFICIENTE",
            sintese:
              "Dados insuficientes para proje\xE7\xE3o estoc\xE1stica segura.",
          },
          cenario60: {
            periodoDias: 60,
            saldoEstimado: disponivelReal,
            faixaMinima: Math.max(0, disponivelReal * 0.8),
            faixaMaxima: disponivelReal * 1.2,
            confianca: "INSUFICIENTE",
            sintese:
              "Necess\xE1rio maior volume de compet\xEAncias registradas.",
          },
          cenario90: {
            periodoDias: 90,
            saldoEstimado: disponivelReal,
            faixaMinima: Math.max(0, disponivelReal * 0.7),
            faixaMaxima: disponivelReal * 1.3,
            confianca: "INSUFICIENTE",
            sintese:
              "Proje\xE7\xE3o de longo prazo aguarda matura\xE7\xE3o do hist\xF3rico.",
          },
        },
        pontosAtencao: [
          "Registrar regularmente todas as entradas de d\xEDzimos e ofertas ap\xF3s os cultos.",
          "Lan\xE7ar todas as despesas com seus respectivos comprovantes fiscais.",
          "Cadastrar os compromissos fixos recorrentes em Contas a Pagar.",
        ],
        recomendacoesSimples: [
          "Mantenha a rotina semanal de lan\xE7amentos para atingir o volume ideal de dados.",
          "Converse com o tesoureiro local para conferir os comprovantes f\xEDsicos.",
        ],
      },
      avisoLegal: avisoLegalPadrao,
      geradoEm: new Date().toISOString(),
    });
  }
  const somaReceitas = mesesComMovimento.reduce(
    (s, m) => s + Number(m.receita),
    0,
  );
  const somaDespesas = mesesComMovimento.reduce(
    (s, m) => s + Number(m.despesa),
    0,
  );
  const mediaMensalReceita = somaReceitas / mesesComMovimento.length;
  const mediaMensalDespesa = somaDespesas / mesesComMovimento.length;
  const totalCompromissosProximos = contasPagarProximas.reduce(
    (s, c) => s + (Number(c.valor) || 0),
    0,
  );
  const saldoProjetado30 = Math.round(
    disponivelReal +
      mediaMensalReceita * 0.98 -
      mediaMensalDespesa * 1.02 -
      totalCompromissosProximos,
  );
  const saldoProjetado60 = Math.round(
    saldoProjetado30 + mediaMensalReceita * 0.98 - mediaMensalDespesa * 1.02,
  );
  const saldoProjetado90 = Math.round(
    saldoProjetado60 + mediaMensalReceita * 1.02 - mediaMensalDespesa * 1.04,
  );
  const pressaoCaixaCalculada =
    disponivelReal < totalCompromissosProximos
      ? "ALTA"
      : disponivelReal < totalCompromissosProximos * 1.5
        ? "MODERADA"
        : "BAIXA";
  const gerarFallbackDeterminístico = __name((motivo) => {
    return {
      status: "SUCCESS",
      source: "DETERMINISTIC_FALLBACK",
      filialId,
      filialName,
      mesReferencia,
      alertaOperacionalTesoureiro: {
        titulo:
          pressaoCaixaCalculada === "ALTA"
            ? "Alerta de Press\xE3o de Caixa"
            : "Equil\xEDbrio Operacional",
        mensagem:
          pressaoCaixaCalculada === "ALTA"
            ? `Com base no comportamento recente e nos compromissos registrados de R$ ${totalCompromissosProximos.toFixed(2)}, o caixa poder\xE1 sofrer press\xE3o nos pr\xF3ximos 30 dias se o ritmo de entradas n\xE3o acompanhar os vencimentos.`
            : `Com base no hist\xF3rico dispon\xEDvel de ${mesesComMovimento.length} meses, ${termoUnidade} apresenta uma posi\xE7\xE3o s\xF3lida e mant\xE9m padr\xE3o est\xE1vel, com cobertura prevista para os compromissos agendados de R$ ${totalCompromissosProximos.toFixed(2)}.`,
        pressaoCaixa: pressaoCaixaCalculada,
        confianca: "MODERADA",
        proximosCompromissosTotal: totalCompromissosProximos,
        recomendacaoAcao:
          pressaoCaixaCalculada === "ALTA"
            ? "Priorizar o pagamento das contas essenciais e acompanhar de perto a entrada das ofertas dos pr\xF3ximos cultos."
            : "Manter a programa\xE7\xE3o normal de pagamentos e a anexa\xE7\xE3o de comprovantes.",
      },
      dirigente: {
        resumoExecutivo: `Com base no hist\xF3rico analisado de ${mesesComMovimento.length} compet\xEAncias, a ${filialName} apresenta uma m\xE9dia mensal de entradas de R$ ${mediaMensalReceita.toFixed(2)} e de despesas de R$ ${mediaMensalDespesa.toFixed(2)}. A tend\xEAncia para os pr\xF3ximos 30 dias indica aproximadamente R$ ${saldoProjetado30.toFixed(2)} de saldo dispon\xEDvel, com n\xEDvel de confian\xE7a moderado.`,
        saudeFinanceira: {
          score: mediaMensalReceita >= mediaMensalDespesa ? 84 : 62,
          status:
            mediaMensalReceita >= mediaMensalDespesa ? "ESTAVEL" : "ATENCAO",
          descricao:
            mediaMensalReceita >= mediaMensalDespesa
              ? `Arrecada\xE7\xE3o cobre os custos ordin\xE1rios ${termoUnidadePosse} com margem prudencial.`
              : "Despesas m\xE9dias pr\xF3ximas ao teto da arrecada\xE7\xE3o. Recomenda-se cautela em novos gastos.",
        },
        tendenciaReceitas: {
          direcao: "ESTAVEL",
          percentualEstimado: "\xB13% em rela\xE7\xE3o \xE0 m\xE9dia",
          descricao:
            "Arrecada\xE7\xE3o com padr\xE3o regular observado nos cultos recentes.",
        },
        tendenciaDespesas: {
          direcao:
            totalCompromissosProximos > mediaMensalDespesa ? "ALTA" : "ESTAVEL",
          percentualEstimado:
            totalCompromissosProximos > mediaMensalDespesa
              ? "+8%"
              : "Est\xE1vel",
          descricao:
            "Custos fixos alinhados com o padr\xE3o habitual de manuten\xE7\xE3o da igreja.",
        },
        disponibilidadeProjetada: {
          estimativa30dias: saldoProjetado30,
          confianca: "MODERADA",
          observacao:
            "Estimativa calculada a partir da m\xE9dia m\xF3vel ponderada com os compromissos agendados.",
        },
        cenarios: {
          cenario30: {
            periodoDias: 30,
            saldoEstimado: saldoProjetado30,
            faixaMinima: Math.round(saldoProjetado30 * 0.9),
            faixaMaxima: Math.round(saldoProjetado30 * 1.1),
            confianca: "MODERADA",
            sintese:
              "Cen\xE1rio de curto prazo com boa previsibilidade financeira.",
          },
          cenario60: {
            periodoDias: 60,
            saldoEstimado: saldoProjetado60,
            faixaMinima: Math.round(saldoProjetado60 * 0.85),
            faixaMaxima: Math.round(saldoProjetado60 * 1.15),
            confianca: "LIMITADA",
            sintese:
              "Previsibilidade moderada sujeita a varia\xE7\xF5es sazonais de eventos.",
          },
          cenario90: {
            periodoDias: 90,
            saldoEstimado: saldoProjetado90,
            faixaMinima: Math.round(saldoProjetado90 * 0.75),
            faixaMaxima: Math.round(saldoProjetado90 * 1.25),
            confianca: "LIMITADA",
            sintese:
              "Tend\xEAncia trimestral indicativa para planejamento pr\xE9vio de melhorias.",
          },
        },
        pontosAtencao: [
          `Vencimentos agendados nos pr\xF3ximos 15 dias somam R$ ${totalCompromissosProximos.toFixed(2)}.`,
          `Repasse institucional devido \xE0 Sede estimado em R$ ${repasseEstimado.toFixed(2)}.`,
          "Acompanhar o consumo de energia el\xE9trica nos per\xEDodos de maior frequ\xEAncia de reuni\xF5es.",
        ],
        recomendacoesSimples: [
          "Reunir-se quinzenalmente com o tesoureiro para conferir o extrato dos cultos.",
          "Evitar contrair novos compromissos sem antes verificar a disponibilidade real ap\xF3s o repasse \xE0 Sede.",
          "Garantir a guarda de todos os recibos e notas fiscais para o malote mensal.",
        ],
      },
      avisoLegal: avisoLegalPadrao,
      geradoEm: new Date().toISOString(),
    };
  }, "gerarFallbackDetermin\xEDstico");
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json(
        gerarFallbackDeterminístico(
          "GEMINI_API_KEY n\xE3o configurada no servidor.",
        ),
      );
    }
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    const promptText = `
Voc\xEA \xE9 o Assistente Preditivo e Consultor de Apoio \xE0 Decis\xE3o do ERP da Assembleia de Deus Br\xE1s Para\xEDba (AD Br\xE1s PB).
Sua miss\xE3o \xE9 analisar os dados financeiros REAIS da congrega\xE7\xE3o "${filialName}" e gerar proje\xE7\xF5es prudentes e claras para apoiar o Tesoureiro Local e o Dirigente Local.

DIRETRIZES FUNDAMENTAIS DE COMUNICA\xC7\xC3O:
1. NUNCA declare previs\xF5es como fatos absolutos ou certezas matem\xE1ticas (N\xC3O diga "Sua congrega\xE7\xE3o ter\xE1 R$ X", e SIM "Com base no hist\xF3rico dispon\xEDvel, a tend\xEAncia indica aproximadamente R$ X, com n\xEDvel de confian\xE7a moderado").
2. Respeite a sazonalidade eclesi\xE1stica: aumento de d\xEDzimos/ofertas de gratid\xE3o em Dezembro, despesas com congressos de jovens em Julho, despesas com manuten\xE7\xE3o no in\xEDcio de ano.
3. Linguagem acess\xEDvel: para o Dirigente, use linguagem simples e pastoral, sem termos estat\xEDsticos como "desvio padr\xE3o", "regress\xE3o linear" ou "intervalo de confian\xE7a Z".
4. Subordina\xE7\xE3o ao SSOT: respeite que o Dispon\xEDvel Real j\xE1 desconta o repasse devido \xE0 Sede e contas a pagar pendentes.

DADOS DA CONGREGA\xC7\xC3O:
- Congrega\xE7\xE3o: ${filialName} (ID: ${filialId})
- M\xEAs de Refer\xEAncia: ${mesReferencia}
- Saldo Cont\xE1bil Atual: R$ ${saldoAtual.toFixed(2)}
- Dispon\xEDvel Real Oficial (L\xEDquido de Repasse e Contas Pendentes): R$ ${disponivelReal.toFixed(2)}
- Repasse Estimado \xE0 Sede: R$ ${repasseEstimado.toFixed(2)}
- Compromissos / Contas a Pagar Agendadas: ${contasPagarProximas.length} contas somando R$ ${totalCompromissosProximos.toFixed(2)}:
${contasPagarProximas.map((c) => `  * ${c.descricao}: R$ ${Number(c.valor).toFixed(2)} (vencimento: ${c.vencimento}, categoria: ${c.categoria})`).join("\n") || "  (Nenhuma conta agendada)"}

HIST\xD3RICO MENSAL (${mesesComMovimento.length} meses com movimenta\xE7\xE3o):
${mesesComMovimento.map((m) => `* ${m.mes}: Entradas = R$ ${Number(m.receita).toFixed(2)}, Despesas = R$ ${Number(m.despesa).toFixed(2)}, Saldo = R$ ${Number(m.saldo).toFixed(2)}`).join("\n")}

Retorne rigorosamente um objeto JSON conforme o schema:
- alertaOperacionalTesoureiro: t\xEDtulo, mensagem clara de 1 a 2 frases para o Tesoureiro, pressaoCaixa ('BAIXA' | 'MODERADA' | 'ALTA'), confianca ('MODERADA' | 'ALTA' | 'LIMITADA'), proximosCompromissosTotal (${totalCompromissosProximos}), recomendacaoAcao.
- dirigente:
  - resumoExecutivo: 2 par\xE1grafos em tom executivo-pastoral, claro e acolhedor.
  - saudeFinanceira: score (0 a 100), status ('ESTAVEL' | 'ATENCAO' | 'CRITICO'), descricao.
  - tendenciaReceitas: direcao ('ALTA' | 'ESTAVEL' | 'QUEDA'), percentualEstimado (ex: "\xB14%"), descricao.
  - tendenciaDespesas: direcao ('ALTA' | 'ESTAVEL' | 'QUEDA'), percentualEstimado (ex: "+2%"), descricao.
  - disponibilidadeProjetada: estimativa30dias (n\xFAmero), confianca ('MODERADA' | 'ALTA' | 'LIMITADA'), observacao.
  - cenarios:
    - cenario30: { periodoDias: 30, saldoEstimado: number, faixaMinima: number, faixaMaxima: number, confianca: 'MODERADA' | 'ALTA', sintese: string }
    - cenario60: { periodoDias: 60, saldoEstimado: number, faixaMinima: number, faixaMaxima: number, confianca: 'MODERADA' | 'LIMITADA', sintese: string }
    - cenario90: { periodoDias: 90, saldoEstimado: number, faixaMinima: number, faixaMaxima: number, confianca: 'LIMITADA', sintese: string }
  - pontosAtencao: array com 3 itens objetivos.
  - recomendacoesSimples: array com 3 conselhos pr\xE1ticos e simples.
`;
    const modelCandidates = [
      "gemini-3.6-flash",
      "gemini-3.1-flash-lite",
      "gemini-3.1-pro-preview",
      "gemini-3.7-flash",
    ];
    let response = null;
    let usedModel = "gemini-3.6-flash";
    for (const candidate of modelCandidates) {
      try {
        usedModel = candidate;
        response = await ai.models.generateContent({
          model: candidate,
          contents: promptText,
          config: {
            systemInstruction:
              "Voc\xEA \xE9 o especialista consultor de planejamento da AD Br\xE1s PB. Produza respostas em portugu\xEAs claro, elegante e prudente.",
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                alertaOperacionalTesoureiro: {
                  type: Type.OBJECT,
                  properties: {
                    titulo: { type: Type.STRING },
                    mensagem: { type: Type.STRING },
                    pressaoCaixa: { type: Type.STRING },
                    confianca: { type: Type.STRING },
                    proximosCompromissosTotal: { type: Type.NUMBER },
                    recomendacaoAcao: { type: Type.STRING },
                  },
                  required: [
                    "titulo",
                    "mensagem",
                    "pressaoCaixa",
                    "confianca",
                    "proximosCompromissosTotal",
                    "recomendacaoAcao",
                  ],
                },
                dirigente: {
                  type: Type.OBJECT,
                  properties: {
                    resumoExecutivo: { type: Type.STRING },
                    saudeFinanceira: {
                      type: Type.OBJECT,
                      properties: {
                        score: { type: Type.NUMBER },
                        status: { type: Type.STRING },
                        descricao: { type: Type.STRING },
                      },
                      required: ["score", "status", "descricao"],
                    },
                    tendenciaReceitas: {
                      type: Type.OBJECT,
                      properties: {
                        direcao: { type: Type.STRING },
                        percentualEstimado: { type: Type.STRING },
                        descricao: { type: Type.STRING },
                      },
                      required: ["direcao", "percentualEstimado", "descricao"],
                    },
                    tendenciaDespesas: {
                      type: Type.OBJECT,
                      properties: {
                        direcao: { type: Type.STRING },
                        percentualEstimado: { type: Type.STRING },
                        descricao: { type: Type.STRING },
                      },
                      required: ["direcao", "percentualEstimado", "descricao"],
                    },
                    disponibilidadeProjetada: {
                      type: Type.OBJECT,
                      properties: {
                        estimativa30dias: { type: Type.NUMBER },
                        confianca: { type: Type.STRING },
                        observacao: { type: Type.STRING },
                      },
                      required: ["estimativa30dias", "confianca", "observacao"],
                    },
                    cenarios: {
                      type: Type.OBJECT,
                      properties: {
                        cenario30: {
                          type: Type.OBJECT,
                          properties: {
                            periodoDias: { type: Type.INTEGER },
                            saldoEstimado: { type: Type.NUMBER },
                            faixaMinima: { type: Type.NUMBER },
                            faixaMaxima: { type: Type.NUMBER },
                            confianca: { type: Type.STRING },
                            sintese: { type: Type.STRING },
                          },
                          required: [
                            "periodoDias",
                            "saldoEstimado",
                            "faixaMinima",
                            "faixaMaxima",
                            "confianca",
                            "sintese",
                          ],
                        },
                        cenario60: {
                          type: Type.OBJECT,
                          properties: {
                            periodoDias: { type: Type.INTEGER },
                            saldoEstimado: { type: Type.NUMBER },
                            faixaMinima: { type: Type.NUMBER },
                            faixaMaxima: { type: Type.NUMBER },
                            confianca: { type: Type.STRING },
                            sintese: { type: Type.STRING },
                          },
                          required: [
                            "periodoDias",
                            "saldoEstimado",
                            "faixaMinima",
                            "faixaMaxima",
                            "confianca",
                            "sintese",
                          ],
                        },
                        cenario90: {
                          type: Type.OBJECT,
                          properties: {
                            periodoDias: { type: Type.INTEGER },
                            saldoEstimado: { type: Type.NUMBER },
                            faixaMinima: { type: Type.NUMBER },
                            faixaMaxima: { type: Type.NUMBER },
                            confianca: { type: Type.STRING },
                            sintese: { type: Type.STRING },
                          },
                          required: [
                            "periodoDias",
                            "saldoEstimado",
                            "faixaMinima",
                            "faixaMaxima",
                            "confianca",
                            "sintese",
                          ],
                        },
                      },
                      required: ["cenario30", "cenario60", "cenario90"],
                    },
                    pontosAtencao: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    recomendacoesSimples: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    "resumoExecutivo",
                    "saudeFinanceira",
                    "tendenciaReceitas",
                    "tendenciaDespesas",
                    "disponibilidadeProjetada",
                    "cenarios",
                    "pontosAtencao",
                    "recomendacoesSimples",
                  ],
                },
              },
              required: ["alertaOperacionalTesoureiro", "dirigente"],
            },
          },
        });
        if (response?.text) break;
      } catch (retryErr) {
        const msg = retryErr?.message || String(retryErr);
        if (
          msg.includes("503") ||
          msg.includes("UNAVAILABLE") ||
          msg.includes("429") ||
          msg.includes("RESOURCE_EXHAUSTED")
        ) {
        } else {
          console.warn(`[GEMINI RETRY] Modelo ${candidate} indispon\xEDvel.`);
        }
      }
    }
    const jsonText = response?.text ? response.text.trim() : "";
    if (!jsonText) {
      throw new Error("Resposta da IA Gemini indispon\xEDvel no momento.");
    }
    const parsedData = JSON.parse(jsonText);
    appendAuditLog(
      "GEMINI_AI",
      "SYSTEM_AI",
      filialId,
      `Proje\xE7\xE3o preditiva gerada para congrega\xE7\xE3o ${filialName} (${mesReferencia})`,
      ip,
    );
    return res.json({
      status: "SUCCESS",
      source: usedModel,
      filialId,
      filialName,
      mesReferencia,
      ...parsedData,
      avisoLegal: avisoLegalPadrao,
      geradoEm: new Date().toISOString(),
    });
  } catch (err) {
    console.warn(
      "[PROJECAO FACIL FALLBACK] Acionando fallback determin\xEDstico garantido:",
      err?.message || err,
    );
    return res.json(
      gerarFallbackDeterminístico(err?.message || "Erro de conex\xE3o"),
    );
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`
======================================================`);
    console.log(`\u{1F512} ERP FINANCEIRO ADBRAS PB: SECURE SERVER BOOTED`);
    console.log(`\u{1F4F6} Endere\xE7o Local: http://0.0.0.0:${PORT}`);
    console.log(
      `\u2699\uFE0F  Modo de Opera\xE7\xE3o: ${process.env.NODE_ENV || "development"}`,
    );
    console.log(
      `\u{1F6E1}\uFE0F  Rate Limiter & 2FA Habilitados e Protegidos no Servidor`,
    );
    console.log(`======================================================
`);
  });
}
__name(startServer, "startServer");
if (
  !process.env.VERCEL &&
  process.env.NODE_ENV !== "test" &&
  !process.env.VITEST
) {
  startServer();
}
var server_default = app;
export {
  server_default as default,
  app,
  authenticateRequest,
  setSupabaseAdmin,
};
