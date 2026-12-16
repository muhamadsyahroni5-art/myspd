import React, { useState, useMemo } from 'react';
import {
  Pejabat,
  PerjalananDinas,
  StatusVerifikasiBiaya,
  UnitKerja,
  UserAccount,
  UserSession,
} from '../types';
import { formatRupiah, formatTanggalIndo } from '../utils/terbilang';
import { isLaporanLengkap, isSpdApprovedByPpk } from '../utils/spdStatus';
import { canSatkerAccessSpd, resolveEffectiveUserSatker } from '../utils/satkerScope';
import {
  isSpdVisibleForPpkOrOperatorUnit,
  matchesPpkUnitKerja,
  resolveSpdPpkUnitKerja,
} from '../utils/ppk';
import { PrintDocType } from './PrintTemplates';
import {
  Search,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  Printer,
  Lock,
  FileText,
  Eye,
  ChevronDown,
  Receipt,
  ListChecks,
  FileCheck2,
  X,
} from 'lucide-react';

export type MonitoringStageFilter =
  | 'ALL'
  | 'DRAFT_REVISI'
  | 'DISETUJUI_PPK'
  | 'DISETUJUI_BENDAHARA'
  | 'TERVALIDASI_LUNAS';

export interface MonitoringFilterState {
  searchTerm: string;
  verifikasiFilter: 'ALL' | StatusVerifikasiBiaya;
  stageFilter?: MonitoringStageFilter;
  kecamatanFilter: string;
  pageSize: 5 | 15 | 25;
  currentPage: number;
}

interface MonitoringSPDProps {
  spdList: PerjalananDinas[];
  unitKerjaList?: UnitKerja[];
  pejabatList?: Pejabat[];
  userList?: UserAccount[];
  currentUser: UserSession;
  filterState: MonitoringFilterState;
  onFilterChange: (next: MonitoringFilterState) => void;
  onPrintSpd?: (spdId: string) => void;
  onPrintDoc?: (docType: PrintDocType, spdId: string) => void;
  onOpenLaporan?: (spdId: string) => void;
  onOpenVerifikasi?: (spdId: string) => void;
}

