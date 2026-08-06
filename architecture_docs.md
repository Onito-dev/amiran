# امیران (Amiran) - مستندات معماری نرم‌افزار، بانک اطلاعاتی و جریان کاری
این سند حاوی طراحی کامل معماری، ساختار بانک اطلاعاتی (ERD)، درختواره پوشه‌ها، ساختار APIها و جزئیات طراحی UI/UX برای پلتفرم ارائه‌دهنده خدمات اداری و دولتی **امیران** است.

---

## ۱. معماری نرم‌افزار (Software Architecture)
پلتفرم امیران با رویکرد **Clean Architecture** و رعایت اصول **SOLID** طراحی شده است تا پایداری بالا، توسعه‌پذیری آسان و امنیت مناسب را در مقیاس تولید فراهم کند.

### سیستم کلی (System Overview)
- **Frontend (سمت کاربر)**: با استفاده از **Next.js 15 (App Router)** طراحی شده است. از **Tailwind CSS** برای استایل‌دهی مدرن راست‌چین (RTL)، **Framer Motion** برای پویانمایی‌ها و **TanStack Query (React Query)** برای مدیریت بهینه وضعیت سرور و حافظه پنهان استفاده می‌کند.
- **Backend (سمت سرور)**: با استفاده از **Django 5** و **Django REST Framework (DRF)** طراحی شده است. به کمک **PostgreSQL** به عنوان پایگاه داده رابطه‌ای اصلی، فرآیندها را ذخیره می‌سازد.
- **Asynchronous Task Queue (صف کارها)**: از **Celery** و **Redis** برای کارهای پس‌زمینه (مانند صدور فاکتور پی‌دی‌اف، ارسال پیامک/ایمیل وضعیت، و بررسی‌های خودکار فایل‌ها) استفاده می‌شود.
- **Infrastructure (زیرساخت)**: کانتینرهای داکر به وسیله **Docker Compose** مدیریت شده و پشت یک لایه معکوس **Nginx** قرار دارند که وظیفه فشرده‌سازی، کشینگ و SSL Termination را بر عهده دارد.

```
       ┌─────────────────────────────────────────────────────────┐
       │                       NGINX (Reverse Proxy)              │
       └────────────────────────────┬────────────────────────────┘
                                    │
                  ┌─────────────────┴─────────────────┐
                  ▼                                   ▼
   ┌─────────────────────────────┐     ┌─────────────────────────────┐
   │    Next.js Frontend (3000)  │     │    Django Backend (8000)    │
   └─────────────────────────────┘     └──────────────┬──────────────┘
                                                      │
                            ┌─────────────────────────┼─────────────────────────┐
                            ▼                         ▼                         ▼
                 ┌────────────────────┐    ┌────────────────────┐    ┌────────────────────┐
                 │ PostgreSQL (5432)  │    │    Redis Cache     │    │   Celery Worker    │
                 └────────────────────┘    └────────────────────┘    └────────────────────┘
```

---

## ۲. نمودار پایگاه داده و مدل‌ها (Database ER Diagram)
سیستم پایگاه داده در PostgreSQL به صورت کاملاً نرمال‌سازی شده (3NF) طراحی شده است.

