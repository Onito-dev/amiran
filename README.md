# امیرانت — سامانهٔ خدمات اداری و ثبتی آنلاین

پلتفرم برون‌سپاری خدمات اداری، ثبتی و دولتی: ثبت و پیگیری آنلاین پرونده، بارگذاری مدارک،
پرداخت، گفتگوی کاربر با کارشناس و دریافت سند نهایی — با کد رهگیری و کارتابل اختصاصی.

---

## استک

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 (PostCSS) · Express 4 · Drizzle ORM · PostgreSQL

صفحه‌های `/` و `/admin` در `src/app` قرار دارند. Next.js صفحه‌ها و فایل‌های استاتیک را سرو می‌کند؛
API موجود Express در `server.ts` از طریق `src/pages/api/[...path].ts` اجرا می‌شود.
پردازش JSON و آپلود multipart همچنان در Express انجام می‌شود. جزئیات کامل در [`architecture_docs.md`](./architecture_docs.md).

---

## راه‌اندازی محلی

**پیش‌نیاز:** Node.js 22 و npm

```bash
npm install

# ۱) بالا آوردن پستگرس جاسازی‌شده (بدون نیازی به نصب جداگانه)
npm run dev:db          # اگر پورت 5432 اشغال است: PGPORT=5433 npm run dev:db

# ۲) ساخت جدول‌ها و داده‌های اولیه
DATABASE_URL="postgres://postgres:postgres@localhost:5432/amirant" npm run db:init

# ۳) اجرای سرور توسعه (API + فرانت‌اند با HMR روی یک پورت)
DATABASE_URL="postgres://postgres:postgres@localhost:5432/amirant" npm run dev
```

سپس `http://localhost:3000`.

> ساخت جدول‌ها و seed **خودکار** است: اولین درخواست API هم آن‌ها را اجرا می‌کند (idempotent)،
> پس روی دیتابیس خالی هم بدون دستور دستی بالا می‌آید.

### ورود در محیط توسعه

احراز هویت فقط با **کد یک‌بارمصرف پیامکی** است (بدون رمز عبور). برای تست بدون سرویس پیامک:

```bash
ALLOW_DEV_OTP=true npm run dev     # کد تایید در پاسخ API (devCode) برگردانده می‌شود
```

`ALLOW_DEV_OTP` زیر `NODE_ENV=production` به‌زور خاموش است و هرگز در پروداکشن کار نمی‌کند.

برای تست جریان واقعی گیت‌وی، شبیه‌ساز محلی:

```bash
node scripts/mock-otp-gateway.mjs 3900
```

کاربران اولیه (seed): مدیر `09121111111` و کارشناس `09122222222`.

### دو درگاه ورود

| درگاه | مسیر | چه کسی | پارامتر |
| :--- | :--- | :--- | :--- |
| سایت عمومی | `/` | مشتریان | `scope=customer` |
| پنل کارکنان | `/admin` | کارشناس و مدیر | `scope=staff` |

هر درگاه شمارهٔ درگاه دیگر را با **۴۰۳** رد می‌کند (مشتری در `/admin` و کارمند در سایت عمومی).

---

## متغیرهای محیطی

فایل `.env.example` مرجع کامل است. حداقل لازم برای اجرا:

| متغیر | ضروری | توضیح |
| :--- | :--- | :--- |
| `DATABASE_URL` | ✅ | رشتهٔ اتصال پستگرس. برای سرویس‌های ابری `?sslmode=require` بگذارید |
| `APP_URL` | ✅ | نشانی عمومی سایت (برای callback پرداخت) |
| `IPPANEL_API_KEY` | ⚠️ | کلید IPPanel؛ **یا** سه‌گانهٔ گیت‌وی زیر |
| `OTP_GATEWAY_URL` + `OTP_GATEWAY_API_KEY` + `OTP_GATEWAY_API_SECRET` | ⚠️ | گیت‌وی مرکزی OTP/SMS (جایگزین IPPanel) |
| `ZARINPAL_MERCHANT_ID` | ➖ | بدون آن، پرداخت غیرفعال می‌ماند (خراب نمی‌شود) |
| `ALLOW_DEV_OTP` | ➖ | فقط توسعه؛ در پروداکشن بی‌اثر است |
| `DATABASE_URL_FILE` | ➖ | جایگزین `DATABASE_URL` برای Docker secrets |

> ⚠️ **اگر هیچ‌کدام از راه‌های ارسال پیامک تنظیم نشود، سایت پیام «کد ارسال شد» می‌دهد ولی
> پیامکی نمی‌آید و هیچ‌کس نمی‌تواند وارد شود.** این تنها اشتباه رایج هنگام انتشار است.

---

## اسکریپت‌ها

| دستور | کار |
| :--- | :--- |
| `npm run dev` | سرور توسعه Next.js (صفحه‌ها + API با HMR) |
| `npm run dev:db` | پستگرس جاسازی‌شدهٔ محلی |
| `npm run db:init` | ساخت جدول‌ها و داده‌های اولیه |
| `npm run build` | بیلد تولید Next.js در `.next/` و خروجی Docker در `.next/standalone/` |
| `npm start` | اجرای بیلد تولید |
| `npm run lint` | بررسی تایپ‌ها (`tsc --noEmit`) |
| `npm run db:push` | اعمال اسکیما با drizzle-kit |
| `npm run db:studio` | مرور دیتابیس با drizzle-kit |

---

## استقرار

