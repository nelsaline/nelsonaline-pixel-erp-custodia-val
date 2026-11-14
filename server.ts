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
function getActiveAdminClient() {
  return supabaseAdmin || getSupabaseAdmin();
}
__name(getActiveAdminClient, "getActiveAdminClient");
function isContingencyMode() {
  return !getActiveAdminClient();
}
__name(isContingencyMode, "isContingencyMode");
function sendContingencyBlocked(res, operation) {
  return res.status(503).json({
    error: `Operação institucional bloqueada (fail-closed): servidor em modo de contingência sem persistência central SSOT (SUPABASE_SERVICE_ROLE_KEY ausente). Operação: ${operation}.`,
    contingencyMode: true,
    ssotPersisted: false,
    operation,
  });
}
__name(sendContingencyBlocked, "sendContingencyBlocked");
if (supabaseAdmin) {
  console.log(
    "🔌 SUPABASE ADMIN: Conectado com sucesso à API administrativa do Supabase Auth.",
  );
} else {
  console.warn(
    "⚠️ SUPABASE ADMIN: SUPABASE_SERVICE_ROLE_KEY não configurada ou inválida. Servidor em MODO DE CONTINGÊNCIA (operações institucionais de governança e financeiro operarão em modo fail-closed).",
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
const DATA_DIR = path.join(process.cwd(), "data");
if (process.env.VERCEL !== "1" && !fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const USERS_FILE = path.join(DATA_DIR, "users.json");
const INVITATIONS_FILE = path.join(DATA_DIR, "invitations.json");
const LOGS_FILE = path.join(DATA_DIR, "auditoria_logs.json");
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
  {
    id: "u_nelson",
    email: "nelson.aline@gmail.com",
    name: "Nelson - Admin Geral",
    role: "ADMIN",
    filialId: "SEDE",
    password: "AdBras@2026",
    ativo: true,
  },
  {
    id: "u_sede_tes",
    email: "adbrasparaibatesourariasede@gmail.com",
    name: "Tesouraria Sede AD Brás PB",
    role: "TESOUREIRO",
    filialId: "SEDE",
    password: "AdBras@2026",
    ativo: true,
  },
  {
    id: "u_sede_tes2",
    email: "tesouraria2.sede@adbras.org.br",
    name: "2º Tesoureiro Sede AD Brás PB",
    role: "SEGUNDO_TESOUREIRO",
    filialId: "SEDE",
    password: "AdBras@2026",
    ativo: true,
  },
  {
    id: "u_aline_f10",
    email: "alineroberta1975@gmail.com",
    name: "Aline Roberta - Tesoureira Nova República",
    role: "TESOUREIRO",
    filialId: "FILIAL_10",
    password: "AdBras@2026",
    ativo: true,
  },
  {
    id: "u_f10_tes2",
    email: "tesoureiro2.f10@adbras.org.br",
    name: "2º Tesoureiro Nova República",
    role: "SEGUNDO_TESOUREIRO",
    filialId: "FILIAL_10",
    password: "AdBras@2026",
    ativo: true,
  },
  {
    id: "u_olhos_f10",
    email: "olhosdelincese@gmail.com",
    name: "Dirigente Local - Nova República",
    role: "DIRIGENTE_LOCAL",
    filialId: "FILIAL_10",
    password: "AdBras@2026",
    ativo: true,
  },
];
const users = readJSON(USERS_FILE, []);
let usersModified = false;
const existingEmails = new Set(users.map((u) => u.email.toLowerCase()));
const isProdEnv =
  process.env.NODE_ENV === "production" ||
  process.env.VERCEL_ENV === "production" ||
  process.env.APP_ENV === "PROD";
if (!isProdEnv) {
  DEFAULT_USERS.forEach((defaultUser) => {
    if (!existingEmails.has(defaultUser.email.toLowerCase())) {
      users.push({ ...defaultUser });
      usersModified = true;
    }
  });
}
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
function appendAuditLog(userEmail, role, filialId, action, ip, userAgent) {
  try {
    const logs = readJSON(LOGS_FILE, []);
    const now = new Date();
    const dataStr = now.toISOString().split("T")[0];
    const horaStr = now.toTimeString().split(" ")[0];
    const newLog = {
      id: crypto.randomUUID(),
      data: dataStr,
      hora: horaStr,
      usuario: userEmail,
      role,
      ip,
      acao: `${action}${userAgent ? ` [Dispositivo: ${userAgent.substring(0, 100)}]` : ""}`,
      filial_id: filialId,
    };
    logs.push(newLog);
    const success = writeJSON(LOGS_FILE, logs);
    if (!success) {
      console.error(
        `\u274C [AUDITORIA FALHOU] Falha ao persistir evento de auditoria em arquivo para a\xE7\xE3o: ${action}`,
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(
      `\u274C [AUDITORIA EXCE\xC7\xC3O] Erro ao persistir evento de auditoria:`,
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
    if (!fs.existsSync(DATA_DIR)) {
      databaseStatus = "degraded";
    }
  } catch (e) {
    databaseStatus = "offline";
  }
  const end = performance.now();
  const latency = Math.round(end - start);
  const ssotActive = !isContingencyMode();
  res.json({
    status: ssotActive ? "online" : "contingency",
    database: databaseStatus,
    supabase: ssotActive ? "online" : "contingency_fail_closed",
    ssotConfigured: ssotActive,
    contingencyMode: !ssotActive,
    version: "1.1",
    build: "2026.07.16",
    latency: latency || 1,
    uptime: Math.round((Date.now() - serverStartTime) / 1e3),
    environment: process.env.NODE_ENV || "production",
    timestamp: new Date().toISOString(),
  });
});
app.post("/api/auth/login", loginRateLimiter, (req, res) => {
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
    const tempToken = crypto.randomBytes(32).toString("hex");
    const secureCode = String(crypto.randomInt(1e5, 1e6));
    active2faSessions[tempToken] = {
      email: cleanEmail,
      code: secureCode,
      expiresAt: Date.now() + 5 * 60 * 1e3,
      tempToken,
    };
    appendAuditLog(
      cleanEmail,
      matchedUser.role,
      matchedUser.filialId,
      `Desafio de autentica\xE7\xE3o em dois fatores (2FA) disparado`,
      ip,
      userAgent,
    );
    console.log(`
\u{1F512} [ADBRAS-SECURITY-2FA]: C\xF3digo de Verifica\xE7\xE3o gerado para ${cleanEmail}: ${secureCode}
`);
    return res.json({
      status: "2fa_required",
      tempToken,
      simulatedCode: secureCode,
      contingencyMode: isContingencyMode(),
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
    contingencyMode: isContingencyMode(),
    authSource: isContingencyMode() ? "local_contingency" : "local_directory",
    institutionalSsotSession: false,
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
      `Falha no 2FA: C\xF3digo informado inv\xE1lido (${code})`,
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
    contingencyMode: isContingencyMode(),
    authSource: isContingencyMode() ? "local_contingency" : "local_directory",
    institutionalSsotSession: false,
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
const PREVIEW_SANDBOX_ALLOWLIST = new Set([
  "nelson.aline@gmail.com",
  "marcos.presidente@igreja.org",
  "tesoureiro.sede@adbras.org.br",
  "adbrasparaibatesourariasede@gmail.com",
  "tesouraria2.sede@adbras.org.br",
  "alineroberta1975@gmail.com",
  "tesoureiro2.f10@adbras.org.br",
  "olhosdelincese@gmail.com",
]);
app.post("/api/auth/preview-sandbox-login", (req, res) => {
  const isProdRuntime =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.APP_ENV === "PROD";
  if (isProdRuntime) {
    return res.status(403).json({
      error: "Acesso negado: seleção rápida de perfil de teste é proibida em ambiente de produção.",
    });
  }
  const cleanEmail = String(req.body?.email || "").trim().toLowerCase();
  if (!cleanEmail || !PREVIEW_SANDBOX_ALLOWLIST.has(cleanEmail)) {
    return res.status(403).json({
      error: "Identidade não autorizada para autenticação sandbox de preview.",
    });
  }
  const ip = getClientIP(req);
  const userAgent = req.headers["user-agent"] || "";
  const users2 = readJSON(USERS_FILE, []);
  const matchedUser =
    users2.find((u) => u.email?.toLowerCase() === cleanEmail) ||
    DEFAULT_USERS.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!matchedUser) {
    return res.status(404).json({ error: "Perfil de teste não localizado." });
  }
  if (matchedUser.ativo === false) {
    return res.status(403).json({
      error: "Esta conta de teste está INATIVA.",
    });
  }
  appendAuditLog(
    matchedUser.email,
    matchedUser.role,
    matchedUser.filialId,
    `[PREVIEW SANDBOX LOGIN] Sessão de demonstração local iniciada para ${matchedUser.email} (${matchedUser.role}).`,
    ip,
    userAgent,
  );
  return res.json({
    status: "success",
    contingencyMode: isContingencyMode(),
    authSource: "preview_sandbox",
    institutionalSsotSession: false,
    user: {
      id: matchedUser.id,
      name: matchedUser.name,
      email: matchedUser.email,
      role: matchedUser.role,
      filialId: matchedUser.filialId,
      ativo: matchedUser.ativo !== false,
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
    const cleanEmail = user.email.toLowerCase().trim();
    let canonicalProfile = null;
    try {
      if (adminClient && typeof adminClient.from === "function") {
        const fromUsuarios = adminClient.from("usuarios");
        if (fromUsuarios && typeof fromUsuarios.select === "function") {
          const selectBuilder = fromUsuarios.select(
            "id, uid, nome, email, perfil, igreja_id, ativo",
          );
          let query = null;
          if (typeof selectBuilder.or === "function") {
            query = selectBuilder.or(
              `uid.eq.${user.id},id.eq.${user.id},email.ilike.${cleanEmail}`,
            );
          } else if (typeof selectBuilder.eq === "function") {
            query = selectBuilder.eq("email", cleanEmail);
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
            const dbUid = dbUser.uid || dbUser.id;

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
            const ALLOWED_SYSTEM_ROLES = [
              "ADMIN",
              "PASTOR",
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
              id: dbUser.uid || dbUser.id || user.id,
              email: dbUser.email || cleanEmail,
              name: dbUser.nome || cleanEmail,
              role: dbUser.perfil,
              filialId: filialNorm,
              ativo:
                dbUser.ativo !== void 0 && dbUser.ativo !== null
                  ? dbUser.ativo !== false
                  : true,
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
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Token de autorização ausente ou mal formatado." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "invitations/list");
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
          "N\xE3o autorizado. Acesso restrito a administradores ou pastores.",
      });
  }
  const { data, error } = await adminClient
    .from("convites_institucionais")
    .select("*")
    .order("criado_em", { ascending: false });
  if (error) {
    return res
      .status(500)
      .json({ error: `Falha ao consultar convites: ${error.message}` });
  }
  res.json({ status: "success", ssotPersisted: true, contingencyMode: false, invitations: data || [] });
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
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Token de autorização ausente ou sessão inválida.",
    });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "invitations/create");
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
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou mal formatado." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "invitations/cancel");
  }
  const requester = await authenticateRequest(req);
  const ip = getClientIP(req);
  if (
    !requester ||
    (requester.role !== "ADMIN" && requester.role !== "PASTOR")
  ) {
    return res.status(403).json({ error: "N\xE3o autorizado." });
  }
  const { id, motivo } = req.body;
  if (!id) {
    return res
      .status(400)
      .json({ error: "ID do convite \xE9 obrigat\xF3rio." });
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
  if (
    inviteToCancel.status === "Aceito" ||
    inviteToCancel.status === "Cancelado"
  ) {
    return res
      .status(400)
      .json({
        error: `Convite n\xE3o pode ser cancelado pois j\xE1 se encontra no estado '${inviteToCancel.status}'.`,
      });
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
  if (!getActiveAdminClient()) {
    return sendContingencyBlocked(res, "invitations/verify");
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
  if (!getActiveAdminClient()) {
    return sendContingencyBlocked(res, "auth/register-invite");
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
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Token de autoriza\xE7\xE3o ausente ou mal formatado." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "users/list");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res
      .status(401)
      .json({ error: "Sess\xE3o inv\xE1lida, expirada ou n\xE3o autorizada." });
  }
  if (requester.ativo === false) {
    return res
      .status(403)
      .json({ error: "Acesso negado. Usu\xE1rio inativo ou suspenso." });
  }
  if (requester.role !== "ADMIN" && requester.role !== "PASTOR") {
    return res
      .status(403)
      .json({
        error:
          "Acesso n\xE3o autorizado. Apenas administradores ou pastores podem consultar a lista de usu\xE1rios.",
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
      .select("id, uid, nome, email, perfil, igreja_id, created_at, ativo")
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
    if (dbU.email) {
      const key = dbU.email.toLowerCase().trim();
      const filialNorm =
        dbU.igreja_id === "FILIAL_SEDE" || dbU.igreja_id === "SEDE"
          ? "SEDE"
          : dbU.igreja_id || "SEDE";
      userMap.set(key, {
        id: dbU.uid || dbU.id || key,
        name: dbU.nome || dbU.email,
        email: dbU.email,
        role: dbU.perfil,
        filialId: filialNorm,
        ativo:
          dbU.ativo !== void 0 && dbU.ativo !== null
            ? dbU.ativo !== false
            : true,
      });
    }
  }
  let safeUsers = Array.from(userMap.values());
  const reqFilialNorm =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  if (requester.role === "PASTOR" && reqFilialNorm !== "SEDE") {
    safeUsers = safeUsers.filter((u: any) => u.filialId === reqFilialNorm);
  }
  res.json({ status: "success", users: safeUsers });
});
app.post("/api/users/toggle-active", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Token de autoriza\xE7\xE3o ausente ou mal formatado." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "users/toggle-active");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res
      .status(401)
      .json({ error: "Sess\xE3o inv\xE1lida, expirada ou n\xE3o autorizada." });
  }
  if (requester.ativo === false) {
    return res
      .status(403)
      .json({ error: "Acesso negado. Usu\xE1rio inativo ou suspenso." });
  }
  if (requester.role !== "ADMIN" && requester.role !== "PASTOR") {
    return res
      .status(403)
      .json({
        error: "Acesso n\xE3o autorizado para altera\xE7\xE3o de credenciais.",
      });
  }
  const { targetUserId, action } = req.body || {};
  const ip = getClientIP(req);
  if (!targetUserId || !action) {
    return res.status(400).json({ error: "Par\xE2metros incompletos." });
  }
  if (action !== "approve" && action !== "activate" && action !== "deactivate") {
    return res.status(400).json({ error: "Opera\xE7\xE3o inv\xE1lida." });
  }

  let targetDbUser = null;
  try {
    const fromUsuarios = adminClient.from("usuarios");
    if (!fromUsuarios || typeof fromUsuarios.select !== "function" || typeof fromUsuarios.update !== "function") {
      return res.status(503).json({
        error: "Operação bloqueada (fail-closed): tabela public.usuarios indisponível para gravação no SSOT.",
        contingencyMode: true,
        ssotPersisted: false,
      });
    }
    const sel = fromUsuarios.select("id, uid, nome, email, perfil, igreja_id, ativo");
    let queryRes = null;
    if (typeof sel.or === "function") {
      queryRes = await sel.or(`uid.eq.${targetUserId},id.eq.${targetUserId}`);
    } else if (typeof sel.eq === "function") {
      queryRes = await sel.eq("id", targetUserId);
    } else {
      queryRes = await sel;
    }
    if (queryRes?.error) {
      return res.status(500).json({
        error: `Falha ao consultar usuário alvo no SSOT: ${queryRes.error.message || queryRes.error}`,
        ssotPersisted: false,
      });
    }
    const rows = Array.isArray(queryRes?.data)
      ? queryRes.data
      : queryRes?.data
        ? [queryRes.data]
        : [];
    targetDbUser =
      rows.find((u) => u.uid === targetUserId || u.id === targetUserId) || null;
  } catch (err: any) {
    return res.status(500).json({
      error: `Erro ao consultar usuário alvo no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }

  if (!targetDbUser) {
    return res
      .status(404)
      .json({ error: "Usu\xE1rio alvo n\xE3o localizado no SSOT." });
  }

  const targetFilialRaw = targetDbUser.igreja_id || "SEDE";
  const tgtFilial = targetFilialRaw === "FILIAL_SEDE" ? "SEDE" : targetFilialRaw;
  const reqFilial = requester.filialId === "FILIAL_SEDE" ? "SEDE" : requester.filialId;

  if (requester.role === "PASTOR") {
    if (targetDbUser.perfil === "ADMIN") {
      return res.status(403).json({
        error: "Acesso não autorizado: apenas administradores de TI podem alterar contas ADMIN.",
      });
    }
    if (reqFilial !== "SEDE" && tgtFilial !== reqFilial) {
      return res.status(403).json({
        error: "Fora da alçada institucional: pastor local só pode gerenciar usuários da própria congregação.",
      });
    }
  }
  if (
    targetDbUser.email?.toLowerCase() === requester.email?.toLowerCase() &&
    action === "deactivate"
  ) {
    return res
      .status(400)
      .json({
        error:
          "Voc\xEA n\xE3o pode desativar sua pr\xF3pria conta de administrador.",
      });
  }

  const nextAtivo = action === "approve" || action === "activate";
  try {
    const updateBuilder = adminClient
      .from("usuarios")
      .update({ ativo: nextAtivo });
    const matchCol = targetDbUser.id ? "id" : "uid";
    const matchVal = targetDbUser.id || targetDbUser.uid || targetUserId;
    const eqRes = typeof updateBuilder.eq === "function"
      ? updateBuilder.eq(matchCol, matchVal)
      : updateBuilder;
    const finalRes = typeof eqRes.select === "function" ? await eqRes.select() : await eqRes;
    if (finalRes?.error) {
      return res.status(500).json({
        error: `Falha ao persistir alteração de status no SSOT: ${finalRes.error.message || finalRes.error}`,
        ssotPersisted: false,
      });
    }
    if (Array.isArray(finalRes?.data) && finalRes.data.length === 0) {
      return res.status(404).json({
        error: "Nenhum registro atualizado em public.usuarios no SSOT.",
        ssotPersisted: false,
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao persistir alteração no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }

  appendAuditLog(
    requester.email,
    requester.role,
    requester.filialId,
    nextAtivo
      ? `Usu\xE1rio homologado/ativado no SSOT: ${targetDbUser.email}`
      : `Usu\xE1rio desativado no SSOT: ${targetDbUser.email}`,
    ip,
  );
  return res.json({
    status: "success",
    ssotPersisted: true,
    contingencyMode: false,
    message: `Usu\xE1rio alterado no SSOT com sucesso para ${nextAtivo ? "Ativo" : "Inativo"}`,
  });
});
app.post("/api/auditoria/add", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({
        error: "Token de autoriza\xE7\xE3o ausente ou sess\xE3o inv\xE1lida.",
      });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "auditoria/add");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res
      .status(401)
      .json({
        error: "Token de autoriza\xE7\xE3o ausente ou sess\xE3o inv\xE1lida.",
      });
  }
  if (requester.ativo === false) {
    return res
      .status(403)
      .json({ error: "Acesso negado. Usu\xE1rio inativo ou suspenso." });
  }
  const { action } = req.body || {};
  const ip = getClientIP(req);
  const userAgent = req.headers["user-agent"] || "";
  if (!action || typeof action !== "string" || action.trim().length === 0) {
    return res
      .status(400)
      .json({
        error:
          "A\xE7\xE3o de auditoria \xE9 obrigat\xF3ria e deve ser textual.",
      });
  }
  const filialId =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;

  try {
    const fromAuditoria = adminClient.from("auditoria_logs");
    if (!fromAuditoria || typeof fromAuditoria.insert !== "function") {
      return res.status(503).json({
        error: "Operação bloqueada (fail-closed): tabela auditoria_logs indisponível para gravação no SSOT.",
        contingencyMode: true,
        ssotPersisted: false,
      });
    }
    const { error: ssotErr } = await fromAuditoria.insert([
      {
        usuario: requester.email,
        role: requester.role,
        filial_id: filialId,
        acao: action.trim(),
        ip,
        user_agent: userAgent,
        criado_em: new Date().toISOString(),
      },
    ]);
    if (ssotErr) {
      return res.status(500).json({
        error: `Falha ao persistir evento de auditoria no SSOT: ${ssotErr.message || ssotErr}`,
        ssotPersisted: false,
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao gravar auditoria no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }

  appendAuditLog(
    requester.email,
    requester.role,
    filialId,
    action.trim(),
    ip,
    userAgent,
  );
  res.json({ status: "success", ssotPersisted: true, contingencyMode: false });
});
app.post("/api/auditoria/list", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({
        error: "Token de autoriza\xE7\xE3o ausente ou sess\xE3o inv\xE1lida.",
      });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "auditoria/list");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res
      .status(401)
      .json({
        error: "Token de autoriza\xE7\xE3o ausente ou sess\xE3o inv\xE1lida.",
      });
  }
  if (requester.ativo === false) {
    return res
      .status(403)
      .json({ error: "Acesso negado. Usu\xE1rio inativo ou suspenso." });
  }
  const allowedRoles = ["ADMIN", "PASTOR", "DIRIGENTE_LOCAL"];
  if (!allowedRoles.includes(requester.role)) {
    return res
      .status(403)
      .json({ error: "Acesso n\xE3o autorizado ao rastro fiscal." });
  }
  const isSede =
    requester.filialId === "SEDE" || requester.filialId === "FILIAL_SEDE";
  const targetFilial = isSede ? "SEDE" : requester.filialId;

  try {
    const fromAuditoria = adminClient.from("auditoria_logs");
    if (!fromAuditoria || typeof fromAuditoria.select !== "function") {
      return res.status(503).json({
        error: "Consulta bloqueada (fail-closed): tabela auditoria_logs indisponível no SSOT.",
        contingencyMode: true,
      });
    }
    const sel = fromAuditoria.select("*");
    const ordered = typeof sel.order === "function" ? sel.order("criado_em", { ascending: false }) : sel;
    const { data, error } = await ordered;
    if (error || !Array.isArray(data)) {
      return res.status(500).json({
        error: `Falha ao consultar trilha de auditoria no SSOT: ${error?.message || "Resposta inválida"}`,
      });
    }
    const filteredLogs =
      (requester.role === "ADMIN" || requester.role === "PASTOR") && isSede
        ? data
        : data.filter((l) => l.filial_id === targetFilial);
    return res.json({ status: "success", ssotPersisted: true, contingencyMode: false, logs: filteredLogs });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao consultar auditoria no SSOT: ${err?.message || err}`,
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
    if (filialId === "all" || r.filialId === filialId) {
      const dt = new Date(r.data);
      if (!isNaN(dt.getTime())) {
        const m = dt.getMonth();
        monthlyData[m].receita += Number(r.valor) || 0;
      }
    }
  });
  despesas.forEach((d) => {
    if (filialId === "all" || d.filialId === filialId) {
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

// Governança Lote 3: Alteração autenticada de senha local
app.post("/api/auth/change-password", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou sessão inválida." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "auth/change-password");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res.status(403).json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }
  const { newPassword } = req.body || {};
  const ip = getClientIP(req);
  if (!newPassword) {
    return res.status(400).json({ error: "Nova senha é obrigatória." });
  }
  if (
    String(newPassword).length < 8 ||
    !/[A-Z]/.test(newPassword) ||
    !/[0-9]/.test(newPassword)
  ) {
    return res.status(400).json({
      error: "Nova senha fraca: mínimo 8 caracteres, com letra maiúscula e número.",
    });
  }
  if (!adminClient.auth?.admin || typeof adminClient.auth.admin.updateUserById !== "function") {
    return res.status(503).json({
      error: "Operação bloqueada (fail-closed): API administrativa Supabase Auth indisponível para persistência de senha.",
      contingencyMode: true,
      ssotPersisted: false,
    });
  }
  const { error: authUpdErr } = await adminClient.auth.admin.updateUserById(requester.id, {
    password: String(newPassword),
  });
  if (authUpdErr) {
    return res.status(500).json({
      error: `Falha ao atualizar senha no Supabase Auth SSOT: ${authUpdErr.message || authUpdErr}`,
      ssotPersisted: false,
    });
  }
  appendAuditLog(
    requester.email,
    requester.role,
    requester.filialId,
    "Alteração de senha persistida no Supabase Auth SSOT.",
    ip
  );
  return res.json({ status: "success", ssotPersisted: true, contingencyMode: false, message: "Senha atualizada no SSOT com sucesso." });
});

// Governança Lote 2 & 3: Validação Backend de Homologação Exclusiva da Tesouraria da Sede com persistência SSOT fail-closed
app.post("/api/prestacoes/homologar", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou sessão inválida." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "prestacoes/homologar");
  }
  const requester = await authenticateRequest(req);
  const ip = getClientIP(req);
  if (!requester) {
    return res.status(401).json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res.status(403).json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }
  const isSedeTreasury =
    requester.filialId === "SEDE" &&
    (requester.role === "TESOUREIRO" || requester.role === "SEGUNDO_TESOUREIRO");
  if (!isSedeTreasury) {
    return res.status(403).json({
      error: "Homologação exclusiva pela Tesouraria da Sede (TESOUREIRO ou SEGUNDO_TESOUREIRO vinculados à SEDE).",
    });
  }

  const { prestacao, snapshot } = req.body || {};
  if (!prestacao || !prestacao.id || !prestacao.filialId || !prestacao.mesReferencia) {
    return res.status(400).json({ error: "Dados da prestação de contas incompletos." });
  }
  if (prestacao.status === "Aprovado" || prestacao.status === "Homologada") {
    return res.status(409).json({ error: "Esta prestação de contas já foi homologada anteriormente." });
  }
  const temCienciaDirigente = Boolean(
    prestacao.vistoDirigenteLocal ||
      prestacao.governancaDirigente?.cienciaStatus === "Ciência Concedida"
  );
  if (!temCienciaDirigente) {
    return res.status(400).json({
      error: "Homologação bloqueada: ciência obrigatória do Dirigente Local ainda não foi concedida.",
    });
  }
  const mesmoUsuario =
    (prestacao.enviadoPorUid && prestacao.enviadoPorUid === requester.id) ||
    (prestacao.enviadoPor && prestacao.enviadoPor === requester.name) ||
    (prestacao.vistoPorUid && prestacao.vistoPorUid === requester.id);
  if (mesmoUsuario) {
    return res.status(403).json({
      error: "Segregação de funções: quem submeteu ou deu ciência na prestação não pode homologá-la.",
    });
  }

  const canonicalPayload = JSON.stringify({
    filialId: prestacao.filialId,
    mesReferencia: prestacao.mesReferencia,
    versao: prestacao.versao || 1,
    snapshot: snapshot || prestacao.snapshotFinanceiro || null,
  });
  const digest = crypto.createHash("sha256").update(canonicalPayload).digest("hex").slice(0, 16).toUpperCase();
  const hashIntegridade = `SSOT-${digest}`;
  const fechadoEm = new Date().toISOString();

  try {
    const fromPrestacoes = adminClient.from("prestacoes_contas");
    if (!fromPrestacoes || (typeof fromPrestacoes.upsert !== "function" && typeof fromPrestacoes.update !== "function")) {
      return res.status(503).json({
        error: "Operação bloqueada (fail-closed): tabela prestacoes_contas indisponível para gravação no SSOT.",
        contingencyMode: true,
        ssotPersisted: false,
      });
    }
    const payloadSsot = {
      id: prestacao.id,
      filial_id: prestacao.filialId,
      mes_referencia: prestacao.mesReferencia,
      status: "Aprovado",
      situacao: "Homologada",
      analisado_por: requester.name,
      analisado_por_uid: requester.id,
      hash_integridade: hashIntegridade,
      fechado_em: fechadoEm,
      versao: prestacao.versao || 1,
    };
    const writeRes =
      typeof fromPrestacoes.upsert === "function"
        ? await fromPrestacoes.upsert([payloadSsot], { onConflict: "id" })
        : await fromPrestacoes.update(payloadSsot).eq("id", prestacao.id);
    if (writeRes?.error) {
      return res.status(500).json({
        error: `Falha ao persistir homologação no SSOT: ${writeRes.error.message || writeRes.error}`,
        ssotPersisted: false,
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao gravar homologação no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }

  appendAuditLog(
    requester.email,
    requester.role,
    prestacao.filialId,
    `[BACKEND HOMOLOGAÇÃO] ${prestacao.filialId}/${prestacao.mesReferencia} autorizada e persistida no SSOT por ${requester.email} (${requester.role}). Hash: ${hashIntegridade}`,
    ip
  );

  return res.json({
    status: "success",
    ssotPersisted: true,
    contingencyMode: false,
    homologadoPor: requester,
    hashIntegridade,
    fechadoEm,
  });
});

// Devolução de Prestação para Correção: Tesouraria da Sede ou Dirigente Local da própria filial (fail-closed SSOT)
app.post("/api/prestacoes/devolver", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou sessão inválida." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "prestacoes/devolver");
  }
  const requester = await authenticateRequest(req);
  const ip = getClientIP(req);
  if (!requester) {
    return res.status(401).json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res.status(403).json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }

  const { prestacao, motivo } = req.body || {};
  if (!prestacao || !prestacao.id || !prestacao.filialId || !prestacao.mesReferencia) {
    return res.status(400).json({ error: "Dados da prestação de contas incompletos." });
  }
  const motivoLimpo = String(motivo || "").trim();
  if (!motivoLimpo) {
    return res.status(400).json({ error: "Motivo obrigatório para devolver a prestação para correção." });
  }

  const reqFilial =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const prestacaoFilial =
    prestacao.filialId === "FILIAL_SEDE" || prestacao.filialId === "SEDE"
      ? "SEDE"
      : prestacao.filialId;

  const isSedeTreasury =
    reqFilial === "SEDE" &&
    (requester.role === "TESOUREIRO" || requester.role === "SEGUNDO_TESOUREIRO");
  const isDirigentePropriaUnidade =
    requester.role === "DIRIGENTE_LOCAL" && reqFilial === prestacaoFilial;

  if (!isSedeTreasury && !isDirigentePropriaUnidade) {
    return res.status(403).json({
      error: "Acesso negado: apenas Tesouraria da Sede ou Dirigente Local da própria congregação podem devolver prestação.",
    });
  }

  if (prestacao.status === "Aprovado" || prestacao.status === "Homologada") {
    return res.status(409).json({
      error: "Não é possível devolver uma prestação já homologada pela Sede.",
    });
  }

  const mesmoUsuario =
    (prestacao.enviadoPorUid && prestacao.enviadoPorUid === requester.id) ||
    (prestacao.enviadoPor && prestacao.enviadoPor === requester.name);
  if (mesmoUsuario) {
    return res.status(403).json({
      error: "Segregação de funções: quem submeteu a prestação não pode devolvê-la.",
    });
  }

  const devolvidaEm = new Date().toISOString();
  try {
    const fromPrestacoes = adminClient.from("prestacoes_contas");
    if (!fromPrestacoes || (typeof fromPrestacoes.upsert !== "function" && typeof fromPrestacoes.update !== "function")) {
      return res.status(503).json({
        error: "Operação bloqueada (fail-closed): tabela prestacoes_contas indisponível para devolução no SSOT.",
        contingencyMode: true,
        ssotPersisted: false,
      });
    }
    const payloadSsot = {
      id: prestacao.id,
      filial_id: prestacao.filialId,
      mes_referencia: prestacao.mesReferencia,
      status: "Rejeitado",
      situacao: "Rejeitada",
      motivo_rejeicao: motivoLimpo,
      analisado_por: requester.name,
      analisado_por_uid: requester.id,
      devolvida_em: devolvidaEm,
    };
    const writeRes =
      typeof fromPrestacoes.upsert === "function"
        ? await fromPrestacoes.upsert([payloadSsot], { onConflict: "id" })
        : await fromPrestacoes.update(payloadSsot).eq("id", prestacao.id);
    if (writeRes?.error) {
      return res.status(500).json({
        error: `Falha ao persistir devolução no SSOT: ${writeRes.error.message || writeRes.error}`,
        ssotPersisted: false,
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao gravar devolução no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }

  appendAuditLog(
    requester.email,
    requester.role,
    prestacao.filialId,
    `[BACKEND DEVOLUÇÃO] ${prestacao.filialId}/${prestacao.mesReferencia} devolvida e persistida no SSOT por ${requester.email} (${requester.role}). Motivo: ${motivoLimpo}`,
    ip
  );

  return res.json({
    status: "success",
    ssotPersisted: true,
    contingencyMode: false,
    devolvidoPor: requester,
    motivo: motivoLimpo,
    devolvidaEm,
  });
});

// Validação Backend de Lançamento de Receita (Exclusivo da Tesouraria da Sede com persistência SSOT fail-closed)
app.post("/api/lancamentos/receita", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou sessão inválida." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "lancamentos/receita");
  }
  const requester = await authenticateRequest(req);
  const ip = getClientIP(req);
  if (!requester) {
    return res.status(401).json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res.status(403).json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }

  const reqFilial =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  const isSedeTreasury =
    reqFilial === "SEDE" &&
    (requester.role === "TESOUREIRO" || requester.role === "SEGUNDO_TESOUREIRO");

  if (!isSedeTreasury) {
    return res.status(403).json({
      error: "Acesso negado: lançamento de receitas é exclusivo da Tesouraria da Sede (vedado para congregações, dirigente, pastor e admin).",
    });
  }

  const { receita } = req.body || {};
  const valorNum = Number(receita?.valor);
  if (!receita || !receita.filialId || !receita.data || !Number.isFinite(valorNum) || valorNum <= 0) {
    return res.status(400).json({ error: "Dados da receita inválidos ou incompletos." });
  }

  const receitaId = receita.id || `rec_ssot_${crypto.randomBytes(6).toString("hex")}`;
  const normForma = String(receita.formaPagamento || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  let meioDerivado = "PENDENTE_CONCILIACAO";
  if (receita.meioFinanceiro === "CAIXA_FISICO" || receita.meioFinanceiro === "CONTA_BANCARIA" || receita.meioFinanceiro === "PENDENTE_CONCILIACAO") {
    meioDerivado = receita.meioFinanceiro;
  } else if (normForma.includes("MISTO")) {
    meioDerivado = "PENDENTE_CONCILIACAO";
  } else if (normForma.includes("DINHEIRO") || normForma.includes("ESPECIE")) {
    meioDerivado = "CAIXA_FISICO";
  } else if (
    normForma.includes("PIX") ||
    normForma.includes("TRANSFERENCIA") ||
    normForma.includes("TED") ||
    normForma.includes("DOC") ||
    normForma.includes("BOLETO") ||
    normForma.includes("CARTAO")
  ) {
    meioDerivado = "CONTA_BANCARIA";
  }

  const isIsentaRepasse = Boolean(receita.isIsentaRepasse);
  let isencaoAutorizadaPor: string | undefined = undefined;
  let isencaoAutorizadaPorUid: string | undefined = undefined;
  let isencaoAutorizadaPorRole: string | undefined = undefined;
  let motivoIsencao: string | undefined = undefined;
  let documentoRefIsencao: string | undefined = undefined;

  if (isIsentaRepasse) {
    const clientUid = receita.isencaoAutorizadaPorUid
      ? String(receita.isencaoAutorizadaPorUid).trim()
      : undefined;
    const clientRole = receita.isencaoAutorizadaPorRole
      ? String(receita.isencaoAutorizadaPorRole).trim()
      : undefined;

    if (clientUid && clientUid !== requester.id) {
      appendAuditLog(
        requester.email,
        requester.role,
        receita.filialId,
        `[BACKEND RECEITA - ISENÇÃO REJEITADA] Tentativa de UID falsificado (${clientUid} != ${requester.id}) em ${receitaId} (${receita.categoria || "Dízimos"} R$ ${valorNum.toFixed(2)}).`,
        ip
      );
      return res.status(403).json({
        error: "Bypass rejeitado: UID autorizador enviado pelo cliente diverge da sessão autenticada.",
        ssotPersisted: false,
      });
    }

    if (clientRole && clientRole !== requester.role) {
      appendAuditLog(
        requester.email,
        requester.role,
        receita.filialId,
        `[BACKEND RECEITA - ISENÇÃO REJEITADA] Tentativa de papel falsificado (${clientRole} != ${requester.role}) em ${receitaId} (${receita.categoria || "Dízimos"} R$ ${valorNum.toFixed(2)}).`,
        ip
      );
      return res.status(403).json({
        error: "Bypass rejeitado: papel autorizador enviado pelo cliente diverge da sessão autenticada.",
        ssotPersisted: false,
      });
    }

    motivoIsencao = receita.motivoIsencao ? String(receita.motivoIsencao).trim() : undefined;
    documentoRefIsencao = receita.documentoRefIsencao ? String(receita.documentoRefIsencao).trim() : undefined;

    if (!motivoIsencao || motivoIsencao.length < 5) {
      appendAuditLog(
        requester.email,
        requester.role,
        receita.filialId,
        `[BACKEND RECEITA - ISENÇÃO REJEITADA] Motivo formal ausente ou insuficiente em ${receitaId} (${receita.categoria || "Dízimos"} R$ ${valorNum.toFixed(2)}).`,
        ip
      );
      return res.status(400).json({
        error: "Isenção rejeitada: motivo formal e auditável da isenção é obrigatório.",
        ssotPersisted: false,
      });
    }

    if (!documentoRefIsencao || documentoRefIsencao.length < 3) {
      appendAuditLog(
        requester.email,
        requester.role,
        receita.filialId,
        `[BACKEND RECEITA - ISENÇÃO REJEITADA] Referência documental ausente em ${receitaId} (${receita.categoria || "Dízimos"} R$ ${valorNum.toFixed(2)}).`,
        ip
      );
      return res.status(400).json({
        error: "Isenção rejeitada: referência documental (ata/resolução/convênio) é obrigatória.",
        ssotPersisted: false,
      });
    }

    // Carimbo exclusivamente da sessão autenticada no servidor (ignora isencaoAutorizadaPor enviado pelo cliente)
    isencaoAutorizadaPor = requester.name;
    isencaoAutorizadaPorUid = requester.id;
    isencaoAutorizadaPorRole = requester.role;
  }

  const persistedReceita = {
    ...receita,
    id: receitaId,
    valor: valorNum,
    meioFinanceiro: meioDerivado,
    isIsentaRepasse,
    isencaoAutorizadaPor,
    isencaoAutorizadaPorUid,
    isencaoAutorizadaPorRole,
    motivoIsencao,
    documentoRefIsencao,
    registradoPorUid: requester.id,
    registradoPor: requester.email,
  };

  try {
    const fromReceitas = adminClient.from("receitas");
    if (!fromReceitas || typeof fromReceitas.insert !== "function") {
      return res.status(503).json({
        error: "Operação bloqueada (fail-closed): tabela receitas indisponível para gravação no SSOT.",
        contingencyMode: true,
        ssotPersisted: false,
      });
    }
    const { error: insertErr } = await fromReceitas.insert([
      {
        id: receitaId,
        filial_id: receita.filialId,
        data: receita.data,
        categoria: receita.categoria || "Dízimos",
        valor: valorNum,
        forma_pagamento: receita.formaPagamento || "Misto / A Definir",
        meio_financeiro: meioDerivado,
        descricao: receita.descricao || "",
        is_isenta_repasse: isIsentaRepasse,
        isencao_autorizada_por_uid: isencaoAutorizadaPorUid,
        isencao_autorizada_por_role: isencaoAutorizadaPorRole,
        motivo_isencao: motivoIsencao,
        documento_ref_isencao: documentoRefIsencao,
        registrado_por_uid: requester.id,
        registrado_por: requester.email,
      },
    ]);
    if (insertErr) {
      return res.status(500).json({
        error: `Falha ao persistir receita no SSOT: ${insertErr.message || insertErr}`,
        ssotPersisted: false,
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao gravar receita no SSOT: ${err?.message || err}`,
      ssotPersisted: false,
    });
  }

  if (isIsentaRepasse) {
    appendAuditLog(
      requester.email,
      requester.role,
      receita.filialId,
      `[BACKEND RECEITA - ISENÇÃO AUTORIZADA] Receita ${receitaId} (${receita.categoria || "Dízimos"} R$ ${valorNum.toFixed(2)}) isentada por ${isencaoAutorizadaPor} (${isencaoAutorizadaPorUid} / ${isencaoAutorizadaPorRole}). Doc: ${documentoRefIsencao} | Motivo: ${motivoIsencao}`,
      ip
    );
  }

  appendAuditLog(
    requester.email,
    requester.role,
    receita.filialId,
    `[BACKEND RECEITA] Lançamento de receita R$ ${valorNum.toFixed(2)} em ${receita.filialId} (${receita.data}) persistido no SSOT por ${requester.email}.`,
    ip
  );

  return res.json({
    status: "success",
    ssotPersisted: true,
    contingencyMode: false,
    receita: persistedReceita,
  });
});

// Validação Fail-Closed de Autenticidade e Origem de Certificado de Abertura no SSOT
app.get("/api/certificados/abertura", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token de autorização ausente ou sessão inválida." });
  }
  const adminClient = getActiveAdminClient();
  if (!adminClient) {
    return sendContingencyBlocked(res, "certificados/abertura");
  }
  const requester = await authenticateRequest(req);
  if (!requester) {
    return res.status(401).json({ error: "Sessão inválida, expirada ou não autorizada." });
  }
  if (requester.ativo === false) {
    return res.status(403).json({ error: "Acesso negado. Usuário inativo ou suspenso." });
  }

  const filialId = String(req.query?.filialId || "").trim();
  const competencia = String(req.query?.competencia || "").trim();
  if (!filialId || !competencia) {
    return res.status(400).json({ error: "Parâmetros filialId e competencia são obrigatórios." });
  }

  const reqFilial =
    requester.filialId === "FILIAL_SEDE" || requester.filialId === "SEDE"
      ? "SEDE"
      : requester.filialId;
  if (reqFilial !== "SEDE" && reqFilial !== filialId) {
    return res.status(403).json({
      error: "Acesso negado: consulta de certificado restrita à própria congregação.",
    });
  }

  try {
    const fromAberturas = adminClient.from("aberturas_unidade");
    if (!fromAberturas || typeof fromAberturas.select !== "function") {
      return res.status(503).json({
        error: "Operação bloqueada (fail-closed): tabela aberturas_unidade indisponível no SSOT.",
        contingencyMode: true,
        ssotVerified: false,
      });
    }

    let query: any = fromAberturas.select("*");
    if (query && typeof query.eq === "function") {
      query = query.eq("filial_id", filialId);
      if (query && typeof query.eq === "function") {
        query = query.eq("competencia", competencia);
      }
    }
    const { data: rows, error: queryErr } = await query;
    if (queryErr) {
      return res.status(500).json({
        error: `Falha ao consultar certificado de abertura no SSOT: ${queryErr.message || queryErr}`,
        ssotVerified: false,
      });
    }

    const row = Array.isArray(rows)
      ? rows.find(
          (r: any) =>
            (r.filial_id || r.filialId) === filialId &&
            (r.competencia || "") === competencia,
        )
      : null;

    if (!row) {
      return res.status(404).json({
        error: `Certificado de abertura ausente no SSOT para ${filialId}/${competencia}.`,
        motivoBloqueio: "CERTIFICADO_AUSENTE",
        ssotVerified: false,
      });
    }

    const saldoFisicoRaw = row.saldo_inicial_fisico ?? row.saldoInicialFisico;
    const saldoBancoRaw = row.saldo_inicial_banco ?? row.saldoInicialBanco;
    const saldoTotalRaw = row.saldo_inicial ?? row.saldoInicial;
    const docRef = String(row.documento_ref ?? row.documentoRef ?? "").trim();
    const certificador = String(row.certificador ?? "").trim();
    const certificadorUid = String(row.certificador_uid ?? row.certificadorUid ?? "").trim();
    const certificadorRole = String(row.certificador_role ?? row.certificadorRole ?? "").trim();
    const origemFonte = String(row.origem_fonte ?? row.origemFonte ?? "SSOT_OFICIAL").trim();
    const hashCertificado = String(row.hash_certificado ?? row.hashCertificado ?? "").trim();
    const auditLogId = String(row.audit_log_id ?? row.auditLogId ?? "").trim();

    if (origemFonte === "CACHE_LOCAL" || origemFonte === "LAB_CONTINGENCIA") {
      return res.status(422).json({
        error: "Certificado rejeitado: origem local/contingência não autorizada como SSOT.",
        motivoBloqueio: "CERTIFICADO_ORIGEM_NAO_OFICIAL",
        ssotVerified: false,
      });
    }

    if (
      typeof saldoFisicoRaw !== "number" ||
      !Number.isFinite(saldoFisicoRaw) ||
      typeof saldoBancoRaw !== "number" ||
      !Number.isFinite(saldoBancoRaw) ||
      saldoFisicoRaw < 0 ||
      saldoBancoRaw < 0
    ) {
      return res.status(422).json({
        error: "Certificado inválido: composição explícita Caixa/Banco ausente ou negativa.",
        motivoBloqueio: "COMPOSICAO_CAIXA_BANCO_AUSENTE",
        ssotVerified: false,
      });
    }

    if (typeof saldoTotalRaw === "number" && Number.isFinite(saldoTotalRaw)) {
      if (Math.abs((saldoFisicoRaw + saldoBancoRaw) - saldoTotalRaw) > 0.01) {
        return res.status(422).json({
          error: "Certificado divergente: soma de Caixa + Banco difere do saldo inicial declarado.",
          motivoBloqueio: "DIVERGENCIA_COMPOSICAO_CERTIFICADO",
          ssotVerified: false,
        });
      }
    }

    const docNorm = docRef
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
    if (
      !docNorm ||
      docNorm.includes("PENDENTE") ||
      docNorm.includes("PROVISORIO") ||
      docNorm.includes("FICTICIO") ||
      docNorm.includes("CACHE_LOCAL") ||
      docNorm.includes("MOCK")
    ) {
      return res.status(422).json({
        error: "Certificado rejeitado: documentoRef formal inválido ou provisório.",
        motivoBloqueio: "CERTIFICADO_SEM_HOMOLOGACAO_FORMAL",
        ssotVerified: false,
      });
    }

    if (
      !certificador ||
      !certificadorUid ||
      (certificadorRole !== "TESOUREIRO" && certificadorRole !== "SEGUNDO_TESOUREIRO")
    ) {
      return res.status(422).json({
        error: "Certificado rejeitado: ausência de homologação formal por Tesouraria da Sede autorizada.",
        motivoBloqueio: "CERTIFICADOR_NAO_AUTORIZADO",
        ssotVerified: false,
      });
    }

    const fromAuditoria = adminClient.from("auditoria_logs");
    let logsData: any[] = [];
    if (fromAuditoria && typeof fromAuditoria.select === "function") {
      const logsRes = await fromAuditoria.select("*");
      if (logsRes?.data && Array.isArray(logsRes.data)) {
        logsData = logsRes.data;
      }
    }
    const certId = String(row.id || "");
    const chaveComp = `${filialId}/${competencia}`;
    const hasAuditTrail = logsData.some((log: any) => {
      const txt = `${log.acao || ""} ${log.id || ""}`;
      return (
        (auditLogId && log.id === auditLogId) ||
        (hashCertificado && txt.includes(hashCertificado)) ||
        (certId && txt.includes(certId)) ||
        txt.includes(chaveComp)
      );
    });

    if (!hashCertificado && !auditLogId) {
      return res.status(422).json({
        error: "Certificado rejeitado: sem hash ou referência de auditoria verificável.",
        motivoBloqueio: "TRILHA_AUDITORIA_CERTIFICADO_AUSENTE",
        ssotVerified: false,
      });
    }

    if (!hasAuditTrail) {
      return res.status(422).json({
        error: "Certificado rejeitado: trilha de auditoria oficial não encontrada no SSOT.",
        motivoBloqueio: "TRILHA_AUDITORIA_CERTIFICADO_AUSENTE",
        ssotVerified: false,
      });
    }

    const certificado = {
      id: certId,
      filialId,
      competencia,
      anoExercicio: row.ano_exercicio ?? row.anoExercicio ?? Number(competencia.slice(0, 4)),
      dataAbertura: row.data_abertura ?? row.dataAbertura ?? `${competencia}-01`,
      saldoInicial: Math.round((saldoFisicoRaw + saldoBancoRaw) * 100) / 100,
      saldoInicialFisico: Math.round(saldoFisicoRaw * 100) / 100,
      saldoInicialBanco: Math.round(saldoBancoRaw * 100) / 100,
      certificador,
      certificadorUid,
      certificadorRole,
      origemFonte: origemFonte === "TRANSPORTE_HOMOLOGADO" ? "TRANSPORTE_HOMOLOGADO" : "SSOT_OFICIAL",
      hashCertificado: hashCertificado || undefined,
      auditLogId: auditLogId || undefined,
      homologadoEm: row.homologado_em ?? row.homologadoEm,
      documentoRef: docRef,
      observacoes: row.observacoes,
    };

    return res.json({
      status: "success",
      ssotVerified: true,
      contingencyMode: false,
      certificado,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: `Exceção ao validar certificado de abertura no SSOT: ${err?.message || err}`,
      ssotVerified: false,
    });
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

//# sourceMappingURL=data:application/json;base64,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SSxXQUFhLGFBQWMsQ0FDekMsTUFBTSxLQUFPLE1BQU0saUJBQWlCLENBQ2xDLE9BQVEsQ0FBRSxlQUFnQixJQUFLLEVBQy9CLFFBQVMsS0FDWCxDQUFDLEVBQ0QsSUFBSSxJQUFJLEtBQUssV0FBVyxDQUMxQixLQUFPLENBQ0wsTUFBTSxTQUFXLEtBQUssS0FBSyxRQUFRLElBQUksRUFBRyxNQUFNLEVBQ2hELElBQUksSUFBSSxRQUFRLE9BQU8sUUFBUSxDQUFDLEVBQ2hDLElBQUksSUFBSSxJQUFLLENBQUMsSUFBSyxNQUFRLENBQ3pCLElBQUksU0FBUyxLQUFLLEtBQUssU0FBVSxZQUFZLENBQUMsQ0FDaEQsQ0FBQyxDQUNILENBRUEsSUFBSSxPQUFPLEtBQU0sVUFBVyxJQUFNLENBQ2hDLFFBQVEsSUFBSTtBQUFBLHVEQUEwRCxFQUN0RSxRQUFRLElBQUksMERBQW1ELEVBQy9ELFFBQVEsSUFBSSwrQ0FBcUMsSUFBSSxFQUFFLEVBQ3ZELFFBQVEsSUFBSSx5Q0FBeUIsUUFBUSxJQUFJLFVBQVksYUFBYSxFQUFFLEVBQzVFLFFBQVEsSUFBSSwwRUFBOEQsRUFDMUUsUUFBUSxJQUFJO0FBQUEsQ0FBMEQsQ0FDeEUsQ0FBQyxDQUNILENBdkJlLGtDQXlCZixHQUFJLENBQUMsUUFBUSxJQUFJLFFBQVUsUUFBUSxJQUFJLFdBQWEsUUFBVSxDQUFDLFFBQVEsSUFBSSxPQUFRLENBQ2pGLFlBQVksQ0FDZCxDQUVBLElBQU8sZUFBUSIsIm5hbWVzIjpbInVzZXJzIl0sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIi9hcHAvYXBwbGV0L3NlcnZlci50cyJdLCJzb3VyY2VzQ29udGVudCI6W251bGxdfQ==
