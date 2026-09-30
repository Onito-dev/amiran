/**
 * Lightweight formatting utilities for Amirant Persian UI
 */

export function formatPrice(toman: number): string {
  return new Intl.NumberFormat('fa-IR').format(toman) + ' تومان';
}

export function formatNumber(num: number | string): string {
  return new Intl.NumberFormat('fa-IR').format(Number(num));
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
