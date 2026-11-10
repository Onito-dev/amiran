export function normalizeDiscountCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

export function discountAmount(price: number, kind: string, value: number, cap: number | null): number {
  const amount = kind === 'percent' ? Math.floor(price * value / 100) : value;
  return Math.max(0, Math.min(price, amount, cap ?? price));
}
