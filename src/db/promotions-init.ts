import { sql } from 'drizzle-orm';
import { db } from './index';

export async function ensurePromotionTables() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS referral_settings (id INTEGER PRIMARY KEY CHECK (id = 1), enabled BOOLEAN NOT NULL DEFAULT FALSE, reward INTEGER NOT NULL DEFAULT 0 CHECK (reward >= 0));
    INSERT INTO referral_settings (id) VALUES (1) ON CONFLICT DO NOTHING;
    CREATE TABLE IF NOT EXISTS referral_links (user_id TEXT PRIMARY KEY REFERENCES users(uid), code TEXT NOT NULL UNIQUE, enabled BOOLEAN NOT NULL DEFAULT TRUE);
    CREATE TABLE IF NOT EXISTS referral_visits (token TEXT PRIMARY KEY, referrer_id TEXT NOT NULL REFERENCES users(uid), expires_at TIMESTAMP NOT NULL);
    CREATE TABLE IF NOT EXISTS referral_rewards (customer_id TEXT PRIMARY KEY REFERENCES users(uid), referrer_id TEXT NOT NULL REFERENCES users(uid), amount INTEGER NOT NULL CHECK (amount >= 0), created_at TIMESTAMP NOT NULL DEFAULT NOW(), CHECK (customer_id <> referrer_id));
    CREATE TABLE IF NOT EXISTS discount_codes (code TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('fixed', 'percent')), value INTEGER NOT NULL CHECK (value > 0), cap INTEGER CHECK (cap > 0), min_amount INTEGER NOT NULL DEFAULT 0 CHECK (min_amount >= 0), max_uses INTEGER CHECK (max_uses > 0), per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0), service_id TEXT REFERENCES services(id), starts_at TIMESTAMP, expires_at TIMESTAMP, enabled BOOLEAN NOT NULL DEFAULT TRUE);
    CREATE TABLE IF NOT EXISTS discount_uses (request_id TEXT PRIMARY KEY REFERENCES service_requests(id), code TEXT NOT NULL REFERENCES discount_codes(code), user_id TEXT NOT NULL REFERENCES users(uid), amount INTEGER NOT NULL CHECK (amount >= 0), created_at TIMESTAMP NOT NULL DEFAULT NOW());
    CREATE INDEX IF NOT EXISTS discount_uses_code_user ON discount_uses(code, user_id);
    CREATE INDEX IF NOT EXISTS referral_rewards_referrer ON referral_rewards(referrer_id);
    CREATE INDEX IF NOT EXISTS referral_visits_expiry ON referral_visits(expires_at);
  `);
}
