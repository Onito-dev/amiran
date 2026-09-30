# استقرار روی Coolify با PostgreSQL اختصاصی

## مشکل رایج: اپلیکیشن به دیتابیس قدیمی (مثلاً Aiven) وصل می‌شود

کد پروژه **هیچ آدرس دیتابیسی را داخل خود ندارد** (کل تاریخچهٔ git هم بررسی شده و هیچ‌جا «aiven» وجود ندارد).
تنها منبع آدرس دیتابیس، متغیرهای محیطی (Environment Variables) کانتینر است.

ترتیب خواندن در `src/db/index.ts`:

1. `DATABASE_URL_FILE` — مسیر فایل حاوی آدرس (برای Docker/Coolify Secrets)
2. `DATABASE_URL`
3. `POSTGRES_URL`
4. `NEON_DATABASE_URL`
5. در نبود همهٔ موارد بالا: `SQL_HOST` / `SQL_USER` / `SQL_PASSWORD` / `SQL_DB_NAME` (پیش‌فرض: localhost)

## راه‌حل: تنظیم متغیرها در پنل Coolify

> نکتهٔ مهم: فایل `.env` روی سیستم شما به‌خاطر `.gitignore` **هرگز به کانتینر Coolify نمی‌رسد**.
> فقط متغیرهایی که در پنل Coolify ست می‌شوند داخل کانتینر دیده می‌شوند.

1. در پروژهٔ Coolify، سرویس PostgreSQL خود را باز کنید و از تب **Environment Variables** مقادیر
   `POSTGRES_USER`، `POSTGRES_PASSWORD`، `POSTGRES_DB` را ببینید (یا خودتان ست کنید).
2. به سرویس **اپلیکیشن** بروید → تب **Environment Variables** و این را اضافه کنید:

   ```
   DATABASE_URL=postgresql://<USER>:<PASSWORD>@<POSTGRES_SERVICE_NAME>:5432/<DB_NAME>
   ```

   - `<POSTGRES_SERVICE_NAME>` همان نام سرویس PostgreSQL در همان Stack/پروژهٔ Coolify است
     (در Docker network همان پروژه، از طریق نام سرویس قابل دسترسی است — نه `localhost`).
   - اگر پسورد کاراکتر خاص مثل `@`، `:` یا `/` دارد، آن را URL-encode کنید
     (مثلاً `@` → `%40`).
3. **Redeploy** کنید.

اگر قبلاً `DATABASE_URL` (یا `POSTGRES_URL` / `NEON_DATABASE_URL` / متغیرهای `SQL_*`) با آدرس قدیمی
ساخته شده باشند، آن‌ها را حذف یا ویرایش کنید — چون بر اساس ترتیب بالا ممکن است همان‌ها استفاده شوند.

## تأیید اینکه به کدام دیتابیس وصل شده‌اید

پس از دیپلوی، **Logs** اپلیکیشن در Coolify را باز کنید. این خط در استارتاپ چاپ می‌شود:

```
[db] Connecting to PostgreSQL via DATABASE_URL → <host>:5432/<dbname> (ssl: off)
```

- اگر به‌جای هاست Coolify، آدرس قدیمی (مثلاً هاست Aiven) را دیدید، یعنی هنوز یک متغیر قدیمی
  در همان اپ یا در سطح Environment عمومی Coolify ست شده — آن را پاک کنید و دوباره دیپلوی کنید.
- اگر خط `[db] No connection string found (DATABASE_URL is empty)` را دیدید، یعنی متغیر به کانتینر
  نرسیده (اشتباه تایپی در نام متغیر، یا ست‌نشدن در سرویس درست).

## ساخت جداول و واردکردن داده‌های نمونه (Seed)

کد برنامه روی **اولین درخواست API** خودش جدول‌ها را می‌سازد و داده‌های نمونهٔ `src/db.json` را
وارد می‌کند (idempotent — چیزی تکرار نمی‌شود). اما اگر خطایی رخ دهد قبلاً بی‌صدا نادیده گرفته می‌شد؛
حالا خطاها لاگ و ریتری می‌شوند.

