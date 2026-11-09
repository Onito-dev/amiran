# راهنمای کامل استقرار پروژه روی Vercel و اتصال به Neon Database

این پروژه به‌طور کامل برای استقرار روی **Vercel** و دیتابیس **Neon PostgreSQL** پیکربندی و آماده شده است.

---

## ۱. ساخت دیتابیس در Neon
1. وارد سایت [Neon.tech](https://neon.tech) شوید و ثبت‌نام / ورود کنید.
2. یک پروژه جدید به نام دلخواه (مثلاً `amirant-office`) ایجاد کنید.
3. رشته اتصال (**Connection String**) دیتابیس خود را کپی کنید. فرمت آن به شکل زیر است:
   ```env
   postgres://username:password@ep-xyz.neon.tech/neondb?sslmode=require
   ```

---

## ۲. ایجاد جداول در Neon (دستور Push)
برای ساخت جداول سیستم در دیتابیس Neon:
1. فایل `.env` پروژه یا متغیر محیطی خود را با رشته اتصال Neon تنظیم کنید:
   ```env
   DATABASE_URL="postgres://username:password@ep-xyz.neon.tech/neondb?sslmode=require"
   ```
2. دستور زیر را در ترمینال پروژه اجرا کنید تا تمام جداول Drizzle به ساختار Neon منتقل شوند:
   ```bash
   npm run db:push
   ```

---

## ۳. آپلود پروژه روی GitHub و استقرار در Vercel
1. پروژه را روی **GitHub** خود Push کنید.
2. وارد پنل [Vercel](https://vercel.com) شوید و روی **Add New > Project** کلیک کنید.
3. ریپازیتوری مربوطه در GitHub را انتخاب و Import کنید.
4. Framework Preset را **Next.js** قرار دهید. Build Command برابر `npm run build` است؛ Output Directory را به پیش‌فرض Next.js برگردانید. بازنویسی SPA یا خروجی `dist` لازم نیست.
5. در بخش **Environment Variables** در Vercel متغیرهای زیر را اضافه کنید:
   - `DATABASE_URL`: لینک اتصال Neon شما
   - `GEMINI_API_KEY`: کلید اختصاصی Gemini API (در صورت نیاز)
6. روی دکمه **Deploy** کلیک کنید.

---

## فایل‌های پیکربندی ایجاد شده در پروژه:
- `vercel.json`: تشخیص فریم‌ورک Next.js
- `src/pages/api/[...path].ts`: آداپتور API برای Express؛ JSON و multipart در Express پردازش می‌شوند.
- `src/app`: صفحه‌های عمومی، مدیریت و metadata
- `src/db/index.ts`: پشتیبانی هوشمند از SSL و اتصال متمرکز `DATABASE_URL`
- `src/db/drizzle.config.ts`: پشتیبانی دایرکت از Drizzle Kit جهت همگام‌سازی دیتابیس
