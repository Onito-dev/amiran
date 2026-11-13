import type { DynamicFormField } from '../types.js';

export function fieldRules(field: DynamicFormField): DynamicFormField {
  // Existing services predate configurable validation.
  const nationalId = /^(nationalCode|nationalId)$/i.test(field.name) &&
    field.minLength === undefined && field.maxLength === undefined && field.digitsOnly === undefined;
  return {
    ...field,
    type: /^(plate_number|plateNumber|vehiclePlate)$/i.test(field.name) ? 'iran-plate' : field.type,
    minLength: field.minLength ?? (nationalId ? 10 : undefined),
    maxLength: field.maxLength ?? (nationalId ? 10 : undefined),
    digitsOnly: field.digitsOnly ?? nationalId,
  };
}

export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 1776 : 1632)));
}

export function validateFormSchema(schema: unknown): string | null {
  if (!Array.isArray(schema)) return 'ساختار فیلدهای فرم نامعتبر است.';
  const names = new Set<string>();
  for (const field of schema) {
    if (!field || typeof field.name !== 'string' || !field.name.trim() ||
        field.name.startsWith('__') || names.has(field.name) ||
        typeof field.label !== 'string' || !field.label.trim() ||
        !['text', 'number', 'textarea', 'select', 'iran-plate'].includes(field.type) || typeof field.required !== 'boolean') {
      return 'شناسه و عنوان فیلدها باید معتبر و شناسه‌ها یکتا باشند.';
    }
    names.add(field.name);
    if (field.digitsOnly !== undefined && typeof field.digitsOnly !== 'boolean') return 'گزینهٔ فقط رقم نامعتبر است.';
    for (const key of ['minLength', 'maxLength'] as const) {
      if (field[key] !== undefined && (!Number.isSafeInteger(field[key]) || field[key] < 1)) {
        return `طول فیلد «${field.label}» باید عدد صحیح مثبت باشد.`;
      }
    }
    const rules = fieldRules(field);
    if (rules.minLength !== undefined && rules.maxLength !== undefined && rules.minLength > rules.maxLength) {
      return `حداقل طول «${field.label}» نباید از حداکثر بیشتر باشد.`;
    }
  }
  return null;
}

export function validateFormData(schema: DynamicFormField[], data: unknown) {
  const errors: Record<string, string> = {};
  const values: Record<string, string> = {};
  const source = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {};
  for (const original of schema) {
    const field = fieldRules(original);
    const raw = source[field.name];
    if (raw !== undefined && typeof raw !== 'string') {
      errors[field.name] = `مقدار «${field.label}» باید متن باشد.`;
      continue;
    }
    const text = (raw as string | undefined) ?? '';
    const value = field.digitsOnly || field.type === 'number' || field.type === 'iran-plate' ? normalizeDigits(text) : text;
    values[field.name] = value;
    if (!value.trim()) {
      if (field.required) errors[field.name] = `لطفاً «${field.label}» را وارد کنید.`;
      continue;
    }
    if (field.type === 'iran-plate') {
      if (!/^\d{2}-(?:[بجدرسصطعقلمنوهیتپثزژشفکگ]|الف|معلولین)-\d{3}-\d{2}$/.test(value)) errors[field.name] = 'پلاک را کامل وارد کنید: دو رقم، حرف، سه رقم و کد دو رقمی ایران.';
      continue;
    }
    const length = Array.from(value).length;
    const unit = field.digitsOnly ? 'رقم' : 'کاراکتر';
    if (field.digitsOnly && !/^[0-9]+$/.test(value)) errors[field.name] = `«${field.label}» باید فقط شامل رقم باشد.`;
    else if ((field.minLength !== undefined && length < field.minLength) || (field.maxLength !== undefined && length > field.maxLength)) {
      errors[field.name] = field.minLength === field.maxLength
        ? `«${field.label}» باید دقیقاً ${field.minLength} ${unit} باشد.`
        : `طول «${field.label}» باید ${field.minLength ? `حداقل ${field.minLength}` : ''}${field.minLength && field.maxLength ? ' و ' : ''}${field.maxLength ? `حداکثر ${field.maxLength}` : ''} ${unit} باشد.`;
    } else if (field.type === 'number' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) errors[field.name] = `«${field.label}» باید عدد باشد.`;
    else if (field.type === 'select' && !field.options?.includes(value)) errors[field.name] = `گزینهٔ «${field.label}» معتبر نیست.`;
  }
  return { errors, values };
}
