import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

export async function customerBrowserQA() {
  const moduleArgument = process.argv.find(arg => arg.startsWith('--playwright='))?.slice('--playwright='.length);
  const { chromium } = await import(moduleArgument ? pathToFileURL(moduleArgument).href : 'playwright');
  const artifacts = process.argv.find(arg => arg.startsWith('--artifacts='))?.slice('--artifacts='.length);
  if (artifacts) await mkdir(artifacts, { recursive: true });
  const probe = net.createServer();
  await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = (probe.address() as net.AddressInfo).port;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port), '-H', '127.0.0.1'], { cwd: process.cwd(), env: process.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = '';
  server.stdout.on('data', chunk => { logs += chunk; }); server.stderr.on('data', chunk => { logs += chunk; });
  const origin = `http://127.0.0.1:${port}`;
  let browser;
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      try { if ((await fetch(origin)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
      if (attempt === 59) throw new Error('Next server did not start: ' + logs);
    }
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(() => localStorage.setItem('amirant_token', 'doc-owner'));
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error: Error) => errors.push(error.message));
    const servicePath = '/services/' + encodeURIComponent('سخا--doc-service');
    const response = await page.goto(origin + servicePath);
    assert.equal(response?.status(), 200, 'Persian service URL has no redirect loop');
    await page.getByRole('heading', { name: 'سخا', exact: true }).waitFor();
    await page.getByRole('button', { name: 'ثبت درخواست', exact: true }).click();
    await page.getByText('اطلاعات هویتی ذخیره‌شده در پنل کاربری', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
    await page.locator('.request-content [role="alert"]').waitFor();
    assert.ok(await page.locator('[aria-invalid="true"]').count() > 0, 'missing plate is marked');
    await page.getByRole('textbox', { name: 'دو رقم سمت چپ پلاک' }).fill('12');
    await page.getByRole('combobox', { name: 'حرف پلاک' }).selectOption('ب');
    await page.getByRole('textbox', { name: 'سه رقم میانی پلاک' }).fill('345');
    await page.getByRole('textbox', { name: 'کد دو رقمی ایران' }).fill('67');
    if (artifacts) await page.screenshot({ path: path.join(artifacts, 'request-plate-mobile.png'), fullPage: true });
    for (const width of [375, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `request fits ${width}px`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
    await page.getByRole('heading', { name: 'مرحله ۲: بارگذاری اسناد و مدارک هویتی' }).waitFor();
    await page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
    await page.getByText('«کارت ملی» را بارگذاری کنید.', { exact: true }).first().waitFor();
    const inputs = page.locator('input[type=file]');
    for (let index = 0; index < 2; index++) {
      const chooserEvent = page.waitForEvent('filechooser');
      await inputs.nth(index).click();
      const chooser = await chooserEvent;
      await chooser.setFiles({ name: `تصویر مدرک ${index + 1}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
      await page.getByText('بارگذاری موفق', { exact: true }).nth(index).waitFor();
    }
    await page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
    await page.getByRole('heading', { name: 'مرحله ۳: بازبینی نهایی پیش‌نویس درخواست' }).waitFor();
    await page.getByRole('button', { name: 'مرحله قبل', exact: true }).click();
    assert.equal(await page.getByText('بارگذاری موفق', { exact: true }).count(), 2, 'uploads survive going back');
    await page.getByRole('button', { name: 'حذف فایل', exact: true }).first().click();
    await page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
    await page.getByText('«کارت ملی» را بارگذاری کنید.', { exact: true }).first().waitFor();
    await page.goto(origin + '/dashboard');
    await page.getByRole('button', { name: 'حساب کاربری', exact: true }).click();
    await page.locator('#profile-nationalId').fill('123');
    await page.getByRole('button', { name: 'ذخیره و اعتبارسنجی مشخصات' }).click();
    await page.locator('#profile-nationalId-error').waitFor();
    assert.equal(await page.locator('#profile-nationalId').getAttribute('aria-invalid'), 'true');
    await page.locator('#profile-nationalId').fill('0012345678');
    await page.locator('#profile-occupation').fill('برنامه‌نویس');
    await page.getByRole('button', { name: 'ذخیره و اعتبارسنجی مشخصات' }).click();
    await page.getByText('مشخصات کاربری شما با موفقیت در پایگاه داده ثبت و ذخیره گردید.').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'حساب کاربری', exact: true }).click();
    assert.equal(await page.locator('#profile-occupation').inputValue(), 'برنامه‌نویس');
    if (artifacts) await page.screenshot({ path: path.join(artifacts, 'identity-mobile.png'), fullPage: true });
    await page.getByRole('button', { name: /پرونده‌های من/ }).click();
    await page.getByRole('button', { name: 'پیگیری و چت زنده', exact: true }).first().click();
    assert.ok(!(await page.locator('body').innerText()).includes('SECRET_INTERNAL_FILE'), 'internal upload metadata is hidden');
    assert.equal(await page.getByRole('button', { name: 'بارگذاری نسخه اصلاح‌شده', exact: true }).count(), 2);
    await page.getByRole('button', { name: 'بارگذاری نسخه اصلاح‌شده', exact: true }).first().click();
    const replacementChooser = page.waitForEvent('filechooser');
    await page.getByLabel('انتخاب فایل برای کارت ملی', { exact: true }).click();
    await (await replacementChooser).setFiles({ name: 'کارت ملی اصلاح‌شده.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    await page.getByText('کارت ملی اصلاح‌شده.pdf', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'بارگذاری نسخه اصلاح‌شده', exact: true }).count(), 1, 'only the other rejected document still needs repair');
    for (const width of [375, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `document corrections fit ${width}px`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    if (artifacts) await page.screenshot({ path: path.join(artifacts, 'document-correction-mobile.png'), fullPage: true });
    const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await adminContext.addInitScript(() => localStorage.setItem('amirant_token', 'finance-admin'));
    const adminPage = await adminContext.newPage();
    adminPage.on('pageerror', (error: Error) => errors.push(error.message));
    await adminPage.goto(origin + '/admin');
    await adminPage.getByRole('button', { name: 'کیف پول و دسته‌بندی مالی', exact: true }).click();
    assert.equal(await adminPage.getByRole('heading', { name: 'مدیریت مستقیم خدمات و الگوهای فرم' }).count(), 0, 'wallet panel does not render the service editor');
    await adminPage.getByLabel('عنوان دسته‌بندی', { exact: true }).fill('هزینه خدمات مرورگر');
    await adminPage.getByLabel(/^نوع/).selectOption('expense');
    await adminPage.getByRole('button', { name: 'افزودن دسته‌بندی', exact: true }).click();
    await adminPage.getByText('دسته‌بندی جدید ذخیره شد.', { exact: true }).waitFor();
    const categorySelect = adminPage.locator('article select').first();
    await categorySelect.selectOption({ label: 'هزینه خدمات مرورگر' });
    await adminPage.getByText('دسته‌بندی تراکنش ذخیره شد.', { exact: true }).waitFor();
    if (artifacts) await adminPage.screenshot({ path: path.join(artifacts, 'wallet-categories-mobile.png'), fullPage: true });
    assert.deepEqual(errors, [], 'no browser runtime errors');
    await context.close();
    await adminContext.close();
    console.log('PASS browser: Persian service and request routes, native file chooser and real uploads, missing field/document feedback, removal, back navigation, 5 responsive widths, profile validation and persistence, direct correction of a rejected document, admin creation and assignment of financial categories.');
  } finally {
    await browser?.close();
    if (server.pid) {
      if (process.platform === 'win32') await new Promise<void>(resolve => spawn('taskkill', ['/pid', String(server.pid), '/f', '/t'], { windowsHide: true, stdio: 'ignore' }).on('exit', () => resolve()));
      else server.kill('SIGTERM');
    }
  }
}
