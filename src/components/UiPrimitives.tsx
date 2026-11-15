import React from 'react';
import { AlertTriangle, Camera, CheckCircle2, Clock, Info, X, XCircle } from 'lucide-react';
import { kompresFoto, STATUS_LABEL, statusTone } from '../lib/api';

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const tone = statusTone(status);
  const label = STATUS_LABEL[status] || status;
  const styles: Record<string, { text: string; icon: React.ReactNode }> = {
    ok: { text: 'text-[#1a8f4a]', icon: <CheckCircle2 className="h-4 w-4 shrink-0" /> },
    warn: { text: 'text-[#b27700]', icon: <AlertTriangle className="h-4 w-4 shrink-0" /> },
    bad: { text: 'text-[#c0392b]', icon: <XCircle className="h-4 w-4 shrink-0" /> },
    mut: { text: 'text-[#5c6f76]', icon: <XCircle className="h-4 w-4 shrink-0" /> },
    info: { text: 'text-[#0b6e8a]', icon: <Clock className="h-4 w-4 shrink-0" /> },
  };
  const s = styles[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap shrink-0 ${s.text}`}>
      {s.icon}
      <span>{label}</span>
    </span>
  );
};

export const HintBox: React.FC<{ show: boolean; children: React.ReactNode }> = ({ show, children }) => {
  if (!show) return null;
  return (
    <div className="my-3 flex items-start gap-2.5 rounded-xl bg-[#e3f3f7] px-3.5 py-3 text-sm leading-relaxed text-[#0a5568]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0b6e8a]" />
      <div>{children}</div>
    </div>
  );
};

export const BottomSheetModal: React.FC<{
  open: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#0a1e24]/55 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#d5e2e6] sm:hidden" />
        {title && (
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-[#d5e2e6] pb-3">
            <h3 className="text-lg font-bold text-[#17252a]">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#5c6f76] hover:bg-[#f3f7f8] cursor-pointer"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
};

export const PhotoCaptureField: React.FC<{
  label: string;
  required?: boolean;
  value: string;
  onChange: (dataUrl: string) => void;
  onError: (msg: string) => void;
}> = ({ label, required, value, onChange, onError }) => {
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await kompresFoto(file);
      onChange(compressed);
    } catch {
      onError('Foto belum bisa dibaca, coba ambil ulang.');
    }
  };

  return (
    <div className="my-3">
      <div className="mb-1.5 text-sm font-semibold text-[#17252a]">
        {label} {required && <span className="text-[#c0392b]">*</span>}
      </div>
      <label
        className={`flex min-h-[76px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-3 text-center transition-colors ${
          value
            ? 'border-[#1a8f4a] bg-[#e4f5ea]/40 text-[#1a8f4a]'
            : 'border-[#d5e2e6] bg-[#f3f7f8]/60 text-[#5c6f76] hover:border-[#0b6e8a]'
        }`}
      >
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFile}
        />
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <Camera className="h-4 w-4" />
          {value ? 'Foto siap — ketuk untuk ganti' : 'Ambil atau pilih foto'}
        </span>
        {value && (
          <img
            src={value}
            alt={label}
            className="mt-2.5 max-h-44 rounded-lg object-contain"
          />
        )}
      </label>
    </div>
  );
};
