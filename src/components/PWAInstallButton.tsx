import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X, CheckCircle2, Info } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  label = 'Install Android',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuideModal(true);
    }
  };

  const buttonClass =
    variant === 'header'
      ? 'flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-500/85 hover:bg-emerald-500 border border-white/25 rounded-xl transition-colors whitespace-nowrap shrink-0'
      : 'w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0c6e7f] bg-teal-50/90 hover:bg-teal-100 border border-teal-200 rounded-xl transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={buttonClass}
        title="Pasang My SPD Pelaksana sebagai aplikasi di Android / HP"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden text-slate-900">
            <div className="px-5 py-4 bg-gradient-to-r from-[#096077] via-[#0d7a92] to-[#006837] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5" />
                <div>
                  <h3 className="font-display font-bold text-sm">
                    Pasang My SPD Pelaksana di HP
                  </h3>
                  <p className="text-[11px] text-teal-100">
                    Aplikasi Khusus Laporan Perjalanan Dinas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="text-white/80 hover:text-white p-1"
                aria-label="Tutup panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {isIOS ? (
                <div className="space-y-2">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#006837]" />
                    <span>Cara Pasang di iPhone / iPad (Safari):</span>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-slate-600 leading-relaxed">
                    <li>
                      Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                    </li>
                    <li>
                      Ketuk <strong>Tambah</strong> — aplikasi My SPD langsung terpasang penuh layar.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#006837]" />
                    <span>Cara Pasang Langsung di Android (Google Chrome):</span>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-slate-600 leading-relaxed">
                    <li>
                      Buka alamat aplikasi ini di browser <strong>Google Chrome Android</strong>.
                    </li>
                    <li>
                      Ketuk ikon titik tiga (<strong>&#8942;</strong>) di pojok kanan atas Chrome.
                    </li>
                    <li>
                      Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>, lalu konfirmasi <strong>Instal</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200/80 text-slate-700 space-y-1">
                <div className="font-semibold text-[#096077] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Ingin Membungkus Menjadi File .APK?</span>
                </div>
                <p className="leading-relaxed text-[11px] text-slate-600">
                  Aplikasi ini sudah memenuhi standar PWA Android (WebAPK). Jika membutuhkan berkas <strong>.apk</strong> untuk distribusi manual, salin URL aplikasi yang sudah di-publish ke layanan <strong>PWABuilder</strong> atau <strong>Bubblewrap CLI</strong> pada komputer yang memiliki Android SDK.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 bg-[#0d7a92] hover:bg-[#096077] text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg no-print">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Data tersimpan lokal</span>
    </div>
  );
};
