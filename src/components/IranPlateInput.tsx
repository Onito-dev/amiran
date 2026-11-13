import React from 'react';
import { normalizeDigits } from '../lib/form-validation';

export const plateLetters = ['ب', 'ج', 'د', 'س', 'ص', 'ط', 'ع', 'ق', 'ل', 'م', 'ن', 'و', 'ه', 'ی', 'ت', 'پ', 'ث', 'ز', 'ژ', 'ش', 'ف', 'ک', 'گ', 'الف', 'معلولین'];

export default function IranPlateInput({ id, value, onChange, invalid, describedBy, onBlur }: {
  id: string; value: string; onChange: (value: string) => void; invalid?: boolean; describedBy?: string; onBlur?: () => void;
}) {
  const parts = value.split('-');
  const update = (index: number, next: string) => {
    const values = [parts[0] || '', parts[1] || '', parts[2] || '', parts[3] || ''];
    values[index] = next;
    onChange(values.every(part => !part) ? '' : values.join('-'));
  };
  return <div className="iran-plate" dir="ltr" role="group" aria-label="پلاک خودرو ایران" aria-describedby={describedBy} onBlur={onBlur}>
    <span className="iran-plate-band" aria-hidden="true">IR</span>
    <input id={id} aria-label="دو رقم سمت چپ پلاک" aria-invalid={invalid} aria-describedby={describedBy} inputMode="numeric" maxLength={2} placeholder="۱۲" value={parts[0] || ''} onChange={e => update(0, normalizeDigits(e.target.value).replace(/\D/g, ''))} />
    <select aria-label="حرف پلاک" aria-invalid={invalid} value={parts[1] || ''} onChange={e => update(1, e.target.value)}><option value="">حرف</option>{plateLetters.map(letter => <option key={letter}>{letter}</option>)}</select>
    <input aria-label="سه رقم میانی پلاک" aria-invalid={invalid} inputMode="numeric" maxLength={3} placeholder="۳۴۵" value={parts[2] || ''} onChange={e => update(2, normalizeDigits(e.target.value).replace(/\D/g, ''))} />
    <label className="iran-plate-region"><span>ایران</span><input aria-label="کد دو رقمی ایران" aria-invalid={invalid} inputMode="numeric" maxLength={2} placeholder="۶۷" value={parts[3] || ''} onChange={e => update(3, normalizeDigits(e.target.value).replace(/\D/g, ''))} /></label>
  </div>;
}
