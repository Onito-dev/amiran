/**
 * Lightweight formatting utilities for Amirant Persian UI
 */

export function formatPrice(toman: number): string {
  return new Intl.NumberFormat('fa-IR').format(toman) + ' تومان';
}

export function formatNumber(num: number | string): string {
  return new Intl.NumberFormat('fa-IR').format(Number(num));
}

export function toPersianDigits(str: string | number): string {
  const farsiDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(str).replace(/[0-9]/g, (w) => farsiDigits[+w]);
}

/**
 * Formats Iranian phone and mobile numbers correctly without losing the leading 0,
 * and groups digits nicely so BiDi engines do not scramble them.
 */
export function formatPhoneNumber(phone?: string | number | null, usePersian = true): string {
  if (!phone) return '';
  const raw = String(phone).trim();
  const digitsOnly = raw.replace(/\D/g, '');

  let formatted = raw;
  if (digitsOnly.length === 11 && digitsOnly.startsWith('09')) {
    // 0912 345 6789
    formatted = `${digitsOnly.slice(0, 4)} ${digitsOnly.slice(4, 7)} ${digitsOnly.slice(7)}`;
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    // 021-88990011
    formatted = `${digitsOnly.slice(0, 3)}-${digitsOnly.slice(3)}`;
  } else if (digitsOnly.length === 10 && !digitsOnly.startsWith('0')) {
    // 912 345 6789 -> add leading 0
    formatted = `0${digitsOnly.slice(0, 3)} ${digitsOnly.slice(3, 6)} ${digitsOnly.slice(6)}`;
  }

  return usePersian ? toPersianDigits(formatted) : formatted;
}

export function getJalaliDate(): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(new Date());
}

export function formatToJalali(dateString: string): string {
  // If already in Persian format, return it
  if (dateString.includes('/') || dateString.includes('۱')) {
    return dateString;
  }
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return dateString;
  }
}

