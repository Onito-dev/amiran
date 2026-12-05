import "dotenv/config";
import { validateFormSchema, validateFormData } from './src/lib/form-validation';
import { readableFileName } from './src/lib/document-display';
import { validateIdentity, type IdentityValues } from './src/lib/identity-validation';
import { normalizeDigits } from './src/lib/form-validation';
import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import { Service, ServiceRequest, User, Message, UploadedFile, TimelineEvent, Invoice } from "./src/types";
import { db } from "./src/db/index";
import {
  isGatewayConfigured,
  gatewayRequestOtp,
  gatewayVerifyOtp,
  OTP_GATEWAY_URL,
  OTP_GATEWAY_PURPOSE,
} from "./src/otp-gateway";
import { users, services, serviceRequests, notifications, sessions, otpCodes, paymentSessions, caseFiles } from "./src/db/schema";
import { eq, sql, lt, and, inArray, isNull } from "drizzle-orm";
import { initDatabaseIfNeeded } from "./src/db/init";
import { registerPromotionRoutes, rewardReferral, quoteDiscount } from './src/promotions-api';
import { discountUses } from './src/db/schema';
import { settleWalletRequest } from './src/wallet-payment';
import { registerWalletCategoryRoutes } from './src/wallet-categories-api';

// Initialize Gemini API Client lazily
let ai: GoogleGenAI | null = null;
function getAI() {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      ai = new GoogleGenAI({ apiKey });
    }
  }
  return ai;
}

const app = express();

// Short random ids (crypto-backed, base36). `len` characters.
function randId(len: number): string {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[crypto.randomInt(36)];
  return out;
}

// Uploads go through multer; JSON bodies are small forms and messages.
app.use(express.json({ limit: "1mb" }));

// Multipart uploads are kept in memory (max 15 MB) for validation & bytea insert
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
});

// ----------------------------------------------------
// SECURITY ENHANCEMENTS (Headers, Rate-Limiting & Sanitization)
// ----------------------------------------------------

// 1. Security Response Headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

// Ensure DB initialization before handling any API requests
app.use("/api", async (req, res, next) => {
  try {
    await initDatabaseIfNeeded();
  } catch (err) {
    console.error("API DB Init Middleware error:", err);
  }
  next();
});

// 2. Rate Limiting Middleware (Sliding Window)
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();

/**
 * Resolve the real client IP. Behind Coolify/Traefik every request arrives
 * with a container-internal source address, so without this check ALL users
 * share one rate-limit bucket keyed to the proxy IP.
 *
 * The trusted proxy APPENDS the connecting peer to x-forwarded-for, so with
 * our single-proxy setup the LAST entry is the only value the client cannot
 * forge (a spoofed first entry like "X-Forwarded-For: 1.2.3.4" is ignored).
 */
//
// Production runs behind ArvanCloud CDN -> Traefik -> app, i.e. TWO proxies,
// so the last XFF entry is the CDN edge, not the visitor. Configure:
//   REAL_IP_HEADER=ar-real-ip   (header set by the CDN; only trusted when set)
//   TRUSTED_PROXY_HOPS=2        (how many proxies append to XFF; default 1)
const REAL_IP_HEADER = (process.env.REAL_IP_HEADER || "").toLowerCase();
const TRUSTED_PROXY_HOPS = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);

function resolveClientIp(req: express.Request): string {
  if (REAL_IP_HEADER) {
    const v = req.headers[REAL_IP_HEADER];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.length > 0) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    // With N trusted proxies the client is the N-th entry from the end.
    const pick = parts[parts.length - TRUSTED_PROXY_HOPS] || parts[0];
    if (pick) return pick;
  }
  return req.socket.remoteAddress || "127.0.0.1";
}

// Drop stale buckets so the map cannot grow without bound.
let lastRateLimitSweep = 0;
function sweepRateLimits(now: number) {
  if (now - lastRateLimitSweep < 5 * 60 * 1000) return;
  lastRateLimitSweep = now;
  for (const [key, rec] of rateLimitMap) {
    if (now - rec.lastReset > 10 * 60 * 1000) rateLimitMap.delete(key);
  }
}

function rateLimiter(limit: number, windowMs: number = 60000) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const clientIp = resolveClientIp(req);
    // Key on the route pattern, not the concrete path, so /track/A and
    // /track/B share one bucket.
    const key = `${clientIp}:${req.baseUrl}${(req.route && req.route.path) || req.path}`;
    const now = Date.now();
    sweepRateLimits(now);
    const record = rateLimitMap.get(key) || { count: 0, lastReset: now };

    if (now - record.lastReset > windowMs) {
      record.count = 1;
      record.lastReset = now;
    } else {
      record.count++;
    }

    rateLimitMap.set(key, record);

    if (record.count > limit) {
      return res.status(429).json({ error: "تعداد درخواست‌های شما بیشتر از حد مجاز است. لطفاً کمی صبر کنید." });
    }
    next();
  };
}

// 3. Input Sanitization Helpers
function sanitizeInput(val: any): any {
  if (typeof val === "string") {
    return val.replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();
  }
  if (typeof val === "object" && val !== null) {
    for (const key in val) {
      if (Object.prototype.hasOwnProperty.call(val, key)) {
        val[key] = sanitizeInput(val[key]);
      }
    }
  }
  return val;
}

function isValidIranianMobile(phone: string): boolean {
  return /^09\d{9}$/.test(phone.trim());
}

// ----------------------------------------------------
// SESSION-BASED AUTHENTICATION (Bearer tokens stored in DB)
// ----------------------------------------------------
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

// Whether the given user may view/act on a service request.
// Customers: only their own cases. Operators & admins: every case.
function canAccessRequest(user: any, req: { customerId?: string; operatorId?: string | null }): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.role === "operator") return true;
  return req.customerId === user.uid;
}

// Extracts the bearer token and loads the session + user. Returns null when
// the token is missing, unknown, or expired. Expired rows are cleaned up.
async function getSessionUser(req: express.Request): Promise<{ user: typeof users.$inferSelect; token: string } | null> {
  const authHeader = req.headers["authorization"] || "";
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return null;

  try {
    const sessionRows = await db.select().from(sessions).where(eq(sessions.token, token));
    const session = sessionRows[0];
    if (!session) return null;

    if (new Date(session.expiresAt).getTime() < Date.now()) {
      await db.delete(sessions).where(eq(sessions.token, token));
      return null;
    }

    const userRows = await db.select().from(users).where(eq(users.uid, session.userId));
    const user = userRows[0];
    if (!user) return null;

    return { user, token };
  } catch (err) {
    console.error("Session lookup error:", err);
    return null;
  }
}

// Express middleware: requires a valid session; attaches req.authUser.
async function authenticate(req: express.Request, res: express.Response, next: express.NextFunction) {
  const session = await getSessionUser(req);
  if (!session) {
    return res.status(401).json({ error: "احراز هویت انجام نشده است. لطفاً وارد حساب کاربری خود شوید." });
  }
  (req as any).authUser = session.user;
  (req as any).authToken = session.token;
  next();
}

// Express middleware factory: requires one of the given roles.
function requireRole(...allowedRoles: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as any).authUser;
    if (!user || !allowedRoles.includes(user.role)) {
      return res.status(403).json({ error: "شما به این بخش دسترسی ندارید." });
    }
    next();
  };
}

registerPromotionRoutes(app, authenticate, requireRole('admin'), rateLimiter(30));
registerWalletCategoryRoutes(app, authenticate, requireRole('admin'));

// ----------------------------------------------------
// REAL FILE UPLOADS (stored as bytea in the case_files table)
// ----------------------------------------------------
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB per file
const ALLOWED_UPLOAD_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "webp", "zip"];
const ALLOWED_UPLOAD_MIME_PREFIXES = ["image/", "application/pdf", "application/zip", "application/x-zip"];
const UUID_OCTETS = 16;

function sanitizeFileName(name: string): string {
  const base = path.basename(readableFileName(String(name || "file")));
  // Strip path tricks and control characters; keep unicode (Persian) letters
  return base.replace(/[\u0000-\u001f\u007f"'\\<>|:*?]/g, "_").slice(0, 180) || "file";
}

function generateFileId(): string {
  return crypto.randomBytes(UUID_OCTETS).toString("hex");
}

function validateUploadFile(file: Express.Multer.File): string | null {
  if (!file.buffer || file.buffer.length === 0) return "فایل خالی است.";
  if (file.size > MAX_UPLOAD_BYTES) return "حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.";
  const ext = (file.originalname.split(".").pop() || "").toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
    return `فرمت فایل نامعتبر است. فرمت‌های مجاز: ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")}`;
  }
  const mime = (file.mimetype || "").toLowerCase();
  const mimeOk = ALLOWED_UPLOAD_MIME_PREFIXES.some((p) => mime === p || mime.startsWith(p));
  if (!mimeOk) return "نوع فایل (MIME) پذیرفته نیست.";
  // Magic-byte sanity checks for the most common document formats
  const buf = file.buffer;
  const isPdf = buf.length > 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.length > 7 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isZip = buf.length > 3 && buf[0] === 0x50 && buf[1] === 0x4b;
  const isWebp = buf.length > 11 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  const extAllowsImage = ["jpg", "jpeg", "png", "webp"].includes(ext);
  const magicOk = isPdf || isJpeg || isPng || isZip || isWebp;
  if (!magicOk && extAllowsImage) {
    return "محتوای فایل با فرمت ادعایی مطابقت ندارد.";
  }
  return null;
}

// ACL for file downloads: owner, any staff member, or (temporarily) the
// uploader while the file is not yet attached to a case.
async function canAccessFile(user: any, file: typeof caseFiles.$inferSelect): Promise<boolean> {
  if (!user) return false;
  if (user.role === "admin" || user.role === "operator") return true;
  if (file.uploadedBy === user.uid) return true;
  if (file.requestId) {
    const rows = await db.select().from(serviceRequests).where(eq(serviceRequests.id, file.requestId));
    return rows[0]?.customerId === user.uid;
  }
  return false;
}

// POST /api/v1/uploads — multipart upload of a single document (field: "file")
app.post("/api/v1/uploads", authenticate, rateLimiter(30, 60000), upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "فایلی ارسال نشده است." });
    }
    const validationError = validateUploadFile(file);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const me = (req as any).authUser;
    const fileId = generateFileId();
    await db.insert(caseFiles).values({
      id: fileId,
      requestId: null, // attached later when the case is created
      uploadedBy: me.uid,
      fileName: sanitizeFileName(file.originalname),
      mimeType: (file.mimetype || "application/octet-stream").toLowerCase(),
      byteSize: file.size,
      data: file.buffer,
    });

    res.status(201).json({
      success: true,
      fileId,
      url: `/api/v1/files/${fileId}`,
      fileName: sanitizeFileName(file.originalname),
      mimeType: file.mimetype,
      size: (file.size / (1024 * 1024)).toFixed(1) + " MB",
    });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: "خطا در ذخیره فایل" });
  }
});

