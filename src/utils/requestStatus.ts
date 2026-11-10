import type { ServiceRequest } from '../types';

export const REQUEST_STATUS_LABELS: Record<ServiceRequest['status'], string> = {
  pending: 'در انتظار بررسی',
  waiting_for_documents: 'نیازمند تکمیل مدارک',
  under_review: 'در حال بررسی مدارک',
  in_progress: 'در حال انجام',
  completed: 'تکمیل شده',
  rejected: 'رد شده',
  cancelled: 'لغو شده',
};

export function getRequestStatusLabel(status: string): string {
  // Accept alternate cancellation spellings for display only; API values stay unchanged.
  const key = status.trim().toLowerCase();
  if (key === 'canceled' || key === 'canceld') return REQUEST_STATUS_LABELS.cancelled;
  return Object.hasOwn(REQUEST_STATUS_LABELS, key)
    ? REQUEST_STATUS_LABELS[key as ServiceRequest['status']]
    : 'وضعیت نامشخص';
}
