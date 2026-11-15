import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Server,
} from 'lucide-react';
import {
  DEFAULT_LOCAL_API,
  deploymentIdToExecUrl,
  USER_APPS_SCRIPT_DEPLOYMENT_ID,
} from '../lib/api';
import { BottomSheetModal } from './UiPrimitives';

interface ServerModalProps {
  open: boolean;
  apiUrl: string;
  mapsKey: string;
  onClose: () => void;
  onSave: (apiUrl: string, mapsKey: string) => void;
}

interface TestResultState {
  ok: boolean;
  msg: string;
  missingCodeGs?: boolean;
  needsAnyoneAccess?: boolean;
  resolvedUrl?: string;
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
  const [testResult, setTestResult] = useState<TestResultState | null>(null);
  const [testing, setTesting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (open) {
      setUrlInput(apiUrl || DEFAULT_LOCAL_API);
      setKeyInput(mapsKey || '');
      setTestResult(null);
      setCopiedCode(false);
    }
  }, [open, apiUrl, mapsKey]);

  const handleTest = async () => {
    const raw = urlInput.trim() || DEFAULT_LOCAL_API;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/gas-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: raw }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        pesan: string;
        missingCodeGs?: boolean;
        needsAnyoneAccess?: boolean;
        resolvedUrl?: string;
      };
      setTestResult({
        ok: !!data.ok,
        msg: data.pesan,
        missingCodeGs: data.missingCodeGs,
        needsAnyoneAccess: data.needsAnyoneAccess,
        resolvedUrl: data.resolvedUrl,
      });
    } catch {
      setTestResult({ ok: false, msg: 'Gagal menghubungi server pengujian.' });
    } finally {
      setTesting(false);
    }
  };

  const handleCopyCodeGs = async () => {
    try {
      const res = await fetch('/apps-script/Code.gs');
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 3000);
    } catch {
      setTestResult({
        ok: false,
        msg: 'Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs di sebelahnya.',
      });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = deploymentIdToExecUrl(urlInput.trim() || DEFAULT_LOCAL_API);
    if (cleaned !== DEFAULT_LOCAL_API && !/^https:\/\/.+/.test(cleaned)) {
      setTestResult({
        ok: false,
        msg: 'Masukkan /api/gas, ID Penerapan (AKfy...), atau URL https://script.google.com/.../exec',
      });
      return;
    }
    onSave(cleaned, keyInput.trim());
  };

  return (
    <BottomSheetModal open={open} title="Koneksi Apps Script & Sheet" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <div className="rounded-xl bg-[#e3f3f7] p-3.5 text-sm text-[#0a5568] space-y-1.5">
          <div className="font-bold">Integrasi Apps Script & Database nyuci.in</div>
          <p className="text-xs leading-relaxed">
            Gunakan <strong>Server Lokal</strong> (<code className="font-mono-num">/api/gas</code>) untuk berjalan instan, atau masukkan <strong>ID Penerapan Google Apps Script</strong> Anda agar terhubung langsung ke Google Sheet <strong>Database nyuci.in</strong>.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
            ID Penerapan Apps Script atau URL API
          </label>
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="/api/gas atau AKfycby... atau https://script.google.com/macros/s/.../exec"
            className="font-mono-num w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setUrlInput(DEFAULT_LOCAL_API)}
              className="rounded-lg border border-[#d5e2e6] bg-white px-2.5 py-1 text-xs font-semibold text-[#17252a] hover:border-[#0b6e8a] cursor-pointer"
            >
              Server Lokal (/api/gas)
            </button>
            <button
              type="button"
              onClick={() => setUrlInput(USER_APPS_SCRIPT_DEPLOYMENT_ID)}
              className="rounded-lg border border-[#0b6e8a] bg-[#e3f3f7] px-2.5 py-1 text-xs font-semibold text-[#0b6e8a] hover:bg-[#d4ecf2] cursor-pointer"
            >
              Pakai ID Penerapan Anda (AKfycby2...U9gg)
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#d5e2e6] bg-[#f3f7f8]/70 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#17252a]">
            <FileSpreadsheet className="h-4 w-4 text-[#1a8f4a]" />
            <span>Gabungkan ke Google Sheet &quot;Database nyuci.in&quot;</span>
          </div>
          <ol className="list-decimal pl-4 space-y-1 text-xs text-[#5c6f76]">
            <li>
              Buka Google Sheet <strong>Database nyuci.in</strong> (tab <code className="font-mono-num">Pesanan</code> 32 kolom), klik <strong>Ekstensi &rarr; Apps Script</strong>.
            </li>
            <li>
              Salin kode <code className="font-mono-num">Code.gs</code> terbaru di bawah dan tempel menggantikan isi lama di editor Apps Script.
            </li>
            <li>
              Klik <strong>Terapkan &rarr; Kelola penerapan &rarr; Edit &rarr; Versi baru &rarr; Terapkan</strong> (akses: <em>Siapa saja</em>).
            </li>
          </ol>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyCodeGs}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0b6e8a] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#095a71] cursor-pointer"
            >
              {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedCode ? 'Code.gs Disalin!' : 'Salin Code.gs Siap Pakai'}</span>
            </button>
            <a
              href="/apps-script/Code.gs"
              download="Code.gs"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#d5e2e6] bg-white px-3 py-1.5 text-xs font-semibold text-[#17252a] hover:border-[#0b6e8a]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh Code.gs</span>
            </a>
          </div>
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
            className={`rounded-xl p-3 text-xs sm:text-sm font-medium space-y-1 ${
              testResult.ok
                ? 'bg-[#e4f5ea] text-[#1a8f4a]'
                : testResult.missingCodeGs
                  ? 'bg-[#fff3d6] text-[#b27700]'
                  : 'bg-[#fde8e6] text-[#c0392b]'
            }`}
          >
            <div className="flex items-start gap-2">
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{testResult.msg}</span>
            </div>
            {testResult.resolvedUrl && (
              <div className="font-mono-num text-[11px] opacity-80 break-all pl-6">
                {testResult.resolvedUrl}
              </div>
            )}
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
