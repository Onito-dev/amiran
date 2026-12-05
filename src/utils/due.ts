// Order deadline ("موعد انجام"): staff set it on a case, the customer sees it.
// Stored as an ISO time in the case's formData._dueAt.
import type { ServiceRequest } from '../types';

const faNum = (n: number) => new Intl.NumberFormat('fa-IR').format(n);
const weekdayIn = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', weekday: 'short' }).format(d);

export function getDue(request: Pick<ServiceRequest, 'formData'>): Date | null {
  const raw = request.formData?._dueAt;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Working days from today (Thursday and Friday are skipped), at a given Tehran hour.
export function dueFromWorkdays(days: number, hour: number, from = new Date()) {
  const d = new Date(from);
  let left = Math.max(0, days);
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const w = weekdayIn(d);
    if (w !== 'Thu' && w !== 'Fri') left--;
  }
  // Set the Tehran wall-clock hour (Tehran is UTC+3:30 all year since 2022).
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return new Date(`${ymd}T${String(hour).padStart(2, '0')}:00:00+03:30`);
}

export function formatDue(d: Date) {
  const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return `${day}، ساعت ${time}`;
}

export function dueLeft(d: Date, now = new Date()) {
  const ms = d.getTime() - now.getTime();
  if (ms <= 0) return { late: true, text: 'موعد گذشته است' };
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return { late: false, text: 'کمتر از یک ساعت مانده' };
  if (h < 24) return { late: false, text: `${faNum(h)} ساعت مانده` };
  const days = Math.floor(h / 24), rest = h % 24;
  return { late: false, text: rest ? `${faNum(days)} روز و ${faNum(rest)} ساعت مانده` : `${faNum(days)} روز مانده` };
}
