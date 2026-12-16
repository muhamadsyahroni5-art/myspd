import React, { useState } from 'react';
import {
  PerjalananDinas,
  Pegawai,
  UnitKerja,
  UserSession,
  AnggaranSatker,
  TAHUN_ANGGARAN_OPTIONS,
  inferSatkerFromUnitKerja,
} from '../types';
import { formatRupiah, formatTanggalIndo } from '../utils/terbilang';
import { isSpdApprovedByPpk, getVerifiedTotalBiaya } from '../utils/spdStatus';
import {
  isUnitAllowedForSatkerPpk,
  isUnitInSatker416610,
  matchesUnitText,
  resolveEffectiveUserSatker,
  SATKER_416610_CODE,
} from '../utils/satkerScope';
import { resolveSpdPpkUnitKerja } from '../utils/ppk';
import {
  FileText,
  Clock,
  CheckCircle2,
  Wallet,
  Calendar,
  ArrowRight,
  PlusCircle,
  Filter,
  FileCheck,
  RotateCcw,
  Printer,
  Camera,
  Activity,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

interface DashboardProps {
  spdList: PerjalananDinas[];
  pegawaiList: Pegawai[];
  unitKerjaList: UnitKerja[];
  anggaranList?: AnggaranSatker[];
  currentUser: UserSession;
  onNavigate: (tab: any, spdId?: string) => void;
  onCreateSpd: () => void;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  spdList,
  pegawaiList: _pegawaiList,
  unitKerjaList,
  anggaranList = [],
  currentUser,
  onNavigate,
  onCreateSpd,
  sidebarCollapsed = false,
  onToggleSidebar,
}) => {
  const isPegawaiOnly = currentUser.role === 'pegawai';
  const isPpk = currentUser.role === 'ppk';
  const isBendahara = currentUser.role === 'bendahara';
  const isOperator = currentUser.role === 'operator';
  const isSatkerScoped = isPpk || isBendahara || isOperator;
  const activeSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);

  const cleanDirectUnit = (currentUser.unitKerja || '').trim();
  const cleanUserNip = (currentUser.nip || '').replace(/\s+/g, '');
  const matchedPegawaiUnit = _pegawaiList.find(
    (p) =>
      (cleanUserNip && (p.nip || '').replace(/\s+/g, '') === cleanUserNip) ||
      p.username === currentUser.username ||
      p.id === currentUser.id
  )?.unitKerja;
  const resolvedUserUnitKerja =
    cleanDirectUnit &&
    cleanDirectUnit !== '-' &&
    cleanDirectUnit.toLowerCase() !== 'all' &&
    cleanDirectUnit.toLowerCase() !== 'seluruh unit kerja' &&
    cleanDirectUnit.toLowerCase() !== 'semua unit kerja'
      ? cleanDirectUnit
      : (matchedPegawaiUnit || '').trim();

  // PPK Satker 416610 melihat seluruh unit kerja di Satker 416610;
  // PPK Satker 416611 & 416612 hanya melihat data unit kerjanya masing-masing.
  const isPpkUnitScoped =
    isPpk &&
    activeSatker !== SATKER_416610_CODE &&
    resolvedUserUnitKerja !== '' &&
    resolvedUserUnitKerja !== '-';

  const matchedScopedUnitObj = isPpkUnitScoped
    ? unitKerjaList.find(
        (u) =>
          inferSatkerFromUnitKerja(u) === activeSatker &&
          (matchesUnitText(u.nama, resolvedUserUnitKerja) ||
            matchesUnitText(u.kode, resolvedUserUnitKerja))
      )
    : undefined;
  const ppkScopedUnit = isPpkUnitScoped
    ? matchedScopedUnitObj?.nama || resolvedUserUnitKerja
    : '';

  const now = new Date();
  const currentMonthStr = String(now.getMonth() + 1).padStart(2, '0');
  const currentYearStr = String(now.getFullYear());

  const defaultBulan = currentMonthStr;
  const defaultTahun = currentYearStr;

  const [selectedBulan, setSelectedBulan] = useState<string>(defaultBulan);
  const [selectedTahun, setSelectedTahun] = useState<string>(defaultTahun);
  const [selectedSatker, setSelectedSatker] = useState<string>('ALL');
  const [pageSize, setPageSize] = useState<5 | 10 | 15>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const effectiveSatkerUnitFilter = isPpkUnitScoped ? ppkScopedUnit : selectedSatker;

  const isFiltered =
    selectedBulan !== defaultBulan ||
    selectedTahun !== defaultTahun ||
    (!isPpkUnitScoped && selectedSatker !== 'ALL');

  // Filter SPD berdasarkan cakupan unit PPK (non-416610), bulan, tahun, dan unit kerja
  const filteredSpd = spdList.filter((item) => {
    if (!item.tanggalBerangkat) return false;
    const itemUnitKerja =
      resolveSpdPpkUnitKerja(item) ||
      item.unitKerja ||
      _pegawaiList.find((p) => p.id === item.pegawaiId)?.unitKerja ||
      '';
    if (
      isPpkUnitScoped &&
      !isUnitAllowedForSatkerPpk(itemUnitKerja, activeSatker, ppkScopedUnit, unitKerjaList)
    ) {
      return false;
    }
    const [thn, bln] = item.tanggalBerangkat.split('-');
    const matchYear = selectedTahun === 'ALL' || thn === selectedTahun;
    const matchMonth = selectedBulan === 'ALL' || bln === selectedBulan;
    const matchSatker =
      effectiveSatkerUnitFilter === 'ALL' ||
      matchesUnitText(itemUnitKerja, effectiveSatkerUnitFilter) ||
      itemUnitKerja.toLowerCase().includes(effectiveSatkerUnitFilter.toLowerCase()) ||
      item.instansiPembeban.toLowerCase().includes(effectiveSatkerUnitFilter.toLowerCase());
    return matchYear && matchMonth && matchSatker;
  });

  const totalItems = filteredSpd.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = endIndex;
  const paginatedSpd = filteredSpd.slice(startIndex, endIndex);

  // Statistik
  const totalSpd = filteredSpd.length;
  const sedangBerjalan = filteredSpd.filter(
    (s) =>
      s.status === 'BERJALAN' ||
      s.status === 'DISETUJUI' ||
      (s.status === 'DISETUJUI_BENDAHARA' && !s.laporan)
  ).length;
  const menungguLpj = filteredSpd.filter(
    (s) =>
      s.status === 'BERJALAN' ||
      s.status === 'DISETUJUI' ||
      (s.status === 'DISETUJUI_BENDAHARA' && !s.laporan) ||
      (!s.laporan &&
        s.status !== 'DRAFT' &&
        s.status !== 'PERBAIKI_SPD' &&
        s.status !== 'DIKEMBALIKAN' &&
        s.status !== 'DITOLAK' &&
        s.status !== 'TERBAYAR' &&
        s.status !== 'SELESAI_LPJ')
  ).length;
  const terbayar = filteredSpd.filter(
    (s) =>
      s.status === 'TERBAYAR' ||
      s.status === 'SELESAI_LPJ' ||
      (s.status === 'DISETUJUI_BENDAHARA' && Boolean(s.laporan))
  ).length;

  const totalAnggaranRealisasi = isOperator
    ? 0
    : filteredSpd.reduce((acc, curr) => {
        return acc + getVerifiedTotalBiaya(curr);
      }, 0);

  // Tahap verifikasi distribution
  const stageMenungguPpk = filteredSpd.filter(
    (s) => s.status === 'DRAFT' || s.status === 'DIKEMBALIKAN'
  ).length;
  const stageBerjalan = filteredSpd.filter(
    (s) =>
      s.status === 'DISETUJUI' ||
      s.status === 'BERJALAN' ||
      (s.status === 'DISETUJUI_BENDAHARA' && !s.laporan)
  ).length;
  const stageMenungguBendahara = filteredSpd.filter(
    (s) => s.status === 'MENUNGGU_BENDAHARA'
  ).length;
  const stageSelesaiBayar = filteredSpd.filter(
    (s) =>
      s.status === 'TERBAYAR' ||
      s.status === 'SELESAI_LPJ' ||
      (s.status === 'DISETUJUI_BENDAHARA' && Boolean(s.laporan))
  ).length;
  const stageRevisi = filteredSpd.filter(
    (s) => s.status === 'PERBAIKI_SPD' || s.status === 'DITOLAK'
  ).length;

  // Rekapitulasi per Unit Kerja resmi
  const scopedUnitKerjaList = isPpkUnitScoped
    ? unitKerjaList.filter(
        (u) =>
          inferSatkerFromUnitKerja(u) === activeSatker &&
          (matchesUnitText(u.nama, ppkScopedUnit) ||
            matchesUnitText(u.kode, ppkScopedUnit))
      )
    : isSatkerScoped
    ? unitKerjaList.filter((u) =>
        activeSatker === SATKER_416610_CODE
          ? inferSatkerFromUnitKerja(u) === activeSatker ||
            isUnitInSatker416610(u.kode, unitKerjaList) ||
            isUnitInSatker416610(u.nama, unitKerjaList)
          : inferSatkerFromUnitKerja(u) === activeSatker
      )
    : unitKerjaList;

  const satkerSummary = isOperator ? [] : scopedUnitKerjaList.map((unit) => {
    const list = filteredSpd.filter(
      (s) =>
        matchesUnitText(s.unitKerja, unit.nama) ||
        s.unitKerja.toLowerCase().includes(unit.nama.toLowerCase()) ||
        s.instansiPembeban.toLowerCase().includes(unit.nama.toLowerCase())
    );
    const totalRealisasi = list.reduce((acc, curr) => acc + getVerifiedTotalBiaya(curr), 0);
    const matchingAnggaran = anggaranList.filter((a) => {
      const matchUnit =
        matchesUnitText(a.unitKerja, unit.nama) ||
        a.unitKerja.trim().toLowerCase() === unit.nama.trim().toLowerCase();
      const matchYear = selectedTahun === 'ALL' || a.tahunAnggaran === selectedTahun;
      const matchSatkerScope = !isSatkerScoped || a.kodeSatker === activeSatker;
      return matchUnit && matchYear && matchSatkerScope;
    });
    const configuredPagu = matchingAnggaran.reduce(
      (sum, a) =>
        sum +
        (Number(a.pagu524111) || 0) +
        (Number(a.pagu524113) || 0) +
        (Number(a.pagu524114) || 0) +
        (Number(a.pagu524119) || 0),
      0
    );
    const targetPagu = configuredPagu > 0 ? configuredPagu : 30000000;
    return {
      name: `${unit.kode} · ${unit.nama}`,
      key: unit.nama,
      targetPagu,
      count: list.length,
      realisasi: totalRealisasi,
      persen: Math.min(100, Math.round((totalRealisasi / targetPagu) * 100)),
    };
  });

  const totalPaguDipa = satkerSummary.reduce((sum, item) => sum + item.targetPagu, 0);
  const serapanPersen =
    totalPaguDipa > 0
      ? Math.min(100, Math.round((totalAnggaranRealisasi / totalPaguDipa) * 100))
      : 0;

  const stageSegments = [
    {
      label: 'Selesai & Dibayar',
      count: stageSelesaiBayar,
      color: '#006837',
      dotClass: 'bg-[#006837]',
    },
    {
      label: 'Menunggu Bendahara',
      count: stageMenungguBendahara,
      color: '#0284c7',
      dotClass: 'bg-sky-600',
    },
    {
      label: 'Pelaksanaan & LPJ',
      count: stageBerjalan,
      color: '#d97706',
      dotClass: 'bg-amber-600',
    },
    {
      label: 'Menunggu PPK',
      count: stageMenungguPpk,
      color: '#64748b',
      dotClass: 'bg-slate-500',
    },
    {
      label: 'Revisi / Ditolak',
      count: stageRevisi,
      color: '#dc2626',
      dotClass: 'bg-red-600',
    },
  ];

  // SVG Donut calculation
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const renderStatusText = (status: PerjalananDinas['status']) => {
    switch (status) {
      case 'TERBAYAR':
        return (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Telah Dibayar</span>
          </span>
        );
      case 'DISETUJUI_BENDAHARA':
        return (
          <span className="inline-flex items-center gap-1.5 text-teal-700 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Disetujui Bendahara</span>
          </span>
        );
      case 'MENUNGGU_BENDAHARA':
        return (
          <span className="inline-flex items-center gap-1.5 text-sky-700 font-semibold">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Menunggu Bendahara</span>
          </span>
        );
      case 'SELESAI_LPJ':
        return (
          <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold">
            <FileCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Laporan Selesai</span>
          </span>
        );
      case 'BERJALAN':
        return (
          <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold">
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>Sedang Tugas</span>
          </span>
        );
      case 'DISETUJUI':
        return (
          <span className="inline-flex items-center gap-1.5 text-indigo-700 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Disetujui PPK</span>
          </span>
        );
      case 'PERBAIKI_SPD':
        return (
          <span className="inline-flex items-center gap-1.5 text-orange-700 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Dikembalikan oleh PPK</span>
          </span>
        );
      case 'DIKEMBALIKAN':
        return (
          <span className="inline-flex items-center gap-1.5 text-orange-700 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Dikembalikan ke PPK</span>
          </span>
        );
      case 'DITOLAK':
        return (
          <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Ditolak PPK</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Menunggu PPK</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Row 1: Bento Hero Overview (8 cols) + Period Filter Bento (4 cols) */}
      <div className="grid grid-cols-12 gap-4 lg:gap-5">
        <div className="col-span-12 xl:col-span-8 bento-card p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-emerald-700">
                {isSatkerScoped && (
                  <>
                    <span>Satker {activeSatker}</span>
                    <span className="text-slate-300">&middot;</span>
                  </>
                )}
                <span className="text-slate-500 capitalize">{currentUser.role}</span>
              </div>

              <h2 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 text-balance leading-snug">
                {isPegawaiOnly
                  ? `Ringkasan Perjalanan Dinas — ${currentUser.nama}`
                  : isOperator
                  ? `Dashboard Perjalanan Dinas — Satker ${activeSatker}`
                  : isSatkerScoped
                  ? `Operasional SPD & Anggaran — Satker ${activeSatker}`
                  : (
                    <>
                      <span className="block">Dashboard Informasi Data</span>
                      <span className="block">Perjalanan Dinas ASN Kemenag Lebak</span>
                    </>
                  )}
              </h2>

              {(isPegawaiOnly || isSatkerScoped) && (
                <p className="text-sm text-slate-600 leading-relaxed">
                  {isPegawaiOnly ? (
                    <>
                      Pantau pengajuan, persetujuan PPK, dan pencairan biaya perjalanan dinas untuk{' '}
                      <span className="font-medium text-slate-800">{currentUser.nama}</span> (NIP.{' '}
                      <span className="font-mono text-slate-700">{currentUser.nip}</span>).
                    </>
                  ) : isOperator ? (
                    <>
                      Pantau permohonan dan status perjalanan dinas pada Satker{' '}
                      <span className="font-medium text-slate-800">{activeSatker}</span>.
                    </>
                  ) : (
                    <>
                      Pemantauan permohonan SPD, verifikasi pertanggungjawaban biaya, dan serapan anggaran untuk{' '}
                      <span className="font-medium text-slate-800">
                        {isPpkUnitScoped
                          ? ppkScopedUnit
                          : isPpk && activeSatker === SATKER_416610_CODE
                          ? `Seluruh Unit Kerja (Satker ${activeSatker})`
                          : currentUser.unitKerja || `Satker ${activeSatker}`}
                      </span>
                      .
                    </>
                  )}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onToggleSidebar && (
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  className="hidden lg:inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  title={sidebarCollapsed ? 'Maximize Panel Menu Kiri' : 'Minimize Panel Menu Kiri'}
                >
                  {sidebarCollapsed ? (
                    <>
                      <PanelLeftOpen className="w-4 h-4 text-[#006837] shrink-0" />
                      <span>Maximize Menu</span>
                    </>
                  ) : (
                    <>
                      <PanelLeftClose className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Minimize Menu</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onCreateSpd}
                className="inline-flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>Buat SPD Baru</span>
              </button>
              {!isPegawaiOnly && !isOperator && (
                <button
                  type="button"
                  onClick={() => onNavigate('rekapitulasi')}
                  className="inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <FileCheck className="w-4 h-4 shrink-0" />
                  <span>Rekap Bulanan</span>
                </button>
              )}
            </div>
          </div>

          {!isOperator && (
            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-5">
                <div className="text-xs font-medium text-slate-500">
                  Total Realisasi Terverifikasi
                </div>
                <div className="font-display font-mono text-2xl sm:text-[28px] font-bold text-slate-900 tabular-nums mt-0.5 truncate">
                  {formatRupiah(totalAnggaranRealisasi)}
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">
                    {isPegawaiOnly ? 'Penyelesaian Berkas LPJ' : 'Serapan Pagu DIPA Periode'}
                  </span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {isPegawaiOnly
                      ? `${totalSpd > 0 ? Math.round((terbayar / totalSpd) * 100) : 0}% (${terbayar}/${totalSpd} selesai)`
                      : `${serapanPersen}% dari ${formatRupiah(totalPaguDipa)}`}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#006837] rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        isPegawaiOnly
                          ? totalSpd > 0
                            ? Math.max(4, Math.round((terbayar / totalSpd) * 100))
                            : 0
                          : Math.max(totalAnggaranRealisasi > 0 ? 4 : 0, serapanPersen)
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Period Filter & Scope Bento */}
        <div className="col-span-12 xl:col-span-4 bento-card p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#006837] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Filter Periode &amp; Unit
              </h3>
            </div>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBulan(defaultBulan);
                  setSelectedTahun(defaultTahun);
                  setSelectedSatker('ALL');
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Bulan</label>
              <select
                aria-label="Filter Bulan"
                value={selectedBulan}
                onChange={(e) => {
                  setSelectedBulan(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
              >
                <option value="ALL">Semua Bulan</option>
                <option value="01">Januari</option>
                <option value="02">Februari</option>
                <option value="03">Maret</option>
                <option value="04">April</option>
                <option value="05">Mei</option>
                <option value="06">Juni</option>
                <option value="07">Juli</option>
                <option value="08">Agustus</option>
                <option value="09">September</option>
                <option value="10">Oktober</option>
                <option value="11">November</option>
                <option value="12">Desember</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Tahun</label>
              <select
                aria-label="Filter Tahun"
                value={selectedTahun}
                onChange={(e) => {
                  setSelectedTahun(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
              >
                <option value="ALL">Semua Tahun</option>
                <option value="2025">2025</option>
                {TAHUN_ANGGARAN_OPTIONS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Satuan / Unit Kerja
              </label>
              <select
                aria-label="Filter Satuan Kerja"
                value={effectiveSatkerUnitFilter}
                disabled={isPpkUnitScoped}
                onChange={(e) => {
                  setSelectedSatker(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {!isPpkUnitScoped && <option value="ALL">Semua Unit Kerja</option>}
                {scopedUnitKerjaList.map((u) => (
                  <option key={u.id} value={u.nama}>
                    {u.kode} - {u.nama}
                  </option>
                ))}
                {isPpkUnitScoped && scopedUnitKerjaList.length === 0 && ppkScopedUnit && (
                  <option value={ppkScopedUnit}>{ppkScopedUnit}</option>
                )}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Cakupan data aktif</span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {totalSpd} berkas &middot; {scopedUnitKerjaList.length} unit
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: 4-Column KPI Bento Strip */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isOperator ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
        } gap-4`}
      >
        <div className="bento-card bg-gradient-to-br from-sky-50 via-white to-blue-100/80 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total SPD Terbit</span>
            <FileText className="w-4 h-4 text-[#006837]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display font-mono text-[26px] font-bold text-slate-900 tabular-nums leading-none">
              {totalSpd}
            </span>
            <span className="text-xs text-slate-500">berkas</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <span>Periode terpilih</span>
            <span className="font-medium text-emerald-700">Aktif</span>
          </div>
        </div>

        <div className="bento-card bg-gradient-to-br from-amber-50 via-white to-orange-100/80 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Sedang Berjalan</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display font-mono text-[26px] font-bold text-slate-900 tabular-nums leading-none">
              {sedangBerjalan}
            </span>
            <span className="text-xs text-amber-700 font-medium">ASN bertugas</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <span>Menunggu laporan</span>
            <span className="font-mono font-medium text-slate-800 tabular-nums">
              {menungguLpj} berkas
            </span>
          </div>
        </div>

        <div className="bento-card bg-gradient-to-br from-emerald-50 via-white to-teal-100/80 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Selesai &amp; Terbayar</span>
            <CheckCircle2 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display font-mono text-[26px] font-bold text-slate-900 tabular-nums leading-none">
              {terbayar}
            </span>
            <span className="text-xs text-sky-700 font-medium">terverifikasi</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <span>Kuitansi &amp; LPJ selesai</span>
            <span className="font-mono font-medium text-slate-800 tabular-nums">
              {terbayar} LPJ
            </span>
          </div>
        </div>

        {!isOperator && (
          <div className="bento-card bg-gradient-to-br from-violet-50 via-white to-fuchsia-100/80 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Realisasi Biaya</span>
              <Wallet className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="mt-3">
              <span className="font-display font-mono text-xl font-bold text-slate-900 tabular-nums block truncate leading-tight">
                {formatRupiah(totalAnggaranRealisasi)}
              </span>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
              <span>Akun 524111 &amp; 524113</span>
              <span className="font-mono font-medium text-slate-700">DIPA Kemenag</span>
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Asymmetric Analytics Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
        {!isPegawaiOnly && !isOperator && (
          <div className="lg:col-span-5 bento-card p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-slate-900 text-sm">
                  Serapan Anggaran per Unit Kerja
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbandingan realisasi biaya terhadap pagu DIPA
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {satkerSummary.length} unit
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {satkerSummary.map((item, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 truncate" title={item.name}>
                      {item.name}
                    </span>
                    <span className="font-mono text-slate-900 font-semibold tabular-nums shrink-0">
                      {formatRupiah(item.realisasi)}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-[#006837] h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(item.realisasi > 0 ? 6 : 0, item.persen)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>{item.count} perjalanan</span>
                    <span className="font-mono">
                      {item.persen}% &middot; Pagu {formatRupiah(item.targetPagu)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Distribusi Tahap Verifikasi Bento */}
        <div
          className={`${
            isPegawaiOnly || isOperator ? 'lg:col-span-7' : 'lg:col-span-4'
          } bento-card p-6 flex flex-col justify-between gap-4`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-slate-900 text-sm">
                Distribusi Tahap Verifikasi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Alur berjenjang PPK hingga Bendahara
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitoring-spd')}
              className="text-xs font-semibold text-[#006837] hover:text-[#00522c] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Monitoring</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            {/* Clean SVG Donut Chart */}
            <div className="relative w-28 h-28 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="12"
                />
                {totalSpd > 0 &&
                  stageSegments.map((seg, i) => {
                    if (seg.count === 0) return null;
                    const segLength = (seg.count / totalSpd) * circumference;
                    const dashOffset = -cumulativeOffset;
                    cumulativeOffset += segLength;
                    return (
                      <circle
                        key={i}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="12"
                        strokeDasharray={`${segLength} ${circumference - segLength}`}
                        strokeDashoffset={dashOffset}
                        strokeLinecap="butt"
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display font-mono text-xl font-bold text-slate-900 tabular-nums leading-none">
                  {totalSpd}
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">Total SPD</span>
              </div>
            </div>

            <div className="flex-1 w-full divide-y divide-slate-100">
              {stageSegments.map((seg, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onNavigate('monitoring-spd')}
                  className="w-full py-2 first:pt-0 last:pb-0 flex items-center justify-between text-xs hover:text-slate-900 text-left transition-colors"
                >
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClass}`} />
                    <span>{seg.label}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {seg.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Ketentuan PMK 119 & Pintasan Cepat Bento */}
        <div
          className={`${
            isPegawaiOnly || isOperator ? 'lg:col-span-5' : 'lg:col-span-3'
          } bento-card p-6 flex flex-col justify-between gap-4`}
        >
          <div>
            <h3 className="font-display font-bold text-slate-900 text-sm">
              Ketentuan PMK 119/2023
            </h3>
            <ul className="mt-3 divide-y divide-slate-100 text-xs text-slate-600">
              <li className="py-2 first:pt-0">Uang harian dibayarkan lumpsum penuh sesuai zona.</li>
              <li className="py-2">Penginapan tanpa kuitansi hotel dibayarkan 30% tarif SBM.</li>
              <li className="py-2 last:pb-0">Biaya riil disahkan dengan Daftar Pengeluaran Riil.</li>
            </ul>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-medium text-slate-500">Pintasan Layanan</div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => onNavigate('monitoring-spd')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-[#006837]" />
                  <span>Monitoring Status SPD</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Camera className="w-3.5 h-3.5 text-[#006837]" />
                  <span>Laporan &amp; Dokumentasi</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              {!isOperator && (
                <button
                  type="button"
                  onClick={() => onNavigate('cetak')}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Printer className="w-3.5 h-3.5 text-[#006837]" />
                    <span>Cetak Dokumen Resmi</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Full-Width Data Table Bento */}
      <div className="bento-card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-slate-900 text-sm">
              Pelaksana Perjalanan Dinas ({selectedBulan === 'ALL' ? 'Semua Bulan' : `Bulan ${selectedBulan}`} &middot;{' '}
              {selectedTahun === 'ALL' ? 'Semua Tahun' : selectedTahun})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isOperator
                ? 'Daftar ringkas penugasan ASN beserta jadwal dan status validasi'
                : 'Daftar ringkas penugasan ASN beserta nilai estimasi dan status validasi'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('spd')}
            className="text-xs font-semibold text-[#006837] hover:text-[#00522c] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>Kelola Semua SPD</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {filteredSpd.length === 0 ? (
          <div className="text-center py-12 px-6">
            <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-700">
              Tidak ada perjalanan dinas pada periode yang dipilih.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah filter bulan atau buat entri SPD baru untuk memulai.
            </p>
            <button
              type="button"
              onClick={onCreateSpd}
              className="mt-4 inline-flex items-center gap-1.5 text-xs bg-[#006837] text-white px-4 py-2 rounded-xl hover:bg-[#00522c] font-semibold transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Buat Entri SPD Baru</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-5">Pegawai &amp; NIP</th>
                  <th className="py-3 px-4">Tujuan &amp; Maksud</th>
                  <th className="py-3 px-4">Jadwal</th>
                  {!isOperator && <th className="py-3 px-4">Biaya Terverifikasi</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedSpd.map((spd) => (
                  <tr key={spd.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{spd.namaPegawai}</div>
                      <div className="text-slate-500 font-mono text-[11px] tabular-nums mt-0.5">
                        NIP. {spd.nip} &middot; {spd.pangkatGolongan}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[260px]">
                      <div className="font-medium text-slate-900">
                        {spd.dariKabKota} &rarr; {spd.keKabKota}
                      </div>
                      <div className="text-slate-500 truncate text-[11px] mt-0.5" title={spd.maksudTujuan}>
                        {spd.maksudTujuan}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">PPK: {spd.namaPpk}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-slate-800 font-medium tabular-nums">
                        {formatTanggalIndo(spd.tanggalBerangkat)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        Durasi {spd.lamaHari} hari
                      </div>
                    </td>
                    {!isOperator && (
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isSpdApprovedByPpk(spd) ? (
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(spd.keuangan?.totalBiaya || 0)}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 text-[11px] font-medium">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Menunggu PPK</span>
                          </span>
                        )}
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                          Akun {spd.kodeAkun}
                        </div>
                      </td>
                    )}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {renderStatusText(spd.status)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!isOperator && (
                          <button
                            type="button"
                            onClick={() => onNavigate('cetak', spd.id)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                            title="Cetak SPD Lembar 1 & 2"
                          >
                            Cetak
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate('laporan', spd.id)}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#006837] rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                          title="Entri / Lihat Laporan & Foto"
                        >
                          Laporan
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer (5, 10, 15) */}
        {filteredSpd.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-200/80 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Tampilkan:</span>
                <select
                  aria-label="Jumlah baris tabel pelaksana perjalanan dinas"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value) as 5 | 10 | 15);
                    setCurrentPage(1);
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 font-mono font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  <option value={5}>5 baris</option>
                  <option value={10}>10 baris</option>
                  <option value={15}>15 baris</option>
                </select>
              </div>
              <span className="text-slate-500 tabular-nums">
                Menampilkan{' '}
                <strong className="font-mono text-slate-900">
                  {rangeStart}&ndash;{rangeEnd}
                </strong>{' '}
                dari <strong className="font-mono text-slate-900">{totalItems}</strong> data &middot;
                Halaman <strong className="font-mono text-slate-900">{safePage}</strong> dari{' '}
                <strong className="font-mono text-slate-900">{totalPages}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(safePage - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(safePage + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