// GET /api/v1/files/:id — ACL-checked download
app.get("/api/v1/files/:id", authenticate, async (req, res) => {
  try {
    const rows = await db.select().from(caseFiles).where(eq(caseFiles.id, req.params.id));
    const file = rows[0];
    if (!file) {
      return res.status(404).json({ error: "فایل یافت نشد" });
    }
    const allowed = await canAccessFile((req as any).authUser, file);
    if (!allowed) {
      return res.status(403).json({ error: "شما به این فایل دسترسی ندارید." });
    }
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Length", String(file.byteSize));
    const downloadName = sanitizeFileName(file.fileName);
    res.setHeader("Content-Disposition", `attachment; filename="download.${downloadName.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'bin'}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(file.data);
  } catch (err) {
    console.error("File download error:", err);
    res.status(500).json({ error: "خطا در دریافت فایل" });
  }
});


// ----------------------------------------------------
// IPPANEL PATTERN SMS SERVICE (Edge API v1)
// ----------------------------------------------------
const IPPANEL_API_KEY = process.env.IPPANEL_API_KEY || process.env.IPPANEL_TOKEN || "";

// SECURITY: exposes OTP codes in API responses for development only.
// Forced off under NODE_ENV=production so a stray env var in the host panel can
// never leak live OTP codes (same guard as ZARINPAL_SANDBOX below).
const ALLOW_DEV_OTP = process.env.ALLOW_DEV_OTP === "true" && process.env.NODE_ENV !== "production";

const IPPANEL_PATTERN_CODE = process.env.IPPANEL_PATTERN_CODE || "w4yrvm5xgddjxqz";
const IPPANEL_FROM_NUMBER = process.env.IPPANEL_FROM_NUMBER || "+983000505";
const IPPANEL_ENDPOINT = "https://edge.ippanel.com/v1/api/send";

function formatToE164Iranian(phone: string): string {
  let clean = phone.replace(/\D/g, "");
  if (clean.startsWith("0098")) {
    clean = clean.slice(4);
  } else if (clean.startsWith("98")) {
    clean = clean.slice(2);
  } else if (clean.startsWith("0")) {
    clean = clean.slice(1);
  }
  return `+98${clean}`;
}

function normalizeIranianMobile(phone: string): string {
  let clean = phone.replace(/\D/g, "");
  if (clean.startsWith("0098")) {
    clean = clean.slice(4);
  } else if (clean.startsWith("98")) {
    clean = clean.slice(2);
  } else if (clean.startsWith("0")) {
    clean = clean.slice(1);
  }
  return `0${clean}`;
}

// OTP codes are persisted in the `otp_codes` PostgreSQL table so verification
// works across serverless instances. Expired rows are pruned periodically.
interface OtpRow {
  phoneNumber: string;
  code: string;
  e164: string;
  /** Gateway mode: the gateway's request_id. Legacy mode: provider message id. */
  messageId: string | null;
  attempts: number;
  lastSentAt: Date;
  expiresAt: Date;
}

const OTP_TTL_MS = 120 * 1000; // 2 minutes

// Opportunistic cleanup — runs at most once every 5 minutes per instance.
let lastOtpCleanup = 0;
async function cleanupExpiredOtps() {
  if (Date.now() - lastOtpCleanup < 5 * 60 * 1000) return;
  lastOtpCleanup = Date.now();
  try {
    await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date()));
  } catch (err) {
    console.error("OTP cleanup error:", err);
  }
}

// Fetch the active OTP row for a phone number, or null.
async function getOtp(phoneNumber: string): Promise<OtpRow | null> {
  const rows = await db.select().from(otpCodes).where(eq(otpCodes.phoneNumber, phoneNumber));
  const row = rows[0];
  if (!row) return null;
  return {
    phoneNumber: row.phoneNumber,
    code: row.code,
    e164: row.e164,
    messageId: row.messageId,
    attempts: row.attempts,
    lastSentAt: new Date(row.lastSentAt),
    expiresAt: new Date(row.expiresAt),
  };
}

async function upsertOtp(phoneNumber: string, values: {
  code: string;
  e164: string;
  messageId?: number | string;
  providerStatus?: string;
}): Promise<void> {
  const now = new Date();
  await db
    .insert(otpCodes)
    .values({
      phoneNumber,
      code: values.code,
      e164: values.e164,
      messageId: values.messageId !== undefined ? String(values.messageId) : null,
      providerStatus: values.providerStatus || null,
      attempts: 0,
      lastSentAt: now,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
    })
    .onConflictDoUpdate({
      target: otpCodes.phoneNumber,
      set: {
        code: values.code,
        e164: values.e164,
        messageId: values.messageId !== undefined ? String(values.messageId) : null,
        providerStatus: values.providerStatus || null,
        attempts: 0,
        lastSentAt: now,
        expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      },
    });
}

async function deleteOtp(phoneNumber: string): Promise<void> {
  await db.delete(otpCodes).where(eq(otpCodes.phoneNumber, phoneNumber));
}

async function sendIppanelPatternSms(
  recipientPhone: string,
  otpCode: string
): Promise<{ success: boolean; messageId?: number; error?: string; raw?: any; isLive: boolean }> {
  const e164 = formatToE164Iranian(recipientPhone);

  if (!IPPANEL_API_KEY) {
    console.log(`[IPPanel Dev Mode] Simulated SMS to ${e164} using pattern ${IPPANEL_PATTERN_CODE} with code: ${otpCode}`);
    return {
      success: true,
      isLive: false,
      messageId: Math.floor(1000000000 + Math.random() * 900000000),
      raw: {
        data: { message_outbox_ids: [123456789] },
        meta: { status: true, message: "انجام شد (شبیه‌ساز پیش‌نمایش - کلید سامانه پیامک IPPanel هنوز در متغیرهای محیطی ثبت نشده است)" },
      },
    };
  }

  try {
    const payload = {
      sending_type: "pattern",
      from_number: IPPANEL_FROM_NUMBER,
      code: IPPANEL_PATTERN_CODE,
      recipients: [e164],
      params: {
        code: String(otpCode),
      },
    };

    console.log(`[IPPanel Sending] Posting to ${IPPANEL_ENDPOINT} with pattern ${IPPANEL_PATTERN_CODE} to ${e164}`);

    const res = await fetch(IPPANEL_ENDPOINT, {
      method: "POST",
      headers: {
        "Authorization": IPPANEL_API_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(7000),
    });

    const data: any = await res.json().catch(() => null);
    console.log("[IPPanel Response]", data);

    if (res.ok && data?.meta?.status === true && data?.data?.message_outbox_ids?.length > 0) {
      return {
        success: true,
        isLive: true,
        messageId: data.data.message_outbox_ids[0],
        raw: data,
      };
    } else {
      const errMsg = data?.meta?.message || data?.errors?.message?.[0] || `خطا در ارسال پیامک وب‌سرویس IPPanel (کد وضعیت ${res.status})`;
      return {
        success: false,
        isLive: true,
        error: errMsg,
        raw: data,
      };
    }
  } catch (err: any) {
    console.error("[IPPanel Exception]", err);
    return {
      success: false,
      isLive: true,
      error: err.message || "عدم برقراری ارتباط با سرور پیامک IPPanel",
    };
  }
}

// ----------------------------------------------------
// API ROUTES (PostgreSQL Database Powered)
// ----------------------------------------------------

// ----------------------------------------------------
// AUTH SCOPE — the public site and the /admin portal are two separate doors.
// The public door only admits customers; the /admin door only admits staff
// (admin == مدیر کل, operator == کارشناس). Every OTP request carries the door
// it came from so a number can never authenticate through the wrong one.
// ----------------------------------------------------
type AuthScope = "customer" | "staff";

function parseAuthScope(value: any): AuthScope {
  return value === "staff" ? "staff" : "customer";
}

function isStaffRole(role: any): boolean {
  return role === "admin" || role === "operator";
}

const WRONG_DOOR_CUSTOMER = "این شماره در فهرست کاربران مدیریتی سامانه ثبت نشده است. در صورت نیاز با مدیر ارشد سامانه تماس بگیرید.";
const WRONG_DOOR_STAFF = "این شماره متعلق به کاربران مدیریتی سامانه است و از درگاه ورود عمومی پذیرفته نمی‌شود. لطفاً از درگاه اختصاصی مدیریت (نشانی /admin) وارد شوید.";

async function findAccountByPhone(phoneNumber: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.phoneNumber, phoneNumber));
    return rows[0] || null;
  } catch (err) {
    console.error("Auth scope account lookup error:", err);
    return null;
  }
}

// Auth SMS & OTP Config API
// SECURITY: this endpoint is public, so it only reports WHICH delivery mode is
// active. Pattern codes, sender lines and gateway URLs are provider internals
// and must never be handed to the browser.
app.get("/api/v1/auth/config", (req, res) => {
  const gatewayMode = isGatewayConfigured();
  res.json({
    provider: gatewayMode ? "Central OTP & SMS Gateway" : "IPPanel Edge API v1",
    gateway: gatewayMode ? { purpose: OTP_GATEWAY_PURPOSE } : null,
    ttlSeconds: 120,
    resendCooldownSeconds: 60,
  });
});

// Send OTP via IPPanel Pattern SMS API
app.post("/api/v1/auth/send-otp", rateLimiter(15, 60000), async (req, res) => {
  let { phoneNumber } = req.body || {};
  if (!phoneNumber) {
    return res.status(400).json({ error: "شماره تلفن همراه الزامی است" });
  }

  phoneNumber = normalizeIranianMobile(sanitizeInput(String(phoneNumber)));

  if (!isValidIranianMobile(phoneNumber)) {
    return res.status(400).json({ error: "فرمت شماره همراه وارد شده معتبر نیست (مثال: 09123456789)" });
  }

  // Portal split: the wrong door gets NO SMS, but the response is identical
  // to a real send so the endpoint cannot be used to discover which phone
  // numbers belong to staff.
  const scope = parseAuthScope((req.body || {}).scope);
  const account = await findAccountByPhone(phoneNumber);
  const wrongDoor =
    (scope === "staff" && (!account || !isStaffRole(account.role))) ||
    (scope === "customer" && !!account && isStaffRole(account.role));
  if (wrongDoor) {
    return res.json({
      success: true,
      message: "کد تایید پیامکی با موفقیت ارسال گردید.",
      phoneNumber,
      e164: formatToE164Iranian(phoneNumber),
      expiresIn: 120,
      isLive: true,
    });
  }

  await cleanupExpiredOtps();

  const existing = await getOtp(phoneNumber);
  const now = Date.now();

  // Cooldown check (60 seconds) — enforced in the DB, works across instances
  if (existing && existing.lastSentAt && now - existing.lastSentAt.getTime() < 60000) {
    const waitSeconds = Math.ceil((60000 - (now - existing.lastSentAt.getTime())) / 1000);
    return res.status(429).json({
      error: `لطفاً ${waitSeconds} ثانیه صبر کنید و سپس مجدداً درخواست ارسال کد دهید.`,
      waitSeconds,
    });
  }

  const e164 = formatToE164Iranian(phoneNumber);

  // ----- Gateway mode: the gateway generates the code and delivers the SMS -----
  if (isGatewayConfigured()) {
    const result = await gatewayRequestOtp(e164, resolveClientIp(req));

    if (!result.ok) {
      // Map gateway failures onto the response the SPA already understands.
      // No local row is written: the gateway owns cooldown/attempt state and
      // the previous row (if any) must keep its original lastSentAt.
      const isRateLimited = result.errorCode === "OTP_RATE_LIMITED" || (result.status === 429 && result.errorCode !== "QUOTA_EXCEEDED");

      // QUOTA_EXCEEDED is an operator-side capacity/config problem (daily SMS
      // count or cost cap on the gateway) — NOT a user rate limit. It must get
      // its own honest message instead of the misleading «بیش از حد مجاز».
      if (result.errorCode === "QUOTA_EXCEEDED") {
        const quotaMessages: Record<string, string> = {
          dailyCost: "ظرفیت ارسال پیامک سامانه برای امروز به پایان رسیده است. لطفاً بعداً تلاش کنید یا با پشتیبانی تماس بگیرید.",
          monthlyCost: "ظرفیت ارسال پیامک سامانه برای این ماه به پایان رسیده است. لطفاً بعداً تلاش کنید یا با پشتیبانی تماس بگیرید.",
          dailySms: "سقف تعداد پیامک‌های امروز سامانه پر شده است. لطفاً فردا دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.",
          monthlySms: "سقف تعداد پیامک‌های این ماه سامانه پر شده است. لطفاً بعداً تلاش کنید یا با پشتیبانی تماس بگیرید.",
        };
        console.error("[send-otp] gateway quota exceeded:", result.errorCode, result.quotaType, result.errorMessage);
        return res.status(503).json({
          success: false,
          error: (result.quotaType && quotaMessages[result.quotaType]) ||
            "امکان ارسال پیامک در حال حاضر مقدور نیست. لطفاً بعداً تلاش کنید یا با پشتیبانی تماس بگیرید.",
        });
      }

      if (isRateLimited) {
        // Distinguish "you just asked for a code" (cooldown — tell the user
        // exactly how long to wait) from abuse-prevention limits.
        if (result.rateLimitScope === "cooldown" && result.retryAfterSeconds) {
          const waitSeconds = result.retryAfterSeconds;
          return res.status(429).json({
            success: false,
            error: `لطفاً ${waitSeconds} ثانیه صبر کنید و سپس مجدداً درخواست ارسال کد دهید.`,
            waitSeconds,
          });
        }
        const scopeMessages: Record<string, string> = {
          phone: "تعداد درخواست‌های ارسال کد برای این شماره بیش از حد مجاز است. بعداً دوباره تلاش کنید.",
          ip: "تعداد درخواست‌های ارسال کد از سمت شما بیش از حد مجاز است. بعداً دوباره تلاش کنید.",
          app: "حجم درخواست‌های سامانه در لحظه بیش از حد است. کمی بعد دوباره تلاش کنید.",
        };
        return res.status(429).json({
          success: false,
          error:
            (result.rateLimitScope && scopeMessages[result.rateLimitScope]) ||
            "تعداد درخواست‌های ارسال کد بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.",
          waitSeconds: result.resendAfter || 60,
        });
      }

      return res.status(502).json({
        success: false,
        error: `خطا در ارتباط با سامانهٔ پیامک: ${result.errorMessage || result.errorCode}`,
      });
    }

    await upsertOtp(phoneNumber, {
      code: "",
      e164,
      messageId: result.requestId,
      providerStatus: "gateway:sent",
    });

    return res.json({
      success: true,
      message: "کد تایید پیامکی با موفقیت ارسال گردید.",
      phoneNumber,
      e164,
      expiresIn: result.expiresIn ?? 120,
      isLive: true,
      messageId: result.requestId,
      provider: "gateway",
    });
  }

  // ----- Legacy in-app mode: generate here, send via IPPanel pattern -----
  // Generate 5-digit secure OTP (crypto-random, not guessable)
  const code = String(crypto.randomInt(10000, 99999));

  // Send through IPPanel Pattern SMS API
  const sendResult = await sendIppanelPatternSms(phoneNumber, code);

  // Persist OTP with 120 seconds lifetime (one active row per number)
  await upsertOtp(phoneNumber, {
    code,
    e164,
    messageId: sendResult.messageId,
    providerStatus: sendResult.success ? "sent" : "failed",
  });

  if (!sendResult.success && sendResult.isLive) {
    return res.status(500).json({
      success: false,
      error: `خطا در ارسال پیامک با وب‌سرویس پیامک: ${sendResult.error}`,
    });
  }

  return res.json({
    success: true,
    message: "کد تایید پیامکی با موفقیت از طریق سامانه پیام کوتاه ارسال گردید.",
    phoneNumber,
    e164,
    expiresIn: 120,
    isLive: sendResult.isLive,
    messageId: sendResult.messageId,
    // SECURITY: devCode is only exposed when explicitly enabled via ALLOW_DEV_OTP=true.
    // Never enable this in production.
    devCode: ALLOW_DEV_OTP ? code : undefined,
  });
});

// Verify OTP and Authenticate / Register User
app.post("/api/v1/auth/verify-otp", rateLimiter(25, 60000), async (req, res) => {
  let { phoneNumber, code, firstName, lastName, email, isRegister } = req.body || {};

  if (!phoneNumber || !code) {
    return res.status(400).json({ error: "شماره تلفن همراه و کد تایید ۵ رقمی الزامی است" });
  }

  phoneNumber = normalizeIranianMobile(sanitizeInput(String(phoneNumber)));
  const sanitizedCode = sanitizeInput(String(code)).replace(/\D/g, "");

  // Which door is this verification coming from? (public site vs /admin portal)
  const scope = parseAuthScope((req.body || {}).scope);

  if (!isValidIranianMobile(phoneNumber)) {
    return res.status(400).json({ error: "فرمت شماره همراه وارد شده معتبر نیست (مثال: 09123456789)" });
  }

  // Portal split is enforced BEFORE the code is touched, so a wrong-door attempt
  // never burns the OTP the user still needs in the correct door.
  // Same answer as a wrong code, so the door check reveals nothing.
  const scopedAccount = await findAccountByPhone(phoneNumber);
  if (
    (scope === "staff" && (!scopedAccount || !isStaffRole(scopedAccount.role))) ||
    (scope === "customer" && scopedAccount && isStaffRole(scopedAccount.role))
  ) {
    return res.status(400).json({ error: "کد تایید ارسال نشده یا منقضی گردیده است. لطفاً مجدداً درخواست ارسال کد دهید." });
  }

  await cleanupExpiredOtps();

  const entry = await getOtp(phoneNumber);
  const now = Date.now();

  // ----- Gateway mode: the gateway owns codes, attempts and single-use consumption -----
  if (isGatewayConfigured()) {
    if (!entry?.messageId) {
      return res.status(400).json({ error: "کد تایید ارسال نشده یا منقضی گردیده است. لطفاً مجدداً درخواست ارسال کد دهید." });
    }

    const result = await gatewayVerifyOtp(formatToE164Iranian(phoneNumber), entry.messageId, sanitizedCode);

    if (!result.verified) {
      const messages: Record<string, string> = {
        OTP_INVALID: "کد تایید وارد شده نادرست است.",
        OTP_EXPIRED: "کد تایید منقضی شده است. لطفاً مجدداً کد درخواست کنید.",
        OTP_MAX_ATTEMPTS: "تعداد تلاش‌های ناموفق بیش از حد مجاز بود. لطفاً کد جدید درخواست دهید.",
      };
      const message =
        messages[result.errorCode || ""] ||
        result.errorMessage ||
        `خطا در بررسی کد تایید: ${result.errorCode || "خطای ناشناخته"}`;
      const isBusinessError = result.status === 200;
      if (result.errorCode === "OTP_EXPIRED" || result.errorCode === "OTP_MAX_ATTEMPTS") {
        await deleteOtp(phoneNumber);
      }
      return res.status(isBusinessError ? 400 : 502).json({ error: message });
    }

    // Verified: consume the request_id so it cannot be replayed, but KEEP the
    // row so its lastSentAt preserves the resend cooldown locally. Otherwise
    // the next send-otp call would hit the gateway only to be told "wait Ns"
    // — and with the row present the user gets that precise wait time up front.
    await upsertOtp(phoneNumber, {
      code: "",
      e164: entry.e164 || formatToE164Iranian(phoneNumber),
      messageId: undefined,
      providerStatus: "gateway:verified",
    });
  } else {
    // ----- Legacy in-app mode: compare against the locally stored code -----
    // SECURITY: verification always requires a real OTP that was actually sent
    // to the user's phone. No bypass codes or demo shortcuts exist.
    if (!entry) {
      return res.status(400).json({ error: "کد تایید ارسال نشده یا منقضی گردیده است. لطفاً مجدداً درخواست ارسال کد دهید." });
    }

    if (entry.expiresAt.getTime() < now) {
      await deleteOtp(phoneNumber);
      return res.status(400).json({ error: "کد تایید منقضی شده است (اعتبار ۲ دقیقه به پایان رسید). لطفاً مجدداً کد درخواست کنید." });
    }

    if (entry.attempts >= 5) {
      await deleteOtp(phoneNumber);
      return res.status(400).json({ error: "تعداد تلاش‌های ناموفق بیش از حد مجاز بود. لطفاً کد جدید درخواست دهید." });
    }

    if (entry.code !== sanitizedCode) {
      // Persist the failed attempt counter in the DB (atomic increment)
      await db
        .update(otpCodes)
        .set({ attempts: sql`${otpCodes.attempts} + 1` })
        .where(eq(otpCodes.phoneNumber, phoneNumber));
      const remaining = 4 - entry.attempts;
      return res.status(400).json({
        error: `کد تایید وارد شده نادرست است (${remaining} تلاش باقیمانده).`,
        remainingAttempts: remaining,
      });
    }

    // Success: delete entry so code cannot be reused (multi-instance safe:
    // the row is gone for every instance the moment this commits)
    await deleteOtp(phoneNumber);
  }

  try {
    const authenticatedUser = await db.transaction(async (tx) => {
    // Serialize account creation for this verified number across instances.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${phoneNumber}))`);
    const userList = await tx.select().from(users).where(eq(users.phoneNumber, phoneNumber));
    let user = userList[0];

    if (!user) {
      const uid = "user-" + randId(11 - 2);

      // SECURITY: new users are always plain customers. Operator/admin roles
      // must be granted manually in the database by an existing administrator.
      const newUser = {
        uid,
        phoneNumber,
        email: email ? sanitizeInput(email) : null,
        firstName: firstName ? sanitizeInput(firstName) : "کاربر",
        lastName: lastName ? sanitizeInput(lastName) : "امیرانت",
        role: "customer" as const,
        dateJoined: new Date().toLocaleDateString("fa-IR"),
        walletBalance: 0,
      };
      const result = await tx.insert(users).values(newUser).returning();
      user = result[0];
      await rewardReferral(tx, req, user.uid);
    } else if (isRegister && (firstName || lastName)) {
      const updateData: any = {};
      if (firstName) updateData.firstName = sanitizeInput(firstName);
      if (lastName) updateData.lastName = sanitizeInput(lastName);
      if (email) updateData.email = sanitizeInput(email);
      await tx.update(users).set(updateData).where(eq(users.uid, user.uid));
      user = { ...user, ...updateData };
    }
    return user;
    });
    const user = authenticatedUser;
    res.clearCookie('amirant_referral', { path: '/' });

    // Issue a real server-side session token (7-day TTL)
    const sessionToken = generateSessionToken();
    await db.insert(sessions).values({
      token: sessionToken,
      userId: user.uid,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });

    res.json({
      success: true,
      message: "ورود با موفقیت انجام شد",
      user: {
        id: user.uid,
        phoneNumber: user.phoneNumber,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        dateJoined: user.dateJoined,
        walletBalance: user.walletBalance || 0,
        nationalId: user.nationalId || "",
        address: user.address || "",
        postalCode: user.postalCode || "",
        gender: user.gender || '', birthDate: user.birthDate || '', occupation: user.occupation || '',
      },
      token: {
        accessToken: sessionToken,
        refreshToken: sessionToken,
      },
    });
  } catch (err) {
    console.error("Verify OTP Error:", err);
    res.status(500).json({ error: "خطا در برقراری ارتباط با پایگاه داده" });
  }
});

