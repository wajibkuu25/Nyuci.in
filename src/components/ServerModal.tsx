import React, { useState } from 'react';
import { CheckCircle2, Server } from 'lucide-react';
import { DEFAULT_LOCAL_API } from '../lib/api';
import { BottomSheetModal } from './UiPrimitives';

interface ServerModalProps {
  open: boolean;
  apiUrl: string;
  mapsKey: string;
  onClose: () => void;
  onSave: (apiUrl: string, mapsKey: string) => void;
}

export const ServerModal: React.FC<ServerModalProps> = ({
  open,
  apiUrl,
  mapsKey,
  onClose,
  onSave,
}) => {
  const [urlInput, setUrlInput] = useState(apiUrl || DEFAULT_LOCAL_API);
  const [keyInput, setKeyInput] = useState(mapsKey || '');
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const handleTest = async () => {
    const target = urlInput.trim() || DEFAULT_LOCAL_API;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(target);
      const data = await res.json();
      if (data.ok) {
        setTestResult({ ok: true, msg: data.pesan || 'Server terhubung dengan baik.' });
      } else {
        setTestResult({ ok: false, msg: data.error || 'Respons server tidak valid.' });
      }
    } catch {
      setTestResult({ ok: false, msg: 'Gagal menghubungi alamat server tersebut.' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim() || DEFAULT_LOCAL_API;
    if (cleaned !== DEFAULT_LOCAL_API && !/^https:\/\/.+/.test(cleaned)) {
      setTestResult({ ok: false, msg: 'Alamat Apps Script eksternal harus diawali https://' });
      return;
    }
    onSave(cleaned, keyInput.trim());
  };

  return (
    <BottomSheetModal open={open} title="Pengaturan Server & Peta" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <div className="rounded-xl bg-[#e3f3f7] p-3.5 text-sm text-[#0a5568]">
          Secara bawaan aplikasi tersambung ke <strong>Server Pengembangan Lokal</strong> (<code className="font-mono-num">/api/gas</code>). Anda juga dapat menempel URL Web App Google Apps Script (<code className="font-mono-num">/exec</code>) jika ingin menghubungkan ke Google Sheets.
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
            Alamat Server API
          </label>
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="/api/gas atau https://script.google.com/macros/s/.../exec"
            className="w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2.5 text-sm text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setUrlInput(DEFAULT_LOCAL_API)}
            className="mt-1.5 text-xs font-semibold text-[#0b6e8a] hover:underline cursor-pointer"
          >
            Gunakan Server Lokal (/api/gas)
          </button>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
            Kunci Google Maps (Opsional)
          </label>
          <input
            type="text"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Untuk peta interaktif pilih titik jemput"
            className="w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2.5 text-sm text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
          />
        </div>

        {testResult && (
          <div
            className={`flex items-center gap-2 rounded-xl p-3 text-sm font-medium ${
              testResult.ok
                ? 'bg-[#e4f5ea] text-[#1a8f4a]'
                : 'bg-[#fde8e6] text-[#c0392b]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{testResult.msg}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#0b6e8a] bg-white px-4 py-2.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7]/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Server className="h-4 w-4" />
            {testing ? 'Menguji...' : 'Tes Koneksi'}
          </button>
          <button
            type="submit"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#095a71] whitespace-nowrap cursor-pointer"
          >
            Simpan Pengaturan
          </button>
        </div>
      </form>
    </BottomSheetModal>
  );
};
