import type { Service, UploadedFile } from '../types';

// Multipart headers from older uploads were decoded as Latin-1/Windows-1252.
// Repair only lossless UTF-8 sequences that actually recover Persian text.
export function readableFileName(name: string): string {
  if (!/[ØÙÚÛÃÂ]/.test(name)) return name;
  const windows1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  const bytes = Array.from(name, char => {
    const code = char.charCodeAt(0);
    return code <= 255 ? code : windows1252.includes(char) ? 128 + windows1252.indexOf(char) : -1;
  });
  if (bytes.includes(-1)) return name;
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    return /[\u0600-\u06ff]/.test(decoded) ? decoded : name;
  } catch { return name; }
}

export function documentTitle(doc: UploadedFile, index: number, service?: Service): string {
  return doc.docName ||
    (!/^\d+\.[a-z0-9]+$/i.test(doc.name) ? readableFileName(doc.name) : `مدرک شماره ${index + 1}`);
}

export function visibleRequestFields(data: Record<string, unknown>, service?: Service) {
  const aliases: Record<string, string> = { nationalCode: 'کد ملی', nationalId: 'کد ملی', plate_number: 'پلاک خودرو', vehicle_type: 'نوع خودرو' };
  return Object.entries(data).filter(([key, value]) => !key.startsWith('_') && typeof value === 'string')
    .map(([key, value]) => ({ key, label: service?.formSchema?.find(field => field.name === key)?.label || aliases[key] || key, value: String(value) }));
}