// SECURITY NOTE: The legacy POST /api/v1/auth/login endpoint (login with just a
// phone number, no OTP) has been removed — it allowed anyone to impersonate any
// account. All authentication now flows through the OTP endpoints above.

// Current session introspection (used by the SPA to restore login state)
app.get("/api/v1/auth/me", authenticate, async (req, res) => {
  const u = (req as any).authUser;
  res.json({
    user: {
      id: u.uid,
      phoneNumber: u.phoneNumber,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      role: u.role,
      dateJoined: u.dateJoined,
      walletBalance: u.walletBalance || 0,
      nationalId: u.nationalId || "",
      address: u.address || "",
      postalCode: u.postalCode || "",
      gender: u.gender || '', birthDate: u.birthDate || '', occupation: u.occupation || '',
    },
  });
});

// Logout: revokes the presented session token
app.post("/api/v1/auth/logout", authenticate, async (req, res) => {
  try {
    await db.delete(sessions).where(eq(sessions.token, (req as any).authToken));
  } catch (err) {
    console.error("Logout error:", err);
  }
  res.json({ success: true, message: "با موفقیت خارج شدید" });
});

app.post("/api/v1/auth/register", rateLimiter(10, 60000), async (req, res) => {
  // All new accounts must pass the same OTP flow before referral rewards.
  res.status(410).json({ error: 'برای ثبت‌نام، ابتدا کد پیامکی درخواست کنید و شماره همراه را تأیید کنید.' });
});

// 2. Public case tracking (no login required)
// The landing page advertises «استعلام برخط بدون نیاز به ورود», so this endpoint
// exists for guests. It deliberately exposes ONLY the progress picture: no form
// data, no documents, no chat, and the applicant name is masked.
function maskApplicantName(name: string): string {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => (part.length <= 1 ? part : part[0] + "•".repeat(Math.min(part.length - 1, 5))))
    .join(" ");
}

async function buildPublicTracking(target: typeof serviceRequests.$inferSelect) {
  const svc = (await db.select().from(services).where(eq(services.id, target.serviceId)))[0];
  const timeline = Array.isArray(target.timeline) ? (target.timeline as any[]) : [];
  const last = timeline[timeline.length - 1];

  return {
    trackingCode: target.trackingCode,
    serviceTitle: svc?.title || "خدمت اداری",
    customerName: maskApplicantName(target.customerName),
    status: target.status,
    submittedAt: target.createdAt,
    updatedAt: target.updatedAt,
    timeline: timeline.map((t, idx) => ({
      phase: t?.title || t?.status || "به‌روزرسانی پرونده",
      done: idx < timeline.length - 1,
      timestamp: t?.timestamp || "",
    })),
    notes: last?.description || "",
  };
}

app.get("/api/v1/track/:code", rateLimiter(20, 60000), async (req, res) => {
  const code = sanitizeInput(String(req.params.code || "")).trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "کد پیگیری پرونده را وارد کنید." });
  }

  try {
    // Case-insensitive match in SQL (never load the whole table per guess).
    // Accept codes typed without the "AM-" prefix too.
    const wanted = /^\d{8}$/.test(code) ? `AM-${code}` : code;
    if (!/^[A-Z0-9-]{4,32}$/.test(wanted)) {
      return res.status(404).json({ error: "پرونده‌ای با کد پیگیری وارد شده یافت نشد." });
    }
    const rows = await db.select().from(serviceRequests).where(sql`upper(${serviceRequests.trackingCode}) = ${wanted}`).limit(1);
    const target: (typeof rows)[number] | undefined = rows[0];

    if (!target) {
      return res.status(404).json({ error: "پرونده‌ای با کد پیگیری وارد شده یافت نشد." });
    }

    res.json({ tracking: await buildPublicTracking(target) });
  } catch (err) {
    console.error("Public Tracking Error:", err);
    res.status(500).json({ error: "خطا در استعلام وضعیت پرونده" });
  }
});

// 2. Services APIs
app.get("/api/v1/services", async (req, res) => {
  try {
    const servicesList = await db.select().from(services);
    const categories = Array.from(new Set(servicesList.map((s) => s.category)));
    res.json({ services: servicesList, categories });
  } catch (err) {
    console.error("Get Services Error:", err);
    res.status(500).json({ error: "خطا در دریافت لیست خدمات" });
  }
});

