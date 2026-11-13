import { normalizeDigits } from './form-validation';

export type IdentityValues = { firstName: string; lastName: string; nationalId: string; postalCode: string; gender: string; birthDate: string; occupation: string; address: string };
export function validateIdentity(data: Partial<IdentityValues>, requireIdentity = true): Partial<Record<keyof IdentityValues, string>> {
  const errors: Partial<Record<keyof IdentityValues, string>> = {};
  for (const key of ['firstName', 'lastName'] as const) {
    if ((requireIdentity || data[key] !== undefined) && !data[key]?.trim()) errors[key] = key === 'firstName' ? 'نام خود را وارد کنید.' : 'نام خانوادگی خود را وارد کنید.';
    else if ((data[key]?.length || 0) > 100) errors[key] = 'حداکثر ۱۰۰ نویسه وارد کنید.';
  }
  if ((requireIdentity || data.nationalId !== undefined) && !/^\d{10}$/.test(normalizeDigits(data.nationalId?.trim() || ''))) errors.nationalId = 'کد ملی باید دقیقاً ۱۰ رقم باشد.';
  if (data.postalCode && !/^\d{10}$/.test(normalizeDigits(data.postalCode.trim()))) errors.postalCode = 'کد پستی باید دقیقاً ۱۰ رقم باشد.';
  if (data.gender && !['female', 'male', 'other'].includes(data.gender)) errors.gender = 'جنسیت را از فهرست انتخاب کنید.';
  if (data.birthDate) {
    const match = normalizeDigits(data.birthDate).match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
    const [, year, month, day] = match?.map(Number) || [];
    const currentYear = Number(new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric' }).format(new Date()).replace(/\D/g, ''));
    let valid = !!match && year >= 1200 && year <= currentYear && month >= 1 && month <= 12 && day >= 1 && day <= (month <= 6 ? 31 : 30);
    if (valid) {
      const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' });
      const elapsed = (month <= 6 ? (month - 1) * 31 : 186 + (month - 7) * 30) + day - 1;
      valid = [-2, -1, 0, 1, 2].some(offset => {
        const date = new Date(Date.UTC(year + 621, 2, 21 + elapsed + offset));
        const parts = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
        return Number(parts.year) === year && Number(parts.month) === month && Number(parts.day) === day && date <= new Date();
      });
    }
    if (!valid) errors.birthDate = 'تاریخ تولد شمسی معتبر با قالب ۱۳۷۰/۰۱/۰۱ وارد کنید.';
  }
  if ((data.occupation?.length || 0) > 100) errors.occupation = 'حرفه باید حداکثر ۱۰۰ نویسه باشد.';
  if ((data.address?.length || 0) > 500) errors.address = 'نشانی باید حداکثر ۵۰۰ نویسه باشد.';
  return errors;
}
