# امیرانت (Amirant) — مستندات معماری، بانک اطلاعاتی و جریان کاری

این سند معماری **پياده‌سازی‌شدهٔ** پلتفرم خدمات اداری و ثبتی امیرانت را توصیف می‌کند.
هرچه در این سند آمده از خود کد استخراج شده است؛ اگر با کد اختلاف داشت، **کد مرجع است**.

## ۱. معماری نرم‌افزار پس از مهاجرت به Next.js

یک اپلیکیشن Next.js 16 با React 19 و Tailwind CSS 4 (PostCSS)، روی Node.js اجرا می‌شود.
صفحهٔ عمومی و پنل کارکنان در App Router قرار دارند. بک‌اند Express در `server.ts`
فقط یک app صادر می‌کند و خودش پورت یا Vite middleware راه‌اندازی نمی‌کند.

```text
Browser → Next.js
           /          → src/app/page.tsx
           /services  → src/app/services/page.tsx
           /services/[slug] → service detail and canonical metadata
           /services/[slug]/request → request wizard / login gate
           /tracking  → public tracking
           /dashboard → customer dashboard
           /admin     → src/app/admin/page.tsx
           /api/v1/*  → src/pages/api/[...path].ts → Express → Drizzle → PostgreSQL
           /_next/*   → generated assets
```

متادیتا، زبان فارسی، راست‌چین و فونت در `src/app/layout.tsx` قرار دارند.
پوستهٔ تعاملی `src/App.tsx` جریان‌های موجود ثبت درخواست و کارتابل را نگه می‌دارد؛
مسیریابی کاتالوگ، جزئیات، ثبت درخواست، پیگیری و کارتابل با مسیرهای مستقل Next.js انجام می‌شود؛ وضعیت فیلترها و شمارهٔ صفحه در query string نگه داشته می‌شود.
صفحهٔ اصلی با حفظ بنفش قبلی و اولویت دسترسی سریع به خدمات در `LandingPage.tsx` بازطراحی شده و خدمات، هزینه‌ها و پیگیری از API واقعی می‌آیند.

- توسعه: `next dev --webpack`؛ ساخت: `next build --webpack`؛ اجرا: `next start`.
- Docker/Coolify: خروجی `.next/standalone` با `node server.js` اجرا می‌شود.
- Vercel: فریم‌ورک Next.js، بدون آداپتور دستی `api/index.ts` یا rewrite به `index.html`.
- API Node runtime دارد؛ parsing توسط Express حفظ شده تا multer و آپلود فایل کار کنند.
- `npm run db:init` از `scripts/init-db.ts` استفاده می‌کند. آماده‌سازی خودکار دیتابیس در اولین درخواست API هم حفظ شده است.
- احراز هویت، نقش‌ها، فایل‌های محافظت‌شده، OTP و پرداخت همچنان در Express هستند.

## ۲. مدل داده (ERD — مطابق `src/db/schema.ts`)

هشت جدول؛ طراحی عمدتاً **بدون وابستگی خارجی (FK constraint)** است و ارجاع‌ها با
`uid` منطقی نگه داشته می‌شوند. فایل‌ها در دیتابیس ذخیره می‌شوند، نه روی دیسک.