app.post("/api/v1/services", authenticate, requireRole("admin"), async (req, res) => {
  const { title, description, price, estCompletionDays, category, requiredDocuments, formSchema, icon } = req.body;
  const schemaError = validateFormSchema(formSchema ?? []);
  if (schemaError) return res.status(400).json({ error: schemaError });
  if (!title || !description || !price || !category) {
    return res.status(400).json({ error: "فیلدهای اجباری پر نشده‌اند" });
  }

  try {
    const id = "serv-" + randId(11 - 2);
    const newService = {
      id,
      title,
      description,
      price: Number(price),
      estCompletionDays: Number(estCompletionDays || 3),
      category,
      requiredDocuments: requiredDocuments || [],
      formSchema: formSchema || [],
      isActive: true,
      icon: icon || "Briefcase",
    };

    await db.insert(services).values(newService);
    res.json({ message: "خدمت جدید با موفقیت اضافه شد", service: newService });
  } catch (err) {
    console.error("Post Service Error:", err);
    res.status(500).json({ error: "خطا در ذخیره خدمت جدید" });
  }
});

app.put("/api/v1/services/:id", authenticate, requireRole("admin"), async (req, res) => {
  const { id } = req.params;
  if (req.body.formSchema !== undefined) {
    const schemaError = validateFormSchema(req.body.formSchema);
    if (schemaError) return res.status(400).json({ error: schemaError });
  }
  // Only known, editable columns: never pass the raw body to .set().
  const editable = ["title", "description", "price", "estCompletionDays", "category", "requiredDocuments", "formSchema", "isActive", "icon"] as const;
  const patch: Record<string, unknown> = {};
  for (const key of editable) if (req.body?.[key] !== undefined) patch[key] = req.body[key];
  if (patch.price !== undefined) {
    const p = Number(patch.price);
    if (!Number.isSafeInteger(p) || p < 0) return res.status(400).json({ error: "مبلغ خدمت معتبر نیست." });
    patch.price = p;
  }
  if (patch.estCompletionDays !== undefined) patch.estCompletionDays = Math.max(1, Number(patch.estCompletionDays) || 1);
  if (patch.isActive !== undefined) patch.isActive = patch.isActive === true;
  if (Object.keys(patch).length === 0) return res.status(400).json({ error: "تغییری ارسال نشده است." });
  try {
    await db.update(services).set(patch).where(eq(services.id, id));
    const updated = await db.select().from(services).where(eq(services.id, id));
    if (updated.length === 0) {
      return res.status(404).json({ error: "خدمت یافت نشد" });
    }
    res.json({ message: "خدمت با موفقیت ویرایش شد", service: updated[0] });
  } catch (err) {
    console.error("Put Service Error:", err);
    res.status(500).json({ error: "خطا در ویرایش خدمت" });
  }
});

app.delete("/api/v1/services/:id", authenticate, requireRole("admin"), async (req, res) => {
  const { id } = req.params;
  try {
    await db.delete(services).where(eq(services.id, id));
    res.json({ message: "خدمت با موفقیت حذف شد" });
  } catch (err) {
    console.error("Delete Service Error:", err);
    res.status(500).json({ error: "خطا در حذف خدمت" });
  }
});

// 3. Requests APIs
app.get("/api/v1/requests", authenticate, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    // SECURITY: staff see all cases; customers only ever see their own.
    // The scope filter is pushed into SQL so we never load the whole table.
    const me = (req as any).authUser;
    const requestsList = me.role === "admin" || me.role === "operator"
      ? await db.select().from(serviceRequests)
      : await db.select().from(serviceRequests).where(eq(serviceRequests.customerId, me.uid));
    const formatted = requestsList.map((r) => {
      const finalDoc = (r.formData as any)?._finalDocument || (r.documents as any[])?.find((d: any) => d.isFinalResult || d.id?.startsWith('doc-res-'));
      const review = (r.formData as any)?._review;

      return {
        id: r.id,
        trackingCode: r.trackingCode,
        serviceId: r.serviceId,
        customerId: r.customerId,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        operatorId: r.operatorId || undefined,
        status: r.status as any,
        currentStep: r.currentStep,
        formData: r.formData as Record<string, string>,
        documents: (r.documents as UploadedFile[]).map(doc => ({ ...doc, name: readableFileName(doc.name) })),
        timeline: r.timeline as TimelineEvent[],
        messages: r.messages as Message[],
        invoice: r.invoice as Invoice | undefined,
        paymentTrackingCode: r.paymentTrackingCode || undefined,
        finalDocument: finalDoc || undefined,
        review: review || undefined,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      };
    });
    res.json({ requests: formatted });
  } catch (err) {
    console.error("Get Requests Error:", err);
    res.status(500).json({ error: "خطا در دریافت پرونده‌ها و درخواست‌ها" });
  }
});

app.post("/api/v1/requests", authenticate, async (req, res) => {
  const { serviceId, customerId, formData, discountCode } = req.body;
  if (!serviceId || !customerId) {
    return res.status(400).json({ error: "اطلاعات ناقص است" });
  }

  try {
    let serviceList = await db.select().from(services).where(eq(services.id, serviceId));
    let service: (typeof serviceList)[number] | undefined = serviceList[0];
    if (!service) {
      const allServices = await db.select().from(services);
      service = allServices.find((s) => s.id === serviceId || s.title === serviceId);
    }

    if (!service || !service.isActive) {
      return res.status(404).json({ error: "خدمت مورد نظر در سامانه یافت نشد" });
    }

    const validation = validateFormData(service.formSchema as Service['formSchema'], formData);
    if (Object.keys(validation.errors).length) {
      return res.status(400).json({ error: Object.values(validation.errors)[0], fieldErrors: validation.errors });
    }

    // SECURITY: the case owner is always the authenticated caller. Operators
    // and admins may file on behalf of a customer; customers only for themselves.
    const me = (req as any).authUser;
    const isStaff = me.role === "admin" || me.role === "operator";
    const onBehalfId = isStaff && customerId && customerId !== me.uid ? customerId : me.uid;

    const customerList = await db.select().from(users).where(eq(users.uid, onBehalfId));
    let customer = customerList[0];

    if (!customer) {
      const byPhone = await db.select().from(users).where(eq(users.phoneNumber, onBehalfId));
      if (byPhone[0]) {
        customer = byPhone[0];
      } else if (isStaff) {
        return res.status(404).json({ error: "کاربر مورد نظر برای ثبت پرونده یافت نشد" });
      } else {
        // Self-heal the authenticated account's own record if it is missing.
        const [inserted] = await db.insert(users).values({
          uid: me.uid,
          phoneNumber: me.phoneNumber,
          firstName: me.firstName,
          lastName: me.lastName,
          role: me.role,
          dateJoined: new Date().toLocaleDateString("fa-IR"),
          walletBalance: 0,
        }).returning();
        customer = inserted;
      }
    }

    const trackingCode = "AM-" + crypto.randomInt(10000000, 99999999).toString();
    const invoiceNum = "INV-" + crypto.randomInt(10000, 99999).toString();
    const id = "req-" + randId(11 - 2);
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    const newRequest = {
      id,
      trackingCode,
      serviceId: service.id,
      customerId: customer.uid,
      customerName: `${customer.firstName} ${customer.lastName}`,
      customerPhone: customer.phoneNumber,
      status: "pending",
      currentStep: 2, // Proceed to document upload
      formData: validation.values,
      documents: [],
      timeline: [
        {
          id: "t-" + randId(7 - 2),
          status: "pending",
          title: "ثبت اولیه اطلاعات درخواست",
          description: `اطلاعات فرم برای خدمت «${service.title}» تکمیل گردید. در انتظار بارگذاری مدارک.`,
          timestamp,
        },
      ],
      messages: [],
      invoice: {
        id: "inv-" + randId(7 - 2),
        invoiceNumber: invoiceNum,
        amount: service.price,
        status: "unpaid" as const,
        created_at: timestamp,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    try {
      await db.transaction(async (tx) => {
        const quote = await quoteDiscount(tx, discountCode, service.id, service.price, customer.uid);
        Object.assign(newRequest.invoice, quote);
        await tx.insert(serviceRequests).values(newRequest);
        if (quote.discountCode) await tx.insert(discountUses).values({ requestId: id, code: quote.discountCode, userId: customer.uid, amount: quote.discountAmount });
      });
    } catch (error) {
      if (discountCode && error instanceof Error && !('code' in error)) return res.status(400).json({ error: error.message });
      throw error;
    }

    // Attach any pre-uploaded files (uploaded before the case existed) to it
    const pendingFileIds = Array.isArray(formData?.__pendingFileIds)
      ? formData.__pendingFileIds.filter((v: any) => typeof v === "string" && v.length > 0)
      : [];
    if (pendingFileIds.length > 0) {
      await db
        .update(caseFiles)
        .set({ requestId: id })
        .where(and(eq(caseFiles.uploadedBy, me.uid), inArray(caseFiles.id, pendingFileIds), isNull(caseFiles.requestId)));
    }

    res.json({ message: "درخواست با موفقیت ثبت شد", request: newRequest });
  } catch (err) {
    console.error("Create Request Error:", err);
    res.status(500).json({ error: "خطا در ثبت و آغاز پرونده جدید" });
  }
});

// Update Wizard Step & Upload Documents
app.post("/api/v1/requests/:id/documents", authenticate, async (req, res) => {
  const { id } = req.params;
  const { documents } = req.body || {};

  try {
    const outcome = await db.transaction(async tx => {
    const reqList = await tx.select().from(serviceRequests).where(eq(serviceRequests.id, id)).for('update');
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    if (!canAccessRequest((req as any).authUser, targetReq)) {
      return res.status(403).json({ error: "شما به این پرونده دسترسی ندارید." });
    }

    if (!['pending', 'waiting_for_documents', 'under_review', 'in_progress'].includes(targetReq.status)) {
      return res.status(409).json({ error: "امکان تغییر مدارک این پرونده بسته شده وجود ندارد." });
    }
    if (!Array.isArray(documents) || documents.length === 0 || documents.length > 20 ||
        documents.some((doc: any) => !doc || typeof doc.name !== 'string' || !doc.name.trim() ||
          typeof doc.url !== 'string' || !/^\/api\/v1\/files\/[a-zA-Z0-9_-]+$/.test(doc.url))) {
      return res.status(400).json({ error: "فهرست مدارک ارسالی معتبر نیست." });
    }
    const existingDocs = targetReq.documents as any[];
    const replacementIds = documents.map((doc: any) => doc.replaceDocumentId).filter(Boolean);
    if (new Set(replacementIds).size !== replacementIds.length || replacementIds.some((docId: unknown) =>
      !existingDocs.some(doc => doc.id === docId && doc.uploadedBy === targetReq.customerId &&
        !doc.isFinalResult && !doc.id.startsWith('doc-res-') && doc.url !== (targetReq.formData as any)?._finalDocument?.url))) {
      return res.status(400).json({ error: "مدرک انتخاب‌شده برای جایگزینی معتبر نیست." });
    }
    const me = (req as any).authUser;
    for (const doc of documents) {
      const [file] = await tx.select({ uploadedBy: caseFiles.uploadedBy, requestId: caseFiles.requestId })
        .from(caseFiles).where(eq(caseFiles.id, doc.url.split('/').pop())).for('update');
      if (!file || file.uploadedBy !== me.uid || (file.requestId && file.requestId !== id)) {
        return res.status(403).json({ error: "فایل بارگذاری‌شده معتبر نیست یا به شما تعلق ندارد." });
      }
    }

    const uploadedDocs = documents.map((doc: any) => ({
      id: "doc-" + randId(11 - 2),
      name: doc.name,
      docName: existingDocs.find(existing => existing.id === doc.replaceDocumentId)?.docName || (typeof doc.docName === 'string' ? sanitizeInput(doc.docName).slice(0, 200) : undefined),
      // The URL must reference a real stored file (pre-uploaded via /api/v1/uploads)
      url: doc.url,
      fileType: doc.fileType || "image/jpeg",
      size: doc.size || "1.2 MB",
      status: "pending" as const,
      uploadedBy: targetReq.customerId,
    }));

    const updatedDocuments = existingDocs.map(existing => {
      const index = documents.findIndex((doc: any) => doc.replaceDocumentId === existing.id);
      return index >= 0 ? uploadedDocs[index] : existing;
    }).concat(uploadedDocs.filter((_: unknown, index: number) => !documents[index].replaceDocumentId));
    const nextStatus = targetReq.status === 'waiting_for_documents' && !updatedDocuments.some(doc => doc.status === 'rejected')
      ? ((targetReq.invoice as any)?.status === 'paid' ? 'under_review' : 'pending') : targetReq.status;
    const nextStep = targetReq.status === 'pending' ? Math.max(targetReq.currentStep, 3) : targetReq.currentStep;
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + randId(7 - 2),
        status: nextStatus,
        title: replacementIds.length ? "اصلاح و بارگذاری مجدد مدارک" : "بارگذاری مدارک هویتی و فنی",
        description: `تعداد ${uploadedDocs.length} مدرک ثبت شد. ${nextStatus === 'pending' ? 'درخواست در انتظار بازبینی و پرداخت است.' : nextStatus === 'waiting_for_documents' ? 'سایر مدارک ناقص نیز باید اصلاح شوند.' : 'مدارک برای بررسی کارشناس ارسال شد.'}`,
        timestamp,
      },
    ];

    await tx
      .update(serviceRequests)
      .set({
        documents: updatedDocuments,
        currentStep: nextStep,
        status: nextStatus,
        timeline: updatedTimeline,
        updatedAt: timestamp,
      })
      .where(eq(serviceRequests.id, id));

    const updatedReq = {
      ...targetReq,
      documents: updatedDocuments,
      currentStep: nextStep,
      status: nextStatus,
      timeline: updatedTimeline,
      updatedAt: timestamp,
    };

    for (const doc of uploadedDocs) {
      await tx.update(caseFiles).set({ requestId: id }).where(eq(caseFiles.id, doc.url.split('/').pop()!));
    }
    return updatedReq;
    });
    if (!res.headersSent) res.json({ message: "مدارک با موفقیت ثبت گردید", request: outcome });
  } catch (err) {
    console.error("Upload Documents Error:", err);
    res.status(500).json({ error: "خطا در ثبت مدارک آپلود شده" });
  }
});