export const MonitoringSPD: React.FC<MonitoringSPDProps> = ({
  spdList,
  unitKerjaList = [],
  pejabatList = [],
  userList = [],
  currentUser,
  filterState,
  onFilterChange,
  onPrintSpd,
  onPrintDoc,
  onOpenLaporan,
  onOpenVerifikasi,
}) => {
  const {
    searchTerm,
    verifikasiFilter,
    stageFilter = 'ALL',
    kecamatanFilter,
    pageSize,
    currentPage,
  } = filterState;
  const [viewingSpd, setViewingSpd] = useState<PerjalananDinas | null>(null);
  const [paymentMenuSpd, setPaymentMenuSpd] = useState<PerjalananDinas | null>(null);
  const isOperatorOrPpk = currentUser.role === 'operator' || currentUser.role === 'ppk';
  const isBendahara = currentUser.role === 'bendahara';
  const activeSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);

  const resolvedUserUnitKerja = useMemo(() => {
    const cleanDirect = (currentUser.unitKerja || '').trim();
    if (cleanDirect && cleanDirect !== '-') return cleanDirect;
    const matchedAccount = userList.find(
      (u) => u.id === currentUser.id || u.username === currentUser.username
    );
    if (matchedAccount?.unitKerja?.trim() && matchedAccount.unitKerja.trim() !== '-') {
      return matchedAccount.unitKerja.trim();
    }
    const cleanNip = (currentUser.nip || '').replace(/\s+/g, '');
    const matchedPejabat = pejabatList.find(
      (p) =>
        (p.kodeSatker || '416610').trim() === activeSatker &&
        ((cleanNip && (p.nip || '').replace(/\s+/g, '') === cleanNip) ||
          (currentUser.nama &&
            p.nama.trim().toLowerCase() === currentUser.nama.trim().toLowerCase()))
    );
    return (matchedPejabat?.satuanKerja || '').trim();
  }, [currentUser, userList, pejabatList, activeSatker]);

  const scopedSpdList = useMemo(() => {
    if (isOperatorOrPpk) {
      return spdList.filter((s) =>
        isSpdVisibleForPpkOrOperatorUnit(
          s,
          currentUser,
          resolvedUserUnitKerja,
          pejabatList,
          userList,
          unitKerjaList,
          activeSatker
        )
      );
    }
    if (isBendahara) {
      return spdList.filter((s) => canSatkerAccessSpd(s, activeSatker, unitKerjaList));
    }
    return spdList;
  }, [
    spdList,
    unitKerjaList,
    pejabatList,
    userList,
    isOperatorOrPpk,
    isBendahara,
    currentUser,
    resolvedUserUnitKerja,
    activeSatker,
  ]);

  const isSpdVerifiedByPpk = (s: PerjalananDinas) => isSpdApprovedByPpk(s);

  const isSpdApprovedByBendahara = (s: PerjalananDinas) =>
    s.status === 'DISETUJUI_BENDAHARA' ||
    s.status === 'TERBAYAR' ||
    (s.keuangan?.bendaharaVerified === true &&
      s.status !== 'DRAFT' &&
      s.status !== 'PERBAIKI_SPD' &&
      s.status !== 'DIKEMBALIKAN' &&
      s.status !== 'DITOLAK' &&
      s.status !== 'MENUNGGU_BENDAHARA');

  const hasDaftarRiil = (s: PerjalananDinas) =>
    (s.keuangan?.daftarRiil?.length || 0) > 0 || (s.keuangan?.totalRiil || 0) > 0;

  const triggerPrint = (docType: PrintDocType, spdId: string) => {
    if (onPrintDoc) {
      onPrintDoc(docType, spdId);
    } else if (docType === 'lembar1' && onPrintSpd) {
      onPrintSpd(spdId);
    }
  };

  const isVerifikasiTervalidasi = (s: PerjalananDinas) =>
    s.keuangan?.statusVerifikasi === 'TERVALIDASI' ||
    s.status === 'DISETUJUI_BENDAHARA' ||
    s.status === 'TERBAYAR';

  const getEffectiveVerifStatus = (s: PerjalananDinas): StatusVerifikasiBiaya => {
    if (
      s.keuangan?.statusVerifikasi === 'PERLU_REVISI' ||
      s.status === 'PERBAIKI_SPD' ||
      s.status === 'DIKEMBALIKAN' ||
      s.status === 'DITOLAK'
    ) {
      return 'PERLU_REVISI';
    }
    if (isVerifikasiTervalidasi(s)) return 'TERVALIDASI';
    return 'MENUNGGU_VERIFIKASI';
  };

  const permohonanLabelMap: Record<PerjalananDinas['status'], string> = {
    DRAFT: 'Menunggu PPK',
    PERBAIKI_SPD: 'Dikembalikan oleh PPK',
    DIKEMBALIKAN: 'Dikembalikan Ke PPK',
    DITOLAK: 'Ditolak PPK',
    DISETUJUI: 'Disetujui PPK',
    BERJALAN: 'Berjalan',
    SELESAI_LPJ: 'Laporan Selesai',
    MENUNGGU_BENDAHARA: 'Menunggu Verifikasi Bendahara',
    DISETUJUI_BENDAHARA: 'Disetujui Bendahara',
    TERBAYAR: 'Telah Dibayar',
  };

  const isDraftOrRevisi = (s: PerjalananDinas) =>
    s.status === 'DRAFT' ||
    s.status === 'PERBAIKI_SPD' ||
    s.status === 'DIKEMBALIKAN' ||
    s.status === 'DITOLAK' ||
    s.keuangan?.statusVerifikasi === 'PERLU_REVISI';

  const isDisetujuiPpkStage = (s: PerjalananDinas) =>
    isSpdVerifiedByPpk(s) &&
    !isSpdApprovedByBendahara(s) &&
    s.keuangan?.statusVerifikasi !== 'PERLU_REVISI';

  const isDisetujuiBendaharaStage = (s: PerjalananDinas) =>
    isSpdApprovedByBendahara(s) && s.status !== 'TERBAYAR';

  const isTervalidasiLunasStage = (s: PerjalananDinas) =>
    s.status === 'TERBAYAR' ||
    (s.keuangan?.statusVerifikasi === 'TERVALIDASI' &&
      !isSpdApprovedByBendahara(s) &&
      !isDraftOrRevisi(s));

  // Rekap 4 Kartu Modular Monitoring SPD Pegawai
  const rekapPermohonan = useMemo(() => {
    return {
      total: scopedSpdList.length,
      draftRevisi: scopedSpdList.filter(isDraftOrRevisi).length,
      disetujuiPpk: scopedSpdList.filter(isDisetujuiPpkStage).length,
      disetujuiBendahara: scopedSpdList.filter(isDisetujuiBendaharaStage).length,
      tervalidasiLunas: scopedSpdList.filter(isTervalidasiLunasStage).length,
    };
  }, [scopedSpdList]);

  // Daftar Tujuan / Kecamatan unik dari data SPD
  const kecamatanOptions = useMemo(() => {
    const set = new Set<string>();
    scopedSpdList.forEach((s) => {
      if (s.keKabKota && s.keKabKota.trim()) {
        set.add(s.keKabKota.trim());
      }
    });
    return Array.from(set).sort();
  }, [scopedSpdList]);

  // Filter data
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scopedSpdList.filter((s) => {
      const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
      const matchSearch =
        !q ||
        s.nomorSpd.toLowerCase().includes(q) ||
        s.namaPegawai.toLowerCase().includes(q) ||
        s.nip.toLowerCase().includes(q) ||
        (s.namaPpk || '').toLowerCase().includes(q) ||
        spdPpkUnit.toLowerCase().includes(q);
      const effStatus = getEffectiveVerifStatus(s);
      const matchVerif = verifikasiFilter === 'ALL' || effStatus === verifikasiFilter;
      const matchStage =
        stageFilter === 'ALL' ||
        (stageFilter === 'DRAFT_REVISI' && isDraftOrRevisi(s)) ||
        (stageFilter === 'DISETUJUI_PPK' && isDisetujuiPpkStage(s)) ||
        (stageFilter === 'DISETUJUI_BENDAHARA' && isDisetujuiBendaharaStage(s)) ||
        (stageFilter === 'TERVALIDASI_LUNAS' && isTervalidasiLunasStage(s));
      const matchKecamatan =
        kecamatanFilter === 'ALL' ||
        s.keKabKota.toLowerCase().includes(kecamatanFilter.toLowerCase());
      return matchSearch && matchVerif && matchStage && matchKecamatan;
    });
  }, [scopedSpdList, pejabatList, userList, searchTerm, verifikasiFilter, stageFilter, kecamatanFilter]);

  // Pagination calculation
  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRows = filtered.slice(startIndex, startIndex + pageSize);
  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalItems);

  const updateFilter = (patch: Partial<MonitoringFilterState>, resetPage = true) => {
    onFilterChange({
      ...filterState,
      ...patch,
      currentPage: resetPage ? 1 : patch.currentPage ?? safePage,
    });
  };

  const roleBadgeLabel: Record<UserSession['role'], string> = {
    admin: 'Admin Pengelola · Seluruh Satker',
    operator: `Operator Satker ${currentUser.kodeSatker || '416610'}`,
    ppk: `PPK Satker ${currentUser.kodeSatker || '416610'}`,
    bendahara: `Bendahara Satker ${currentUser.kodeSatker || '416610'}`,
    pegawai: `Pegawai ASN · ${currentUser.nama}`,
  };

  const modularCards: Array<{
    key: Exclude<MonitoringStageFilter, 'ALL'>;
    label: string;
    subtitle: string;
    count: number;
    accent: string;
    activeRing: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'DRAFT_REVISI',
      label: 'Draft / Perlu Revisi',
      subtitle: 'Menunggu PPK atau perlu perbaikan',
      count: rekapPermohonan.draftRevisi,
      accent: 'text-amber-600',
      activeRing: 'border-amber-500 ring-2 ring-amber-200/70',
      icon: <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />,
    },
    {
      key: 'DISETUJUI_PPK',
      label: 'Disetujui PPK',
      subtitle: 'Disetujui PPK & proses pelaksanaan',
      count: rekapPermohonan.disetujuiPpk,
      accent: 'text-indigo-700',
      activeRing: 'border-indigo-500 ring-2 ring-indigo-200/70',
      icon: <FileCheck2 className="w-5 h-5 text-indigo-700 shrink-0" />,
    },
    {
      key: 'DISETUJUI_BENDAHARA',
      label: 'Disetujui Bendahara',
      subtitle: 'Terverifikasi Bendahara & siap bayar',
      count: rekapPermohonan.disetujuiBendahara,
      accent: 'text-teal-700',
      activeRing: 'border-teal-500 ring-2 ring-teal-200/70',
      icon: <Receipt className="w-5 h-5 text-teal-700 shrink-0" />,
    },
    {
      key: 'TERVALIDASI_LUNAS',
      label: 'Tervalidasi / Lunas',
      subtitle: 'Telah divalidasi & dibayarkan',
      count: rekapPermohonan.tervalidasiLunas,
      accent: 'text-[#006837]',
      activeRing: 'border-[#006837] ring-2 ring-emerald-200/70',
      icon: <CheckCircle2 className="w-5 h-5 text-[#006837] shrink-0" />,
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* Compact Header & 4 Slim KPI Cards */}
      <div className="bento-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 leading-tight">
              Monitoring SPD Pegawai
            </h2>
            <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md">
              {roleBadgeLabel[currentUser.role]}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            Pantau progres permohonan, validasi biaya berjenjang PPK &amp; Bendahara, dan status pencetakan dokumen resmi.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-1.5 shrink-0">
          <FileSpreadsheet className="w-4 h-4 text-[#006837] shrink-0" />
          <div className="text-[11px] text-slate-500">Total Terdaftar:</div>
          <span className="font-display font-mono text-sm font-bold text-slate-900 tabular-nums">
            {rekapPermohonan.total} SPD
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {modularCards.map((card) => {
          const isActive = stageFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                updateFilter({
                  stageFilter: isActive ? 'ALL' : card.key,
                  verifikasiFilter: 'ALL',
                })
              }
              className={`text-left bento-card px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                isActive ? card.activeRing : 'hover:border-slate-300'
              }`}
            >
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-slate-600 block truncate">
                  {card.label}
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span
                    className={`font-display font-mono text-xl font-bold tabular-nums leading-tight ${card.accent}`}
                  >
                    {card.count}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                    {card.subtitle}
                  </span>
                </div>
              </div>
              {card.icon}
            </button>
          );
        })}
      </div>

      {/* Filter & Search Bento Toolbar */}
      <div className="bento-card px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari No. SPD atau Nama Pelaksana..."
            value={searchTerm}
            onChange={(e) => updateFilter({ searchTerm: e.target.value })}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium text-[11px]">Verifikasi:</span>
            <select
              aria-label="Filter Status Verifikasi"
              value={verifikasiFilter}
              onChange={(e) =>
                updateFilter({
                  verifikasiFilter: e.target.value as MonitoringFilterState['verifikasiFilter'],
                  stageFilter: 'ALL',
                })
              }
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
            >
              <option value="ALL">Semua Status Verifikasi</option>
              <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
              <option value="TERVALIDASI">Tervalidasi / Lunas</option>
              <option value="PERLU_REVISI">Perlu Revisi Berkas</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium text-[11px]">Tujuan:</span>
            <select
              aria-label="Filter Kecamatan atau Tujuan"
              value={kecamatanFilter}
              onChange={(e) => updateFilter({ kecamatanFilter: e.target.value })}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white max-w-[190px]"
            >
              <option value="ALL">Semua Tujuan / Kecamatan</option>
              {kecamatanOptions.map((kec) => (
                <option key={kec} value={kec}>
                  {kec}
                </option>
              ))}
            </select>
          </div>

          {(searchTerm ||
            verifikasiFilter !== 'ALL' ||
            stageFilter !== 'ALL' ||
            kecamatanFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() =>
                onFilterChange({
                  ...filterState,
                  searchTerm: '',
                  verifikasiFilter: 'ALL',
                  stageFilter: 'ALL',
                  kecamatanFilter: 'ALL',
                  currentPage: 1,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Data SPD Pegawai Bento + Always-Visible Horizontal Scrollbar + Sticky Pagination */}
      <div className="bento-card overflow-hidden flex flex-col">
        <div className="always-scrollbar overflow-x-scroll overflow-y-auto max-h-[calc(100vh-370px)] min-h-[250px]">
          <table className="w-full min-w-[1220px] text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur-xs shadow-[inset_0_-1px_0_#cbd5e1]">
              <tr className="font-semibold text-slate-600 uppercase text-[11px] tracking-wide">
                <th className="py-3 px-3.5 w-12 text-center">No</th>
                <th className="py-3 px-4 min-w-[205px]">No. SPD</th>
                <th className="py-3 px-4 min-w-[215px]">Pegawai &amp; Unit Kerja</th>
                <th className="py-3 px-4 min-w-[225px]">Tujuan &amp; Durasi</th>
                <th className="py-3 px-4 min-w-[155px]">Total Diajukan</th>
                <th className="py-3 px-4 min-w-[170px]">Status Verifikasi</th>
                <th className="py-3 px-4 min-w-[240px] text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    Tidak ditemukan data SPD yang sesuai kriteria pencarian atau filter.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((spd, idx) => {
                  const rowNum = startIndex + idx + 1;
                  const effVerif = getEffectiveVerifStatus(spd);
                  return (
                    <tr key={spd.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-slate-500 tabular-nums">{rowNum}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {spd.nomorSpd}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {formatTanggalIndo(spd.tanggalSpd)} &middot; Satker {spd.kodeSatker || '416610'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{spd.namaPegawai}</div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          NIP. {spd.nip}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                          {spd.unitKerja}
                        </div>
                        {(() => {
                          const spdPpkUnit = resolveSpdPpkUnitKerja(spd, pejabatList, userList);
                          return (
                            spdPpkUnit &&
                            !matchesPpkUnitKerja(spdPpkUnit, spd.unitKerja) && (
                              <div className="text-[10px] text-indigo-700 font-medium mt-0.5">
                                PPK: {spdPpkUnit}
                              </div>
                            )
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">
                          {spd.dariKabKota} &rarr; {spd.keKabKota}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {formatTanggalIndo(spd.tanggalBerangkat)} s.d.{' '}
                          {formatTanggalIndo(spd.tanggalKembali)} &middot; {spd.lamaHari} hari
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isSpdVerifiedByPpk(spd) ? (
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(spd.keuangan?.totalBiaya || 0)}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 text-[11px] font-medium">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Belum diverifikasi PPK</span>
                          </span>
                        )}
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                          Akun {spd.kodeAkun}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                        <div>
                          {effVerif === 'TERVALIDASI' ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#006837]">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Tervalidasi / Lunas</span>
                            </span>
                          ) : effVerif === 'PERLU_REVISI' ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-600">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Perlu Revisi Berkas</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>Menunggu Verifikasi</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {permohonanLabelMap[spd.status] || spd.status}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                          {(onPrintSpd || onPrintDoc) &&
                            (!isSpdVerifiedByPpk(spd) ? (
                              <button
                                type="button"
                                disabled
                                className="px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[11px] font-medium cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title="Cetak SPD hanya aktif setelah permohonan SPD disetujui oleh PPK Satker"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Cetak SPD</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => triggerPrint('lembar1', spd.id)}
                                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#006837] border border-emerald-200 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title="Cetak Dokumen SPD (Lembar 1, Lembar 2 & ST)"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Cetak SPD</span>
                              </button>
                            ))}

                          {!isSpdVerifiedByPpk(spd) ? (
                            <button
                              type="button"
                              disabled
                              className="px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[11px] font-medium cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              title="Lihat SPD hanya aktif setelah permohonan SPD disetujui oleh PPK Satker"
                            >
                              <Lock className="w-3 h-3" />
                              <span>Lihat SPD</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setViewingSpd(spd)}
                              className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              title="Lihat Rincian Dokumen SPD"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Lihat SPD</span>
                            </button>
                          )}

                          {onOpenLaporan &&
                            (!isSpdVerifiedByPpk(spd) || !isLaporanLengkap(spd) ? (
                              <button
                                type="button"
                                disabled
                                className="px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[11px] font-medium cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title={
                                  !isSpdVerifiedByPpk(spd)
                                    ? 'Tombol Laporan hanya aktif setelah permohonan SPD disetujui oleh PPK Satker'
                                    : 'Tombol Laporan aktif setelah laporan dan foto dokumentasi disimpan'
                                }
                              >
                                <Lock className="w-3 h-3" />
                                <span>Laporan</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenLaporan(spd.id)}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title="Isi / Lihat Laporan & Foto Dokumentasi"
                              >
                                <FileText className="w-3 h-3" />
                                <span>Laporan</span>
                              </button>
                            ))}

                          {(onPrintDoc || onPrintSpd) &&
                            (!isSpdApprovedByBendahara(spd) ? (
                              <button
                                type="button"
                                disabled
                                className="px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[11px] font-medium cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title="Cetak Pembayaran hanya aktif setelah Bendahara Satker memverifikasi dan menyetujui SPD"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Cetak Pembayaran</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPaymentMenuSpd(spd)}
                                className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title="Menu Cetak Kwitansi, Daftar Nominatif, dan Daftar Riil"
                              >
                                <Receipt className="w-3 h-3" />
                                <span>Cetak Pembayaran</span>
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            ))}

                          {onOpenVerifikasi &&
                            currentUser.role !== 'pegawai' &&
                            currentUser.role !== 'operator' &&
                            (() => {
                              const isPpkVerified =
                                Boolean(spd.keuangan?.ppkValidasiPembayaran) ||
                                spd.status === 'MENUNGGU_BENDAHARA' ||
                                spd.status === 'DISETUJUI_BENDAHARA' ||
                                spd.status === 'TERBAYAR';
                              const isBendaharaVerified = isSpdApprovedByBendahara(spd);

                              if (currentUser.role === 'bendahara') {
                                if (!isPpkVerified) {
                                  return (
                                    <button
                                      type="button"
                                      disabled
                                      className="px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[11px] font-medium cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                      title="Menunggu validasi PPK & pengiriman ke Bendahara"
                                    >
                                      <Lock className="w-3 h-3" />
                                      <span>Menunggu PPK</span>
                                    </button>
                                  );
                                }
                                if (isBendaharaVerified) {
                                  return null;
                                }
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onOpenVerifikasi(spd.id)}
                                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                                  >
                                    Verifikasi Bendahara
                                  </button>
                                );
                              }

                              if (currentUser.role === 'ppk') {
                                if (isPpkVerified) {
                                  return null;
                                }
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onOpenVerifikasi(spd.id)}
                                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                                  >
                                    Verifikasi PPK
                                  </button>
                                );
                              }

                              if (!isPpkVerified) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onOpenVerifikasi(spd.id)}
                                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                                  >
                                    Verifikasi PPK
                                  </button>
                                );
                              }

                              if (!isBendaharaVerified) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onOpenVerifikasi(spd.id)}
                                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                                  >
                                    Verifikasi Bendahara
                                  </button>
                                );
                              }

                              return null;
                            })()}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3 border-t border-slate-200/80 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Tampilkan:</span>
              <select
                aria-label="Jumlah baris per halaman"
                value={pageSize}
                onChange={(e) =>
                  updateFilter({ pageSize: Number(e.target.value) as 5 | 15 | 25 })
                }
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 font-mono font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              >
                <option value={5}>5 baris</option>
                <option value={15}>15 baris</option>
                <option value={25}>25 baris</option>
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
              onClick={() => updateFilter({ currentPage: safePage - 1 }, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => updateFilter({ currentPage: safePage + 1 }, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Lihat SPD */}
      {viewingSpd && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#006837] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Eye className="w-4 h-4" />
                  <span>Rincian Dokumen SPD</span>
                </h3>
                <p className="text-xs text-emerald-100 font-mono mt-0.5">{viewingSpd.nomorSpd}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSpd(null)}
                className="text-emerald-100 hover:text-white"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 divide-y divide-slate-100 text-xs max-h-[75vh] overflow-y-auto">
              <div className="pb-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500 block text-[11px]">Nomor SPD</span>
                  <strong className="font-mono text-slate-900">{viewingSpd.nomorSpd}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Nomor Surat Tugas (ST)</span>
                  <strong className="font-mono text-slate-900">{viewingSpd.nomorSuratTugas}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Tanggal Terbit SPD</span>
                  <strong className="text-slate-900">{formatTanggalIndo(viewingSpd.tanggalSpd)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Kode Satker &amp; Akun</span>
                  <strong className="font-mono text-slate-900">
                    Satker {viewingSpd.kodeSatker || '416610'} &middot; Akun {viewingSpd.kodeAkun}
                  </strong>
                </div>
              </div>

              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500 block text-[11px]">Pegawai Pelaksana</span>
                  <strong className="text-slate-900">{viewingSpd.namaPegawai}</strong>
                  <div className="text-[11px] text-slate-500 font-mono">NIP. {viewingSpd.nip}</div>
                  <div className="text-[11px] text-slate-600">{viewingSpd.pangkatGolongan}</div>
                  <div className="text-[11px] text-emerald-700 font-medium">{viewingSpd.unitKerja}</div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Rute &amp; Jadwal Perjalanan</span>
                  <strong className="text-emerald-800">
                    {viewingSpd.dariKabKota} &rarr; {viewingSpd.keKabKota}
                  </strong>
                  <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                    {formatTanggalIndo(viewingSpd.tanggalBerangkat)} s.d.{' '}
                    {formatTanggalIndo(viewingSpd.tanggalKembali)} ({viewingSpd.lamaHari} Hari Kerja)
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Angkutan: {viewingSpd.alatAngkutan} &middot; Tingkat {viewingSpd.tingkatBiaya}
                  </div>
                </div>
              </div>

              <div className="pt-4 space-y-3">
                <div>
                  <span className="text-slate-500 block text-[11px]">Maksud Perjalanan Dinas</span>
                  <p className="text-slate-800 font-medium mt-0.5">{viewingSpd.maksudTujuan}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                  <div>
                    <span className="text-slate-500 block text-[11px]">PPK Penandatangan</span>
                    <strong className="text-slate-900">{viewingSpd.namaPpk}</strong>
                    <div className="text-[11px] text-slate-500 font-mono">NIP. {viewingSpd.nipPpk}</div>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Status &amp; Total Biaya PMK 119</span>
                    <div className="font-semibold text-indigo-800">
                      {permohonanLabelMap[viewingSpd.status] || viewingSpd.status}
                    </div>
                    {isSpdVerifiedByPpk(viewingSpd) ? (
                      <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                        {formatRupiah(viewingSpd.keuangan?.totalBiaya || 0)}
                      </div>
                    ) : (
                      <span className="text-[11px] text-amber-700 font-medium">
                        Biaya belum diverifikasi PPK
                      </span>
                    )}
                  </div>
                </div>
                {viewingSpd.pengikut && viewingSpd.pengikut.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <span className="text-slate-500 block text-[11px] mb-1">
                      Pengikut ({viewingSpd.pengikut.length} Orang)
                    </span>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {viewingSpd.pengikut.map((pg) => (
                        <li key={pg.id}>
                          {pg.nama} {pg.nip ? `(NIP. ${pg.nip})` : ''} &mdash; {pg.keterangan}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setViewingSpd(null)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                Tutup
              </button>
              {isSpdVerifiedByPpk(viewingSpd) && (onPrintDoc || onPrintSpd) && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = viewingSpd.id;
                    setViewingSpd(null);
                    triggerPrint('lembar1', targetId);
                  }}
                  className="px-4 py-2 bg-[#006837] hover:bg-[#00522c] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak SPD</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Menu Cetak Pembayaran (Aktif setelah SPD disetujui Bendahara) */}
      {paymentMenuSpd && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-teal-800 text-white flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <Receipt className="w-4 h-4" />
                  <span>Menu Cetak Dokumen Pembayaran</span>
                </h3>
                <p className="text-[11px] text-teal-100 font-mono mt-0.5">
                  {paymentMenuSpd.nomorSpd} &middot; {paymentMenuSpd.namaPegawai}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentMenuSpd(null)}
                className="text-teal-100 hover:text-white"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-2.5 text-xs">
              <p className="text-slate-600 mb-3">
                {isSpdApprovedByBendahara(paymentMenuSpd)
                  ? `SPD telah disetujui Bendahara Satker ${paymentMenuSpd.kodeSatker || '416610'}. Pilih dokumen pembayaran yang akan dicetak:`
                  : `Permohonan SPD telah disetujui PPK Satker ${paymentMenuSpd.kodeSatker || '416610'} (${permohonanLabelMap[paymentMenuSpd.status] || paymentMenuSpd.status}). Pilih dokumen pembayaran untuk pratinjau atau cetak:`}
              </p>

              <button
                type="button"
                onClick={() => {
                  const targetId = paymentMenuSpd.id;
                  setPaymentMenuSpd(null);
                  triggerPrint('kwitansi', targetId);
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-800 hover:text-emerald-900 font-semibold transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Receipt className="w-4 h-4 text-[#006837]" />
                  <span>Cetak Kwitansi</span>
                </span>
                <Printer className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetId = paymentMenuSpd.id;
                  setPaymentMenuSpd(null);
                  triggerPrint('rincian-lumpsum', targetId);
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-800 hover:text-emerald-900 font-semibold transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <ListChecks className="w-4 h-4 text-[#006837]" />
                  <span>Cetak Rincian Biaya Lumpsum</span>
                </span>
                <Printer className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetId = paymentMenuSpd.id;
                  setPaymentMenuSpd(null);
                  triggerPrint('nominatif', targetId);
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-800 hover:text-emerald-900 font-semibold transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <FileCheck2 className="w-4 h-4 text-[#006837]" />
                  <span>Cetak Daftar Nominatif</span>
                </span>
                <Printer className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetId = paymentMenuSpd.id;
                  setPaymentMenuSpd(null);
                  triggerPrint('nominatif-kolektif', targetId);
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-800 hover:text-emerald-900 font-semibold transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <FileCheck2 className="w-4 h-4 text-[#006837]" />
                  <span>Cetak Daftar Nominatif Kolektif (per No. ST)</span>
                </span>
                <Printer className="w-4 h-4 text-slate-400" />
              </button>

              {hasDaftarRiil(paymentMenuSpd) ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = paymentMenuSpd.id;
                    setPaymentMenuSpd(null);
                    triggerPrint('riil', targetId);
                  }}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-800 hover:text-emerald-900 font-semibold transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <ListChecks className="w-4 h-4 text-[#006837]" />
                    <span>Cetak Daftar Riil</span>
                  </span>
                  <Printer className="w-4 h-4 text-slate-400" />
                </button>
              ) : (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-[11px] text-slate-500">
                  Daftar Pengeluaran Riil tidak tersedia (tidak ada item pengeluaran riil pada SPD ini).
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPaymentMenuSpd(null)}
                className="px-4 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
