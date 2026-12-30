import React, { useState, useMemo } from 'react';
import {
  PerjalananDinas,
  LaporanPerjalanan,
  FotoDokumentasi,
  UserSession,
} from '../types';
import { formatTanggalIndo } from '../utils/terbilang';
import { isSpdApprovedByPpk, buildDefaultDasarHukum } from '../utils/spdStatus';
import { compressImageFile } from '../utils/imageCompress';
import { PageBackdrop } from './PageBackdrop';
import { PWAInstallButton } from './PWAInstallButton';
import { startUserPresence } from '../utils/userPresence';
import {
  User,
  Lock,
  ArrowRight,
  AlertCircle,
  LogOut,
  Camera,
  Image as ImageIcon,
  MapPin,
  CheckCircle2,
  Clock,
  ChevronLeft,
  Trash2,
  Search,
  Smartphone,
  Monitor,
  FileText,
  Calendar,
  Check,
  ClipboardList,
} from 'lucide-react';

interface PelaksanaMobilePortalProps {
  user: UserSession | null;
  spdList: PerjalananDinas[];
  onLogin: (session: UserSession) => void;
  onLogout: () => void;
  onSaveLaporan: (spdId: string, laporan: LaporanPerjalanan, kodeSatker?: string) => void;
  onExitMobileMode: () => void;
}