// ----------------------------------------------------
// ZARINPAL PAYMENT GATEWAY INTEGRATION (API v4)
// ----------------------------------------------------
// SECURITY: the merchant ID must come from the environment — no hardcoded
// default, and no simulation is possible in production builds.
const ZARINPAL_MERCHANT_ID = process.env.ZARINPAL_MERCHANT_ID || "";
const PAYMENTS_CONFIGURED = !!ZARINPAL_MERCHANT_ID;
const IS_PRODUCTION = process.env.NODE_ENV === "production";
// Sandbox requires an explicit env opt-in and is force-disabled in production.
const ZARINPAL_SANDBOX = process.env.ZARINPAL_SANDBOX === "true" && !IS_PRODUCTION;

const ZARINPAL_API_HOST = ZARINPAL_SANDBOX ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
const ZARINPAL_START_PAY = ZARINPAL_SANDBOX ? "https://sandbox.zarinpal.com/pg/StartPay" : "https://payment.zarinpal.com/pg/StartPay";

interface ZarinpalSession {
  authority: string;
  amount: number; // in Tomans (IRT)
  description: string;
  type: "request" | "wallet";
  targetId: string; // request.id or user.uid
  userId: string;
  customerPhone?: string;
  customerName?: string;
  callbackUrl: string;
  status: "pending" | "verified" | "failed";
  refId?: string;
  cardPan?: string;
  fee?: number;
  createdAt: number;
}
// ZarinPal payment sessions are persisted in the `payment_sessions` table so
// multi-instance serverless deployments share the same settlement state.
const PAYMENT_SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

let lastPaymentCleanup = 0;
async function cleanupExpiredPaymentSessions() {
  if (Date.now() - lastPaymentCleanup < 5 * 60 * 1000) return;
  lastPaymentCleanup = Date.now();
  try {
    // Only abandoned PENDING sessions expire. Verified ones are the record that
    // an authority was already settled and must never be deleted.
    await db.delete(paymentSessions).where(and(eq(paymentSessions.status, "pending"), lt(paymentSessions.expiresAt, new Date())));
  } catch (err) {
    console.error("Payment session cleanup error:", err);
  }
}

async function createPaymentSession(session: {
  authority: string;
  amount: number;
  description: string;
  type: "request" | "wallet";
  targetId: string;
  userId: string;
  customerPhone?: string;
  callbackUrl: string;
}): Promise<void> {
  await db.insert(paymentSessions).values({
    authority: session.authority,
    amount: session.amount,
    description: session.description,
    type: session.type,
    targetId: session.targetId,
    userId: session.userId,
    customerPhone: session.customerPhone || null,
    callbackUrl: session.callbackUrl,
    status: "pending",
    expiresAt: new Date(Date.now() + PAYMENT_SESSION_TTL_MS),
  });
}

// Fetch a payment session row mapped to the legacy ZarinpalSession shape.
async function getPaymentSession(authority: string): Promise<ZarinpalSession | null> {
  const rows = await db.select().from(paymentSessions).where(eq(paymentSessions.authority, authority));
  const row = rows[0];
  if (!row) return null;
  return {
    authority: row.authority,
    amount: row.amount,
    description: row.description,
    type: row.type as "request" | "wallet",
    targetId: row.targetId,
    userId: row.userId,
    customerPhone: row.customerPhone || undefined,
    callbackUrl: row.callbackUrl || "",
    status: row.status as "pending" | "verified" | "failed",
    refId: row.refId || undefined,
    cardPan: row.cardPan || undefined,
    createdAt: row.createdAt ? new Date(row.createdAt).getTime() : Date.now(),
  };
}

async function updatePaymentSession(authority: string, fields: {
  status?: "pending" | "verified" | "failed";
  refId?: string;
  cardPan?: string;
}): Promise<void> {
  await db
    .update(paymentSessions)
    .set(fields)
    .where(eq(paymentSessions.authority, authority));
}

// Atomic anti-replay guard: flips pending -> verified in one UPDATE. Returns
// true only for the single request that wins the transition.
async function claimPaymentSession(authority: string): Promise<boolean> {
  const result = await db
    .update(paymentSessions)
    .set({ status: "verified" })
    .where(and(eq(paymentSessions.authority, authority), eq(paymentSessions.status, "pending")))
    .returning({ authority: paymentSessions.authority });
  return result.length > 0;
}

