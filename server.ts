import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { Service, ServiceRequest, User, Message, UploadedFile, TimelineEvent, Invoice } from "./src/types";
import { db } from "./src/db/index";
import { users, services, serviceRequests, notifications } from "./src/db/schema";
import { eq, sql } from "drizzle-orm";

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
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));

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

// DB File Path
const DB_PATH = path.join(process.cwd(), "src", "db.json");

// Helper to load static seed data from src/db.json
function loadSeedData() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, "utf8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading seed file:", err);
  }
  return null;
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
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
  } catch (err) {
    console.error("Error creating missing database tables:", err);
  }
}

// Database Seeding Logic
async function seedDatabase() {
  try {
    const seedData = loadSeedData();
    if (!seedData) {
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
      for (const r of seedData.requests) {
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
// API ROUTES (PostgreSQL Database Powered)
// ----------------------------------------------------

// 1. Auth APIs
app.post("/api/v1/auth/login", rateLimiter(20, 60000), async (req, res) => {
  let { phoneNumber } = req.body;
  if (!phoneNumber) {
    return res.status(400).json({ error: "شماره تلفن همراه الزامی است" });
  }

  phoneNumber = sanitizeInput(phoneNumber);
  if (!isValidIranianMobile(phoneNumber)) {
    return res.status(400).json({ error: "فرمت شماره همراه وارد شده معتبر نیست (مثال: 09123456789)" });
  }

  try {
    const userList = await db.select().from(users).where(eq(users.phoneNumber, phoneNumber));
    let user = userList[0];

    // Create user if not exists
    if (!user) {
      const uid = "user-" + Math.random().toString(36).substring(2, 11);
      const newUser = {
        uid,
        phoneNumber,
        firstName: "کاربر جدید",
        lastName: "امیران",
        role: "customer" as const,
        dateJoined: new Date().toLocaleDateString("fa-IR"),
      };
      const result = await db.insert(users).values(newUser).returning();
      user = result[0];
    }

    res.json({
      message: "ورود با موفقیت انجام شد",
      user: {
        id: user.uid,
        phoneNumber: user.phoneNumber,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        dateJoined: user.dateJoined,
      },
      token: {
        accessToken: "sec-access-token-" + user.uid,
        refreshToken: "sec-refresh-token-" + user.uid,
      },
    });
  } catch (err) {
    console.error("Login API Error:", err);
    res.status(500).json({ error: "خطا در برقراری ارتباط با سرور پایگاه داده" });
  }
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
      },
      token: {
        accessToken: "sec-access-token-" + user.uid,
        refreshToken: "sec-refresh-token-" + user.uid,
      },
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

app.post("/api/v1/services", async (req, res) => {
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

app.put("/api/v1/services/:id", async (req, res) => {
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

app.delete("/api/v1/services/:id", async (req, res) => {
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
app.get("/api/v1/requests", async (req, res) => {
  try {
    const requestsList = await db.select().from(serviceRequests);
    const formatted = requestsList.map((r) => ({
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
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }));
    res.json({ requests: formatted });
  } catch (err) {
    console.error("Get Requests Error:", err);
    res.status(500).json({ error: "خطا در دریافت پرونده‌ها و درخواست‌ها" });
  }
});

app.post("/api/v1/requests", async (req, res) => {
  const { serviceId, customerId, formData, invoiceAmount } = req.body;
  if (!serviceId || !customerId) {
    return res.status(400).json({ error: "اطلاعات ناقص است" });
  }

  try {
    const serviceList = await db.select().from(services).where(eq(services.id, serviceId));
    const customerList = await db.select().from(users).where(eq(users.uid, customerId));
    const service = serviceList[0];
    const customer = customerList[0];

    if (!service || !customer) {
      return res.status(404).json({ error: "خدمت یا کاربر یافت نشد" });
    }

    const trackingCode = "AM-" + Math.floor(10000000 + Math.random() * 90000000).toString();
    const invoiceNum = "INV-" + Math.floor(10000 + Math.random() * 90000).toString();
    const id = "req-" + Math.random().toString(36).substring(2, 11);
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");

    const newRequest = {
      id,
      trackingCode,
      serviceId,
      customerId,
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
    res.json({ message: "درخواست با موفقیت ثبت شد", request: newRequest });
  } catch (err) {
    console.error("Create Request Error:", err);
    res.status(500).json({ error: "خطا در ثبت و آغاز پرونده جدید" });
  }
});

// Update Wizard Step & Upload Documents
app.post("/api/v1/requests/:id/documents", async (req, res) => {
  const { id } = req.params;
  const { documents } = req.body;

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    const uploadedDocs = documents.map((doc: any) => ({
      id: "doc-" + Math.random().toString(36).substring(2, 11),
      name: doc.name,
      url: doc.url || "/uploads/sample-doc.jpg",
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

// Submit Payment
app.post("/api/v1/requests/:id/pay", async (req, res) => {
  const { id } = req.params;
  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    const invoice = targetReq.invoice as any;
    if (invoice) {
      invoice.status = "paid";
      invoice.paid_at = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
    }

    const payTracking = "PE-" + Math.floor(10000000 + Math.random() * 90000000).toString();
    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
    const updatedTimeline = [
      ...(targetReq.timeline as any[]),
      {
        id: "t-" + Math.random().toString(36).substring(2, 7),
        status: "under_review",
        title: "پرداخت آنلاین موفق و ارجاع به اپراتور",
        description: `پرداخت هزینه خدمت با شماره تراکنش ${payTracking} تایید شد و درخواست جهت بررسی مدارک به کارتابل اپراتور ارجاع گردید.`,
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
    res.status(500).json({ error: "خطا در پردازش اطلاعات بانکی" });
  }
});

// Request Actions (Change Status, upload final files, approve documents)
app.patch("/api/v1/requests/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status, operatorId, messageText, documentApprovals, resultFile } = req.body;

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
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
      updateFields.documents = [
        ...currentDocs,
        {
          id: "doc-res-" + Math.random().toString(36).substring(2, 7),
          name: resultFile.name || "نتیجه_نهایی_امیران.pdf",
          url: resultFile.url || "/uploads/result_sample.pdf",
          fileType: resultFile.fileType || "application/pdf",
          size: resultFile.size || "1.8 MB",
          status: "approved" as const,
          uploadedBy: "user-op",
        },
      ];
    }

    if (messageText) {
      const currentMessages = targetReq.messages as any[];
      updateFields.messages = [
        ...currentMessages,
        {
          id: "msg-" + Math.random().toString(36).substring(2, 11),
          senderId: "user-op",
          senderName: "علیرضا محسنی (اپراتور)",
          senderRole: "operator" as const,
          content: messageText,
          created_at: timestamp,
        },
      ];
    }

    updateFields.updatedAt = timestamp;

    await db.update(serviceRequests).set(updateFields).where(eq(serviceRequests.id, id));
    const updatedReqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));

    res.json({ message: "درخواست با موفقیت بروزرسانی شد", request: updatedReqList[0] });
  } catch (err) {
    console.error("Status Update API Error:", err);
    res.status(500).json({ error: "خطا در بروزرسانی وضعیت پرونده" });
  }
});

// 4. Message APIs
app.post("/api/v1/requests/:id/messages", async (req, res) => {
  const { id } = req.params;
  const { senderId, senderName, senderRole, content, attachmentName, attachmentUrl } = req.body;

  if (!content) {
    return res.status(400).json({ error: "محتوای پیام نمی‌تواند خالی باشد" });
  }

  try {
    const reqList = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
    const targetReq = reqList[0];
    if (!targetReq) {
      return res.status(404).json({ error: "درخواست یافت نشد" });
    }

    const timestamp = new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + " " + new Date().toLocaleDateString("fa-IR");
    const newMessage = {
      id: "msg-" + Math.random().toString(36).substring(2, 11),
      senderId,
      senderName,
      senderRole,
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