```
┌──────────────────────────────────┐
│ users                            │
├──────────────────────────────────┤
│ id            serial  PK         │
│ uid           text    UNIQUE     │◄───────────┐  ارجاع منطقی از همه جدول‌ها
│ phone_number  text    NOT NULL   │            │  (بدون FK واقعی)
│ email         text               │            │
│ first_name / last_name  text     │            │
│ role          text  'customer'   │            │
│                    |'operator'   │            │
│                    |'admin'      │            │
│ date_joined   text (شمسی)        │            │
│ wallet_balance integer default 0 │            │
│ national_id   text (اختیاری)     │            │
│ address       text (اختیاری)     │            │
│ postal_code   text (اختیاری)     │            │
│ created_at    timestamp          │            │
└──────────────────────────────────┘            │
                                                │
┌──────────────────────────────────┐            │
│ services                         │            │
├──────────────────────────────────┤            │
│ id                text PK        │            │
│ title / description  text        │            │
│ price             integer (ریال) │            │
│ est_completion_days integer      │            │
│ category          text           │            │
│ required_documents jsonb text[]  │            │
│ form_schema       jsonb  ← فرم داینامیک       │
│ is_active         boolean        │            │
│ icon              text           │            │
└──────────────────────────────────┘            │
                                                │
┌────────────────────────────────────────────────────────────────┐
│ service_requests                                              │
├────────────────────────────────────────────────────────────────┤
│ id                   text PK                                  │
│ tracking_code        text UNIQUE   ← کلید استعلام عمومی       │
│ service_id           text                                      │
│ customer_id          text          ────────────────────────────┤
│ customer_name / customer_phone  text                          │
│ operator_id          text  NULL    ────────────────────────────┤
│ status               text  'pending' | 'waiting_for_documents' │
│                           | 'under_review' | 'in_progress'     │
│                           | 'completed' | 'rejected'           │
│                           | 'cancelled'                        │
│ current_step         integer                                  │
│ form_data            jsonb   پاسخ فرم داینامیک                │
│ documents            jsonb   UploadedFile[]                   │
│ timeline             jsonb   TimelineEvent[]                  │
│ messages             jsonb   Message[]                        │
│ invoice              jsonb   NULL                             │
│ payment_tracking_code text                                     │
│ created_at / updated_at  text   ← رشتهٔ تاریخ شمسی             │
└────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────┐  ┌──────────────────────────────────┐
│ sessions                         │  │ otp_codes                        │
├──────────────────────────────────┤  ├──────────────────────────────────┤
│ token       text PK (تصادفی)     │  │ phone_number  text PK            │
│ user_id     text                 │  │ code          text  (۵ رقمی)     │
│ created_at  timestamp            │  │ e164          text               │
│ expires_at  timestamp            │  │ message_id / provider_status     │
└──────────────────────────────────┘  │ attempts      integer            │
                                      │ last_sent_at / expires_at        │
┌──────────────────────────────────┐  └──────────────────────────────────┘
│ payment_sessions                 │
├──────────────────────────────────┤  ┌──────────────────────────────────┐
│ authority   text PK              │  │ case_files                       │
│ amount      integer              │  ├──────────────────────────────────┤
│ description / type / target_id   │  │ id          text PK (تصادفی)     │
│ user_id     text                 │  │ request_id  text NULL            │
│ customer_phone / callback_url    │  │ uploaded_by text                 │
│ status      'pending' |          │  │ file_name / mime_type            │
│             'verified' |'failed' │  │ byte_size   integer              │
│ ref_id / card_pan                │  │ data        bytea ← بایت فایل    │
│ created_at / expires_at          │  │ created_at  timestamp            │
└──────────────────────────────────┘  └──────────────────────────────────┘

┌──────────────────────────────────┐
│ notifications                    │
├──────────────────────────────────┤
│ id text PK · user_id text        │
│ title / description / timestamp  │
│ read boolean default false       │
└──────────────────────────────────┘
```

**داده‌های اولیه (Seed):** منبع، فایل `src/db.json` است که `src/db/init.ts` آن را در اولین
درخواست API (یا با `npm run db:init`) و به‌صورت **idempotent** وارد می‌کند: یک کاربر `admin`
(`09121111111`) و یک کاربر `operator` (`09122222222`). بقیهٔ کاربران با ثبت‌نام ساخته می‌شوند.

---

## ۳. ساختار واقعی پروژه

```text
server.ts                         Express app and API business logic
next.config.ts                    Next.js standalone + TS extension aliases
postcss.config.mjs                Tailwind 4 integration
src/app/layout.tsx                Persian RTL document and metadata
src/app/page.tsx                  Public page
src/app/admin/page.tsx            Staff page (noindex)
src/pages/api/[...path].ts        Node adapter for the existing API
src/App.tsx                      Client application state and existing flows
src/components/LandingPage.tsx    Redesigned homepage
src/components/Navbar.tsx         Responsive public navigation
src/home.css                      Homepage design tokens and responsive styles
src/db/                           Drizzle schema, connection and initialization
scripts/init-db.ts                Database bootstrap CLI
.agents/skills/ui-ux-pro-max/      Project-local skill
 design-system/amirant/MASTER.md   Project design decisions
```

دو درگاه `/` برای مشتریان و `/admin` برای کارکنان، نقش‌ها و ورود جداگانه دارند.

## ۴. ساختار API (مطابق `server.ts`)

همهٔ مسیرها زیر `/api/v1` هستند. `authenticate` توکن `Bearer` را از جدول `sessions`
اعتبارسنجی می‌کند.

### عمومی (بدون احراز هویت)

| متد | مسیر | محدودیت | توضیح |
| :--- | :--- | :--- | :--- |
| GET | `/auth/config` | — | حالت فعال ارسال کد و TTL (بدون افشای اطلاعات فنی سرویس‌دهنده) |
| POST | `/auth/send-otp` | ۱۵/دقیقه | درخواست کد؛ پارامتر `scope` = `customer` (سایت) یا `staff` (پنل) |
| POST | `/auth/verify-otp` | ۲۵/دقیقه | تایید کد و صدور سشن؛ بازگشت کاربر جدید در صورت عدم وجود |
| POST | `/auth/register` | ۱۰/دقیقه | تکمیل ثبت‌نام (نام، ایمیل...) |
| GET | `/services` | — | کاتالوگ خدمات فعال |
| GET | `/track/:code` | ۲۰/دقیقه | استعلام عمومی با کد رهگیری (نام ماسک‌شده؛ بدون مدارک، فرم و چت) |
| GET | `/payment/zarinpal/config` | — | فعال بودن درگاه پرداخت |
| GET | `/payment/zarinpal/callback` | — | بازگشت کاربر از درگاه به سمت سایت |