// Calls ZarinPal /pg/v4/payment/verify.json. The ONLY source of truth for a
// successful payment. Network/timeout errors return ok:false — callers must
// fail closed (never mark anything as paid on uncertainty).
async function zarinpalVerify(authority: string, amount: number): Promise<{ ok: boolean; refId?: string; cardPan?: string; code: number }> {
  try {
    const response = await fetch(`${ZARINPAL_API_HOST}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        merchant_id: ZARINPAL_MERCHANT_ID,
        amount,
        authority,
      }),
      signal: AbortSignal.timeout(6000),
    });
    const resJson: any = await response.json().catch(() => null);
    if (resJson && resJson.data && (resJson.data.code === 100 || resJson.data.code === 101)) {
      return {
        ok: true,
        refId: String(resJson.data.ref_id || ""),
        cardPan: resJson.data.card_pan || undefined,
        code: resJson.data.code,
      };
    }
    return { ok: false, code: resJson?.errors?.code || -51 };
  } catch (e) {
    console.error("ZarinPal verify network error:", e);
    return { ok: false, code: -99 }; // -99 = network failure → fail closed
  }
}

// 1. ZarinPal Config info
app.get("/api/v1/payment/zarinpal/config", (req, res) => {
  res.json({
    configured: PAYMENTS_CONFIGURED,
    isSandbox: ZARINPAL_SANDBOX,
    currency: "IRT",
    gatewayTitle: "درگاه پرداخت الکترونیک زرین‌پال و شاپرک",
    supportPhone: "021-88776655",
  });
});

// 2. Request Payment from ZarinPal (API v4 POST /pg/v4/payment/request.json)
app.post("/api/v1/payment/zarinpal/request", authenticate, rateLimiter(20, 60000), async (req, res) => {
  const { type, targetId, amount, mobile, email } = req.body || {};
  const me = (req as any).authUser;
  let numAmount = Number(amount);
  if (type === "wallet" && (!Number.isSafeInteger(numAmount) || numAmount < 10000 || numAmount > 500000000)) {
    return res.status(400).json({ error: "مبلغ شارژ باید بین ۱۰٬۰۰۰ تا ۵۰۰٬۰۰۰٬۰۰۰ تومان باشد." });
  }
  if (type !== 'wallet') {
    const [target] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, String(targetId || '')));
    if (!target || target.customerId !== me.uid) return res.status(403).json({ error: 'دسترسی به فاکتور مجاز نیست.' });
    if (['cancelled', 'rejected', 'completed'].includes(target.status)) return res.status(400).json({ error: 'این پرونده قابل پرداخت نیست.' });
    const invoice = target.invoice as Invoice | null;
    if (!invoice || invoice.status !== 'unpaid') return res.status(400).json({ error: 'فاکتور قابل پرداخت نیست.' });
    numAmount = invoice.amount;
  }

  if (!numAmount || numAmount <= 0) {
    return res.status(400).json({ error: "مبلغ ارسالی نامعتبر است" });
  }

  // SECURITY: without a configured gateway, real payments are impossible.
  // Simulation (A000 authorities) only exists in non-production environments.
  if (!PAYMENTS_CONFIGURED && IS_PRODUCTION) {
    return res.status(503).json({ error: "درگاه پرداخت هنوز پیکربندی نشده است. لطفاً بعداً تلاش کنید." });
  }
  const allowSimulation = !PAYMENTS_CONFIGURED;

   const desc = (type === "wallet" ? "افزایش اعتبار کیف پول الکترونیکی - پیشخوان امیرانت" : `پرداخت هزینه پرونده اداری - پیشخوان امیرانت`);
  // The callback is always our own URL (never caller supplied). The session
  // row, not these query params, decides what gets settled.
  const appUrl = process.env.APP_URL || "";
  const origin = /^https?:\/\//.test(appUrl) ? appUrl.replace(/\/+$/, "") : `${req.protocol}://${req.get("host")}`;
  const effectiveCallback = `${origin}/api/v1/payment/zarinpal/callback?type=${type === "wallet" ? "wallet" : "request"}&targetId=${encodeURIComponent(String(targetId || ""))}`;

  let authority = "";
  let paymentUrl = "";
  let isSimulated = false;

  try {
    // Attempt real call to ZarinPal v4 API
    const response = await fetch(`${ZARINPAL_API_HOST}/pg/v4/payment/request.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        merchant_id: ZARINPAL_MERCHANT_ID,
        amount: numAmount,
        currency: "IRT",
        description: desc,
        callback_url: effectiveCallback,
        metadata: {
          mobile: mobile || undefined,
          email: email || undefined,
        },
      }),
      signal: AbortSignal.timeout(4000),
    });

    const resJson: any = await response.json().catch(() => null);

    if (resJson && resJson.data && resJson.data.code === 100 && resJson.data.authority) {
      authority = resJson.data.authority;
      paymentUrl = `${ZARINPAL_START_PAY}/${authority}`;
    } else {
      // Gateway refused the payment request — fail closed.
      const gatewayError = resJson?.errors?.message || resJson?.error?.message || "کد " + (resJson?.errors?.code || "نامشخص");
      if (!allowSimulation) {
        return res.status(502).json({ success: false, error: `درگاه زرین‌پال درخواست پرداخت را نپذیرفت (${gatewayError}).` });
      }
      authority = "A000" + Date.now().toString(36).toUpperCase() + randId(8 - 2).toUpperCase();
      paymentUrl = `${ZARINPAL_START_PAY}/${authority}`;
      isSimulated = true;
    }
  } catch (err: any) {
    // Network/timeout failure: never fabricate an authority in production.
    console.error("ZarinPal request error:", err);
    if (!allowSimulation) {
      return res.status(502).json({ success: false, error: "ارتباط با درگاه پرداخت برقرار نشد. لطفاً چند لحظه دیگر تلاش کنید." });
    }
    authority = "A000" + Date.now().toString(36).toUpperCase() + randId(8 - 2).toUpperCase();
    paymentUrl = `${ZARINPAL_START_PAY}/${authority}`;
    isSimulated = true;
  }

  // Persist the payment session so any instance can settle it
  await createPaymentSession({
    authority,
    amount: numAmount,
    description: desc,
    type: type === "wallet" ? "wallet" : "request",
    targetId: targetId || "",
    // SECURITY: wallet credit always lands on the authenticated caller's account
    userId: me.uid,
    customerPhone: mobile,
    callbackUrl: effectiveCallback,
  });

  res.json({
    success: true,
    authority,
    paymentUrl,
    amount: numAmount,
    description: desc,
    isSandbox: ZARINPAL_SANDBOX || isSimulated,
  });
});

// 3. Verify Payment in ZarinPal (API v4 POST /pg/v4/payment/verify.json)
app.post("/api/v1/payment/zarinpal/verify", authenticate, rateLimiter(20, 60000), async (req, res) => {
  const authority = String((req.body || {}).authority || "").trim();
  const me = (req as any).authUser;

  if (!authority || authority.length > 64) {
    return res.status(400).json({ error: "کد پیگیری Authority الزامی است" });
  }

  await cleanupExpiredPaymentSessions();

  // SECURITY: only an authority this server issued (and still holds) can be
  // settled. Amount, type and target ALWAYS come from the stored session,
  // never from the request body. Verified sessions are kept forever, so an
  // old authority can never be replayed (ZarinPal answers 101 for it).
  const session = await getPaymentSession(authority);
  if (!session) {
    return res.status(404).json({ success: false, error: "تراکنشی با این شناسه یافت نشد یا منقضی شده است." });
  }
  if (session.userId !== me.uid) {
    return res.status(403).json({ success: false, error: "این تراکنش متعلق به حساب کاربری شما نیست." });
  }
  if (session.status !== "pending") {
    return res.status(409).json({ success: false, error: "این تراکنش قبلاً تایید و تسویه شده است." });
  }

  const isSimulated = authority.startsWith("A000");
  if (isSimulated && (IS_PRODUCTION || PAYMENTS_CONFIGURED)) {
    return res.status(400).json({ success: false, code: -1, error: "شناسه تراکنش نامعتبر است." });
  }
  if (!isSimulated && !PAYMENTS_CONFIGURED) {
    return res.status(503).json({ success: false, error: "درگاه پرداخت هنوز پیکربندی نشده است." });
  }

  // FAIL CLOSED: the gateway (or nothing) is the only source of truth.
  // Code 101 ("already verified") is accepted ONLY because our own session is
  // still pending, i.e. an earlier verify reached ZarinPal but we crashed
  // before settling. That case can happen at most once per session.
  const verifyResult = isSimulated
    ? { ok: true, code: 100, refId: "ZP-SIM-" + crypto.randomInt(10000000, 99999999), cardPan: "" }
    : await zarinpalVerify(authority, session.amount);
  if (!verifyResult.ok) {
    return res.status(400).json({
      success: false,
      code: verifyResult.code,
      error: verifyResult.code === -99
        ? "ارتباط با درگاه زرین‌پال برقرار نشد و وضعیت پرداخت تایید نشد. در صورت کسر وجه، مبلغ طی ۷۲ ساعت به حساب شما بازمی‌گردد."
        : "تراکنش توسط درگاه زرین‌پال تایید نشد یا لغو گردید.",
    });
  }

  const refId = verifyResult.refId || "";
  const cardPan = verifyResult.cardPan || "";
  const amount = session.amount;
  const fmt = (n: number) => new Intl.NumberFormat("fa-IR").format(n);
  const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

  try {
    // Claim + credit/settle happen in ONE transaction: either all of it
    // commits or none of it does, and only one caller can win the claim.
    const outcome = await db.transaction(async (tx) => {
      const claimed = await tx
        .update(paymentSessions)
        .set({ status: "verified", refId, cardPan })
        .where(and(eq(paymentSessions.authority, authority), eq(paymentSessions.status, "pending")))
        .returning({ authority: paymentSessions.authority });
      if (claimed.length === 0) {
        return { status: 409, body: { success: false, error: "این تراکنش قبلاً تایید و تسویه شده است." } };
      }

      const creditWallet = async (title: string, description: string) => {
        const [credited] = await tx
          .update(users)
          .set({ walletBalance: sql`${users.walletBalance} + ${amount}` })
          .where(eq(users.uid, session.userId))
          .returning();
        if (!credited) throw new Error("payment owner account missing");
        await tx.insert(notifications).values({ id: "notif-" + randId(8), userId: session.userId, title, description, timestamp, read: false });
        return credited.walletBalance;
      };

      // A. Wallet top-up
      if (session.type === "wallet") {
        const walletBalance = await creditWallet(
          "شارژ موفق کیف پول از طریق زرین‌پال",
          `مبلغ ${fmt(amount)} تومان با شماره ارجاع ${refId} به کیف پول اضافه شد.`,
        );
        return {
          status: 200,
          body: { success: true, code: 100, refId, cardPan, walletBalance, addedAmount: amount, message: "کیف پول با موفقیت از طریق درگاه زرین‌پال شارژ شد." },
        };
      }

      // B. Invoice of a service request (target recorded at request time)
      const [targetReq] = await tx.select().from(serviceRequests).where(eq(serviceRequests.id, session.targetId)).for("update");
      if (!targetReq || targetReq.customerId !== session.userId) throw new Error("payment target mismatch");
      const invoice = (targetReq.invoice as any) || null;

      // The money arrived but the invoice can no longer take it (paid another
      // way meanwhile, cancelled, or the amount changed): never lose it, put
      // it in the customer's wallet instead.
      if (!invoice || invoice.status === "paid" || Number(invoice.amount) !== amount || ["cancelled", "rejected"].includes(targetReq.status)) {
        const walletBalance = await creditWallet(
          "واریز مبلغ پرداختی به کیف پول",
          `پرداخت ${fmt(amount)} تومانی (ارجاع ${refId}) برای پرونده «${targetReq.trackingCode}» قابل اعمال نبود و به کیف پول شما واریز شد.`,
        );
        return { status: 200, body: { success: true, code: 100, refId, cardPan, walletBalance, addedAmount: amount, message: "مبلغ پرداختی به کیف پول شما واریز شد." } };
      }

      const paidInvoice = { ...invoice, status: "paid", paid_at: timestamp, paymentMethod: "gateway" };
      const timeline = [
        ...(targetReq.timeline as any[]),
        {
          id: "t-" + randId(5),
          status: "under_review",
          title: "پرداخت موفق از طریق درگاه پرداخت الکترونیک زرین‌پال (شاپرک)",
          description: `هزینه خدمت به مبلغ ${fmt(amount)} تومان با شماره تراکنش شاپرک ${refId} تایید شد و پرونده به کارتابل کارشناس ارجاع گردید.`,
          timestamp,
        },
      ];
      const [updated] = await tx
        .update(serviceRequests)
        .set({ invoice: paidInvoice, paymentTrackingCode: refId, currentStep: 5, status: "under_review", operatorId: "user-op", timeline, updatedAt: timestamp })
        .where(eq(serviceRequests.id, targetReq.id))
        .returning();
      await tx.insert(notifications).values({
        id: "notif-" + randId(8),
        userId: targetReq.customerId,
        title: "تایید پرداخت درگاه زرین‌پال",
        description: `هزینه پرونده «${targetReq.trackingCode}» با شماره تراکنش ${refId} تایید و پرونده در نوبت بررسی قرار گرفت.`,
        timestamp,
        read: false,
      });
      return { status: 200, body: { success: true, code: 100, refId, cardPan, request: updated, message: "پرداخت پرونده با موفقیت در زرین‌پال تایید شد." } };
    });
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    // The gateway took the money but we could not settle: the session stays
    // pending, so retrying verify will settle it (ZarinPal then answers 101).
    console.error("Payment settle error:", err);
    return res.status(500).json({ success: false, error: "پرداخت تایید شد اما ثبت آن با خطا روبه‌رو شد. چند لحظه دیگر دوباره تلاش کنید؛ مبلغ از بین نمی‌رود." });
  }
});

// 4. Callback endpoint for ZarinPal redirect
app.get("/api/v1/payment/zarinpal/callback", (req, res) => {
  const q = req.query as Record<string, string>;
  // Everything reflected into the redirect is encoded; nothing here is trusted
  // (the verify endpoint settles strictly from the stored session).
  const enc = (v: unknown) => encodeURIComponent(String(v || "").slice(0, 80));
  if (q.Status !== "OK") {
    return res.redirect(`/?payment_result=failed&authority=${enc(q.Authority)}&status=${enc(q.Status || "NOK")}`);
  }
  res.redirect(`/?payment_result=success&authority=${enc(q.Authority)}&type=${q.type === "wallet" ? "wallet" : "request"}&targetId=${enc(q.targetId)}`);
});

// Submit Payment (Supports Gateway & Wallet deduction)
app.post("/api/v1/requests/:id/pay", authenticate, async (req, res) => {
  const { id } = req.params;
  const { paymentMethod, gatewayAuthority } = req.body || {};

  if (paymentMethod === 'wallet') {
    try {
      const result = await settleWalletRequest(id, (req as any).authUser);
      return res.status(result.status).json(result.body);
    } catch (error) {
      console.error('Wallet payment error:', error);
      return res.status(500).json({ error: 'خطا در پرداخت از کیف پول؛ دوباره تلاش کنید.' });
    }
  }

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    if (!canAccessRequest((req as any).authUser, targetReq)) {
      return res.status(403).json({ error: "شما به این پرونده دسترسی ندارید." });
    }

    const invoice = targetReq.invoice as any;
    // Already settled (the verify endpoint marks gateway payments paid): no-op.
    // Re-applying an old authority must never reopen a cancelled/refunded case.
    if (invoice?.status === "paid") {
      return res.json({ message: "پرداخت قبلاً ثبت شده است.", request: targetReq });
    }
    if (["cancelled", "rejected", "completed"].includes(targetReq.status)) {
      return res.status(400).json({ error: "این پرونده قابل پرداخت نیست." });
    }
    const invoiceAmount = Number(invoice?.amount || 0);
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    let payTracking = "";
    let timelineTitle = "";
    let timelineDesc = "";

    if (paymentMethod === "gateway") {
      // SECURITY: a gateway payment must be backed by a verified ZarinPal
      // session for THIS case, settled by this user. No proof → no invoice.
      if (!gatewayAuthority) {
        return res.status(400).json({ error: "شناسه تراکنش درگاه برای تایید پرداخت الزامی است." });
      }
      const gatewaySession = await getPaymentSession(String(gatewayAuthority));
      const isSimulatedDevPayment = String(gatewayAuthority).startsWith("A000") && !PAYMENTS_CONFIGURED;
      if (!isSimulatedDevPayment) {
        if (!gatewaySession || gatewaySession.status !== "verified" || gatewaySession.type !== "request") {
          return res.status(402).json({ error: "پرداخت تاییدشده‌ای در درگاه برای این پرونده یافت نشد. لطفاً ابتدا پرداخت را کامل کنید." });
        }
        if (gatewaySession.targetId !== id || gatewaySession.userId !== (req as any).authUser.uid) {
          return res.status(403).json({ error: "این تراکنش متعلق به این پرونده یا حساب کاربری شما نیست." });
        }
        if (Number(gatewaySession.amount) !== invoiceAmount) {
          return res.status(400).json({ error: "مبلغ تراکنش درگاه با فاکتور پرونده مطابقت ندارد." });
        }
      }

      payTracking = gatewaySession?.refId || ("PE-" + crypto.randomInt(10000000, 99999999));
      timelineTitle = "پرداخت آنلاین موفق و ارجاع به اپراتور";
      timelineDesc = `پرداخت هزینه خدمت با شماره تراکنش شاپرک ${payTracking} تایید شد و درخواست جهت بررسی مدارک به کارتابل اپراتور ارجاع گردید.`;
      if (invoice) {
        invoice.paymentMethod = "gateway";
      }
    } else {
      return res.status(400).json({ error: "روش پرداخت نامعتبر است." });
    }

    if (invoice) {
      invoice.status = "paid";
      invoice.paid_at = timestamp;
    }

    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + randId(7 - 2),
        status: "under_review",
        title: timelineTitle,
        description: timelineDesc,
        timestamp,
      },
    ];

    await db
      .update(serviceRequests)
      .set({
        invoice,
        paymentTrackingCode: payTracking,
        currentStep: 5,
        status: "under_review",
        operatorId: "user-op",
        timeline: updatedTimeline,
        updatedAt: timestamp,
      })
      .where(eq(serviceRequests.id, id));

    const updatedReq = {
      ...targetReq,
      invoice,
      paymentTrackingCode: payTracking,
      currentStep: 5,
      status: "under_review",
      operatorId: "user-op",
      timeline: updatedTimeline,
      updatedAt: timestamp,
    };

    res.json({ message: "پرداخت با موفقیت انجام شد", request: updatedReq });
  } catch (err) {
    console.error("Payment API Error:", err);
    res.status(500).json({ error: "خطا در پردازش پرداخت" });
  }
});

// Customers may cancel (with a full refund) only before an operator starts the
// actual work. Staff can cancel at any stage through the status endpoint.
const CUSTOMER_CANCELLABLE = ["pending", "waiting_for_documents", "under_review"];

// Refunds a paid, not-yet-refunded invoice to the customer's wallet INSIDE the
// caller's transaction. The request row must already be locked FOR UPDATE, so
// two concurrent cancels can never both refund. Returns the refunded amount.
async function refundInvoiceToWallet(tx: any, targetReq: typeof serviceRequests.$inferSelect, invoice: any, timestamp: string): Promise<number> {
  if (!invoice || invoice.status !== "paid" || !(Number(invoice.amount) > 0) || invoice.refunded) return 0;
  const refundAmount = Number(invoice.amount);
  invoice.refunded = true;
  invoice.refunded_at = timestamp;
  const [credited] = await tx
    .update(users)
    .set({ walletBalance: sql`${users.walletBalance} + ${refundAmount}` })
    .where(eq(users.uid, targetReq.customerId))
    .returning({ uid: users.uid });
  if (!credited) throw new Error("refund owner account missing");
  await tx.insert(notifications).values({
    id: "notif-" + randId(8),
    userId: targetReq.customerId,
    title: "استرداد وجه به کیف پول",
    description: `با لغو پرونده «${targetReq.trackingCode}»، مبلغ ${new Intl.NumberFormat("fa-IR").format(refundAmount)} تومان به موجودی کیف پول شما عودت داده شد.`,
    timestamp,
    read: false,
  });
  return refundAmount;
}

// User Cancel Request & Instant Refund to Wallet
app.post("/api/v1/requests/:id/cancel", authenticate, rateLimiter(10, 60000), async (req, res) => {
  const { id } = req.params;
  const reason = typeof req.body?.reason === "string" ? sanitizeInput(req.body.reason).slice(0, 500) : "";
  const me = (req as any).authUser;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [targetReq] = await tx.select().from(serviceRequests).where(eq(serviceRequests.id, id)).for("update");
      if (!targetReq) return { status: 404, body: { error: "درخواست یافت نشد" } };
      if (!canAccessRequest(me, targetReq)) return { status: 403, body: { error: "شما به این پرونده دسترسی ندارید." } };
      if (targetReq.status === "completed") return { status: 400, body: { error: "امکان لغو پرونده تکمیل شده وجود ندارد" } };
      if (targetReq.status === "cancelled" || targetReq.status === "rejected") {
        return { status: 400, body: { error: "این پرونده قبلاً لغو یا مختومه گردیده است" } };
      }
      if (!isStaffRole(me.role) && !CUSTOMER_CANCELLABLE.includes(targetReq.status)) {
        return { status: 409, body: { error: "کار روی این پرونده آغاز شده و لغو آن فقط از طریق پشتیبانی امکان‌پذیر است." } };
      }

      const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
      const invoice = targetReq.invoice ? { ...(targetReq.invoice as any) } : null;
      const refunded = await refundInvoiceToWallet(tx, targetReq, invoice, timestamp);
      const refundText = refunded ? `کل مبلغ پرداختی (${new Intl.NumberFormat("fa-IR").format(refunded)} تومان) به موجودی کیف پول کاربری شما مسترد شد.` : "";

      const timeline = [
        ...(targetReq.timeline as any[]),
        {
          id: "t-" + randId(5),
          status: "cancelled",
          title: "لغو پرونده توسط متقاضی",
          description: reason ? `دلیل لغو: ${reason}. ${refundText}` : `پرونده بنا به درخواست متقاضی لغو گردید. ${refundText}`,
          timestamp,
        },
      ];
      const [updated] = await tx
        .update(serviceRequests)
        .set({ status: "cancelled", invoice, timeline, updatedAt: timestamp })
        .where(eq(serviceRequests.id, id))
        .returning();
      return {
        status: 200,
        body: { message: refunded ? "پرونده لغو شد و وجه به کیف پول بازگردانده شد" : "پرونده با موفقیت لغو شد", request: updated },
      };
    });
    res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error("Cancel Request API Error:", err);
    res.status(500).json({ error: "خطا در لغو پرونده" });
  }
});

// Request Actions (Change Status, upload final files, approve documents)
app.patch("/api/v1/requests/:id/status", authenticate, async (req, res) => {
  const { id } = req.params;
  const { status, operatorId, messageText, documentApprovals, resultFile, dueAt } = req.body;

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    // SECURITY: only staff may change case status / upload final documents.
    if (!(req as any).authUser || !['operator', 'admin'].includes((req as any).authUser.role)) {
      return res.status(403).json({ error: "فقط کارشناسان مجاز به تغییر وضعیت پرونده هستند." });
    }

    const actor = (req as any).authUser;
    const validStatuses = ['pending', 'under_review', 'waiting_for_documents', 'in_progress', 'completed', 'rejected', 'cancelled'];
    if (actor.role === 'operator' && (typeof status !== 'string' || !status.trim())) {
      return res.status(400).json({ error: 'انتخاب وضعیت پرونده الزامی است.' });
    }
    if (status !== undefined && (typeof status !== 'string' || !validStatuses.includes(status))) {
      return res.status(400).json({ error: 'وضعیت پرونده معتبر نیست.' });
    }
    // Order deadline: an ISO time within the next year, or null to clear it.
    if (dueAt !== undefined && dueAt !== null) {
      const t = typeof dueAt === 'string' ? Date.parse(dueAt) : NaN;
      if (!Number.isFinite(t) || t < Date.now() - 86_400_000 || t > Date.now() + 366 * 86_400_000) {
        return res.status(400).json({ error: 'موعد انجام معتبر نیست.' });
      }
    }
    // A stored result must be attached to the case so the applicant can download it.
    let resultFileId: string | undefined;
    if (resultFile) {
      const match = typeof resultFile.url === 'string' && resultFile.url.match(/^\/api\/v1\/files\/([a-zA-Z0-9-]+)$/);
      if (!match) return res.status(400).json({ error: 'ابتدا فایل نتیجه نهایی را بارگذاری کنید.' });
      const [stored] = await db.select().from(caseFiles).where(eq(caseFiles.id, match[1]));
      if (!stored || (stored.requestId && stored.requestId !== id) || (!stored.requestId && stored.uploadedBy !== actor.uid)) {
        return res.status(400).json({ error: 'فایل نتیجه متعلق به این پرونده یا حساب شما نیست.' });
      }
      resultFileId = stored.id;
      resultFile.name = stored.fileName;
      resultFile.fileType = stored.mimeType;
      resultFile.size = (stored.byteSize / (1024 * 1024)).toFixed(1) + ' MB';
    }
    const updateFields: any = {};
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    // Saving the same status again (e.g. only a message or document review)
    // must not add a duplicate "status changed" entry to the timeline.
    if (status && status !== targetReq.status) {
      updateFields.status = status;
      let titleStr = "";
      let descStr = "";

      switch (status) {
        case "pending":
          titleStr = "در انتظار بررسی";
          descStr = "پرونده در صف بررسی قرار گرفت.";
          break;
        case "under_review":
          titleStr = "بررسی پرونده آغاز شد";
          descStr = "اطلاعات و مدارک پرونده در حال بررسی است.";
          break;
        case "in_progress":
          titleStr = "تغییر وضعیت به در حال انجام";
          descStr = "فرآیند پیگیری امور اداری توسط اپراتور آغاز گردید.";
          break;
        case "waiting_for_documents":
          titleStr = "نیاز به اصلاح مدارک ارسالی";
          descStr = "برخی مدارک بارگذاری شده ناقص بوده و نیاز به جایگزینی دارند. لطفاً توضیحات اپراتور را بررسی کنید.";
          break;
        case "completed":
          titleStr = "درخواست نهایی و صادر شد";
          descStr = "خدمت مورد نظر با موفقیت توسط اپراتور انجام پذیرفت و مدارک نهایی بارگذاری گردید.";
          break;
        case "rejected":
          titleStr = "درخواست رد گردید";
          descStr = "درخواست به علت عدم تطابق با قوانین ارگان مربوطه رد شد.";
          break;
        case "cancelled":
          titleStr = "لغو درخواست";
          descStr = "درخواست توسط متقاضی یا به درخواست پشتیبانی لغو شد.";
          break;
      }

      // Refund (if any) happens below, inside the locked transaction.

      updateFields.timeline = [
        ...(targetReq.timeline as any[]),
        {
          id: "t-" + randId(7 - 2),
          status,
          title: titleStr,
          description: descStr,
          timestamp,
        },
      ];
    }

    if (operatorId) {
      updateFields.operatorId = operatorId;
    }

    if (dueAt !== undefined) {
      const previous = (targetReq.formData as any)?._dueAt || null;
      const next = dueAt ? new Date(dueAt).toISOString() : null;
      if (previous !== next) {
        const fd = { ...((targetReq.formData as any) || {}) };
        if (next) fd._dueAt = next; else delete fd._dueAt;
        updateFields.formData = fd;
        const label = next ? new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(next)) : '';
        updateFields.timeline = [
          ...((updateFields.timeline || targetReq.timeline) as any[]),
          { id: "t-" + randId(5), status: updateFields.status || targetReq.status, title: next ? "موعد انجام تعیین شد" : "موعد انجام برداشته شد", description: next ? `کارشناس زمان انجام سفارش را ${label} اعلام کرد.` : "موعد قبلی حذف شد.", timestamp },
        ];
      }
    }

    if (documentApprovals) {
      updateFields.documents = (targetReq.documents as any[]).map((doc) => {
        if (documentApprovals[doc.id]) {
          return { ...doc, status: documentApprovals[doc.id].status, feedback: documentApprovals[doc.id].feedback };
        }
        return doc;
      });
    }

    if (resultFile) {
      const currentDocs = updateFields.documents || (targetReq.documents as any[]);
      const certCode = resultFile.certNumber || undefined;
      const docType = resultFile.documentType || "نتیجه نهایی خدمت";
      const finalDocItem = {
        id: "doc-res-" + randId(7 - 2),
        name: resultFile.name || "نتیجه_نهایی_امیرانت.pdf",
        url: resultFile.url,
        fileType: resultFile.fileType || "application/pdf",
        size: resultFile.size || "1.8 MB",
        status: "approved" as const,
        uploadedBy: actor.uid,
        isFinalResult: true,
        certNumber: certCode,
        documentType: docType,
        issuedAt: timestamp,
      };

      updateFields.documents = [
        ...currentDocs,
        finalDocItem,
      ];

      const currentFormData = { ...((updateFields.formData || targetReq.formData as any) || {}) };
      currentFormData._finalDocument = finalDocItem;
      updateFields.formData = currentFormData;
    }

    if (messageText) {
      const currentMessages = targetReq.messages as any[];
      updateFields.messages = [
        ...currentMessages,
        {
          id: "msg-" + randId(11 - 2),
          senderId: actor.uid,
          senderName: `${actor.firstName} ${actor.lastName}`,
          senderRole: actor.role,
          content: messageText,
          created_at: timestamp,
        },
      ];
    }

    // Send notifications to the user based on status change
    try {
      if (status === targetReq.status) { /* unchanged status: no repeat notification */ }
      else if (status === "waiting_for_documents") {
        await db.insert(notifications).values({
          id: "notif-" + randId(10 - 2),
          userId: targetReq.customerId,
          title: `نیاز به اصلاح مدارک در پرونده «${targetReq.trackingCode}»`,
          description: messageText || "یکی از مدارک ارسالی شما نیاز به بازبینی و بارگذاری مجدد دارد. لطفاً به پرونده خود مراجعه فرمایید.",
          timestamp,
          read: false,
        });
      } else if (status === "completed") {
        await db.insert(notifications).values({
          id: "notif-" + randId(10 - 2),
          userId: targetReq.customerId,
          title: `پرونده «${targetReq.trackingCode}» با موفقیت تکمیل شد`,
          description: "سند رسمی خدمت مورد نظر شما صادر گردید. شما می‌توانید سند را دانلود و به عملکرد کارشناس امتیاز دهید.",
          timestamp,
          read: false,
        });
      }
    } catch (notifErr) {
      console.error("Status notification error:", notifErr);
    }

    updateFields.updatedAt = timestamp;

    // Lock the row and settle any refund atomically with the status change, so
    // two concurrent cancel/reject calls can never refund twice.
    await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(serviceRequests).where(eq(serviceRequests.id, id)).for("update");
      if (!locked) throw new Error("request vanished");
      if (status === "cancelled" || status === "rejected") {
        const invoice = locked.invoice ? { ...(locked.invoice as any) } : null;
        const refunded = await refundInvoiceToWallet(tx, locked, invoice, timestamp);
        if (refunded) {
          updateFields.invoice = invoice;
          const last = updateFields.timeline?.[updateFields.timeline.length - 1];
          if (last) last.description += ` همچنین مبلغ ${new Intl.NumberFormat("fa-IR").format(refunded)} تومان به کیف پول الکترونیکی کاربر عودت داده شد.`;
        }
      }
      if (resultFileId) await tx.update(caseFiles).set({ requestId: id }).where(eq(caseFiles.id, resultFileId));
      await tx.update(serviceRequests).set(updateFields).where(eq(serviceRequests.id, id));
    });
    const updatedReqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const r = updatedReqList[0];
    const finalDoc = (r.formData as any)?._finalDocument || (r.documents as any[])?.find((d: any) => d.isFinalResult || d.id?.startsWith('doc-res-'));
    const review = (r.formData as any)?._review;

    res.json({
      message: "درخواست با موفقیت بروزرسانی شد",
      request: {
        ...r,
        finalDocument: finalDoc || undefined,
        review: review || undefined,
      }
    });
  } catch (err) {
    console.error("Status Update API Error:", err);
    res.status(500).json({ error: "خطا در بروزرسانی وضعیت پرونده" });
  }
});

// Case Rating & Customer Review API
app.post("/api/v1/requests/:id/review", authenticate, async (req, res) => {
  const { id } = req.params;
  const { speedRating, accuracyRating } = req.body;
  const rating = Number(req.body?.rating);
  const reviewText = typeof req.body?.reviewText === "string" ? sanitizeInput(req.body.reviewText).slice(0, 1000) : "";
  const clampStar = (v: unknown) => { const n = Math.round(Number(v)); return n >= 1 && n <= 5 ? n : rating; };

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "امتیاز باید بین ۱ تا ۵ ستاره باشد" });
  }

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "پرونده مورد نظر یافت نشد" });
    }

    if (!canAccessRequest((req as any).authUser, targetReq)) {
      return res.status(403).json({ error: "شما به این پرونده دسترسی ندارید." });
    }

    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    const reviewData = {
      rating: Number(rating),
      reviewText: reviewText ? String(reviewText).trim() : "",
      speedRating: speedRating ? clampStar(speedRating) : rating,
      accuracyRating: accuracyRating ? clampStar(accuracyRating) : rating,
      created_at: timestamp,
    };

    const currentFormData = { ...((targetReq.formData as any) || {}) };
    currentFormData._review = reviewData;

    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + randId(7 - 2),
        status: targetReq.status,
        title: `ثبت امتیاز و نظر متقاضی (${rating} از ۵ ستاره)`,
        description: reviewText
          ? `متقاضی با ثبت امتیاز ${rating} ستاره فرمودند: «${reviewText}»`
          : `متقاضی امتیاز ${rating} ستاره برای این خدمت ثبت نمود.`,
        timestamp,
      },
    ];

    await db.update(serviceRequests).set({
      formData: currentFormData,
      timeline: updatedTimeline,
      updatedAt: timestamp,
    }).where(eq(serviceRequests.id, id));

    // Notification for operator
    try {
      await db.insert(notifications).values({
        id: "notif-" + randId(10 - 2),
        userId: targetReq.operatorId || "user-op",
        title: `ثبت نظر و امتیاز (${rating} ستاره) برای پرونده ${targetReq.trackingCode}`,
        description: `متقاضی «${targetReq.customerName}» امتیاز ${rating} از ۵ ستاره برای پرونده ثبت نمود.`,
        timestamp,
        read: false,
      });
    } catch (e) {
      console.error("Review notif error:", e);
    }

    const updatedReqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const r = updatedReqList[0];
    const finalDoc = (r.formData as any)?._finalDocument || (r.documents as any[])?.find((d: any) => d.isFinalResult || d.id?.startsWith("doc-res-"));
    const review = (r.formData as any)?._review;

    res.json({
      message: "نظر و امتیاز شما با موفقیت ثبت گردید",
      request: {
        ...r,
        finalDocument: finalDoc || undefined,
        review: review || undefined,
      }
    });
  } catch (err) {
    console.error("Review API Error:", err);
    res.status(500).json({ error: "خطا در ثبت امتیاز و نظر" });
  }
});

// 4. Message APIs
app.post("/api/v1/requests/:id/messages", authenticate, async (req, res) => {
  const { id } = req.params;
  const content = (typeof req.body?.content === "string" ? req.body.content.trim() : "") || (typeof req.body?.attachmentUrl === "string" ? "پیوست" : "");
  const attachmentUrl = typeof req.body?.attachmentUrl === "string" ? req.body.attachmentUrl : undefined;
  const attachmentName = typeof req.body?.attachmentName === "string" ? sanitizeFileName(req.body.attachmentName) : undefined;

  if (!content) {
    return res.status(400).json({ error: "محتوای پیام نمی‌تواند خالی باشد" });
  }
  if (content.length > 4000) {
    return res.status(400).json({ error: "متن پیام بیش از حد طولانی است." });
  }
  // Attachments must point at a stored file (never an arbitrary URL).
  if (attachmentUrl !== undefined && !/^\/api\/v1\/files\/[a-f0-9]{32}$/.test(attachmentUrl)) {
    return res.status(400).json({ error: "پیوست معتبر نیست." });
  }

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    if (!canAccessRequest((req as any).authUser, targetReq)) {
      return res.status(403).json({ error: "شما به این پرونده دسترسی ندارید." });
    }

    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    // SECURITY: sender identity comes from the session token, never the body.
    const me = (req as any).authUser;
    const newMessage = {
      id: "msg-" + randId(11 - 2),
      senderId: me.uid,
      senderName: `${me.firstName} ${me.lastName}`,
      senderRole: me.role,
      content,
      attachmentName,
      attachmentUrl,
      created_at: timestamp,
    };

    const updatedMessages = [...(targetReq.messages as any[]), newMessage];

    // No automated AI replies - requests are reviewed directly by human operators as per requirement.

    await db
      .update(serviceRequests)
      .set({
        messages: updatedMessages,
        updatedAt: timestamp,
      })
      .where(eq(serviceRequests.id, id));

    const finalReqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    res.json({ message: "پیام ارسال شد", request: finalReqList[0] });
  } catch (err) {
    console.error("Message Send API Error:", err);
    res.status(500).json({ error: "خطا در ارسال پیام" });
  }
});

// 5. User Wallet & Notification APIs
app.get("/api/v1/users/:uid", authenticate, async (req, res) => {
  const { uid } = req.params;
  const me = (req as any).authUser;
  const isStaff = me.role === "admin" || me.role === "operator";
  if (uid !== me.uid && !isStaff) {
    return res.status(403).json({ error: "دسترسی به پروفایل کاربر دیگر مجاز نیست." });
  }
  try {
    const userList = await db.select().from(users).where(eq(users.uid, uid));
    if (userList.length === 0) {
      return res.status(404).json({ error: "کاربر یافت نشد" });
    }
    const user = userList[0];
    res.json({
      user: {
        id: user.uid,
        phoneNumber: user.phoneNumber,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        dateJoined: user.dateJoined,
        walletBalance: user.walletBalance || 0,
        nationalId: user.nationalId || "",
        address: user.address || "",
        postalCode: user.postalCode || "",
        gender: user.gender || '', birthDate: user.birthDate || '', occupation: user.occupation || '',
      }
    });
  } catch (err) {
    console.error("Get User Profile Error:", err);
    res.status(500).json({ error: "خطا در دریافت مشخصات کاربر" });
  }
});

app.patch("/api/v1/users/:uid", authenticate, async (req, res) => {
  const { uid } = req.params;
  // SECURITY: phoneNumber is NOT editable here. The phone number is the login
  // identity; changing it without an OTP to the new number would let anyone
  // (or any operator) take over accounts. It is silently ignored.
  const { firstName, lastName, email, nationalId, address, postalCode, gender, birthDate, occupation } = req.body;
  const me = (req as any).authUser;
  const isStaff = me.role === "admin" || me.role === "operator";
  if (uid !== me.uid && !isStaff) {
    return res.status(403).json({ error: "ویرایش پروفایل کاربر دیگر مجاز نیست." });
  }
  if (email !== undefined && email !== null && email !== "" && (typeof email !== "string" || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return res.status(400).json({ error: "ایمیل وارد شده معتبر نیست.", fieldErrors: { email: "ایمیل وارد شده معتبر نیست." } });
  }
  const identity: Partial<IdentityValues> = {};
  for (const key of ['firstName', 'lastName', 'nationalId', 'postalCode', 'gender', 'birthDate', 'occupation', 'address'] as const) {
    if (req.body[key] === undefined) continue;
    if (typeof req.body[key] !== 'string') return res.status(400).json({ error: 'اطلاعات هویتی معتبر نیست.', fieldErrors: { [key]: 'مقدار این فیلد باید متن باشد.' } });
    identity[key] = req.body[key].trim();
  }
  const identityErrors = validateIdentity(identity, false);
  if (Object.keys(identityErrors).length) return res.status(400).json({ error: 'لطفاً اطلاعات هویتی مشخص‌شده را اصلاح کنید.', fieldErrors: identityErrors });

  try {
    const userList = await db.select().from(users).where(eq(users.uid, uid));
    if (userList.length === 0) {
      return res.status(404).json({ error: "کاربر یافت نشد" });
    }
    // Operators manage customers only; they can never edit staff accounts.
    if (uid !== me.uid && me.role !== "admin" && isStaffRole(userList[0].role)) {
      return res.status(403).json({ error: "ویرایش حساب کاربران مدیریتی مجاز نیست." });
    }

    const updateFields: any = {};
    if (firstName) updateFields.firstName = sanitizeInput(firstName).slice(0, 60);
    if (lastName) updateFields.lastName = sanitizeInput(lastName).slice(0, 60);
    if (email !== undefined) updateFields.email = email ? String(email).trim() : null;
    // Identity details are optional and saved when the user fills them in
    // later from the profile tab; empty values are never fabricated.
    if (nationalId !== undefined) updateFields.nationalId = normalizeDigits(nationalId.trim());
    if (address !== undefined) updateFields.address = sanitizeInput(String(address)).slice(0, 500);
    if (postalCode !== undefined) updateFields.postalCode = normalizeDigits(postalCode.trim());
    if (gender !== undefined) updateFields.gender = gender;
    if (birthDate !== undefined) updateFields.birthDate = normalizeDigits(birthDate.trim());
    if (occupation !== undefined) updateFields.occupation = sanitizeInput(occupation.trim());

    await db.update(users).set(updateFields).where(eq(users.uid, uid));
    const updated = await db.select().from(users).where(eq(users.uid, uid));
    const u = updated[0];

    res.json({
      message: "مشخصات با موفقیت ذخیره گردید",
      user: {
        id: u.uid,
        phoneNumber: u.phoneNumber,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        role: u.role,
        dateJoined: u.dateJoined,
        walletBalance: u.walletBalance || 0,
        nationalId: u.nationalId || "",
        address: u.address || "",
        postalCode: u.postalCode || "",
        gender: u.gender || '', birthDate: u.birthDate || '', occupation: u.occupation || '',
      }
    });
  } catch (err) {
    console.error("Update User Profile Error:", err);
    res.status(500).json({ error: "خطا در ویرایش اطلاعات کاربر" });
  }
});

app.get("/api/v1/users/:uid/wallet", authenticate, async (req, res) => {
  const { uid } = req.params;
  const me = (req as any).authUser;
  const isStaff = me.role === "admin" || me.role === "operator";
  if (uid !== me.uid && !isStaff) {
    return res.status(403).json({ error: "دسترسی به کیف پول کاربر دیگر مجاز نیست." });
  }
  try {
    const userList = await db.select().from(users).where(eq(users.uid, uid));
    if (userList.length === 0) {
      return res.json({ walletBalance: 0 });
    }
    const user = userList[0];
    res.json({ walletBalance: user.walletBalance || 0 });
  } catch (err) {
    console.error("Get Wallet Error:", err);
    res.status(500).json({ error: "خطا در دریافت موجودی کیف پول" });
  }
});

// Manual wallet top-up: credits balance with NO gateway payment. Existence is
// a money-printing hole in production; dev/testing convenience only.
const ALLOW_FREE_WALLET_TOPUP = process.env.ALLOW_FREE_WALLET_TOPUP === "true" && !IS_PRODUCTION;

app.post("/api/v1/users/:uid/wallet/topup", authenticate, async (req, res) => {
  if (!ALLOW_FREE_WALLET_TOPUP) {
    return res.status(403).json({ error: "شارژ مستقیم کیف پول غیرفعال است. لطفاً از درگاه پرداخت استفاده کنید." });
  }
  const { uid } = req.params;
  const { amount } = req.body;
  const numAmount = Number(amount);
  const me = (req as any).authUser;
  const isStaff = me.role === "admin" || me.role === "operator";
  if (uid !== me.uid && !isStaff) {
    return res.status(403).json({ error: "شارژ کیف پول کاربر دیگر مجاز نیست." });
  }

  if (!numAmount || numAmount <= 0) {
    return res.status(400).json({ error: "مبلغ افزایش موجودی نامعتبر است" });
  }

  try {
    const userList = await db.select().from(users).where(eq(users.uid, uid));
    let newBalance = numAmount;
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    if (userList.length > 0) {
      const [credited] = await db.update(users).set({ walletBalance: sql`${users.walletBalance} + ${numAmount}` }).where(eq(users.uid, uid)).returning();
      newBalance = credited.walletBalance;
    } else {
      await db.insert(users).values({
        uid,
        phoneNumber: "09120000000",
        firstName: "کاربر",
        lastName: "گرامی",
        role: "customer",
        dateJoined: new Date().toLocaleDateString("fa-IR"),
        walletBalance: newBalance,
      });
    }

    const formatted = new Intl.NumberFormat("fa-IR").format(numAmount);
    // Add Notification
    try {
      await db.insert(notifications).values({
        id: "notif-" + randId(10 - 2),
        userId: uid,
        title: "شارژ موفق کیف پول الکترونیکی",
        description: `مبلغ ${formatted} تومان با موفقیت به موجودی حساب کاربری شما افزوده شد. موجودی جدید: ${new Intl.NumberFormat("fa-IR").format(newBalance)} تومان`,
        timestamp,
        read: false,
      });
    } catch (notifErr) {
      console.error("Failed to create topup notification:", notifErr);
    }

    res.json({
      message: "کیف پول با موفقیت شارژ گردید",
      walletBalance: newBalance,
      addedAmount: numAmount,
    });
  } catch (err) {
    console.error("Wallet Topup Error:", err);
    res.status(500).json({ error: "خطا در افزایش اعتبار کیف پول" });
  }
});

app.get("/api/v1/notifications/:userId", authenticate, async (req, res) => {
  const { userId } = req.params;
  const me = (req as any).authUser;
  const isStaff = me.role === "admin" || me.role === "operator";
  if (userId !== me.uid && !isStaff) {
    return res.status(403).json({ error: "دسترسی به اعلان‌های کاربر دیگر مجاز نیست." });
  }
  try {
    const notifs = await db.select().from(notifications).where(eq(notifications.userId, userId));
    res.json({ notifications: notifs });
  } catch (err) {
    console.error("Get Notifications Error:", err);
    res.status(500).json({ error: "خطا در دریافت اعلان‌ها" });
  }
});

export default app;
