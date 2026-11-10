import React, { useState } from 'react';
import { ServiceRequest } from '../types';
import { apiFetch } from '../utils/api';
import FileUploader from './FileUploader';

type FileInfo = { name: string; url: string; fileType: string; size: string };

export default function RequestDocuments({ request, onSaved }: {
  request: ServiceRequest;
  onSaved: (request: Partial<ServiceRequest>) => void;
}) {
  const [replaceId, setReplaceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [staged, setStaged] = useState<FileInfo | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploadKey, setUploadKey] = useState(0);
  const editable = ['pending', 'waiting_for_documents', 'under_review', 'in_progress'].includes(request.status);
  const replaceable = request.documents.filter(doc => doc.uploadedBy === request.customerId && !doc.id.startsWith('doc-res-') && doc.url !== request.finalDocument?.url);

  const save = async (file: FileInfo) => {
    setBusy(true);
    setError('');
    setSuccess('');
    setStaged(file);
    try {
      const res = await apiFetch(`/api/v1/requests/${request.id}/documents`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documents: [{ ...file, replaceDocumentId: replaceId || undefined }] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ثبت مدرک انجام نشد. دوباره تلاش کنید.');
      onSaved({ documents: data.request.documents, timeline: data.request.timeline,
        status: data.request.status, currentStep: data.request.currentStep,
        updated_at: data.request.updatedAt });
      setStaged(null);
      setReplaceId('');
      setUploadKey(key => key + 1);
      setSuccess('مدرک با موفقیت ثبت شد و برای بررسی کارشناس در دسترس است.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  if (!editable) return <p className="text-sm text-slate-600">بارگذاری و اصلاح مدارک برای این پرونده بسته شده است.</p>;

  return <div className="space-y-4 border-t border-slate-200 pt-4" aria-busy={busy}>
    <h4 className="font-bold text-sm text-slate-900">بارگذاری یا اصلاح مجدد مدارک</h4>
    {request.status === 'waiting_for_documents' && <p className="text-sm text-amber-800">توضیحات کارشناس را بررسی کنید و مدارک ناقص را جایگزین یا تکمیل کنید.</p>}
    <fieldset disabled={busy || !!staged} className="space-y-3 min-w-0 disabled:opacity-60">
      <label htmlFor={`document-action-${request.id}`} className="block text-sm font-medium text-slate-700">نوع بارگذاری</label>
      <select id={`document-action-${request.id}`} value={replaceId} onChange={e => {
        setReplaceId(e.target.value); setError(''); setSuccess(''); setUploadKey(key => key + 1);
      }} className="w-full min-w-0 max-w-full min-h-11 truncate rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline-purple-700">
        <option value="">افزودن مدرک جدید یا تکمیلی</option>
        {replaceable.map(doc => <option key={doc.id} value={doc.id}>جایگزینی: {doc.name}{doc.status === 'rejected' ? ' (نیاز به اصلاح)' : ''}</option>)}
      </select>
      <FileUploader key={uploadKey} label={replaceId ? 'انتخاب نسخه اصلاح‌شده' : 'انتخاب مدرک جدید'} requiredDocName="پس از بارگذاری، در پرونده ثبت می‌شود"
        onUploadStart={() => { setBusy(true); setError(''); setSuccess(''); }}
        onUploadEnd={() => setBusy(false)} onFileUploaded={save} />
    </fieldset>
    {busy && <p role="status" className="text-sm text-purple-800">در حال بارگذاری و ثبت مدرک…</p>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {staged && !busy && <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => save(staged)} className="min-h-11 rounded-xl bg-purple-700 px-4 text-sm font-bold text-white">تلاش مجدد برای ثبت مدرک</button>
      <button type="button" onClick={() => { setStaged(null); setError(''); setUploadKey(key => key + 1); }} className="min-h-11 px-4 text-sm text-slate-700">انتخاب فایل دیگر</button>
    </div>}
    {success && <p role="status" className="text-sm text-emerald-800">{success}</p>}
  </div>;
}
