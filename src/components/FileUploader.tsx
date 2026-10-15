import React, { useState, useRef } from 'react';
import { Upload, FileText, CheckCircle, AlertCircle, X, Image as ImageIcon, Archive } from 'lucide-react';
import { apiFetch } from '../utils/api.js';

interface UploadedFileInfo {
  name: string;
  url: string;
  fileType: string;
  size: string;
}

interface FileUploaderProps {
  label: string;
  requiredDocName: string;
  onFileUploaded: (file: UploadedFileInfo) => void;
  onUploadStart?: () => void;
  onUploadEnd?: (success: boolean) => void;
  allowedTypes?: string[]; // e.g. ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'zip']
  key?: React.Key;
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export default function FileUploader({
  label,
  requiredDocName,
  onFileUploaded,
  onUploadStart,
  onUploadEnd,
  allowedTypes = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'zip']
}: FileUploaderProps) {
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [fileDetails, setFileDetails] = useState<{ name: string; size: string; type: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const uploadFile = (file: File) => {
    setError(null);
    const extension = file.name.split('.').pop()?.toLowerCase() || '';

    if (!allowedTypes.includes(extension)) {
      setError(`فرمت فایل نامعتبر است. فرمت‌های مجاز: ${allowedTypes.join(', ')}`);
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setError("حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.");
      return;
    }

    const sizeInMB = (file.size / (1024 * 1024)).toFixed(1) + ' MB';
    setFileDetails({ name: file.name, size: sizeInMB, type: file.type });
    setUploadProgress(0);
    onUploadStart?.();

    // Real upload via XHR so we get native progress events
    const formData = new FormData();
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/uploads');
    const token = localStorage.getItem('amirant_token');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.success && data.url) {
          setUploadProgress(100);
          onUploadEnd?.(true);
          onFileUploaded({
            name: data.fileName || file.name,
            url: data.url,
            fileType: data.mimeType || file.type,
            size: data.size || sizeInMB,
          });
        } else {
          setFileDetails(null);
          setUploadProgress(null);
          onUploadEnd?.(false);
          setError(data.error || 'خطا در بارگذاری فایل. لطفاً مجدداً تلاش کنید.');
        }
      } catch {
        setFileDetails(null);
        setUploadProgress(null);
        onUploadEnd?.(false);
        setError('پاسخ نامعتبر از سرور هنگام بارگذاری فایل.');
      }
    };

    xhr.onerror = () => {
      setFileDetails(null);
      setUploadProgress(null);
      onUploadEnd?.(false);
      setError('ارتباط با سرور هنگام بارگذاری فایل برقرار نشد.');
    };

    xhr.send(formData);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      uploadFile(e.target.files[0]);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const removeFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFileDetails(null);
    setUploadProgress(null);
    setError(null);
    onUploadEnd?.(false);
  };


  const getFileIcon = (type: string) => {
    if (type.includes('image')) return <ImageIcon className="w-8 h-8 text-[#9c27b0]" />;
    if (type.includes('zip') || type.includes('x-zip')) return <Archive className="w-8 h-8 text-amber-500" />;
    return <FileText className="w-8 h-8 text-rose-500" />;
  };

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <label className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
          <span>{label}</span>
          <span className="text-xs text-gray-400">({requiredDocName})</span>
        </label>
        {fileDetails && uploadProgress === 100 && (
          <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5" />
            بارگذاری موفق
          </span>
        )}
      </div>

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={fileDetails ? undefined : triggerFileInput}
        className={`border-2 border-dashed rounded-xl p-6 transition-all duration-200 text-center cursor-pointer flex flex-col items-center justify-center min-h-[140px]
          ${dragActive ? 'border-[#9c27b0] bg-purple-50/50' : 'border-gray-200 bg-white hover:border-purple-300 hover:bg-gray-50/50'}
          ${fileDetails ? 'cursor-default border-solid border-gray-100 bg-gray-50/40' : ''}
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleChange}
          accept={allowedTypes.map(t => `.${t}`).join(',')}
        />

        {!fileDetails ? (
          <>
            <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center mb-3">
              <Upload className="w-5 h-5 text-[#9c27b0]" />
            </div>
            <p className="text-sm font-medium text-gray-700">
              فایل خود را رها کنید یا <span className="text-[#9c27b0] hover:underline font-bold">انتخاب کنید</span>
            </p>
            <p className="text-xs text-gray-400 mt-1">
              فرمت‌های مجاز: {allowedTypes.join(', ')} (حداکثر حجم ۱۵ مگابایت)
            </p>
          </>
        ) : (
          <div className="w-full flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              {getFileIcon(fileDetails.type)}
              <div className="text-right">
                <p className="text-sm font-medium text-gray-800 max-w-[200px] truncate" dir="ltr">
                  {fileDetails.name}
                </p>
                <p className="text-xs text-gray-400">
                  {fileDetails.size}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {uploadProgress !== null && uploadProgress < 100 && (
                <div className="w-16 bg-gray-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-[#9c27b0] h-full transition-all duration-100" style={{ width: `${uploadProgress}%` }}></div>
                </div>
              )}
              <button
                type="button"
                onClick={removeFile}
                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-500 flex items-center gap-1.5 mt-1">
          <AlertCircle className="w-3.5 h-3.5" />
          {error}
        </p>
      )}
    </div>
  );
}