```
+--------------------------------+       +--------------------------------+
|             User               |       |             Role               |
+--------------------------------+       +--------------------------------+
| id (PK) [UUID]                 |       | id (PK) [Int]                  |
| phone_number [VarChar(11), UK] |◄-----+| name [VarChar(50)]             |
| email [VarChar(100), Null]     |       +--------------------------------+
| password_hash [VarChar(255)]   |
| first_name [VarChar(50)]       |       +--------------------------------+
| last_name [VarChar(50)]        |       |           Category             |
| is_active [Boolean]            |       +--------------------------------+
| date_joined [Timestamp]        |       | id (PK) [Int]                  |
+--------------------------------+       | name [VarChar(100)]            |
               ▲                         | slug [VarChar(100), UK]        |
               │                         +--------------------------------+
               │ 1                       | description [Text]             |
               │                         +---------------+----------------+
               │                                         │ 1
               │                                         │
               │ N                                       │ N
+--------------┴-----------------+       +---------------+----------------+
|            Request             |       |            Service             |
+--------------------------------+       +--------------------------------+
| id (PK) [UUID]                 |       | id (PK) [UUID]                 |
| tracking_code [VarChar(12), UK]|       | category_id (FK) [Int]         |◄---+
| customer_id (FK) [UUID]        |◄-----+| title [VarChar(200)]           |
| operator_id (FK) [UUID, Null]  |       | description [Text]             |
| service_id (FK) [UUID]         |◄-----+| price [Decimal(12,2)]          |
| status [Enum]                  |       | est_completion_days [Int]      |
| current_step [Int]             |       | required_documents [JSON]      |
| created_at [Timestamp]         |       | form_schema [JSON]             |
| updated_at [Timestamp]         |       | is_active [Boolean]            |
+---------------+----------------+       +--------------------------------+
                │
                ├────────────────────────┬────────────────────────┐
                │ 1                      │ 1                      │ 1
                │                        │                        │
                ▼ N                      ▼ N                      ▼ N
+---------------+----------------+ +-----+----------------+ +-----+----------------+
|            Document            | |           Message            | |           Payment            |
+--------------------------------+ +----------------------+ +----------------------+
| id (PK) [UUID]                 | | id (PK) [UUID]       | | id (PK) [UUID]       |
| request_id (FK) [UUID]         | | request_id (FK) [UUID] | | request_id (FK) [UUID] |
| file_name [VarChar(255)]       | | sender_id (FK) [UUID]| | amount [Decimal(12,2)]|
| file_path [VarChar(512)]       | | content [Text]       | | tracking_code [VarChar]|
| file_type [VarChar(50)]        | | attachment_path      | | status [Enum]        |
| uploaded_by (FK) [UUID]        | | [VarChar(512), Null] | | created_at [Timestamp|
| is_approved [Boolean]          | | created_at [Timestamp| +----------------------+
| created_at [Timestamp]         | +----------------------+
+--------------------------------+
```

---

## ۳. ساختار پوشه‌بندی پروژه (Folder Structure)

### ۱. بخش فرانت‌اند (Next.js 15 App Router)
```
amiran-frontend/
├── src/
│   ├── app/                      # App Router Routes
│   │   ├── layout.tsx            # Global Layout (RTL & Farsi Setup)
│   │   ├── page.tsx              # Landing Page
│   │   ├── auth/                 # Login, Register, Recovery
│   │   ├── dashboard/            # User Workspace
│   │   ├── operator/            # Operator Workspace
│   │   └── admin/                # Admin Control Panel
│   ├── components/               # Atomic Design Components
│   │   ├── ui/                   # Reusable base elements (shadcn inspired)
│   │   ├── dashboard/            # Workspace specific elements
│   │   └── shared/               # Navbar, Footer, Timeline
│   ├── hooks/                    # Reusable Custom Hooks
│   ├── services/                 # API Client (Axios wrapper & endpoints)
│   ├── store/                    # Global state management
│   └── utils/                    # Jalali date converter, currency helpers
├── public/                       # Local assets & fonts (Vazirmatn)
├── tailwind.config.ts            # Tailwind config with RTL plugins
└── package.json
```

### ۲. بخش بک‌اند (Django 5 & DRF)
```
amiran-backend/
├── config/                       # Main Django Configuration Project
│   ├── settings/                 # Local, Production settings
│   ├── urls.py
│   ├── celery.py                 # Celery task configuration
│   └── wsgi.py / asgi.py
├── apps/                         # Modular Django Applications
│   ├── authentication/           # Custom User Model & JWT Auth
│   ├── services/                 # Service & Category administration
│   ├── requests/                 # Workflows, Wizard status & Documents
│   ├── communications/           # Chat Messages & Notifications
│   └── payments/                 # Gateway integrations & Invoice generation
├── media/                        # Secure Private Document Storage
├── manage.py
└── requirements.txt
```

---

## ۴. ساختار APIها (API Structure - v1)