### نیازمند ورود (کاربر)

| متد | مسیر | توضیح |
| :--- | :--- | :--- |
| GET | `/auth/me` | اطلاعات کاربر جاری |
| POST | `/auth/logout` | ابطال سشن |
| POST | `/uploads` | آپلود مدرک (حداکثر ۱۵MB، ۳۰/دقیقه) — دسترسی به `multer` حافظه‌ای |
| GET | `/files/:id` | دانلود فایل؛ فقط مالک پرونده یا کارشناس/مدیر مجاز است |
| GET | `/requests` | فهرست پرونده‌ها، **بر اساس نقش** فیلتر می‌شود |
| POST | `/requests` | ثبت پروندهٔ جدید (خروجی جادوگر) + تخصیص کد رهگیری |
| POST | `/requests/:id/documents` | پیوست مدارک به پرونده |
| POST | `/requests/:id/pay` | آغاز پرداخت پرونده یا کیف پول |
| POST | `/requests/:id/cancel` | لغو پرونده توسط مشتری |
| POST | `/requests/:id/messages` | ارسال پیام در گفتگوی پرونده |
| POST | `/requests/:id/review` | بازبینی؛ فقط کارشناس/مدیر |
| PATCH | `/requests/:id/status` | تغییر وضعیت؛ فقط کارشناس/مدیر (مشتری ۴۰۳ می‌گیرد) |
| POST | `/payment/zarinpal/request` | ساخت تراکنش و دریافت لینک درگاه |
| POST | `/payment/zarinpal/verify` | تایید تراکنش (fail-closed) |
| GET/PATCH | `/users/:uid` | خواندن/ویرایش پروفایل |
| GET | `/users/:uid/wallet` | موجودی کیف پول |
| POST | `/users/:uid/wallet/topup` | شارژ کیف پول |
| GET | `/notifications/:userId` | فهرست اعلان‌ها |

### فقط مدیر (`requireRole("admin")`)

| متد | مسیر | توضیح |
| :--- | :--- | :--- |
| POST | `/services` | ایجاد خدمت جدید با فرم داینامیک |
| PUT | `/services/:id` | ویرایش خدمت |
| DELETE | `/services/:id` | حذف خدمت |

---

## ۵. جریان کاری (Application Flow)

### ورود — دو درگاه جدا

احراز هویت **فقط با کد یک‌بارمصرف پیامکی** است؛ رمز عبوری در سیستم وجود ندارد.

1. کاربر در سایت عمومی شماره را وارد می‌کند → `send-otp` با `scope=customer`.
   اگر شماره متعلق به کارکنان باشد، سرور **۴۰۳** با پیام «از درگاه /admin وارد شوید» می‌دهد.
2. کارشناس/مدیر در `/admin` وارد می‌شود → `scope=staff`. اگر شماره کارمند نباشد **۴۰۳**.
3. بررسی «درِ درست» **پیش از مصرف کردن کد** انجام می‌شود تا یک تلاش اشتباه، کدی که کاربر
   در درگاه درست لازم دارد را نسوزاند.
4. کد ۵ رقمی با `crypto.randomInt` ساخته می‌شود، ۱۲۰ ثانیه اعتبار دارد، و حداکثر تلاش‌ها
   در جدول `otp_codes` شمرده می‌شود (چندنمونه‌ای‌امن).
5. تایید موفق → توکن تصادفی در جدول `sessions` با تاریخ انقضا.

### جادوگر ثبت پرونده

۱. تکمیل فرم داینامیک خدمت → ۲. بارگذاری مدارک (Drag & Drop) → ۳. بازبینی نهایی →
۴. پرداخت (زرین‌پال یا کیف پول) → ۵. صدور کد رهگیری، ثبت تایم‌لاین، و ارجاع به کارتابل کارشناس.

### کارتابل‌ها

- **مشتری:** پیگیری تایم‌لاین، بارگذاری مدارک کسری، گفتگو با کارشناس، دریافت سند نهایی، کیف پول.
- **کارشناس:** کارتابل پرونده‌های ارجاعی، تایید/رد با ذکر علت («نیاز به اصلاح مدرک»)، چت،
  تخصیص مجدد، آپلود خروجی نهایی. اعداد داشبورد او از داده‌ی واقعی پرونده‌ها محاسبه می‌شود.
- **مدیر:** دید کلان (توزیع وضعیت پرونده‌ها، مطالبات وصول‌نشده)، مدیریت خدمات و فرم‌های داینامیک.

