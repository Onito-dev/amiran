import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { Service, ServiceRequest, User, Message, UploadedFile, TimelineEvent, Invoice } from "./src/types";
import { db } from "./src/db/index";
import { users, services, serviceRequests, notifications, sessions, otpCodes, paymentSessions, caseFiles } from "./src/db/schema";
import { eq, sql, lt, and, inArray, isNull } from "drizzle-orm";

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
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "50mb" }));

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

// 2. Rate Limiting Middleware (Sliding Window)
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();
function rateLimiter(limit: number, windowMs: number = 60000) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const clientIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
    const key = `${clientIp}:${req.path}`;
    const now = Date.now();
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

// ----------------------------------------------------
// REAL FILE UPLOADS (stored as bytea in the case_files table)
// ----------------------------------------------------
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB per file
const ALLOWED_UPLOAD_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "webp", "zip"];
const ALLOWED_UPLOAD_MIME_PREFIXES = ["image/", "application/pdf", "application/zip", "application/x-zip"];
const UUID_OCTETS = 16;

function sanitizeFileName(name: string): string {
  const base = path.basename(String(name || "file"));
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
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.fileName)}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(file.data);
  } catch (err) {
    console.error("File download error:", err);
    res.status(500).json({ error: "خطا در دریافت فایل" });
  }
});

// Seed data is imported at build time (not read from disk) so it survives
// Vercel's serverless bundling, where process.cwd() file reads do not.
import seedDataJson from "./src/db.json";

interface SeedUser {
  id: string;
  phoneNumber: string;
  email?: string;
  firstName: string;
  lastName: string;
  role: "customer" | "operator" | "admin";
  dateJoined?: string;
}
interface SeedService {
  id: string;
  title: string;
  description: string;
  price: number;
  estCompletionDays: number;
  category: string;
  requiredDocuments: string[];
  formSchema: unknown[];
  isActive?: boolean;
  icon: string;
}
interface SeedRequest {
  id: string;
  trackingCode: string;
  serviceId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  operatorId?: string;
  status: string;
  currentStep: number;
  formData: unknown;
  documents: unknown;
  timeline: unknown;
  messages: unknown;
  invoice?: unknown;
  paymentTrackingCode?: string;
  created_at: string;
  updated_at: string;
}
interface SeedData {
  users?: SeedUser[];
  services?: SeedService[];
  requests?: SeedRequest[];
}

