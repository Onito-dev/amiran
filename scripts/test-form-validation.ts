import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldRules, validateFormData, validateFormSchema } from '../src/lib/form-validation.js';
import type { DynamicFormField } from '../src/types.js';

const national: DynamicFormField = { name: 'nationalCode', label: 'کد ملی', type: 'text', required: true };

test('legacy national codes require exactly ten digits and preserve leading zero', () => {
  for (const value of ['012345678', '01234567890', '012345678x', '1e12345678', '01234 6789', '          ']) {
    assert.ok(validateFormData([national], { nationalCode: value }).errors.nationalCode, value);
  }
  for (const value of ['0123456789', '۰۱۲۳۴۵۶۷۸۹', '٠١٢٣٤٥٦٧٨٩']) {
    const result = validateFormData([national], { nationalCode: value });
    assert.deepEqual(result.errors, {});
    assert.equal(result.values.nationalCode, '0123456789');
  }
  assert.ok(validateFormData([national], { nationalCode: 1234567890 }).errors.nationalCode);
  assert.ok(validateFormData([national], {}).errors.nationalCode);
});

test('configurable exact and ranged lengths apply to text, numbers and optional fields', () => {
  const field: DynamicFormField = { name: 'custom', label: 'شناسه', type: 'number', required: false, minLength: 3, maxLength: 3, digitsOnly: true };
  assert.deepEqual(validateFormData([field], {}).errors, {});
  assert.deepEqual(validateFormData([field], { custom: '۰۰۷' }).values, { custom: '007' });
  assert.ok(validateFormData([field], { custom: '12' }).errors.custom);
  assert.ok(validateFormData([field], { custom: '1234' }).errors.custom);
  const text: DynamicFormField = { ...field, type: 'textarea', digitsOnly: false, minLength: 2, maxLength: 4 };
  assert.deepEqual(validateFormData([text], { custom: 'سلام' }).errors, {});
  assert.ok(validateFormData([text], { custom: 'سلام شما' }).errors.custom);
  assert.deepEqual(validateFormData([{ ...text, minLength: undefined, maxLength: undefined }], { custom: 'بدون محدودیت' }).errors, {});
});

test('invalid admin constraints cannot be saved', () => {
  assert.equal(validateFormSchema([fieldRules(national)]), null);
  assert.ok(validateFormSchema([{ ...national, minLength: 11, maxLength: 10 }]));
  for (const minLength of [-1, 0, 1.5, '10', null, Infinity]) {
    assert.ok(validateFormSchema([{ ...national, minLength }]));
  }
  assert.ok(validateFormSchema([{ ...national, digitsOnly: 'true' }]));
  assert.ok(validateFormSchema([national, national]));
  assert.ok(validateFormSchema({}));
});

test('required whitespace, invalid choices and structured payloads are rejected', () => {
  const field: DynamicFormField = { name: 'choice', label: 'گزینه', type: 'select', required: true, options: ['الف'] };
  assert.ok(validateFormData([field], { choice: 'ب' }).errors.choice);
  assert.ok(validateFormData([field], { choice: { nested: 'الف' } }).errors.choice);
  assert.deepEqual(validateFormData([field], { choice: 'الف' }).errors, {});
  assert.ok(validateFormData([field], null).errors.choice);
  assert.ok(validateFormData([{ ...field, type: 'text' }], { choice: '   ' }).errors.choice);
});