| متد | مسیر API | دسترسی | توضیحات |
| :--- | :--- | :--- | :--- |
| **POST** | `/api/v1/auth/register/` | عمومی | ثبت نام کاربر جدید با شماره همراه |
| **POST** | `/api/v1/auth/login/` | عمومی | دریافت توکن JWT (AccessToken + RefreshToken) |
| **GET** | `/api/v1/auth/profile/` | احراز هویت شده | دریافت و ویرایش اطلاعات کاربری |
| **GET** | `/api/v1/services/` | عمومی | لیست خدمات همراه با دسته‌بندی و فیلتر |
| **POST** | `/api/v1/services/` | مدیر | ایجاد خدمت جدید با فرم داینامیک |
| **GET** | `/api/v1/requests/` | داینامیک | لیست درخواست‌های کاربر/اپراتور/مدیر |
| **POST** | `/api/v1/requests/` | کاربر | ثبت درخواست جدید (مرحله ۱ جادوگر) |
| **POST** | `/api/v1/requests/{id}/documents/` | ذینفعان | آپلود مدارک مورد نیاز (مرحله ۲ جادوگر) |
| **POST** | `/api/v1/requests/{id}/pay/` | کاربر | اتصال به درگاه پرداخت و دریافت لینک |
| **POST** | `/api/v1/payments/verify/` | عمومی | تایید تراکنش درگاه پرداخت (Call-back) |
| **POST** | `/api/v1/requests/{id}/messages/` | ذینفعان | ارسال پیام در گفتگوی درخواست |
| **PATCH** | `/api/v1/requests/{id}/status/` | اپراتور/مدیر| تغییر وضعیت درخواست و ثبت در تاریخچه |

---

## ۵. جریان کاری و UI/UX (Application Flow)

### جادوگر ثبت درخواست (Request Wizard Flow)
1. **مرحله ۱: تکمیل اطلاعات**: فرم داینامیک طراحی شده توسط ادمین برای خدمت مشخص تکمیل می‌شود.
2. **مرحله ۲: بارگذاری مدارک**: آپلود همزمان مدارک با قابلیت Drag & Drop و پیش‌نمایش تصویر/پی‌دی‌اف.
3. **مرحله ۳: بررسی نهایی**: نمایش پیش‌نویس کامل اطلاعات و مدارک جهت تایید نهایی کاربر.
4. **مرحله ۴: پرداخت آنلاین**: انتقال امن به درگاه و تراکنش شبیه‌سازی شده.
5. **مرحله ۵: کد پیگیری**: تخصیص کد رهگیری منحصر‌به‌فرد، ثبت تاریخچه (Timeline) و تخصیص هوشمند کارتابل به اپراتور مربوطه.

### کارتابل کاربری، اپراتوری و مدیریت
- **کاربر**: پیگیری پیشرفت فاز به فاز روی نمودار زمانی (Timeline)، بارگذاری مدارک کسری، گفتگو مستقیم با اپراتور و دریافت فایل نهایی.
- **اپراتور**: کارتابل کارهای ارجاعی، بررسی صحت مدارک، تایید یا رد با ذکر علت (تغییر وضعیت به "نیاز به اصلاح مدرک")، چت دوطرفه و آپلود خروجی نهایی.
- **مدیر**: رصد لحظه‌ای درآمدها، آمار درخواست‌ها، مدیریت کامل کاربران، افزودن/ویرایش خدمات و فرم‌های داینامیک آنها.

---

## ۶. تصمیمات معماری (Architectural Decisions)
- **ذخیره‌سازی امن مدارک (Secure Storage)**: به منظور جلوگیری از دسترسی غیرمجاز به اطلاعات حساس و مدارک هویتی کاربران، فایل‌ها در یک پوشه خارج از دسترسی مستقیم وب (Private Storage) در جنگو ذخیره می‌شوند. دریافت فایل‌ها صرفاً از طریق API جنگو با بررسی سطح دسترسی کاربر (مالک درخواست یا اپراتور اختصاص یافته) صورت می‌پذیرد که آدرس دانلود موقت (Signed URL) تولید می‌کند.
- **استفاده از فرم‌های پویا (Dynamic Forms)**: برای هر خدمت، ادمین فیلدهای سفارشی (مانند کد ملی، شماره شاسی خودرو، نام شرکت) را در فیلد `form_schema` تعریف می‌کند و کلاینت فرانت‌اند بر اساس آن فیلدهای ورودی مناسب را رندر می‌کند. این امر نیاز به کدنویسی مجدد برای خدمات جدید را به صفر می‌رساند.
- **فناوری‌های پایپ‌لاین پیام (Celery + Redis)**: تضمین می‌کند که عملیات طولانی‌مدت مانند اعتبارسنجی‌ها، تعامل با درگاه‌های بیرونی، و ارسال نوتیفیکیشن‌ها، فرآیند اصلی پاسخگویی وب را مسدود نکرده و با حداکثر سرعت انجام شود.