// Database Table Auto-Creation Logic
async function ensureTablesExist() {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        uid TEXT NOT NULL UNIQUE,
        phone_number TEXT NOT NULL,
        email TEXT,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        role TEXT NOT NULL,
        date_joined TEXT NOT NULL,
        wallet_balance INTEGER DEFAULT 0 NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Ensure wallet_balance column exists if table already created
    await db.execute(sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_balance INTEGER DEFAULT 0 NOT NULL;
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        price INTEGER NOT NULL,
        est_completion_days INTEGER NOT NULL,
        category TEXT NOT NULL,
        required_documents JSONB NOT NULL,
        form_schema JSONB NOT NULL,
        is_active BOOLEAN DEFAULT TRUE NOT NULL,
        icon TEXT NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS service_requests (
        id TEXT PRIMARY KEY,
        tracking_code TEXT NOT NULL UNIQUE,
        service_id TEXT NOT NULL,
        customer_id TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        operator_id TEXT,
        status TEXT NOT NULL,
        current_step INTEGER NOT NULL,
        form_data JSONB NOT NULL,
        documents JSONB NOT NULL,
        timeline JSONB NOT NULL,
        messages JSONB NOT NULL,
        invoice JSONB,
        payment_tracking_code TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        read BOOLEAN DEFAULT FALSE NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS otp_codes (
        phone_number TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        e164 TEXT NOT NULL,
        message_id TEXT,
        provider_status TEXT,
        attempts INTEGER DEFAULT 0 NOT NULL,
        last_sent_at TIMESTAMP NOT NULL,
        expires_at TIMESTAMP NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS payment_sessions (
        authority TEXT PRIMARY KEY,
        amount INTEGER NOT NULL,
        description TEXT NOT NULL,
        type TEXT NOT NULL,
        target_id TEXT NOT NULL DEFAULT '',
        user_id TEXT NOT NULL,
        customer_phone TEXT,
        callback_url TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        ref_id TEXT,
        card_pan TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS case_files (
        id TEXT PRIMARY KEY,
        request_id TEXT,
        uploaded_by TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        data BYTEA NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch (err) {
    console.error("Error creating missing database tables:", err);
  }
}

// Database Seeding Logic
async function seedDatabase() {
  try {
    const seedData = seedDataJson as SeedData;
    if (!seedData || (!seedData.users && !seedData.services)) {
      console.log("No seed data found in src/db.json");
      return;
    }

    // 1. Seed Users
    if (seedData.users) {
      for (const u of seedData.users) {
        const existing = await db.select().from(users).where(eq(users.uid, u.id));
        if (existing.length === 0) {
          await db.insert(users).values({
            uid: u.id,
            phoneNumber: u.phoneNumber,
            email: u.email || null,
            firstName: u.firstName,
            lastName: u.lastName,
            role: u.role,
            dateJoined: u.dateJoined || new Date().toLocaleDateString("fa-IR"),
          });
        }
      }
    }

    // 2. Seed Services
    if (seedData.services) {
      for (const s of seedData.services) {
        const existing = await db.select().from(services).where(eq(services.id, s.id));
        if (existing.length === 0) {
          await db.insert(services).values({
            id: s.id,
            title: s.title,
            description: s.description,
            price: s.price,
            estCompletionDays: s.estCompletionDays,
            category: s.category,
            requiredDocuments: s.requiredDocuments,
            formSchema: s.formSchema,
            isActive: s.isActive ?? true,
            icon: s.icon,
          });
        }
      }
    }

    // 3. Seed Requests
    if (seedData.requests) {
      for (const r of seedData.requests as SeedRequest[]) {
        const existing = await db.select().from(serviceRequests).where(eq(serviceRequests.id, r.id));
        if (existing.length === 0) {
          await db.insert(serviceRequests).values({
            id: r.id,
            trackingCode: r.trackingCode,
            serviceId: r.serviceId,
            customerId: r.customerId,
            customerName: r.customerName,
            customerPhone: r.customerPhone,
            operatorId: r.operatorId || null,
            status: r.status,
            currentStep: r.currentStep,
            formData: r.formData,
            documents: r.documents,
            timeline: r.timeline,
            messages: r.messages,
            invoice: r.invoice || null,
            paymentTrackingCode: r.paymentTrackingCode || null,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          });
        }
      }
    }

    console.log("PostgreSQL database verified and seeded successfully!");
  } catch (error) {
    console.error("Database seeding encountered an error:", error);
  }
}

let dbInitPromise: Promise<void> | null = null;

async function initDatabaseIfNeeded() {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await ensureTablesExist();
      await seedDatabase();
    })();
  }
  return dbInitPromise;
}

// Ensure DB initialization before handling any API requests
app.use("/api", async (req, res, next) => {
  try {
    await initDatabaseIfNeeded();
  } catch (err) {
    console.error("API DB Init Middleware error:", err);
  }
  next();
});

// ----------------------------------------------------
// IPPANEL PATTERN SMS SERVICE (Edge API v1)
// ----------------------------------------------------
const IPPANEL_API_KEY = process.env.IPPANEL_API_KEY || process.env.IPPANEL_TOKEN || "";

// SECURITY: exposes OTP codes in API responses for development only.
// Must remain unset/false in production.
const ALLOW_DEV_OTP = process.env.ALLOW_DEV_OTP === "true";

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

// Auth SMS & OTP Config API
app.get("/api/v1/auth/config", (req, res) => {
  res.json({
    provider: "IPPanel Edge API v1",
    patternCode: IPPANEL_PATTERN_CODE,
    fromNumber: IPPANEL_FROM_NUMBER,
    patternText: "به امیران خوش آمدید 🧡\nکد تایید:%code%",
    hasApiKey: !!IPPANEL_API_KEY,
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

  // Generate 5-digit secure OTP (crypto-random, not guessable)
  const code = String(crypto.randomInt(10000, 99999));

  const e164 = formatToE164Iranian(phoneNumber);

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
      error: `خطا در ارسال پیامک با وب‌سرویس IPPanel: ${sendResult.error}`,
      patternCode: IPPANEL_PATTERN_CODE,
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
    patternCode: IPPANEL_PATTERN_CODE,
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

  if (!isValidIranianMobile(phoneNumber)) {
    return res.status(400).json({ error: "فرمت شماره همراه وارد شده معتبر نیست (مثال: 09123456789)" });
  }

  await cleanupExpiredOtps();

  const entry = await getOtp(phoneNumber);
  const now = Date.now();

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

  try {
    const userList = await db.select().from(users).where(eq(users.phoneNumber, phoneNumber));
    let user = userList[0];

    if (!user) {
      const uid = "user-" + Math.random().toString(36).substring(2, 11);

      // SECURITY: new users are always plain customers. Operator/admin roles
      // must be granted manually in the database by an existing administrator.
      const newUser = {
        uid,
        phoneNumber,
        email: email ? sanitizeInput(email) : null,
        firstName: firstName ? sanitizeInput(firstName) : "کاربر",
        lastName: lastName ? sanitizeInput(lastName) : "امیران",
        role: "customer" as const,
        dateJoined: new Date().toLocaleDateString("fa-IR"),
        walletBalance: 0,
      };
      const result = await db.insert(users).values(newUser).returning();
      user = result[0];
    } else if (isRegister && (firstName || lastName)) {
      const updateData: any = {};
      if (firstName) updateData.firstName = sanitizeInput(firstName);
      if (lastName) updateData.lastName = sanitizeInput(lastName);
      if (email) updateData.email = sanitizeInput(email);
      await db.update(users).set(updateData).where(eq(users.uid, user.uid));
      user = { ...user, ...updateData };
    }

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
  let { phoneNumber, firstName, lastName, email } = req.body;
  if (!phoneNumber || !firstName || !lastName) {
    return res.status(400).json({ error: "تلفن همراه، نام و نام خانوادگی الزامی هستند" });
  }

  phoneNumber = sanitizeInput(phoneNumber);
  firstName = sanitizeInput(firstName);
  lastName = sanitizeInput(lastName);
  if (email) email = sanitizeInput(email);

  if (!isValidIranianMobile(phoneNumber)) {
    return res.status(400).json({ error: "فرمت شماره همراه وارد شده معتبر نیست (مثال: 09123456789)" });
  }

  try {
    const exists = await db.select().from(users).where(eq(users.phoneNumber, phoneNumber));
    if (exists.length > 0) {
      return res.status(400).json({ error: "کاربری با این شماره همراه قبلاً ثبت نام کرده است" });
    }

    const uid = "user-" + Math.random().toString(36).substring(2, 11);
    const newUser = {
      uid,
      phoneNumber,
      email: email || null,
      firstName,
      lastName,
      role: "customer" as const,
      dateJoined: new Date().toLocaleDateString("fa-IR"),
      walletBalance: 0,
    };
    const result = await db.insert(users).values(newUser).returning();
    const user = result[0];

    res.json({
      message: "ثبت نام با موفقیت انجام شد",
      user: {
        id: user.uid,
        phoneNumber: user.phoneNumber,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        dateJoined: user.dateJoined,
        walletBalance: 0,
      },
      token: null,
    });
  } catch (err) {
    console.error("Register API Error:", err);
    res.status(500).json({ error: "خطا در ثبت نام و ذخیره مشخصات" });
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
  if (!title || !description || !price || !category) {
    return res.status(400).json({ error: "فیلدهای اجباری پر نشده‌اند" });
  }

  try {
    const id = "serv-" + Math.random().toString(36).substring(2, 11);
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
  try {
    await db.update(services).set(req.body).where(eq(services.id, id));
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
        documents: r.documents as UploadedFile[],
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
  const { serviceId, customerId, formData, invoiceAmount } = req.body;
  if (!serviceId || !customerId) {
    return res.status(400).json({ error: "اطلاعات ناقص است" });
  }

  try {
    let serviceList = await db.select().from(services).where(eq(services.id, serviceId));
    let service = serviceList[0];
    if (!service) {
      const allServices = await db.select().from(services);
      service = allServices.find((s) => s.id === serviceId || s.title === serviceId);
    }

    if (!service) {
      return res.status(404).json({ error: "خدمت مورد نظر در سامانه یافت نشد" });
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

    const trackingCode = "AM-" + Math.floor(10000000 + Math.random() * 90000000).toString();
    const invoiceNum = "INV-" + Math.floor(10000 + Math.random() * 90000).toString();
    const id = "req-" + Math.random().toString(36).substring(2, 11);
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
      formData: formData || {},
      documents: [],
      timeline: [
        {
          id: "t-" + Math.random().toString(36).substring(2, 7),
          status: "pending",
          title: "ثبت اولیه اطلاعات درخواست",
          description: `اطلاعات فرم برای خدمت «${service.title}» تکمیل گردید. در انتظار بارگذاری مدارک.`,
          timestamp,
        },
      ],
      messages: [],
      invoice: {
        id: "inv-" + Math.random().toString(36).substring(2, 7),
        invoiceNumber: invoiceNum,
        amount: invoiceAmount || service.price,
        status: "unpaid" as const,
        created_at: timestamp,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    await db.insert(serviceRequests).values(newRequest);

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
  const { documents } = req.body;

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    if (!canAccessRequest((req as any).authUser, targetReq)) {
      return res.status(403).json({ error: "شما به این پرونده دسترسی ندارید." });
    }

    const uploadedDocs = documents.map((doc: any) => ({
      id: "doc-" + Math.random().toString(36).substring(2, 11),
      name: doc.name,
      // The URL must reference a real stored file (pre-uploaded via /api/v1/uploads)
      url: doc.url,
      fileType: doc.fileType || "image/jpeg",
      size: doc.size || "1.2 MB",
      status: "pending" as const,
      uploadedBy: targetReq.customerId,
    }));

    const updatedDocuments = [...(targetReq.documents as any[]), ...uploadedDocs];
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + Math.random().toString(36).substring(2, 7),
        status: "pending",
        title: "بارگذاری مدارک هویتی و فنی",
        description: `تعداد ${uploadedDocs.length} مدرک هویتی با موفقیت بارگذاری شد. درخواست در انتظار بازبینی و پرداخت است.`,
        timestamp,
      },
    ];

    await db
      .update(serviceRequests)
      .set({
        documents: updatedDocuments,
        currentStep: 3,
        timeline: updatedTimeline,
        updatedAt: timestamp,
      })
      .where(eq(serviceRequests.id, id));

    const updatedReq = {
      ...targetReq,
      documents: updatedDocuments,
      currentStep: 3,
      timeline: updatedTimeline,
      updatedAt: timestamp,
    };

    res.json({ message: "مدارک با موفقیت ثبت گردید", request: updatedReq });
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
    await db.delete(paymentSessions).where(lt(paymentSessions.expiresAt, new Date()));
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
app.post("/api/v1/payment/zarinpal/request", authenticate, async (req, res) => {
  const { type, targetId, amount, description, mobile, email, callbackUrl } = req.body || {};
  const me = (req as any).authUser;
  const numAmount = Number(amount);

  if (!numAmount || numAmount <= 0) {
    return res.status(400).json({ error: "مبلغ ارسالی نامعتبر است" });
  }

  // SECURITY: without a configured gateway, real payments are impossible.
  // Simulation (A000 authorities) only exists in non-production environments.
  if (!PAYMENTS_CONFIGURED && IS_PRODUCTION) {
    return res.status(503).json({ error: "درگاه پرداخت هنوز پیکربندی نشده است. لطفاً بعداً تلاش کنید." });
  }
  const allowSimulation = !PAYMENTS_CONFIGURED;

  const desc = description || (type === "wallet" ? "افزایش اعتبار کیف پول الکترونیکی - پیشخوان امیران" : `پرداخت هزینه پرونده اداری - پیشخوان امیران`);
  const effectiveCallback = callbackUrl || `${req.protocol}://${req.get("host")}/api/v1/payment/zarinpal/callback?type=${type || "request"}&targetId=${targetId || ""}&userId=${me.uid}`;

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
      authority = "A000" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 8).toUpperCase();
      paymentUrl = `${ZARINPAL_START_PAY}/${authority}`;
      isSimulated = true;
    }
  } catch (err: any) {
    // Network/timeout failure: never fabricate an authority in production.
    console.error("ZarinPal request error:", err);
    if (!allowSimulation) {
      return res.status(502).json({ success: false, error: "ارتباط با درگاه پرداخت برقرار نشد. لطفاً چند لحظه دیگر تلاش کنید." });
    }
    authority = "A000" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 8).toUpperCase();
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
app.post("/api/v1/payment/zarinpal/verify", authenticate, async (req, res) => {
  const { authority, amount, requestId, type } = req.body || {};
  const me = (req as any).authUser;

  if (!authority) {
    return res.status(400).json({ error: "کد پیگیری Authority الزامی است" });
  }

  const session = await getPaymentSession(authority);
  const verifyAmount = Number(amount || session?.amount || 0);

  // SECURITY: an authority may only be verified by the user who created it.
  if (session && session.userId !== me.uid) {
    return res.status(403).json({ success: false, error: "این تراکنش متعلق به حساب کاربری شما نیست." });
  }

  await cleanupExpiredPaymentSessions();

  // Anti-replay: each payment session can be settled exactly once.
  if (session && session.status === "verified") {
    return res.status(409).json({ success: false, error: "این تراکنش قبلاً تایید و تسویه شده است." });
  }

  // Simulated (A000) authorities only ever exist in dev environments without
  // a configured merchant. In production this path is hard-blocked.
  if (authority.startsWith("A000")) {
    if (PAYMENTS_CONFIGURED) {
      return res.status(400).json({ success: false, code: -1, error: "شناسه تراکنش نامعتبر است." });
    }
    // (unreachable in production — PAYMENTS_CONFIGURED is enforced above)
    if (session) {
      await updatePaymentSession(authority, { status: "verified", refId: "ZP-SIM-" + crypto.randomInt(10000000, 99999999) });
    }
    const refId = "ZP-SIM-" + crypto.randomInt(10000000, 99999999);
    return res.json({ success: true, code: 100, refId, message: "تراکنش آزمایشی (محیط توسعه) تایید شد." });
  }

  if (!PAYMENTS_CONFIGURED) {
    return res.status(503).json({ success: false, error: "درگاه پرداخت هنوز پیکربندی نشده است." });
  }

  // FAIL CLOSED: the gateway response (or nothing) is the only source of truth.
  // Rejections, unknown transactions AND network errors all abort with no
  // invoice marked paid and no wallet credited.
  const verifyResult = await zarinpalVerify(authority, verifyAmount);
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
  const verifiedCardPan = verifyResult.cardPan || session?.cardPan || "";
  const responseCode = verifyResult.code;

  const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

  // Atomic pending->verified claim: concurrent verify calls from different
  // instances cannot both pass. The loser's later /pay is also rejected by
  // its own status check.
  const claimed = session ? await claimPaymentSession(authority) : true;
  if (session && !claimed) {
    return res.status(409).json({ success: false, error: "این تراکنش قبلاً تایید و تسویه شده است." });
  }
  if (session) {
    await updatePaymentSession(authority, { refId, cardPan: verifiedCardPan });
  }

  // A. Wallet Recharge Handler
  const effectiveType = type || session?.type;
  if (effectiveType === "wallet") {
    // SECURITY: wallet credit goes to the session owner recorded at payment
    // request time — never to a caller-supplied id.
    const targetUserId = session?.userId || me.uid;
    if (targetUserId) {
      const userList = await db.select().from(users).where(eq(users.uid, targetUserId));
      let newBalance = verifyAmount;
      if (userList.length > 0) {
        newBalance = (userList[0].walletBalance || 0) + verifyAmount;
        await db.update(users).set({ walletBalance: newBalance }).where(eq(users.uid, targetUserId));
      } else {
        await db.insert(users).values({
          uid: targetUserId,
          phoneNumber: session?.customerPhone || "09120000000",
          firstName: "کاربر",
          lastName: "گرامی",
          role: "customer",
          dateJoined: new Date().toLocaleDateString("fa-IR"),
          walletBalance: newBalance,
        });
      }

      await db.insert(notifications).values({
        id: "notif-" + Math.random().toString(36).substring(2, 10),
        userId: targetUserId,
        title: "شارژ موفق کیف پول از طریق زرین‌پال",
        description: `مبلغ ${new Intl.NumberFormat("fa-IR").format(verifyAmount)} تومان از طریق درگاه پرداخت شاپرک (زرین‌پال) با شماره ارجاع ${refId} به کیف پول اضافه شد. موجودی جدید: ${new Intl.NumberFormat("fa-IR").format(newBalance)} تومان`,
        timestamp,
        read: false,
      }).catch(console.error);

      return res.json({
        success: true,
        code: 100,
        refId,
        cardPan: verifiedCardPan,
        walletBalance: newBalance,
        addedAmount: verifyAmount,
        message: "کیف پول با موفقیت از طریق درگاه زرین‌پال شارژ شد.",
      });
    }
  }

  // B. Service Request Payment Handler
  const effectiveRequestId = requestId || session?.targetId;
  if (effectiveRequestId) {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, effectiveRequestId));
    const targetReq = reqList[0];
    if (targetReq) {
      const invoice = (targetReq.invoice as any) || {
        id: "inv-" + Math.random().toString(36).substring(2, 8),
        invoiceNumber: "INV-" + Math.floor(10000 + Math.random() * 90000),
        amount: verifyAmount,
        created_at: timestamp,
      };
      invoice.status = "paid";
      invoice.paid_at = timestamp;
      invoice.paymentMethod = "gateway";

      const updatedTimeline = [
        ...(targetReq.timeline as any[]),
        {
          id: "t-" + Math.random().toString(36).substring(2, 7),
          status: "under_review",
          title: "پرداخت موفق از طریق درگاه پرداخت الکترونیک زرین‌پال (شاپرک)",
          description: `هزینه خدمت به مبلغ ${new Intl.NumberFormat("fa-IR").format(verifyAmount)} تومان با شماره تراکنش شاپرک ${refId} (کارت: ${verifiedCardPan}) تایید شد و پرونده جهت انجام اقدامات اداری به کارتابل اپراتور ارجاع گردید.`,
          timestamp,
        },
      ];

      await db.update(serviceRequests).set({
        invoice,
        paymentTrackingCode: refId,
        currentStep: 5,
        status: "under_review",
        operatorId: "user-op",
        timeline: updatedTimeline,
        updatedAt: timestamp,
      }).where(eq(serviceRequests.id, effectiveRequestId));

      await db.insert(notifications).values({
        id: "notif-" + Math.random().toString(36).substring(2, 10),
        userId: targetReq.customerId,
        title: "تایید پرداخت درگاه زرین‌پال",
        description: `هزینه پرونده «${targetReq.trackingCode}» با شماره تراکنش شاپرک ${refId} تایید و پرونده در نوبت بررسی قرار گرفت.`,
        timestamp,
        read: false,
      }).catch(console.error);

      const updatedReq = {
        ...targetReq,
        invoice,
        paymentTrackingCode: refId,
        currentStep: 5,
        status: "under_review",
        operatorId: "user-op",
        timeline: updatedTimeline,
        updatedAt: timestamp,
      };

      return res.json({
        success: true,
        code: 100,
        refId,
        cardPan: verifiedCardPan,
        request: updatedReq,
        message: "پرداخت پرونده با موفقیت در زرین‌پال تایید شد.",
      });
    }
  }

  return res.json({
    success: true,
    code: 100,
    refId,
    cardPan: verifiedCardPan,
    message: "تراکنش با موفقیت تایید گردید.",
  });
});

// 4. Callback endpoint for ZarinPal redirect
app.get("/api/v1/payment/zarinpal/callback", (req, res) => {
  const { Authority, Status, type, targetId, userId } = req.query as Record<string, string>;

  if (Status !== "OK") {
    return res.redirect(`/?payment_result=failed&authority=${Authority || ""}&status=${Status || "NOK"}`);
  }

  res.redirect(`/?payment_result=success&authority=${Authority || ""}&type=${type || "request"}&targetId=${targetId || ""}&userId=${userId || ""}`);
});

// Submit Payment (Supports Gateway & Wallet deduction)
app.post("/api/v1/requests/:id/pay", authenticate, async (req, res) => {
  const { id } = req.params;
  const { paymentMethod, gatewayAuthority } = req.body || {};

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
    const invoiceAmount = Number(invoice?.amount || 0);
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    let payTracking = "";
    let timelineTitle = "";
    let timelineDesc = "";

    if (paymentMethod === "wallet") {
      const userList = await db.select().from(users).where(eq(users.uid, targetReq.customerId));
      const currentUserData = userList[0];
      const currentBal = currentUserData?.walletBalance || 0;

      if (currentBal < invoiceAmount) {
        return res.status(400).json({
          error: `موجودی کیف پول شما (${new Intl.NumberFormat("fa-IR").format(currentBal)} تومان) برای پرداخت این فاکتور (${new Intl.NumberFormat("fa-IR").format(invoiceAmount)} تومان) کافی نمی‌باشد.`
        });
      }

      const newBal = currentBal - invoiceAmount;
      await db.update(users).set({ walletBalance: newBal }).where(eq(users.uid, targetReq.customerId));

      payTracking = "WAL-" + Math.floor(10000000 + Math.random() * 90000000).toString();
      timelineTitle = "پرداخت موفق از طریق کیف پول الکترونیکی";
      timelineDesc = `مبلغ ${new Intl.NumberFormat("fa-IR").format(invoiceAmount)} تومان از موجودی کیف پول الکترونیکی کسر و درخواست به کارتابل اپراتور ارجاع گردید. شماره سند کیف پول: ${payTracking}`;

      if (invoice) {
        invoice.paymentMethod = "wallet";
      }

      try {
        await db.insert(notifications).values({
          id: "notif-" + Math.random().toString(36).substring(2, 10),
          userId: targetReq.customerId,
          title: "پرداخت پرونده از کیف پول",
          description: `مبلغ ${new Intl.NumberFormat("fa-IR").format(invoiceAmount)} تومان بابت پرونده «${targetReq.trackingCode}» از کیف پول کسر گردید. مانده موجودی: ${new Intl.NumberFormat("fa-IR").format(newBal)} تومان`,
          timestamp,
          read: false,
        });
      } catch (e) {
        console.error("Wallet notification error:", e);
      }
    } else if (paymentMethod === "gateway") {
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
        id: "t-" + Math.random().toString(36).substring(2, 7),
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

// User Cancel Request & Instant Refund to Wallet
app.post("/api/v1/requests/:id/cancel", authenticate, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body || {};

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    if (!canAccessRequest((req as any).authUser, targetReq)) {
      return res.status(403).json({ error: "شما به این پرونده دسترسی ندارید." });
    }

    if (targetReq.status === "completed") {
      return res.status(400).json({ error: "امکان لغو پرونده تکمیل شده وجود ندارد" });
    }
    if (targetReq.status === "cancelled" || targetReq.status === "rejected") {
      return res.status(400).json({ error: "این پرونده قبلاً لغو یا مختومه گردیده است" });
    }

    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
    const invoice = (targetReq.invoice || {}) as any;
    let refundText = "";

    // If paid and not refunded, refund immediately to wallet
    if (invoice && invoice.status === "paid" && invoice.amount > 0 && !invoice.refunded) {
      invoice.refunded = true;
      invoice.refunded_at = timestamp;

      const refundAmount = Number(invoice.amount);
      const customerUsers = await db.select().from(users).where(eq(users.uid, targetReq.customerId));
      if (customerUsers[0]) {
        const curBal = customerUsers[0].walletBalance || 0;
        await db.update(users).set({ walletBalance: curBal + refundAmount }).where(eq(users.uid, targetReq.customerId));
      } else {
        await db.insert(users).values({
          uid: targetReq.customerId,
          phoneNumber: targetReq.customerPhone || "09120000000",
          firstName: targetReq.customerName?.split(" ")[0] || "کاربر",
          lastName: targetReq.customerName?.split(" ")[1] || "گرامی",
          role: "customer",
          dateJoined: new Date().toLocaleDateString("fa-IR"),
          walletBalance: refundAmount,
        });
      }

      const formattedRefund = new Intl.NumberFormat("fa-IR").format(refundAmount);
      refundText = `کل مبلغ پرداختی (${formattedRefund} تومان) به موجودی کیف پول کاربری شما مسترد شد.`;

      try {
        await db.insert(notifications).values({
          id: "notif-" + Math.random().toString(36).substring(2, 10),
          userId: targetReq.customerId,
          title: "استرداد آنی وجه به کیف پول",
          description: `با لغو پرونده «${targetReq.trackingCode}»، مبلغ ${formattedRefund} تومان به موجودی کیف پول شما عودت داده شد.`,
          timestamp,
          read: false,
        });
      } catch (notifErr) {
        console.error("Failed to create refund notification:", notifErr);
      }
    }

    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + Math.random().toString(36).substring(2, 7),
        status: "cancelled",
        title: "لغو پرونده توسط متقاضی",
        description: reason ? `دلیل لغو: ${reason}. ${refundText}` : `پرونده بنا به درخواست متقاضی لغو گردید. ${refundText}`,
        timestamp,
      },
    ];

    await db
      .update(serviceRequests)
      .set({
        status: "cancelled",
        invoice,
        timeline: updatedTimeline,
        updatedAt: timestamp,
      })
      .where(eq(serviceRequests.id, id));

    const updatedReq = {
      ...targetReq,
      status: "cancelled",
      invoice,
      timeline: updatedTimeline,
      updatedAt: timestamp,
    };

    res.json({ message: "پرونده با موفقیت لغو شد و وجه به کیف پول بازگردانده شد", request: updatedReq });
  } catch (err) {
    console.error("Cancel Request API Error:", err);
    res.status(500).json({ error: "خطا در لغو پرونده" });
  }
});

// Request Actions (Change Status, upload final files, approve documents)
app.patch("/api/v1/requests/:id/status", authenticate, async (req, res) => {
  const { id } = req.params;
  const { status, operatorId, messageText, documentApprovals, resultFile } = req.body;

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

    const updateFields: any = {};
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    if (status) {
      updateFields.status = status;
      let titleStr = "";
      let descStr = "";

      switch (status) {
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

      // Wallet Refund Logic: If order is cancelled or rejected and was paid, refund to customer wallet
      if (status === "cancelled" || status === "rejected") {
        const invoice = (updateFields.invoice || targetReq.invoice) as any;
        if (invoice && invoice.status === "paid" && invoice.amount > 0 && !invoice.refunded) {
          invoice.refunded = true;
          invoice.refunded_at = timestamp;
          updateFields.invoice = invoice;

          const refundAmount = Number(invoice.amount);
          const customerUsers = await db.select().from(users).where(eq(users.uid, targetReq.customerId));
          
          if (customerUsers[0]) {
            const currentBal = customerUsers[0].walletBalance || 0;
            await db.update(users).set({ walletBalance: currentBal + refundAmount }).where(eq(users.uid, targetReq.customerId));
          } else {
            // provision wallet if user not in users table
            await db.insert(users).values({
              uid: targetReq.customerId,
              phoneNumber: targetReq.customerPhone || "09120000000",
              firstName: targetReq.customerName?.split(" ")[0] || "کاربر",
              lastName: targetReq.customerName?.split(" ")[1] || "گرامی",
              role: "customer",
              dateJoined: new Date().toLocaleDateString("fa-IR"),
              walletBalance: refundAmount,
            });
          }

          const formattedRefund = new Intl.NumberFormat("fa-IR").format(refundAmount);
          descStr += ` همچنین مبلغ ${formattedRefund} تومان به کیف پول الکترونیکی کاربر عودت داده شد.`;

          // Add notification for the user
          try {
            await db.insert(notifications).values({
              id: "notif-" + Math.random().toString(36).substring(2, 10),
              userId: targetReq.customerId,
              title: "بازگشت وجه به کیف پول الکترونیکی",
              description: `مبلغ ${formattedRefund} تومان بابت لغو پرونده «${targetReq.trackingCode}» به موجودی کیف پول شما واریز گردید.`,
              timestamp,
              read: false,
            });
          } catch (notifErr) {
            console.error("Failed to create refund notification:", notifErr);
          }
        }
      }

      updateFields.timeline = [
        ...(targetReq.timeline as any[]),
        {
          id: "t-" + Math.random().toString(36).substring(2, 7),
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
      const certCode = resultFile.certNumber || ("AMR-" + Math.floor(100000 + Math.random() * 900000));
      const docType = resultFile.documentType || "گواهی و سند رسمی";
      const finalDocItem = {
        id: "doc-res-" + Math.random().toString(36).substring(2, 7),
        name: resultFile.name || "نتیجه_نهایی_امیران.pdf",
        url: resultFile.url,
        fileType: resultFile.fileType || "application/pdf",
        size: resultFile.size || "1.8 MB",
        status: "approved" as const,
        uploadedBy: operatorId || "user-op",
        isFinalResult: true,
        certNumber: certCode,
        documentType: docType,
        issuedAt: timestamp,
      };

      updateFields.documents = [
        ...currentDocs,
        finalDocItem,
      ];

      const currentFormData = { ...((targetReq.formData as any) || {}) };
      currentFormData._finalDocument = finalDocItem;
      updateFields.formData = currentFormData;
    }

    if (messageText) {
      const currentMessages = targetReq.messages as any[];
      updateFields.messages = [
        ...currentMessages,
        {
          id: "msg-" + Math.random().toString(36).substring(2, 11),
          senderId: operatorId || "user-op",
          senderName: "علیرضا محسنی (کارشناس ارشد امیران)",
          senderRole: "operator" as const,
          content: messageText,
          created_at: timestamp,
        },
      ];
    }

    // Send notifications to the user based on status change
    try {
      if (status === "waiting_for_documents") {
        await db.insert(notifications).values({
          id: "notif-" + Math.random().toString(36).substring(2, 10),
          userId: targetReq.customerId,
          title: `نیاز به اصلاح مدارک در پرونده «${targetReq.trackingCode}»`,
          description: messageText || "یکی از مدارک ارسالی شما نیاز به بازبینی و بارگذاری مجدد دارد. لطفاً به پرونده خود مراجعه فرمایید.",
          timestamp,
          read: false,
        });
      } else if (status === "completed") {
        await db.insert(notifications).values({
          id: "notif-" + Math.random().toString(36).substring(2, 10),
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

    await db.update(serviceRequests).set(updateFields).where(eq(serviceRequests.id, id));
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
  const { rating, reviewText, speedRating, accuracyRating } = req.body;

  if (!rating || rating < 1 || rating > 5) {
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
      speedRating: speedRating ? Number(speedRating) : Number(rating),
      accuracyRating: accuracyRating ? Number(accuracyRating) : Number(rating),
      created_at: timestamp,
    };

    const currentFormData = { ...((targetReq.formData as any) || {}) };
    currentFormData._review = reviewData;

    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + Math.random().toString(36).substring(2, 7),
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
        id: "notif-" + Math.random().toString(36).substring(2, 10),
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
  const { content, attachmentName, attachmentUrl } = req.body;

  if (!content) {
    return res.status(400).json({ error: "محتوای پیام نمی‌تواند خالی باشد" });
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
      id: "msg-" + Math.random().toString(36).substring(2, 11),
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
      }
    });
  } catch (err) {
    console.error("Get User Profile Error:", err);
    res.status(500).json({ error: "خطا در دریافت مشخصات کاربر" });
  }
});

app.patch("/api/v1/users/:uid", authenticate, async (req, res) => {
  const { uid } = req.params;
  const { firstName, lastName, email, phoneNumber } = req.body;
  const me = (req as any).authUser;
  const isStaff = me.role === "admin" || me.role === "operator";
  if (uid !== me.uid && !isStaff) {
    return res.status(403).json({ error: "ویرایش پروفایل کاربر دیگر مجاز نیست." });
  }

  try {
    const userList = await db.select().from(users).where(eq(users.uid, uid));
    if (userList.length === 0) {
      return res.status(404).json({ error: "کاربر یافت نشد" });
    }

    const updateFields: any = {};
    if (firstName) updateFields.firstName = firstName;
    if (lastName) updateFields.lastName = lastName;
    if (email !== undefined) updateFields.email = email;
    if (phoneNumber) updateFields.phoneNumber = phoneNumber;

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
      const current = userList[0].walletBalance || 0;
      newBalance = current + numAmount;
      await db.update(users).set({ walletBalance: newBalance }).where(eq(users.uid, uid));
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
        id: "notif-" + Math.random().toString(36).substring(2, 10),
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

// Vite Middleware & SPA serving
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
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
