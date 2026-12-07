import { eq, sql } from "drizzle-orm";
import seedDataJson from "../db.json";
import { db } from "./index";
import { users, services, serviceRequests } from "./schema";
import { ensurePromotionTables } from './promotions-init';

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

/**
 * Creates every table the API expects if it does not exist yet (idempotent).
 * Throws on failure so CLI runs (`npm run db:init`) exit non-zero and the
 * request middleware can surface real database problems instead of silently
 * serving an empty database.
 */
export async function ensureTablesExist() {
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
      national_id TEXT,
      address TEXT,
      postal_code TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Ensure wallet_balance column exists if table already created
  await db.execute(sql`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_balance INTEGER DEFAULT 0 NOT NULL;
  `);

  // Identity details the user fills in later from the profile tab (nullable:
  // a fresh account starts with these empty)
  await db.execute(sql`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS national_id TEXT;
  `);
  await db.execute(sql`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT;
  `);
  await db.execute(sql`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS postal_code TEXT;
  `);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT;`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_date TEXT;`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS occupation TEXT;`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS finance_categories (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')));
    CREATE TABLE IF NOT EXISTS wallet_classifications (transaction_id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES finance_categories(id));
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
      payment_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      ref_id TEXT,
      card_pan TEXT,
      wallet_credited_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      expires_at TIMESTAMP NOT NULL
    );
  `);
  // Tables created before PayPing lack this column.
  await db.execute(sql`ALTER TABLE payment_sessions ADD COLUMN IF NOT EXISTS payment_url TEXT;`);
  await db.execute(sql`ALTER TABLE payment_sessions ADD COLUMN IF NOT EXISTS wallet_credited_at TIMESTAMP;`);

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

  // One account per phone number: login looks accounts up by phone, so a
  // duplicate would make "which account am I?" random. If production already
  // holds duplicates the index cannot be built; log it loudly instead of
  // refusing to boot, and fix the rows by hand.
  try {
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS users_phone_number_unique ON users (phone_number)`);
  } catch (err) {
    console.error("[db] WARNING: duplicate phone numbers in users; unique index not created. Resolve duplicates:", (err as Error).message);
  }
}

/**
 * Development-only staff accounts, taken from the environment. Production
 * NEVER seeds staff: create the first admin with `npm run db:init` style
 * one-off scripts or SQL, using a phone number you actually own.
 *   DEV_ADMIN_PHONE=09xxxxxxxxx  DEV_OPERATOR_PHONE=09xxxxxxxxx
 */
async function seedDevStaff() {
  if (process.env.NODE_ENV === "production") return;
  const staff = [
    { uid: "dev-admin", phone: process.env.DEV_ADMIN_PHONE, role: "admin" as const, firstName: "مدیر", lastName: "آزمایشی" },
    { uid: "dev-operator", phone: process.env.DEV_OPERATOR_PHONE, role: "operator" as const, firstName: "کارشناس", lastName: "آزمایشی" },
  ];
  for (const s of staff) {
    if (!s.phone || !/^09\d{9}$/.test(s.phone)) continue;
    const existing = await db.select().from(users).where(eq(users.phoneNumber, s.phone));
    if (existing.length === 0) {
      await db.insert(users).values({ uid: s.uid, phoneNumber: s.phone, firstName: s.firstName, lastName: s.lastName, role: s.role, dateJoined: new Date().toLocaleDateString("fa-IR") });
      console.log(`[db] dev ${s.role} seeded for ${s.phone}`);
    }
  }
}

/**
 * Inserts seed records from src/db.json that are not present yet (idempotent:
 * existing rows are never modified or duplicated).
 */
export async function seedDatabase() {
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
}

let dbInitPromise: Promise<void> | null = null;

/**
 * Runs table creation + seeding once per process. If initialization fails
 * (e.g. the database was briefly unreachable at boot), the cached promise is
 * discarded so the next request/startup retries instead of staying broken.
 */
export function initDatabaseIfNeeded(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await ensureTablesExist();
      await ensurePromotionTables();
      await seedDatabase();
      await seedDevStaff();
    })().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}