export const PelaksanaMobilePortal: React.FC<PelaksanaMobilePortalProps> = ({
  user,
  spdList,
  onLogin,
  onLogout,
  onSaveLaporan,
  onExitMobileMode,
}) => {
  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // List & filter state
  const [activeMenu, setActiveMenu] = useState<'MONITORING' | 'LAPORAN'>('MONITORING');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'BELUM' | 'SELESAI'>('ALL');
  const [editingSpdId, setEditingSpdId] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState('');

  // Form state for selected SPD
  const [dasarHukum, setDasarHukum] = useState('');
  const [maksudTujuan, setMaksudTujuan] = useState('');
  const [waktuPelaksanaan, setWaktuPelaksanaan] = useState('');
  const [tempatKegiatan, setTempatKegiatan] = useState('');
  const [pejabatDitemui, setPejabatDitemui] = useState('');
  const [hasilPelaksanaan, setHasilPelaksanaan] = useState('');
  const [hambatanPermasalahan, setHambatanPermasalahan] = useState('');
  const [tindakLanjutSaran, setTindakLanjutSaran] = useState('');
  const [tanggalLaporan, setTanggalLaporan] = useState('');
  const [fotoList, setFotoList] = useState<FotoDokumentasi[]>([]);
  const [fotoLokasiInput, setFotoLokasiInput] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const uname = username.trim();
    const pwd = password.trim();

    if (!uname || !pwd) {
      setLoginError('NIP / Username dan Kata Sandi wajib diisi.');
      return;
    }

    try {
      // Login pelaksana juga divalidasi di server (bcrypt + PHP session).
      const profile = await startUserPresence(uname, pwd);
      onLogin(profile);
    } catch (presenceError) {
      setLoginError(
        presenceError instanceof Error
          ? presenceError.message
          : 'Login belum dapat diproses oleh server database.'
      );
    }
  };

  // Filter SPD milik pelaksana yang login (atau semua yg terlihat untuk role non-pegawai)
  const mySpdList = useMemo(() => {
    if (!user) return [];
    if (user.role !== 'pegawai') return spdList;
    const cleanNip = user.nip.replace(/\s+/g, '');
    const cleanNama = user.nama.trim().toLowerCase();
    return spdList.filter((spd) => {
      const matchNip = Boolean(cleanNip) && spd.nip.replace(/\s+/g, '') === cleanNip;
      const matchId = spd.pegawaiId === user.id;
      const matchName = Boolean(cleanNama) && spd.namaPegawai.trim().toLowerCase() === cleanNama;
      const matchFollower = (spd.pengikut || []).some(
        (pg) =>
          (Boolean(cleanNip) && Boolean(pg.nip) && pg.nip!.replace(/\s+/g, '') === cleanNip) ||
          (Boolean(cleanNama) && pg.nama.trim().toLowerCase() === cleanNama)
      );
      return matchNip || matchId || matchName || matchFollower;
    });
  }, [user, spdList]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mySpdList.filter((s) => {
      const matchQuery =
        !q ||
        s.nomorSpd.toLowerCase().includes(q) ||
        s.keKabKota.toLowerCase().includes(q) ||
        s.maksudTujuan.toLowerCase().includes(q);
      const isDone = Boolean(s.laporan);
      const matchTab =
        filterTab === 'ALL' ||
        (filterTab === 'SELESAI' && isDone) ||
        (filterTab === 'BELUM' && !isDone);
      return matchQuery && matchTab;
    });
  }, [mySpdList, searchTerm, filterTab]);

  const editingSpd = editingSpdId ? mySpdList.find((s) => s.id === editingSpdId) || null : null;

  const openReportEditor = (spd: PerjalananDinas) => {
    setEditingSpdId(spd.id);
    setDasarHukum(
      spd.laporan?.dasarHukum || buildDefaultDasarHukum(spd)
    );
    setMaksudTujuan(spd.laporan?.maksudTujuan || spd.maksudTujuan);
    setWaktuPelaksanaan(
      spd.laporan?.waktuPelaksanaan ||
        `${formatTanggalIndo(spd.tanggalBerangkat)} s.d. ${formatTanggalIndo(spd.tanggalKembali)} (${spd.lamaHari} Hari Kerja)`
    );
    setTempatKegiatan(spd.laporan?.tempatKegiatan || spd.keKabKota);
    setPejabatDitemui(
      spd.laporan?.pejabatDitemui || 'Pihak Berwenang / Pejabat Terkait di Lokasi Tujuan'
    );
    setHasilPelaksanaan(
      spd.laporan?.hasilPelaksanaan ||
        '1. Telah dilaksanakan koordinasi dan konsultasi teknis terkait agenda penugasan.\n2. Diperoleh bahan dan data arahan kebijakan yang akan ditindaklanjuti.'
    );
    setHambatanPermasalahan(
      spd.laporan?.hambatanPermasalahan ||
        'Kegiatan berjalan dengan lancar tanpa hambatan berarti.'
    );
    setTindakLanjutSaran(
      spd.laporan?.tindakLanjutSaran ||
        'Segera melaporkan hasil pelaksanaan tugas kedinasan kepada pimpinan dan pengelola keuangan.'
    );
    setTanggalLaporan(
      spd.laporan?.tanggalLaporan || spd.tanggalKembali || new Date().toISOString().split('T')[0]
    );
    setFotoList(spd.laporan?.fotoDokumentasi || []);
    setFotoLokasiInput(spd.keKabKota || '');
    setSaveNotice('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const selectedFiles = Array.from(files);
    e.target.value = '';

    for (const file of selectedFiles) {
      try {
        const compressedUrl = await compressImageFile(file, 1280, 0.72);
        const nextFoto: FotoDokumentasi = {
          id: `ft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: compressedUrl,
          judul: file.name.replace(/\.[^/.]+$/, '') || 'Dokumentasi Lapangan',
          tanggal: tanggalLaporan || new Date().toISOString().split('T')[0],
          lokasi: fotoLokasiInput.trim() || editingSpd?.keKabKota || 'Lokasi Tugas',
        };
        setFotoList((prev) => [...prev, nextFoto]);
      } catch {
        // Lewati file yang gagal dibaca
      }
    }
  };

  const handleSaveReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpd) return;

    const laporanData: LaporanPerjalanan = {
      dasarHukum: dasarHukum.trim(),
      maksudTujuan: maksudTujuan.trim(),
      waktuPelaksanaan: waktuPelaksanaan.trim(),
      tempatKegiatan: tempatKegiatan.trim(),
      pejabatDitemui: pejabatDitemui.trim(),
      hasilPelaksanaan: hasilPelaksanaan.trim(),
      hambatanPermasalahan: hambatanPermasalahan.trim(),
      tindakLanjutSaran: tindakLanjutSaran.trim(),
      tanggalLaporan,
      statusLaporan: 'SELESAI',
      fotoDokumentasi: fotoList,
    };

    onSaveLaporan(editingSpd.id, laporanData, editingSpd.kodeSatker);
    setSaveNotice(`Laporan SPD ${editingSpd.nomorSpd} berhasil disimpan & dikirim.`);
    setEditingSpdId(null);
    setActiveMenu('LAPORAN');
    setTimeout(() => setSaveNotice(''), 4000);
  };

  // Screen 1: Mobile Pelaksana Login
  if (!user) {
    return (
      <div className="relative min-h-screen overflow-hidden flex flex-col justify-center py-8 px-4">
        <PageBackdrop variant="auth" />

        <div className="relative z-10 mx-auto w-full max-w-md space-y-4">
          <div className="bento-card p-5 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/80 p-2 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                alt="Logo Kemenag"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#0d7a92]">
                Aplikasi Mobile Pelaksana SPD
              </div>
              <h1 className="font-display text-lg font-bold text-slate-900 leading-tight">
                My SPD Pelaksana
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Kementerian Agama Kab. Lebak
              </p>
            </div>
          </div>

          <div className="bento-card p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Masuk Pelaksana Perjalanan Dinas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Khusus pelaksana tugas untuk pengisian laporan dan foto dokumentasi lapangan.
              </p>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  NIP Pegawai (Tanpa Spasi) / Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: 198505122011011005"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92] focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92] focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#0d7c92] to-[#006837] hover:opacity-95 transition-opacity"
              >
                <span>Masuk ke Laporan SPD</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <PWAInstallButton variant="card" label="Pasang Aplikasi di HP Android" />

              <button
                type="button"
                onClick={onExitMobileMode}
                className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-900 flex items-center justify-center gap-1.5"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Buka Login Web Lengkap (Admin / PPK / Bendahara)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Screen 2: Authenticated Mobile Pelaksana Workspace
  const countSelesai = mySpdList.filter((s) => Boolean(s.laporan)).length;
  const countBelum = mySpdList.length - countSelesai;

  return (
    <div className="relative min-h-screen flex flex-col text-slate-900">
      <PageBackdrop variant="workspace" />

      {/* Mobile App Top Bar */}
      <header className="sticky top-0 z-20 bg-gradient-to-r from-[#096077] via-[#0d7a92] to-[#006837] text-white px-4 py-3.5 shadow-md no-print">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {editingSpd ? (
              <button
                type="button"
                onClick={() => setEditingSpdId(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors shrink-0"
                aria-label="Kembali ke daftar SPD"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-white/95 p-1.5 flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                  alt="Logo"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-display text-sm font-bold truncate leading-tight">
                {editingSpd
                  ? 'Isi Laporan Perjalanan'
                  : activeMenu === 'LAPORAN'
                    ? 'Laporan & Foto Dokumentasi'
                    : 'Monitoring SPD'}
              </div>
              <div className="text-[11px] text-teal-100 truncate">
                {user.nama} &middot; {user.nip}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" label="Install" />
            <button
              type="button"
              onClick={onLogout}
              className="p-2 rounded-xl bg-white/15 hover:bg-red-500/85 text-white transition-colors"
              title="Keluar"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-lg mx-auto px-4 py-5 space-y-4">
        {saveNotice && (
          <div className="bento-card p-3.5 border-emerald-300 bg-emerald-50/95 text-emerald-900 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#006837] shrink-0" />
            <span className="font-medium">{saveNotice}</span>
          </div>
        )}

        {editingSpd ? (
          /* Mobile Report & Camera Form */
          <form onSubmit={handleSaveReport} className="space-y-4">
            <div className="bento-card p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#096077]">{editingSpd.nomorSpd}</span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {editingSpd.lamaHari} hari
                </span>
              </div>
              <div className="font-semibold text-slate-900">
                {editingSpd.dariKabKota} &rarr; {editingSpd.keKabKota}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {formatTanggalIndo(editingSpd.tanggalBerangkat)} s.d.{' '}
                {formatTanggalIndo(editingSpd.tanggalKembali)}
              </div>
            </div>

            {/* Camera & Photo Documentation Card */}
            <div className="bento-card p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-slate-900">
                  Foto Dokumentasi Lapangan
                </h3>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {fotoList.length} foto
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Lokasi Pengambilan Foto
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fotoLokasiInput}
                    onChange={(e) => setFotoLokasiInput(e.target.value)}
                    placeholder="Contoh: KUA Kec. Maja / Kantor Kanwil"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#0d7a92] hover:bg-[#096077] text-white font-semibold cursor-pointer transition-colors">
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Kamera HP</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer transition-colors">
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>Pilih Galeri</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {fotoList.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  {fotoList.map((ft) => (
                    <div
                      key={ft.id}
                      className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
                    >
                      <img
                        src={ft.url}
                        alt={ft.judul}
                        className="w-full h-28 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFotoList((prev) => prev.filter((item) => item.id !== ft.id))
                        }
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-slate-900/70 text-white hover:bg-red-600"
                        aria-label="Hapus foto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <div className="p-2 text-[10px]">
                        <div className="font-semibold text-slate-800 truncate">{ft.judul}</div>
                        <div className="text-slate-500 truncate">{ft.lokasi}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Report Text Fields Card */}
            <div className="bento-card p-4 space-y-3.5 text-xs">
              <h3 className="font-display font-bold text-sm text-slate-900">
                Uraian Hasil Perjalanan Dinas
              </h3>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Laporan</label>
                <input
                  type="date"
                  required
                  value={tanggalLaporan}
                  onChange={(e) => setTanggalLaporan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tempat / Lokasi Kegiatan
                </label>
                <input
                  type="text"
                  required
                  value={tempatKegiatan}
                  onChange={(e) => setTempatKegiatan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Pejabat / Pihak yang Ditemui
                </label>
                <input
                  type="text"
                  required
                  value={pejabatDitemui}
                  onChange={(e) => setPejabatDitemui(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Maksud &amp; Tujuan Tugas
                </label>
                <textarea
                  rows={2}
                  required
                  value={maksudTujuan}
                  onChange={(e) => setMaksudTujuan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hasil Pelaksanaan Tugas
                </label>
                <textarea
                  rows={4}
                  required
                  value={hasilPelaksanaan}
                  onChange={(e) => setHasilPelaksanaan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hambatan / Permasalahan
                </label>
                <textarea
                  rows={2}
                  value={hambatanPermasalahan}
                  onChange={(e) => setHambatanPermasalahan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Saran &amp; Tindak Lanjut
                </label>
                <textarea
                  rows={2}
                  value={tindakLanjutSaran}
                  onChange={(e) => setTindakLanjutSaran(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 pb-6">
              <button
                type="button"
                onClick={() => setEditingSpdId(null)}
                className="px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#0d7c92] to-[#006837] text-white text-xs font-semibold shadow-md"
              >
                <Check className="w-4 h-4" />
                <span>Simpan &amp; Selesaikan Laporan</span>
              </button>
            </div>
          </form>
        ) : (
          /* Mobile SPD Workspace: Monitoring + Laporan & Foto */
          <>
            {/* Menu Utama Mobile Pelaksana */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  { id: 'MONITORING', label: 'Monitoring SPD', icon: ClipboardList },
                  { id: 'LAPORAN', label: 'Laporan & Foto', icon: ImageIcon },
                ] as const
              ).map((menu) => {
                const Icon = menu.icon;
                const isActive = activeMenu === menu.id;
                return (
                  <button
                    key={menu.id}
                    type="button"
                    onClick={() => setActiveMenu(menu.id)}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#0d7a92] text-white border-[#0d7a92] shadow-sm'
                        : 'bg-white/85 text-slate-600 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{menu.label}</span>
                  </button>
                );
              })}
            </div>

            {activeMenu === 'MONITORING' && (
              <>
            {/* Summary Bento Strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bento-card p-3.5">
                <div className="text-[11px] text-slate-500">Total SPD</div>
                <div className="font-display font-mono text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
                  {mySpdList.length}
                </div>
              </div>
              <div className="bento-card p-3.5">
                <div className="text-[11px] text-amber-700">Perlu Laporan</div>
                <div className="font-display font-mono text-xl font-bold text-amber-600 mt-0.5 tabular-nums">
                  {countBelum}
                </div>
              </div>
              <div className="bento-card p-3.5">
                <div className="text-[11px] text-[#006837]">Selesai</div>
                <div className="font-display font-mono text-xl font-bold text-[#006837] mt-0.5 tabular-nums">
                  {countSelesai}
                </div>
              </div>
            </div>

            {/* Search & Filter */}
            <div className="bento-card p-3.5 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari No. SPD atau Tujuan..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'BELUM', label: 'Perlu Laporan' },
                    { id: 'SELESAI', label: 'Selesai' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterTab(t.id)}
                    className={`py-1.5 rounded-xl font-semibold transition-colors ${
                      filterTab === t.id
                        ? 'bg-[#0d7a92] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* SPD Task Cards */}
            <div className="space-y-3">
              {filteredList.length === 0 ? (
                <div className="bento-card p-8 text-center text-xs text-slate-500">
                  <Calendar className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p>Tidak ada perjalanan dinas yang ditemukan.</p>
                </div>
              ) : (
                filteredList.map((spd) => {
                  const approved = isSpdApprovedByPpk(spd);
                  const hasReport = Boolean(spd.laporan);
                  return (
                    <div key={spd.id} className="bento-card p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-[#096077]">
                            {spd.nomorSpd}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            {formatTanggalIndo(spd.tanggalBerangkat)} s.d.{' '}
                            {formatTanggalIndo(spd.tanggalKembali)} &middot; {spd.lamaHari} hari
                          </div>
                        </div>

                        {!approved ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Menunggu PPK</span>
                          </span>
                        ) : hasReport ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006837] shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Selesai</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 shrink-0">
                            <FileText className="w-3.5 h-3.5" />
                            <span>Siap Lapor</span>
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="font-semibold text-slate-900">
                          {spd.dariKabKota} &rarr; {spd.keKabKota}
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                          {spd.maksudTujuan}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          Foto: {spd.laporan?.fotoDokumentasi?.length || 0} berkas
                        </span>

                        {approved ? (
                          <button
                            type="button"
                            onClick={() => openReportEditor(spd)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0d7c92] to-[#006837] text-white font-semibold"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>{hasReport ? 'Perbarui Laporan' : 'Isi Laporan & Foto'}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">
                            Laporan aktif setelah disetujui PPK
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
              </>
            )}

            {activeMenu === 'LAPORAN' && (
              <div className="space-y-3">
                {mySpdList.length === 0 ? (
                  <div className="bento-card p-8 text-center text-xs text-slate-500">
                    <Calendar className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    <p>Belum ada perjalanan dinas yang perlu dilaporkan.</p>
                  </div>
                ) : (
                  mySpdList.map((spd) => {
                    const approved = isSpdApprovedByPpk(spd);
                    const laporan = spd.laporan;
                    const foto = laporan?.fotoDokumentasi || [];
                    return (
                      <div key={spd.id} className="bento-card p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-[#096077]">
                              {spd.nomorSpd}
                            </div>
                            <div className="font-semibold text-slate-900 mt-0.5 truncate">
                              {spd.dariKabKota} &rarr; {spd.keKabKota}
                            </div>
                          </div>
                          {laporan ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006837] shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Sudah Lapor</span>
                            </span>
                          ) : !approved ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Menunggu PPK</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 shrink-0">
                              <FileText className="w-3.5 h-3.5" />
                              <span>Belum Lapor</span>
                            </span>
                          )}
                        </div>

                        {laporan ? (
                          <>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              Dilaporkan {formatTanggalIndo(laporan.tanggalLaporan)}
                            </div>
                            <p className="text-slate-700 whitespace-pre-line line-clamp-3">
                              {laporan.hasilPelaksanaan}
                            </p>

                            <div className="pt-2.5 border-t border-slate-100 space-y-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-slate-700">
                                  Foto Dokumentasi
                                </span>
                                <span className="font-mono text-slate-500 tabular-nums">
                                  {foto.length} foto
                                </span>
                              </div>
                              {foto.length === 0 ? (
                                <p className="text-[11px] text-slate-400">
                                  Belum ada foto diunggah.
                                </p>
                              ) : (
                                <div className="grid grid-cols-2 gap-2">
                                  {foto.map((ft) => (
                                    <a
                                      key={ft.id}
                                      href={ft.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
                                    >
                                      <img
                                        src={ft.url}
                                        alt={ft.judul}
                                        className="w-full h-24 object-cover"
                                      />
                                      <div className="p-1.5 text-[10px]">
                                        <div className="font-semibold text-slate-800 truncate">
                                          {ft.judul}
                                        </div>
                                        <div className="text-slate-500 truncate">{ft.lokasi}</div>
                                      </div>
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          </>
                        ) : (
                          <p className="text-[11px] text-slate-500">
                            {approved
                              ? 'Laporan dan foto dokumentasi belum diisi.'
                              : 'Laporan dan foto dokumentasi dapat diisi setelah SPD disetujui PPK.'}
                          </p>
                        )}

                        {approved && (
                          <button
                            type="button"
                            onClick={() => openReportEditor(spd)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#0d7c92] to-[#006837] text-white font-semibold"
                          >
                            <Camera className="w-4 h-4" />
                            <span>{laporan ? 'Perbarui Laporan & Foto' : 'Isi Laporan & Foto'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            <div className="pt-2 pb-6 text-center">
              <button
                type="button"
                onClick={onExitMobileMode}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white/80 px-3.5 py-2 rounded-xl border border-slate-200"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#0d7a92]" />
                <span>Buka Tampilan Web Lengkap</span>
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