برای ساخت دستی و مطمئن جداول + seed، یک‌بار این دستور را اجرا کنید (در محیطی که `DATABASE_URL`
ست است، مثل داخل کانتینر Coolify یا ترمینال خودتان):

```bash
npm run db:init          # لوکال (tsx)
node dist/server.cjs --db-init   # داخل کانتینر، بعد از build
```

خروجی موفق:

```
[db] Connecting to PostgreSQL via DATABASE_URL → <host>:5432/<db> (ssl: off)
PostgreSQL database verified and seeded successfully!
Database initialization complete.
```

راه سریع برای اجرای آن داخل کانتینر Coolify: تب **Terminal** سرویس اپ را باز کنید و
`node dist/server.cjs --db-init` را بزنید، یا در قسمت Deploy Hook / Start Command موقتاً از آن استفاده کنید.

نکته: در محیط لوکال می‌توانید دیتابیس تست را با `npm run dev:db` بالا بیاورید. اگر پورت 5432
اشغال است: `PGPORT=5433 npm run dev:db` و سپس `DATABASE_URL=postgres://postgres:postgres@localhost:5433/amirant npm run db:init`.

## ارسال پیامک از طریق سامانهٔ مرکزی OTP/SMS Gateway

این پروژه می‌تواند کد تایید (OTP) را به‌جای IPPanel از طریق گیت‌وی داخلی
(`Onito-dev/sms-gateway`) ارسال کند. در آن حالت، تولید کد، ارسال پیامک، failover بین
سرویس‌دهنده‌ها، محدودیت تلاش و کول‌داون همگی در گیت‌وی انجام می‌شود و **کد هیچ‌وقت به این اپ
نمی‌رسد** (امنیت بیشتر).

### فعال‌سازی

در پنل ادمین گیت‌وی یک Application برای امیرانت بسازید و `X-API-Key` / `X-API-Secret` را بردارید،
سپس این سه متغیر را در Environment Variables اپ امیرانت در Coolify ست کنید:

```
OTP_GATEWAY_URL=https://<gateway-domain>        # یا http://<gateway-service>:3000 در شبکهٔ داخلی
OTP_GATEWAY_API_KEY=gw_...
OTP_GATEWAY_API_SECRET=...                      # فقط موقع ساختن اپ نمایش داده می‌شود
# OTP_GATEWAY_PURPOSE=auth                      # اختیاری، پیش‌فرض auth
```

- اگر هر سه ست باشند، حالت گیت‌وی فعال می‌شود؛ در غیر این صورت مسیر قبلی (IPPanel Pattern) استفاده می‌شود.
- برای تأیید اینکه کدام حالت فعال است: `GET /api/v1/auth/config` را ببینید (`provider`).
- اگر گیت‌وی در همان پروژهٔ Coolify است، آدرس داخلی سرویس (مثلاً `http://sms-gateway-api:3000`)
  از طریق شبکهٔ Docker کار می‌کند و نیازی به دامنهٔ عمومی نیست.
- خطاهای گیت‌وی به پیام‌های فارسی همین اپ ترجمه می‌شوند: `OTP_RATE_LIMITED` → 429 با `waitSeconds`،
  `OTP_INVALID/OTP_EXPIRED/OTP_MAX_ATTEMPTS` → پیام دقیق متناسب.
