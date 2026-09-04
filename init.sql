-- ============================================================
-- اسکریپت کامل ساخت جداول و درج داده‌های اولیه دیتابیس (PostgreSQL / Neon)
-- پروژه: دفتر خدمات الکترونیک امیران
-- ============================================================

-- ۱. ساخت جدول کاربران (users)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  phone_number TEXT NOT NULL,
  email TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL, -- 'customer' | 'operator' | 'admin'
  date_joined TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ۲. ساخت جدول خدمات (services)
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

-- ۳. ساخت جدول درخواست‌های خدمات (service_requests)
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

-- ۴. ساخت جدول اعلان‌ها (notifications)
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE NOT NULL
);

-- ============================================================
-- درج داده‌های اولیه (Seed Data)
-- ============================================================

-- درج کاربران نمونه
INSERT INTO users (uid, phone_number, email, first_name, last_name, role, date_joined)
VALUES 
  ('usr_admin_1', '09121111111', 'admin@amiran.ir', 'مدیر', 'سیستم', 'admin', '۱۴۰۲/۰۱/۰۱'),
  ('usr_operator_1', '09122222222', 'operator@amiran.ir', 'کارشناس', 'پشتیبانی', 'operator', '۱۴۰۲/۰۲/۱۵'),
  ('usr_customer_1', '09123333333', 'customer@gmail.com', 'علی', 'محمدی', 'customer', '۱۴۰۲/۰۵/۱۰')
ON CONFLICT (uid) DO NOTHING;

-- درج خدمات نمونه
INSERT INTO services (id, title, description, price, est_completion_days, category, required_documents, form_schema, is_active, icon)
VALUES 
  (
    'srv_company_reg', 
    'ثبت شرکت با مسئولیت محدود', 
    'انجام کلیه مراحل حقوقی، استعلام نام و ثبت رسمی شرکت در اداره ثبت شرکت‌ها', 
    ۴۵۰۰۰۰۰, 
    ۷, 
    'ثبتی و حقوقی', 
    '["کارت ملی تمامی اعضا", "شناسنامه تمامی اعضا", "گواهی عدم سوءپیشه", "تاییدیه آدرس پستی"]'::jsonb, 
    '[{"id":"company_name","label":"نام‌های پیشنهادی شرکت","type":"textarea","required":true,"placeholder":"حداقل ۳ نام ۵ کلمه‌ای به ترتیب اولویت"},{"id":"capital","label":"سرمایه اولیه (ریال)","type":"number","required":true,"placeholder":"۱۰,۰۰۰,۰۰۰"}]'::jsonb, 
    TRUE, 
    'Building2'
  ),
  (
    'srv_trade_card', 
    'صدور و تمدید کارت بازرگانی', 
    'اخذ کارت بازرگانی برای اشخاص حقیقی و حقوقی جهت واردات و صادرات کالا', 
    ۶۸۰۰۰۰۰, 
    ۱۰, 
    'بازرگانی و تجارت', 
    '["کارت ملی و شناسنامه", "عکس ۴*۳ جدید", "مدرک تحصیلی یا گواهی سابقه", "سند یا اجاره‌نامه محل کسب"]'::jsonb, 
    '[{"id":"trade_type","label":"نوع کارت","type":"select","required":true,"options":["حقیقی","حقوقی"]},{"id":"activity_code","label":"حوزه فعالیت اصلی","type":"text","required":true,"placeholder":"مثلاً مواد غذایی یا الکترونیک"}]'::jsonb, 
    TRUE, 
    'CreditCard'
  ),
  (
    'srv_tax_declaration', 
    'تنظیم و ارسال اظهارنامه مالیاتی', 
    'محاسبه و ارسال اظهارنامه عملکرد و ارزش افزوده اصناف و شرکت‌ها', 
    ۲۵۰۰۰۰۰, 
    ۳, 
    'مالیاتی', 
    '["دفاتر اسناد مالی سال گذشته", "صورت‌حساب‌های فروش", "گواهی ثبت‌نام مؤدیان"]'::jsonb, 
    '[{"id":"tax_year","label":"سال مالیاتی","type":"select","required":true,"options":["۱۴۰۲","۱۴۰۳"]},{"id":"turnover","label":"گردش مالی تقریبی (تومان)","type":"number","required":true}]'::jsonb, 
    TRUE, 
    'FileSpreadsheet'
  )
ON CONFLICT (id) DO NOTHING;

-- درج درخواست نمونه
INSERT INTO service_requests (
  id, tracking_code, service_id, customer_id, customer_name, customer_phone, 
  operator_id, status, current_step, form_data, documents, timeline, messages, invoice, payment_tracking_code, created_at, updated_at
)
VALUES (
  'req_1001', 
  'AMR-849201', 
  'srv_company_reg', 
  'usr_customer_1', 
  'علی محمدی', 
  '09123333333', 
  'usr_operator_1', 
  'under_review', 
  ۲, 
  '{"company_name":"۱. شرکت آریا آرا پارس\n۲. توسعه فناوری امیران\n۳. پیشرو داده آنلاین","capital":"10000000"}'::jsonb, 
  '[{"id":"doc_1","name":"national_card.jpg","size":"1.2 MB","uploadedAt":"۱۴۰۳/۰۵/۱۰","status":"approved","url":"#"}]'::jsonb, 
  '[{"id":"tl_1","title":"ثبت درخواست اولیه","description":"درخواست توسط مشتری ثبت شد","timestamp":"۱۴۰۳/۰۵/۱۰ - ۱۰:۳۰","status":"completed"},{"id":"tl_2","title":"بررسی کارشناس","description":"پرونده به کارشناس پشتیبانی ارجاع شد","timestamp":"۱۴۰۳/۰۵/۱۰ - ۱۱:۱۵","status":"current"}]'::jsonb, 
  '[{"id":"msg_1","senderRole":"customer","senderName":"علی محمدی","text":"سلام، مدارک بنده تایید شده است؟","timestamp":"۱۴۰۳/۰۵/۱۰ - ۱۲:۰۰"},{"id":"msg_2","senderRole":"operator","senderName":"کارشناس پشتیبانی","text":"سلام جناب محمدی، بله مدارک در حال استعلام از ثبت احوال است.","timestamp":"۱۴۰۳/۰۵/۱۰ - ۱۲:۰۵"}]'::jsonb, 
  '{"amount":4500000,"status":"paid","issuedAt":"۱۴۰۳/۰۵/۱۰","trackingCode":"PAY-992182"}'::jsonb, 
  'PAY-992182', 
  '۱۴۰۳/۰۵/۱۰', 
  '۱۴۰۳/۰۵/۱۰'
)
ON CONFLICT (id) DO NOTHING;

-- درج اعلان نمونه
INSERT INTO notifications (id, user_id, title, description, timestamp, read)
VALUES 
  ('notif_1', 'usr_customer_1', 'تغییر وضعیت درخواست', 'درخواست ثبت شرکت شما به مرحله بررسی کارشناس منتقل شد.', '۱۴۰۳/۰۵/۱۰ - ۱۱:۱۵', FALSE)
ON CONFLICT (id) DO NOTHING;
