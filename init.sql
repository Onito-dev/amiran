-- ============================================================
-- اسکریپت کامل ساخت جداول و درج داده‌های اولیه دیتابیس (PostgreSQL / Neon)
-- پروژه: دفتر خدمات الکترونیک امیرانت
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
  national_id TEXT,
  address TEXT,
  postal_code TEXT,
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
-- توجه: ارقام لاتین (نه فارسی) — اعداد فارسی در محاسبات SQL شکست می‌خورند
-- ============================================================

-- درج کاربران اولیه (admin و operator — مشتریان با ثبت‌نام ساخته می‌شوند)
INSERT INTO users (uid, phone_number, email, first_name, last_name, role, date_joined)
VALUES 
  ('usr_admin_1', '09121111111', 'admin@amirant.ir', 'مدیر', 'سیستم', 'admin', '۱۴۰۲/۰۱/۰۱'),
  ('usr_operator_1', '09122222222', 'operator@amirant.ir', 'کارشناس', 'پشتیبانی', 'operator', '۱۴۰۲/۰۲/۱۵')
ON CONFLICT (uid) DO NOTHING;

-- درج خدمات نمونه (با ارقام لاتین؛ form_schema هماهنگ با src/db.json)
INSERT INTO services (id, title, description, price, est_completion_days, category, required_documents, form_schema, is_active, icon)
VALUES 
  (
    'srv_company_reg', 
    'ثبت شرکت با مسئولیت محدود', 
    'انجام کلیه مراحل حقوقی، استعلام نام و ثبت رسمی شرکت در اداره ثبت شرکت‌ها', 
    4500000, 
    7, 
    'ثبتی و حقوقی', 
    '["کارت ملی تمامی اعضا", "شناسنامه تمامی اعضا", "تاییدیه آدرس پستی"]'::jsonb, 
    '[{"name":"company_name","label":"نام‌های پیشنهادی شرکت","type":"textarea","required":true,"placeholder":"حداقل ۳ نام ۵ کلمه‌ای به ترتیب اولویت"},{"name":"capital","label":"سرمایه اولیه (ریال)","type":"number","required":true,"placeholder":"۱۰,۰۰۰,۰۰۰"},{"name":"nationalCode","label":"کد ملی ۱۰ رقمی متقاضی","type":"text","required":true}]'::jsonb, 
    TRUE, 
    'Building2'
  ),
  (
    'srv_trade_card', 
    'صدور و تمدید کارت بازرگانی', 
    'اخذ کارت بازرگانی برای اشخاص حقیقی و حقوقی جهت واردات و صادرات کالا', 
    6800000, 
    10, 
    'بازرگانی و تجارت', 
    '["کارت ملی و شناسنامه", "عکس جدید", "مدرک تحصیلی یا گواهی سابقه", "سند یا اجاره‌نامه محل کسب"]'::jsonb, 
    '[{"name":"trade_type","label":"نوع کارت","type":"select","required":true,"options":["حقیقی","حقوقی"]},{"name":"activity_code","label":"حوزه فعالیت اصلی","type":"text","required":true,"placeholder":"مثلاً مواد غذایی یا الکترونیک"},{"name":"nationalCode","label":"کد ملی ۱۰ رقمی متقاضی","type":"text","required":true}]'::jsonb, 
    TRUE, 
    'CreditCard'
  ),
  (
    'srv_tax_declaration', 
    'تنظیم و ارسال اظهارنامه مالیاتی', 
    'محاسبه و ارسال اظهارنامه عملکرد و ارزش افزوده اصناف و شرکت‌ها', 
    2500000, 
    3, 
    'مالیاتی', 
    '["اسناد مالی سال گذشته", "صورت‌حساب‌های فروش", "گواهی ثبت‌نام مؤدیان"]'::jsonb, 
    '[{"name":"tax_year","label":"سال مالیاتی","type":"select","required":true,"options":["۱۴۰۲","۱۴۰۳"]},{"name":"turnover","label":"گردش مالی تقریبی (تومان)","type":"number","required":true},{"name":"nationalCode","label":"کد ملی ۱۰ رقمی متقاضی","type":"text","required":true}]'::jsonb, 
    TRUE, 
    'FileSpreadsheet'
  ),
  (
    'srv_fuel_card', 
    'کارت سوخت هوشمند', 
    'ثبت‌نام و اخذ کارت سوخت هوشمند برای ناوگان حمل‌ونقل و اشخاص حقیقی', 
    1500000, 
    3, 
    'حمل‌ونقل', 
    '["کارت ملی", "گواهینامه رانندگی", "سند یا اجاره‌نامه خودرو"]'::jsonb, 
    '[{"name":"vehicle_type","label":"نوع خودرو","type":"select","required":true,"options":["سواری","وانت","کامیون","اتوبوس"]},{"name":"plate_number","label":"شماره پلاک خودرو","type":"text","required":true,"placeholder":"مثلاً ۱۲ ب ۳۴۵ ایران ۱۱"},{"name":"nationalCode","label":"کد ملی ۱۰ رقمی متقاضی","type":"text","required":true}]'::jsonb, 
    TRUE, 
    'Car'
  ),
  (
    'srv_portal_reg', 
    'ثبت‌نام در سامانه‌های دولتی', 
    'ثبت‌نام و راه‌اندازی حساب کاربری در سامانه‌های دولتی مورد نیاز کسب‌وکار شما', 
    900000, 
    2, 
    'ثبتی و حقوقی', 
    '["کارت ملی", "شماره موبایل به نام متقاضی", "ایمیل فعال"]'::jsonb, 
    '[{"name":"portal_name","label":"نام سامانه مورد نظر","type":"text","required":true,"placeholder":"مثلاً سامانه جامع تجارت یا درگاه ملی خدمات"},{"name":"nationalCode","label":"کد ملی ۱۰ رقمی متقاضی","type":"text","required":true}]'::jsonb, 
    TRUE, 
    'Globe'
  ),
  (
    'srv_influencer_reg', 
    'ثبت‌نام اینفلوئنسرها', 
    'ثبت‌نام فعالان رسانه‌های اجتماعی در سامانه رسمی پیام‌رسان‌ها و فعالیت تبلیغاتی', 
    1200000, 
    4, 
    'رسانه و تبلیغات', 
    '["کارت ملی", "لینک صفحات فعال در شبکه‌های اجتماعی", "توضیح حوزه فعالیت"]'::jsonb, 
    '[{"name":"platform","label":"پلتفرم اصلی فعالیت","type":"select","required":true,"options":["اینستاگرام","آپارات","یوتیوب","تلگرام","سایر"]},{"name":"followers_count","label":"تعداد دنبال‌کنندگان تقریبی","type":"number","required":true},{"name":"nationalCode","label":"کد ملی ۱۰ رقمی متقاضی","type":"text","required":true}]'::jsonb, 
    TRUE, 
    'Users'
  )
ON CONFLICT (id) DO NOTHING;