- **خطای «تعداد درخواست‌ها بیشتر از حد مجاز» در اولین درخواست؟** این یعنی 429 از گیت‌وی می‌آید، نه از همین اپ:
  - **خنک‌شدن (Cooldown):** گیت‌وی بین دو درخواست برای هر شماره فاصله می‌گذارد (پیش‌فرض 60 ثانیه).
    اپ حالا پیام دقیق «لطفاً N ثانیه صبر کنید» را نشان می‌دهد.
  - **محدودیت IP:** اگر گیت‌وی پشت پراکسی نباشد، همهٔ بازدیدکننده‌ها با IPِ خودِ اپ دیده می‌شوند و
    سقف 20 درخواست در دقیقه (RATE_LIMIT_IP_PER_MINUTE) برای همه یکجا پر می‌شود. اپ حالا IP واقعی
    کاربر را در هدر `X-Forwarded-For` به گیت‌وی می‌فرستد؛ اگر گیت‌وی پشت Coolify/Traefik است،
    `trustProxy` آن در production فعال است و این هدر معتبر خواهد بود.
  - سقف‌های گیت‌وی را می‌توانید در `.env` خود گیت‌وی تنظیم کنید:
    `RATE_LIMIT_IP_PER_MINUTE`، `RATE_LIMIT_APP_PER_MINUTE`، `RATE_LIMIT_PHONE_PER_10_MINUTES`،
    `OTP_RESEND_COOLDOWN_SECONDS` (یا در پنل ادمین گیت‌وی برای اپلیکیشن amirant).
- **خطای «ظرفیت ارسال پیامک سامانه ... به پایان رسیده» (HTTP 503)?** این `QUOTA_EXCEEDED` از گیت‌وی است،
  نه محدودیت کاربر. علت‌های رایج:
  - **قیمت پیک سرویس‌دهنده در پنل ادمین گیت‌وی اشتباه ثبت شده** (مثلاً قیمت به تومان به‌جای دلار —
    `costPerSms: 260` یعنی هر پیامک ۲۶۰ دلار حساب می‌شود و سقف هزینهٔ روزانهٔ ۵۰ دلاری را با اولین
    پیامک پر می‌کند). در پنل ادمین گیت‌وی، قیمت سرویس‌دهنده را بر حسب **دلار** اصلاح کنید.
  - سقف‌های واقعی (تعداد/هزینهٔ روزانه و ماهانه) در پنل ادمین گیت‌وی، بخش Quotas اپلیکیشن amirantt
    قابل تنظیم است.
- **برندینگ صفحهٔ ورود** بر اساس `/api/v1/auth/config` خودکار بین «سامانهٔ پیامک مرکزی» و «IPPanel»
  سوییچ می‌کند؛ اگر هنوز متن IPPanel می‌بینید، کش مرورگر را خالی کنید (Ctrl+F5).
- تست محلی بدون ارسال واقعی پیامک: `node scripts/mock-otp-gateway.mjs 3900` یک گیت‌وی شبیه‌ساز
  بالا می‌آورد (کد را در لاگ چاپ می‌کند) و می‌توانید با آن جریان کامل را تست کنید.
  شماره‌های تستی: `09350000001` cooldown، `09350000002` محدودیت شماره، `09350000003` محدودیت IP،
  `09350000004` QUOTA_EXCEEDED.

## نکات دیگر

- SSL: هاست‌های داخلی (localhost، و هر هاستی که نقطه ندارد — مثل نام سرویس Coolify در شبکهٔ Docker،
  یا پسوندهای `.docker`/`.internal`/`.local`) به‌صورت خودکار **بدون SSL** وصل می‌شوند؛ بقیه هاست‌ها با
  SSL. اگر خواستید صریح مشخص کنید، `?sslmode=disable` را به انتهای URL اضافه کنید (این همیشه بر
  تشخیص خودکار اولویت دارد). خطای `The server does not support SSL connections` یعنی SSL برای
  دیتابیس داخلی روشن شده — با این تشخیص خودکار یا `sslmode=disable` حل می‌شود.
- در صورت استفاده از Coolify «Secret»، می‌توانید به‌جای `DATABASE_URL` یک Secret بسازید و
  `DATABASE_URL_FILE` را به مسیر فایل آن (مثلاً `/run/secrets/database_url`) ست کنید.
- برای اجرای مایگریشن‌ها روی دیتابیس Coolify (`npm run db:push`)، همان `DATABASE_URL` باید در محیطی
  که دستور را اجرا می‌کنید ست باشد (`drizzle.config.ts` نیز همین ترتیب را می‌خواند).
