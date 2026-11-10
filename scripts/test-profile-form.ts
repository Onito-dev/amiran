import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profileFormDefaults } from '../src/lib/profile-form.js';
import { validateFormData } from '../src/lib/form-validation.js';
import type { DynamicFormField, User } from '../src/types.js';

const user: User = { id: 'u', firstName: 'سارا', lastName: 'احمدی', phoneNumber: '۰۹۱۲۳۴۵۶۷۸۹', nationalId: '۰۱۲۳۴۵۶۷۸۹', postalCode: '۰۱۲۳۴۵۶۷۸۹', address: 'تهران', role: 'customer', dateJoined: '' };
const field = (name: string): DynamicFormField => ({ name, label: name, type: 'text', required: true });

test('saved identity fills legacy catalog and common aliases without filling service-specific fields', () => {
  const schema = ['nationalCode', 'first_name', 'lastName', 'fullName', 'mobile', 'postal_code', 'address', 'company_name', 'capital', 'fatherName'].map(field);
  const values = profileFormDefaults(schema, user);
  assert.deepEqual(values, { nationalCode: '0123456789', first_name: 'سارا', lastName: 'احمدی', fullName: 'سارا احمدی', mobile: '09123456789', postal_code: '0123456789', address: 'تهران' });
  assert.deepEqual(validateFormData([field('nationalCode')], values).errors, {});
});

test('incomplete profiles and incompatible select values stay empty', () => {
  assert.deepEqual(profileFormDefaults([field('nationalCode'), field('email')], { ...user, nationalId: '' }), {});
  assert.deepEqual(profileFormDefaults([{ ...field('address'), type: 'select', options: ['شیراز'] }], user), {});
  assert.deepEqual(profileFormDefaults([], user), {});
});

test('profile changes are reflected without mutating either account or request draft', () => {
  const schema = [field('nationalCode'), field('company_name')];
  const draft = { nationalCode: '9876543210', company_name: 'شرکت جدید' };
  const defaults = profileFormDefaults(schema, user);
  assert.deepEqual({ ...draft, ...defaults }, { nationalCode: '0123456789', company_name: 'شرکت جدید' });
  assert.equal(draft.nationalCode, '9876543210');
  assert.equal(user.nationalId, '۰۱۲۳۴۵۶۷۸۹');
  assert.equal(profileFormDefaults(schema, { ...user, nationalId: '1111111111' }).nationalCode, '1111111111');
});