### استعلام عمومی

از مسیر `/track/:code` — بدون نیاز به ورود، با نام ماسک‌شده و بدون دسترسی به مدارک، فرم،
چت یا سند نهایی.

---

## ۶. تصمیمات معماری و مسیرهای بررسی‌شده

### تصمیمات پیاده‌شده

- **ذخیرهٔ فایل در دیتابیس به‌صورت `bytea`** — مدارک روی دیسک محلی نوشته نمی‌شوند. این
  انتخابی است که اپ را با هر دو بستر کانتینر و سرورلس سازگار می‌کند؛ روی سرورلس
  فایل‌سیستم موقتی است و نوشتن روی دیسک به ازدست‌رفتن داده می‌انجامد. دسترسی تنها از
  `/api/v1/files/:id` و با بررسی مالکیت/نقش امکان دارد (نه URL حدسی‌پذیر).
- **اعتبارسنجی روی سرور، همیشه** — وضعیت پرونده و مبالغ هرگز از سمت کلاینت پذیرفته نمی‌شوند.
- **سشن سروری به‌جای JWT** — توکن‌ها در جدول `sessions` نگه داشته می‌شوند تا ابطال فوری
  (خروج) ممکن باشد.
- **حالت‌های چندنمونه‌ای امن** — OTP و پرداخت در دیتابیس‌اند، نه در حافظهٔ پروسه؛ پس چند
  نمونهٔ همزمان (سرورلس) درست کار می‌کند.
- **فرم‌های پویا (`form_schema`)** — افزودن خدمت جدید بدون کدنویسی مجدد فرانت‌اند.
- **شکست بسته در پرداخت** — اگر درگاه تایید نکند، پرونده پرداخت‌شده علامت نمی‌خورد.
- **آپلود حافظه‌ای (۱۵MB)** — فایل پیش از درج اعتبارسنجی می‌شود.

### مسیرهای بررسی و ردشده

- **مهاجرت کامل به Next.js (App Router):** بررسی و رد شد. بخش عمدهٔ اپ پشت لاگین است و از
  SSR سودی نمی‌برد؛ تبدیل ۲۵۶۵ خط اندپوینت Express به route handler فقط ریسک رگرسیون در
  ورود، آپلود و پرداخت ایجاد می‌کند. **تنها موردی که Next برایش برنده است، SEO صفحات
  عمومی است** (هر مسیر خدمت باید HTML واقعی و متای اختصاصی داشته باشد) که با تزریق متا در
  سرور و پیش‌رندر صفحات عمومی، بدون تغییر استک قابل حل است. اگر روزی سایت محتوایی با
  صدها صفحهٔ فرود و ISR لازم شد، آن زمان بازنگری شود.
- **Django 5 + DRF / Celery + Redis / Nginx:** در نسخهٔ پیشین همین سند توصیف شده بود اما
  **هرگز پیاده‌سازی نشد**. کارهای پس‌زمینهٔ مورد نیاز (ارسال پیامک، تایید پرداخت) به‌صورت
  همگام و با timeout انجام می‌شوند که برای مقیاس فعلی کافی است؛ اگر حجم کار پس‌زمینه
  زیاد شد، گزینه‌ها به ترتیب ارزانی: کوئری زمان‌بندی‌شده در همان پروسه، سپس صف بیرونی.
- **یادداشت تاریخی قبل از مهاجرت — `Dockerfile.next`:** اسکافولد مرده که `npm run build` را برای `.next/standalone`
  فرض می‌کرد — این پروژه هرگز آن را تولید نمی‌کند. حذف شد.

### ریسک‌های شناخته‌شده

| ریسک | وضعیت | راهکار |
| :--- | :--- | :--- |
| خالی بودن کلید پیامک در پروداکشن | اگر نه IPPanel و نه گیت‌وی تنظیم شود، سرور در حالت توسعه‌ای «موفقیت» برمی‌گرداند و کاربر پیامک نمی‌گیرد | حتماً یکی از دو مسیر ارسال را در Environment Variables ست کنید |
| سقف اتصال پستگرس روی Vercel | Pool در سطح ماژول ساخته می‌شود؛ هر نمونهٔ تابع Pool خودش را دارد | رشتهٔ اتصال pooled (مثل Neon) یا `max` پایین، یا استقرار کانتینری |
| نبود تست خودکار | هیچ تستی در مخزن نیست؛ اعتبارسنجی دستی و `tsc --noEmit` است | افزودن تست دود (smoke) برای مسیرهای حیاتی |
| متای SEO مشترک بین مسیرها | همهٔ مسیرها یک `index.html` می‌گیرند و `canonical` ثابت است | تزریق متای اختصاصی هر مسیر + sitemap/robots |