| بستر | راهنما | نکته |
| :--- | :--- | :--- |
| Coolify (کانتینر، **پیشنهادی**) | [`COOLIFY_DEPLOYMENT.md`](./COOLIFY_DEPLOYMENT.md) | پروسهٔ دائمی؛ Pool اتصال بهینه، بدون cold start |
| Vercel (سرورلس) | [`VERCEL_DEPLOYMENT.md`](./VERCEL_DEPLOYMENT.md) | برای سقف اتصال، رشتهٔ اتصال pooled بدهید |

**چک‌لیست پیش از انتشار:** `DATABASE_URL` ست شده؟ · راه ارسال پیامک فعال است؟ ·
`APP_URL` درست است؟ · `ALLOW_DEV_OTP` خاموش است؟ · `npm run lint` و `npm run build` سبز هستند؟

---

## امنیت

- مدارک به‌صورت `bytea` در دیتابیس‌اند و فقط از `/api/v1/files/:id` با بررسی مالکیت یا نقش
  کارشناس/مدیر قابل دریافت‌اند (بدون URL حدسی‌پذیر، بدون دسترسی مستقیم وب).
- سشن‌ها سروری‌اند و در جدول `sessions` نگه داشته می‌شوند، پس خروج، توکن را فوراً باطل می‌کند.
- وضعیت پرونده و مبلغ‌ها فقط روی سرور تعیین می‌شوند؛ ورودی کلاینت مرجع نیست.
- داده‌های provider (کد پترن، شمارهٔ فرستنده، آدرس گیت‌وی) هرگز به مرورگر نمی‌روند.
- `.env` و `.pgdata/` در `.gitignore` هستند؛ رازی در مخزن نیست.

---

## مستندات

| فایل | محتوا |
| :--- | :--- |
| [`architecture_docs.md`](./architecture_docs.md) | معماری، ERD، ساختار API، تصمیمات و ریسک‌ها |
| [`COOLIFY_DEPLOYMENT.md`](./COOLIFY_DEPLOYMENT.md) | استقرار کانتینری + گیت‌وی پیامک |
| [`VERCEL_DEPLOYMENT.md`](./VERCEL_DEPLOYMENT.md) | استقرار سرورلس + Neon |


## مهارت UI/UX و طراحی صفحه اصلی

مهارت **UI/UX Pro Max** در `.agents/skills/ui-ux-pro-max` داخل همین پروژه نصب شده و از نوبت بعدی در دسترس است.
دستورهای پروژه در `AGENTS.md` و تصمیم‌های طراحی در `design-system/amirant/MASTER.md` ثبت شده‌اند.

```bash
python .agents/skills/ui-ux-pro-max/scripts/search.py "administrative services trustworthy" --design-system -p Amirant
```

صفحهٔ اصلی در `src/components/LandingPage.tsx` و استایل آن در `src/home.css` است.
سربرگ واکنش‌گرا، جستجوی متصل به کاتالوگ، دسته‌بندی خدمات واقعی، پیگیری مهمان، مراحل انجام و پرسش‌های متداول را شامل می‌شود.
مسیرها اکنون صفحه‌های مستقل Next.js هستند:

| صفحه | مسیر |
| --- | --- |
| صفحه اصلی | `/` |
| فهرست خدمات | `/services` |
| جزئیات خدمت | `/services/[slug]` |
| ثبت درخواست | `/services/[slug]/request` |
| پیگیری عمومی | `/tracking` |
| کارتابل مشتری | `/dashboard` |
| کارکنان | `/admin` |

نمونه: `/services/company-registration` و `/services/fuel-card`.
شناسه‌های قدیمی مثل `/services/srv_company_reg` با ۳۰۸ به slug اصلی هدایت می‌شوند و خدمت نامعتبر ۴۰۴ است.
فیلترها و صفحه‌بندی کاتالوگ در URL نگه داشته می‌شوند: `q`، `category`، `sort`، `view` و `page`.
هر صفحه ۶ خدمت دارد؛ تغییر جستجو، دسته یا ترتیب، شمارهٔ صفحه را به اول برمی‌گرداند.
صفحهٔ درخواست و کارتابل برای مهمان پیام ورود نمایش می‌دهند و پس از ورود همان مسیر را حفظ می‌کنند.

رنگ اصلی صفحهٔ جدید همان `#9c27b0` قبلی است. معرفی کوتاه شده و خدمات بلافاصله پس از آن می‌آیند؛
در موبایل تصویر تزئینی و متن‌های تکراری حذف شده‌اند تا کارت‌ها در نخستین نمای صفحه دیده شوند.

## اجرای تولید

```bash
npm run lint
npm run build
npm start
```

برای Docker/Coolify از `Dockerfile` فعلی استفاده کنید: Next.js standalone با `node server.js` اجرا می‌شود.
برای Vercel، Framework Preset را **Next.js** قرار دهید و Output Directory را دستی روی `dist` تنظیم نکنید.
متغیرهای دیتابیس، پیامک و درگاه پرداخت مطابق `.env.example` در زمان اجرا لازم‌اند.
ساخت صفحهٔ عمومی نیازی به اتصال دیتابیس ندارد؛ دریافت خدمات و عملیات کاربری به PostgreSQL نیاز دارند.

نکتهٔ محیط محلی ویندوز: به علت کمبود فضای D، پوشهٔ `node_modules` این نشست با junction به فضای کاری مجاز روی C متصل شده است.
این مسیر در تنظیمات یا lockfile ثبت نشده است. در نصب عادی، `npm ci` وابستگی‌ها را در همین پروژه می‌سازد.
خروجی standalone فقط با `NEXT_STANDALONE=1` فعال می‌شود؛ Dockerfile این مقدار را هنگام ساخت تنظیم می‌کند.
ساخت عادی با `npm run build` برای اجرای `npm start` است.
