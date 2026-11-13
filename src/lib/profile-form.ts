import type { DynamicFormField, User } from '../types.js';
import { normalizeDigits } from './form-validation.js';

// Match explicit identifiers only: company names and other service data must stay empty.
export function profileFieldKey(name: string): keyof User | 'fullName' | undefined {
  const aliases: Record<string, keyof User | 'fullName'> = {
    firstname: 'firstName', lastname: 'lastName', fullname: 'fullName',
    nationalid: 'nationalId', nationalcode: 'nationalId',
    phonenumber: 'phoneNumber', phone: 'phoneNumber', mobile: 'phoneNumber',
    postalcode: 'postalCode', zipcode: 'postalCode', address: 'address', email: 'email',
    gender: 'gender', birthdate: 'birthDate', birthday: 'birthDate', occupation: 'occupation', profession: 'occupation',
  };
  return aliases[name.replace(/[_-]/g, '').toLowerCase()];
}

export function profileFormDefaults(schema: DynamicFormField[], user: User): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of schema) {
    const key = profileFieldKey(field.name);
    if (!key) continue;
    let value = key === 'fullName' ? [user.firstName, user.lastName].filter(Boolean).join(' ') : user[key];
    if (typeof value !== 'string' || !value.trim()) continue;
    if (key === 'gender' && field.type === 'select') {
      const labels: Record<string, string> = { male: 'مرد', female: 'زن', other: 'سایر' };
      if (!field.options?.includes(value) && labels[value]) value = labels[value];
    }
    if (['nationalId', 'phoneNumber', 'postalCode'].includes(key) || field.digitsOnly || field.type === 'number') value = normalizeDigits(value);
    if (field.type === 'select' && !field.options?.includes(value)) continue;
    values[field.name] = value;
  }
  return values;
}
