import React, { useState, useEffect, useMemo } from 'react';
import {
  PerjalananDinas,
  Pejabat,
  UserAccount,
  UserSession,
  UnitKerja,
  RincianBiayaPersonil,
} from '../types';
import { formatRupiah, terbilang, formatTanggalIndo } from '../utils/terbilang';
import {
  buildDefaultDasarHukum,
  isLaporanLengkap,
  isSpdApprovedByPpk as checkSpdApprovedByPpk,
} from '../utils/spdStatus';
import { resolveBendaharaBySatker } from '../utils/bendahara';
import {
  getPpkOptionsByRoleAndUnit,
  isSpdVisibleForPpkOrOperatorUnit,
  isValidSingleUnitKerja,
  matchesPpkUnitKerja,
  resolveSpdPpkUnitKerja,
} from '../utils/ppk';
import {
  canSatkerAccessSpd,
  resolveEffectiveUserSatker,
  SATKER_416610_CODE,
} from '../utils/satkerScope';
import { Printer, ArrowLeft, CheckCircle2, Lock, AlertTriangle, UserCheck, RotateCcw, Plus, X, Users } from 'lucide-react';

interface LaporanSignatoryOption {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
  displayJabatan: string;
  unitKerja: string;
}

const normalizeText = (val?: string) => (val || '').trim().toLowerCase();

const formatNominalAngka = (amount: number): string => {
  if (isNaN(amount) || amount === null || amount === undefined) return '0';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount);
};

const formatTerbilangKalimat = (amount: number): string => {
  const raw = terbilang(amount).trim();
  if (!raw) return 'Nol rupiah';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
};

const formatTanggalSlash = (dateStr?: string): string => {
  if (!dateStr) return '-';
  const isoMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = parsed.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return dateStr;
};

const splitPangkatGolongan = (raw?: string): { pangkat: string; golongan: string } => {
  const text = (raw || '').trim();
  if (!text || text === '-') return { pangkat: '', golongan: '' };
  const golMatch = text.match(/\b(I|II|III|IV)\s*\/\s*([a-eA-E])\b/);
  if (golMatch) {
    const golongan = `${golMatch[1]}/${golMatch[2].toLowerCase()}`;
    const pangkat = text
      .replace(golMatch[0], '')
      .replace(/[,()\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { pangkat, golongan };
  }
  return { pangkat: text, golongan: '' };
};

export type PrintDocType =
  | 'lembar1'
  | 'lembar2'
  | 'surat-tugas'
  | 'kwitansi'
  | 'rincian-lumpsum'
  | 'riil'
  | 'nominatif'
  | 'nominatif-kolektif'
  | 'laporan-foto';

interface PrintTemplatesProps {
  spdList: PerjalananDinas[];
  pejabatList?: Pejabat[];
  userList?: UserAccount[];
  unitKerjaList?: UnitKerja[];
  currentUser?: UserSession;
  selectedSpdId?: string;
  initialDocType?: PrintDocType;
  onMarkAsPaid?: (spdId: string) => void;
  onBack: () => void;
}

const PRINT_STATUS_LABELS: Record<PerjalananDinas['status'], string> = {
  DRAFT: 'Menunggu Verifikasi PPK',
  PERBAIKI_SPD: 'Dikembalikan oleh PPK',
  DIKEMBALIKAN: 'Dikembalikan Ke PPK',
  DITOLAK: 'Ditolak PPK',
  DISETUJUI: 'Disetujui PPK',
  BERJALAN: 'Sedang Berjalan',
  SELESAI_LPJ: 'Laporan Selesai',
  MENUNGGU_BENDAHARA: 'Menunggu Verifikasi Bendahara',
  DISETUJUI_BENDAHARA: 'Disetujui Bendahara',
  TERBAYAR: 'Telah Dibayar',
};

export const PrintTemplates: React.FC<PrintTemplatesProps> = ({
  spdList,
  pejabatList = [],
  userList = [],
  unitKerjaList = [],
  currentUser,
  selectedSpdId,
  initialDocType = 'lembar1',
  onMarkAsPaid,
  onBack,
}) => {
  const isOperatorOrPpk =
    currentUser?.role === 'operator' || currentUser?.role === 'ppk';
  const isSatkerScoped =
    isOperatorOrPpk || currentUser?.role === 'bendahara';
  const activeSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);
  const resolvedUserUnitKerja = useMemo(() => {
    const rawUnit = (currentUser?.unitKerja || '').trim();
    if (isValidSingleUnitKerja(rawUnit)) return rawUnit;
    if (isOperatorOrPpk && currentUser) {
      const matched = userList.find(
        (u) =>
          (currentUser.id && u.id === currentUser.id) ||
          (currentUser.username && u.username === currentUser.username)
      );
      if (matched && isValidSingleUnitKerja(matched.unitKerja)) {
        return matched.unitKerja.trim();
      }
    }
    return rawUnit;
  }, [currentUser, isOperatorOrPpk, userList]);
  const isPpkUnitScoped =
    isOperatorOrPpk &&
    activeSatker !== SATKER_416610_CODE &&
    isValidSingleUnitKerja(resolvedUserUnitKerja);

  const scopedSpdList = useMemo(() => {
    if (!currentUser) return spdList;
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
    if (currentUser.role === 'bendahara') {
      return spdList.filter((s) => canSatkerAccessSpd(s, activeSatker, unitKerjaList));
    }
    return spdList;
  }, [
    spdList,
    currentUser,
    isOperatorOrPpk,
    resolvedUserUnitKerja,
    pejabatList,
    userList,
    unitKerjaList,
    activeSatker,
  ]);

  const [ppkUnitFilter, setPpkUnitFilter] = useState<string>('ALL');

  const ppkUnitOptions = useMemo(() => {
    if (isPpkUnitScoped) {
      return [resolvedUserUnitKerja];
    }
    const unique = new Set<string>();
    scopedSpdList.forEach((s) => {
      const ppkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
      if (isValidSingleUnitKerja(ppkUnit)) {
        unique.add(ppkUnit);
      }
    });
    unitKerjaList
      .filter((uk) => {
        if (uk.statusAktif === false) return false;
        if (!isSatkerScoped) return true;
        return (uk.kodeSatker || SATKER_416610_CODE) === activeSatker;
      })
      .forEach((uk) => {
        if (isValidSingleUnitKerja(uk.nama)) unique.add(uk.nama.trim());
      });
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [
    isPpkUnitScoped,
    resolvedUserUnitKerja,
    scopedSpdList,
    pejabatList,
    userList,
    unitKerjaList,
    isSatkerScoped,
    activeSatker,
  ]);

  const effectivePpkUnitFilter = isPpkUnitScoped
    ? resolvedUserUnitKerja
    : ppkUnitFilter;

  const filteredPrintSpdList = useMemo(() => {
    if (!effectivePpkUnitFilter || effectivePpkUnitFilter === 'ALL') {
      return scopedSpdList;
    }
    return scopedSpdList.filter((s) => {
      const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
      return matchesPpkUnitKerja(spdPpkUnit, effectivePpkUnitFilter);
    });
  }, [scopedSpdList, effectivePpkUnitFilter, pejabatList, userList]);

  const [currentSpdId, setCurrentSpdId] = useState<string>(
    selectedSpdId || filteredPrintSpdList[0]?.id || ''
  );
  const [activeDocType, setActiveDocType] = useState<PrintDocType>(initialDocType);
  const [printNotice, setPrintNotice] = useState('');
  const [selectedLaporanPejabatId, setSelectedLaporanPejabatId] = useState<string>('');
  const [kolektifSpdIds, setKolektifSpdIds] = useState<string[]>([]);
  const [kolektifAddCandidateId, setKolektifAddCandidateId] = useState<string>('');
  const [kolektifOnlySameSt, setKolektifOnlySameSt] = useState<boolean>(true);
  const [kolektifTujuanOverride, setKolektifTujuanOverride] = useState<string>('');
  const [kolektifJudulOverride, setKolektifJudulOverride] = useState<string>(
    'DAFTAR NOMINATIF PEJABAT YANG MELAKSANAKAN PERJALANAN DINAS'
  );

  useEffect(() => {
    if (selectedSpdId && filteredPrintSpdList.some((s) => s.id === selectedSpdId)) {
      setCurrentSpdId(selectedSpdId);
    } else if (!filteredPrintSpdList.some((s) => s.id === currentSpdId)) {
      setCurrentSpdId(filteredPrintSpdList[0]?.id || '');
    }
  }, [selectedSpdId, filteredPrintSpdList, currentSpdId]);

  useEffect(() => {
    setActiveDocType(initialDocType);
  }, [initialDocType]);

  const spd =
    filteredPrintSpdList.find((s) => s.id === currentSpdId) ||
    filteredPrintSpdList[0];

  useEffect(() => {
    if (
      activeDocType === 'laporan-foto' &&
      currentUser?.role !== 'admin' &&
      spd &&
      !isLaporanLengkap(spd)
    ) {
      setActiveDocType('lembar1');
    }
  }, [activeDocType, currentUser?.role, spd?.id, spd?.laporan]);

  const laporanSignatoryPool = useMemo<LaporanSignatoryOption[]>(() => {
    return unitKerjaList
      .filter((uk) => uk.statusAktif !== false && uk.kepalaUnit?.trim())
      .map((uk) => {
        const nama = (uk.kepalaUnit || '').trim();
        const nip = (uk.nipKepala || '-').trim();
        const rawJabatan = (uk.jabatanKepala || '').trim() || `Kepala ${uk.nama}`;
        return {
          id: `uk-${uk.id}`,
          nama,
          nip,
          jabatan: rawJabatan,
          displayJabatan: rawJabatan,
          unitKerja: uk.nama,
        };
      });
  }, [unitKerjaList]);

  const matchesSpdUnit = (optUnitRaw: string, spdUnitRaw?: string) => {
    const targetUnit = normalizeText(spdUnitRaw);
    if (!targetUnit) return false;
    const optUnit = normalizeText(optUnitRaw);
    return (
      optUnit === targetUnit ||
      optUnit.includes(targetUnit) ||
      targetUnit.includes(optUnit)
    );
  };

  const isKepalaKantorOption = (opt: LaporanSignatoryOption) => {
    const j = normalizeText(opt.jabatan);
    const dj = normalizeText(opt.displayJabatan);
    const u = normalizeText(opt.unitKerja);
    return (
      j.includes('kepala kantor') ||
      dj.includes('kepala kantor') ||
      u.includes('kepala kantor') ||
      u.includes('kantor kementerian agama') ||
      u.includes('kankemenag')
    );
  };

  const filteredLaporanPejabat = useMemo(() => {
    const unitMatched = laporanSignatoryPool.filter((opt) =>
      matchesSpdUnit(opt.unitKerja, spd?.unitKerja)
    );
    const kepalaKantorItems = laporanSignatoryPool.filter(
      (opt) => isKepalaKantorOption(opt) && !unitMatched.some((m) => m.id === opt.id)
    );
    const base =
      unitMatched.length > 0
        ? [...unitMatched, ...kepalaKantorItems]
        : laporanSignatoryPool;
    return [...base].sort((a, b) => {
      const aIsUnit = matchesSpdUnit(a.unitKerja, spd?.unitKerja) ? 0 : 1;
      const bIsUnit = matchesSpdUnit(b.unitKerja, spd?.unitKerja) ? 0 : 1;
      if (aIsUnit !== bIsUnit) return aIsUnit - bIsUnit;
      const aIsKepala = isKepalaKantorOption(a) ? 0 : 1;
      const bIsKepala = isKepalaKantorOption(b) ? 0 : 1;
      if (aIsKepala !== bIsKepala) return aIsKepala - bIsKepala;
      return a.nama.localeCompare(b.nama, 'id');
    });
  }, [laporanSignatoryPool, spd?.unitKerja]);

  const findDefaultPejabatForSpd = (targetSpd?: PerjalananDinas): LaporanSignatoryOption | undefined => {
    if (!targetSpd) return laporanSignatoryPool[0];
    const unitCandidates = laporanSignatoryPool.filter((opt) =>
      matchesSpdUnit(opt.unitKerja, targetSpd.unitKerja)
    );
    if (unitCandidates.length > 0) return unitCandidates[0];
    return laporanSignatoryPool.find((opt) => isKepalaKantorOption(opt)) || laporanSignatoryPool[0];
  };

  useEffect(() => {
    if (!spd) return;
    const defaultMatch = findDefaultPejabatForSpd(spd);
    setSelectedLaporanPejabatId(defaultMatch?.id || '');
  }, [spd?.id, spd?.unitKerja, laporanSignatoryPool]);

  useEffect(() => {
    if (
      filteredLaporanPejabat.length > 0 &&
      !filteredLaporanPejabat.some((p) => p.id === selectedLaporanPejabatId)
    ) {
      setSelectedLaporanPejabatId(filteredLaporanPejabat[0].id);
    }
  }, [filteredLaporanPejabat, selectedLaporanPejabatId]);

  const isBendaharaApproved = Boolean(
    spd &&
      (spd.status === 'DISETUJUI_BENDAHARA' ||
        spd.status === 'TERBAYAR' ||
        (spd.keuangan?.bendaharaVerified === true &&
          spd.status !== 'DRAFT' &&
          spd.status !== 'PERBAIKI_SPD' &&
          spd.status !== 'DIKEMBALIKAN' &&
          spd.status !== 'DITOLAK' &&
          spd.status !== 'MENUNGGU_BENDAHARA'))
  );

  const hasDaftarRiil = Boolean(
    spd?.keuangan?.daftarRiil && spd.keuangan.daftarRiil.length > 0
  );

  useEffect(() => {
    if (activeDocType === 'riil' && !hasDaftarRiil) {
      setActiveDocType('lembar1');
    }
  }, [spd?.id, activeDocType, hasDaftarRiil]);

  useEffect(() => {
    if (!spd) {
      setKolektifSpdIds([]);
      return;
    }
    const baseSt = normalizeText(spd.nomorSuratTugas);
    const matchedIds =
      baseSt && baseSt !== '-'
        ? scopedSpdList
            .filter((s) => normalizeText(s.nomorSuratTugas) === baseSt)
            .map((s) => s.id)
        : [spd.id];
    const uniqueOrdered = [spd.id, ...matchedIds.filter((id) => id !== spd.id)];
    setKolektifSpdIds(uniqueOrdered);
    setKolektifTujuanOverride('');
    setKolektifAddCandidateId('');
  }, [spd?.id, spd?.nomorSuratTugas, scopedSpdList]);

  useEffect(() => {
    if (
      !isBendaharaApproved &&
      (activeDocType === 'kwitansi' ||
        activeDocType === 'rincian-lumpsum' ||
        activeDocType === 'riil' ||
        activeDocType === 'nominatif' ||
        activeDocType === 'nominatif-kolektif')
    ) {
      setActiveDocType('lembar1');
    }
  }, [spd?.id, isBendaharaApproved, activeDocType]);

  const lembar1Ppk = useMemo(() => {
    if (!spd) {
      return { nama: '-', nip: '-', jabatan: 'Pejabat Pembuat Komitmen' };
    }
    const spdSatker = spd.kodeSatker || '416610';
    const unitPool = getPpkOptionsByRoleAndUnit(
      spdSatker,
      spd.unitKerja,
      pejabatList,
      userList
    ).pool;
    const matchedInPool =
      unitPool.find((p) => p.id === spd.ppkId) ||
      unitPool.find(
        (p) =>
          (spd.nipPpk &&
            spd.nipPpk !== '-' &&
            p.nip.replace(/\s+/g, '') === spd.nipPpk.replace(/\s+/g, '')) ||
          (spd.namaPpk &&
            spd.namaPpk !== '-' &&
            p.nama.trim().toLowerCase() === spd.namaPpk.trim().toLowerCase())
      ) ||
      unitPool[0];

    const matchedUnit = unitKerjaList.find((uk) =>
      matchesPpkUnitKerja(uk.nama, spd.unitKerja)
    );
    const hasChosenName = Boolean(
      spd.namaPpk && spd.namaPpk.trim() && spd.namaPpk.trim() !== '-'
    );
    const nama = hasChosenName
      ? spd.namaPpk.trim()
      : matchedInPool?.nama || matchedUnit?.kepalaUnit || '-';
    const nip =
      spd.nipPpk && spd.nipPpk.trim() && spd.nipPpk.trim() !== '-'
        ? spd.nipPpk.trim()
        : matchedInPool?.nip || matchedUnit?.nipKepala || '-';
    const jabatan =
      spd.jabatanPpk && spd.jabatanPpk.trim()
        ? spd.jabatanPpk.trim()
        : matchedInPool
        ? `${matchedInPool.jabatan} (${matchedInPool.satuanKerja})`
        : matchedUnit?.jabatanKepala || 'Pejabat Pembuat Komitmen';

    return { nama, nip, jabatan };
  }, [spd, pejabatList, userList, unitKerjaList]);

  if (!spd) {
    return (
      <div className="bg-white p-8 rounded-xl border border-slate-200 text-center space-y-3">
        <p className="text-slate-600 text-sm">
          {isPpkUnitScoped
            ? `Belum ada data SPD dengan PPK unit kerja ${resolvedUserUnitKerja} untuk dicetak.`
            : effectivePpkUnitFilter !== 'ALL'
            ? `Tidak ada data SPD untuk unit kerja PPK "${effectivePpkUnitFilter}".`
            : 'Tidak ada data SPD untuk dicetak.'}
        </p>
        <div className="flex items-center justify-center gap-2">
          {!isPpkUnitScoped && effectivePpkUnitFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setPpkUnitFilter('ALL')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold"
            >
              Tampilkan Semua Unit Kerja
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-semibold"
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  const isPaymentDoc =
    activeDocType === 'kwitansi' ||
    activeDocType === 'rincian-lumpsum' ||
    activeDocType === 'riil' ||
    activeDocType === 'nominatif' ||
    activeDocType === 'nominatif-kolektif';
  const isSpdDoc =
    activeDocType === 'lembar1' ||
    activeDocType === 'lembar2' ||
    activeDocType === 'surat-tugas';
  const isLaporanSelesai = isLaporanLengkap(spd);
  const isSpdApprovedByPpk = checkSpdApprovedByPpk(spd);

  const isUnverifiedPaymentBlocked =
    isPaymentDoc && (!isSpdApprovedByPpk || !isBendaharaApproved);
  const isOperatorBlocked =
    currentUser?.role === 'operator' && isSpdDoc && !isSpdApprovedByPpk;
  const isPegawaiBlocked =
    currentUser?.role === 'pegawai' &&
    (((isSpdDoc || activeDocType === 'laporan-foto') && !isSpdApprovedByPpk) ||
      (isPaymentDoc && !isBendaharaApproved));
  const isBendaharaBlocked =
    currentUser?.role === 'bendahara' &&
    isPaymentDoc &&
    (!isBendaharaApproved || !isLaporanSelesai);
  const isIncompleteLaporanBlocked =
    currentUser?.role !== 'admin' &&
    activeDocType === 'laporan-foto' &&
    !isLaporanSelesai;
  const isPrintBlocked =
    isUnverifiedPaymentBlocked ||
    isOperatorBlocked ||
    isPegawaiBlocked ||
    isBendaharaBlocked ||
    isIncompleteLaporanBlocked;

  const handlePrint = () => {
    if (isPrintBlocked) return;
    if (
      currentUser?.role === 'bendahara' &&
      isPaymentDoc &&
      isBendaharaApproved &&
      isLaporanSelesai
    ) {
      if (spd.status !== 'TERBAYAR') {
        onMarkAsPaid?.(spd.id);
      }
      setPrintNotice(
        `Dokumen pembayaran untuk SPD No. ${spd.nomorSpd} telah diproses cetak. Status SPD sekarang Telah Dibayar.`
      );
      setTimeout(() => setPrintNotice(''), 6000);
    }
    window.print();
  };

  const lamaHari = spd.lamaHari || 1;
  const totalBiaya = isSpdApprovedByPpk ? spd.keuangan?.totalBiaya || 0 : 0;
  const terbilangStr = isSpdApprovedByPpk
    ? spd.keuangan?.terbilang || terbilang(totalBiaya)
    : 'Belum Diverifikasi PPK';
  const spdSatker = spd.kodeSatker || '416610';
  const matchedUnitKerja =
    unitKerjaList.find(
      (u) => u.nama.trim().toLowerCase() === (spd.unitKerja || '').trim().toLowerCase()
    ) ||
    unitKerjaList.find((u) =>
      (spd.unitKerja || '').trim().toLowerCase().includes(u.nama.trim().toLowerCase())
    );
  const kodeUnitKerjaSt = matchedUnitKerja?.kode || 'Kk.28.02.01';
  const stDateParts = (spd.tanggalSpd || spd.tanggalBerangkat || '').split('-');
  const stTahun =
    stDateParts[0] && /^\d{4}$/.test(stDateParts[0])
      ? stDateParts[0]
      : String(new Date().getFullYear());
  const stBulan =
    stDateParts[1] && /^\d{1,2}$/.test(stDateParts[1])
      ? stDateParts[1].padStart(2, '0')
      : String(new Date().getMonth() + 1).padStart(2, '0');
  const nomorSuratTugasFormatted = spd.nomorSuratTugas || '${nomor_naskah}';
  const currentFiscalYear = new Date().getFullYear();
  const tahunAnggaranBerjalan = String(
    Math.max(currentFiscalYear, Number(stTahun) || currentFiscalYear)
  );
  const cleanNomorUndangan = (spd.nomorUndangan || '').trim();
  const cleanPerihalUndangan = (spd.perihalUndangan || '').trim().replace(/\.+$/, '');
  const hasUndanganDasar = Boolean(cleanNomorUndangan || cleanPerihalUndangan);
  const undanganDasarText = cleanNomorUndangan && cleanPerihalUndangan
    ? `Surat Undangan Nomor ${cleanNomorUndangan} perihal ${cleanPerihalUndangan}`
    : cleanNomorUndangan
    ? `Surat Undangan Nomor ${cleanNomorUndangan}`
    : cleanPerihalUndangan
    ? `Surat Undangan perihal ${cleanPerihalUndangan}`
    : '';

  const bendaharaSatker = resolveBendaharaBySatker(
    spdSatker,
    pejabatList,
    userList,
    spd.bendaharaNama,
    spd.bendaharaNip
  );

  const defaultUnitPejabat = findDefaultPejabatForSpd(spd);
  const activeLaporanPejabat =
    filteredLaporanPejabat.find((p) => p.id === selectedLaporanPejabatId) ||
    laporanSignatoryPool.find((p) => p.id === selectedLaporanPejabatId) ||
    defaultUnitPejabat || {
      id: spd.ppkId || 'ppk-fallback',
      nama: spd.namaPpk,
      nip: spd.nipPpk,
      jabatan: spd.jabatanPpk || 'PPK',
      displayJabatan: 'Pejabat Pembuat Komitmen',
      unitKerja: spd.unitKerja,
    };

  return (
    <div className="space-y-6">
      {/* Control Bar (Hidden on Print) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs no-print flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={onBack}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            title="Kembali"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Pratinjau & Cetak Dokumen Resmi
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
              <span>SPD: <strong className="font-mono text-slate-800">{spd.nomorSpd}</strong></span>
              <span>·</span>
              <span>Pelaksana: <strong className="text-slate-800">{spd.namaPegawai}</strong></span>
              <span>·</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                {PRINT_STATUS_LABELS[spd.status] || spd.status}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-semibold text-[11px] ${
                  isLaporanSelesai
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                Laporan: {isLaporanSelesai ? 'Selesai' : 'Belum Diisi'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          {/* Document Type Selector */}
          <select
            aria-label="Pilih Jenis Dokumen Cetak"
            value={activeDocType}
            onChange={(e) => setActiveDocType(e.target.value as PrintDocType)}
            className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-semibold text-slate-800 focus:ring-1 focus:ring-emerald-600 cursor-pointer"
          >
            <option value="lembar1">SPD Lembar 1 (Sesuai Lampiran)</option>
            <option value="lembar2">SPD Lembar 2 (Matriks Kolom I-VIII)</option>
            <option value="surat-tugas">Surat Tugas (ST) Kepala Kantor</option>
            {isBendaharaApproved && (
              <>
                <option value="kwitansi">Kuitansi / Pembayaran Lumpsum</option>
                <option value="rincian-lumpsum">Rincian Biaya Perjalanan Dinas (Lumpsum)</option>
                {hasDaftarRiil && (
                  <option value="riil">Daftar Pengeluaran Riil (PMK 119)</option>
                )}
                <option value="nominatif">Daftar Nominatif ASN (Landscape)</option>
                <option value="nominatif-kolektif">
                  Daftar Nominatif Kolektif per No. ST (Landscape)
                </option>
              </>
            )}
            {(currentUser?.role === 'admin' || isLaporanSelesai) && (
              <option value="laporan-foto">Laporan Hasil Dinas + Foto</option>
            )}
          </select>

          <button
            type="button"
            disabled={isPrintBlocked}
            onClick={handlePrint}
            className="flex items-center gap-1.5 bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-bold shadow-xs transition-colors shrink-0"
          >
            {isPrintBlocked ? <Lock className="w-4 h-4" /> : <Printer className="w-4 h-4" />}
            <span>
              {isPrintBlocked ? 'Cetak Terkunci' : 'Cetak Dokumen (Ctrl+P)'}
            </span>
          </button>
        </div>
      </div>

      {isUnverifiedPaymentBlocked && (
        <div className="no-print p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Rincian biaya dan dokumen pembayaran (Kwitansi, Rincian Biaya Lumpsum, Daftar Riil, Daftar Nominatif) belum tersedia karena SPD belum diverifikasi dan disetujui oleh Bendahara Satker (status saat ini: <strong>{PRINT_STATUS_LABELS[spd.status]}</strong>).
          </span>
        </div>
      )}

      {isOperatorBlocked && (
        <div className="no-print p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Pencetakan dokumen SPD untuk Operator Satker hanya aktif setelah SPD disetujui oleh PPK Satker (status saat ini: <strong>{PRINT_STATUS_LABELS[spd.status]}</strong>).
          </span>
        </div>
      )}

      {isPegawaiBlocked && (
        <div className="no-print p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            {isSpdDoc || activeDocType === 'laporan-foto'
              ? `Pencetakan dokumen SPD dan Laporan untuk Pegawai ASN hanya aktif setelah SPD disetujui oleh PPK Satker (status saat ini: ${PRINT_STATUS_LABELS[spd.status]}).`
              : `Pencetakan dokumen pembayaran untuk Pegawai ASN hanya aktif setelah SPD disetujui oleh Bendahara Satker (status saat ini: ${PRINT_STATUS_LABELS[spd.status]}).`}
          </span>
        </div>
      )}

      {isBendaharaBlocked && (
        <div className="no-print p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            {!isBendaharaApproved
              ? `Pencetakan dokumen pembayaran (${
                  activeDocType === 'kwitansi'
                    ? 'Kwitansi'
                    : activeDocType === 'rincian-lumpsum'
                    ? 'Rincian Biaya Lumpsum'
                    : activeDocType === 'riil'
                    ? 'Daftar Riil'
                    : activeDocType === 'nominatif-kolektif'
                    ? 'Daftar Nominatif Kolektif'
                    : 'Daftar Nominatif'
                }) terkunci. Bendahara Satker harus memverifikasi rincian biaya terlebih dahulu.`
              : `Pencetakan dokumen pembayaran (${
                  activeDocType === 'kwitansi'
                    ? 'Kwitansi'
                    : activeDocType === 'rincian-lumpsum'
                    ? 'Rincian Biaya Lumpsum'
                    : activeDocType === 'riil'
                    ? 'Daftar Riil'
                    : activeDocType === 'nominatif-kolektif'
                    ? 'Daftar Nominatif Kolektif'
                    : 'Daftar Nominatif'
                }) terkunci sampai Pegawai ASN / Operator Satker mengisi Laporan SPD hingga berstatus Selesai.`}
          </span>
        </div>
      )}

      {printNotice && (
        <div className="no-print p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{printNotice}</span>
        </div>
      )}

      {/* Select SPD Picker + Filter Unit Kerja PPK + Filter Pejabat Laporan (Hidden on Print) */}
      <div className="bento-card p-4 no-print space-y-3 text-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-600">Unit Kerja PPK:</span>
            {isPpkUnitScoped ? (
              <span
                className="bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-emerald-800"
                title="Data dokumen cetak difilter otomatis sesuai unit kerja PPK SPD yang dipilih"
              >
                {resolvedUserUnitKerja}
              </span>
            ) : (
              <select
                aria-label="Filter Unit Kerja PPK Cetak Dokumen"
                value={effectivePpkUnitFilter}
                onChange={(e) => setPpkUnitFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0d7a92] max-w-xs"
              >
                <option value="ALL">Semua Unit Kerja</option>
                {ppkUnitOptions.map((uk) => (
                  <option key={uk} value={uk}>
                    {uk}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="font-medium text-slate-600">Pilih Berkas Perjalanan Dinas:</span>
            <select
              aria-label="Pilih Berkas Perjalanan Dinas"
              value={currentSpdId}
              onChange={(e) => setCurrentSpdId(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
            >
              {filteredPrintSpdList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nomorSpd} - {s.namaPegawai} ({s.keKabKota})
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeDocType === 'laporan-foto' && (
          <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-700">
              <UserCheck className="w-4 h-4 text-[#006837] shrink-0" />
              <div>
                <span className="font-semibold text-slate-900">
                  Pejabat Penandatangan Laporan (Unit: {spd.unitKerja})
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Otomatis menyesuaikan pejabat unit kerja pelaksana SPD, atau pilih Kepala Kantor sebelum mencetak.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih Pejabat Penandatangan Laporan"
                value={activeLaporanPejabat.id}
                onChange={(e) => setSelectedLaporanPejabatId(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0d7a92] max-w-xs sm:max-w-md"
              >
                {filteredLaporanPejabat.length === 0 ? (
                  <option value={activeLaporanPejabat.id}>
                    {activeLaporanPejabat.nama} — {activeLaporanPejabat.displayJabatan}
                  </option>
                ) : (
                  filteredLaporanPejabat.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.nama} — {opt.displayJabatan} ({opt.unitKerja})
                    </option>
                  ))
                )}
              </select>

              {defaultUnitPejabat && (
                <button
                  type="button"
                  onClick={() => setSelectedLaporanPejabatId(defaultUnitPejabat.id)}
                  disabled={activeLaporanPejabat.id === defaultUnitPejabat.id}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeLaporanPejabat.id === defaultUnitPejabat.id
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer'
                  }`}
                  title={
                    activeLaporanPejabat.id === defaultUnitPejabat.id
                      ? 'Sudah sesuai pejabat utama unit kerja pelaksana SPD'
                      : 'Kembalikan ke pejabat utama unit kerja pelaksana SPD'
                  }
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Sesuaikan Unit</span>
                </button>
              )}
            </div>
          </div>
        )}
        {activeDocType === 'nominatif-kolektif' && (() => {
          const baseStNorm = normalizeText(spd.nomorSuratTugas);
          const sameStCandidates = scopedSpdList.filter(
            (s) =>
              !kolektifSpdIds.includes(s.id) &&
              baseStNorm &&
              baseStNorm !== '-' &&
              normalizeText(s.nomorSuratTugas) === baseStNorm
          );
          const otherCandidates = scopedSpdList.filter(
            (s) =>
              !kolektifSpdIds.includes(s.id) &&
              !(baseStNorm && baseStNorm !== '-' && normalizeText(s.nomorSuratTugas) === baseStNorm)
          );
          const dropdownCandidates = kolektifOnlySameSt
            ? sameStCandidates
            : [...sameStCandidates, ...otherCandidates];
          const selectedItems = kolektifSpdIds
            .map((id) => scopedSpdList.find((s) => s.id === id))
            .filter((s): s is PerjalananDinas => Boolean(s));
          const defaultTujuan = `${spd.maksudTujuan}${
            spd.keKabKota && !normalizeText(spd.maksudTujuan).includes(normalizeText(spd.keKabKota))
              ? ` ke ${spd.keKabKota}`
              : ''
          }`;

          return (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-700">
                  <Users className="w-4 h-4 text-[#006837] shrink-0" />
                  <div>
                    <span className="font-semibold text-slate-900">
                      Gabungkan Data SPD dalam 1 Daftar Nominatif (No. ST:{' '}
                      <span className="font-mono text-[#006837]">
                        {spd.nomorSuratTugas || '-'}
                      </span>
                      )
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      SPD dengan Nomor Surat Tugas yang sama otomatis dimuat. Anda dapat menambah atau menghapus data SPD sesuai kebutuhan cetak.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const matched =
                      baseStNorm && baseStNorm !== '-'
                        ? scopedSpdList
                            .filter((s) => normalizeText(s.nomorSuratTugas) === baseStNorm)
                            .map((s) => s.id)
                        : [spd.id];
                    setKolektifSpdIds([spd.id, ...matched.filter((id) => id !== spd.id)]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors whitespace-nowrap self-start lg:self-auto"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Muat Semua No. ST Sama</span>
                </button>
              </div>

              {/* Daftar SPD Terpilih */}
              <div className="flex flex-wrap gap-2">
                {selectedItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950"
                  >
                    <span className="font-bold text-[11px] text-emerald-800">{idx + 1}.</span>
                    <div className="leading-tight">
                      <span className="font-semibold">{item.namaPegawai}</span>
                      <span className="text-[11px] text-emerald-800 ml-1.5 font-mono">
                        ({item.nomorSpd})
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        ST: {item.nomorSuratTugas || '-'} &middot;{' '}
                        {formatRupiah(item.keuangan?.totalBiaya || 0)}
                      </span>
                    </div>
                    {selectedItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setKolektifSpdIds((prev) => prev.filter((id) => id !== item.id))
                        }
                        className="p-0.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Hapus SPD dari daftar"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Tambah Data SPD */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <select
                  aria-label="Pilih SPD untuk ditambahkan ke daftar nominatif"
                  value={kolektifAddCandidateId}
                  onChange={(e) => setKolektifAddCandidateId(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                >
                  <option value="">
                    {dropdownCandidates.length === 0
                      ? kolektifOnlySameSt
                        ? 'Semua SPD dengan No. ST yang sama sudah masuk (centang opsi semua SPD untuk pilih lainnya)'
                        : 'Semua SPD sudah masuk dalam daftar'
                      : '-- Pilih Data SPD untuk Ditambahkan --'}
                  </option>
                  {dropdownCandidates.map((c) => {
                    const isSameSt =
                      baseStNorm &&
                      baseStNorm !== '-' &&
                      normalizeText(c.nomorSuratTugas) === baseStNorm;
                    return (
                      <option key={c.id} value={c.id}>
                        {isSameSt ? '[ST Sama] ' : '[ST Lain] '}
                        {c.nomorSpd} — {c.namaPegawai} (ST: {c.nomorSuratTugas || '-'}) —{' '}
                        {formatRupiah(c.keuangan?.totalBiaya || 0)}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  disabled={!kolektifAddCandidateId}
                  onClick={() => {
                    if (!kolektifAddCandidateId) return;
                    setKolektifSpdIds((prev) =>
                      prev.includes(kolektifAddCandidateId)
                        ? prev
                        : [...prev, kolektifAddCandidateId]
                    );
                    setKolektifAddCandidateId('');
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah SPD</span>
                </button>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer whitespace-nowrap select-none">
                  <input
                    type="checkbox"
                    checked={!kolektifOnlySameSt}
                    onChange={(e) => {
                      setKolektifOnlySameSt(!e.target.checked);
                      setKolektifAddCandidateId('');
                    }}
                    className="rounded border-slate-300 text-[#006837] focus:ring-[#006837]"
                  />
                  <span>Tampilkan semua No. ST</span>
                </label>
              </div>

              {/* Pengaturan Judul & Kolom Tujuan */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Judul Daftar Nominatif:
                  </label>
                  <input
                    type="text"
                    value={kolektifJudulOverride}
                    onChange={(e) => setKolektifJudulOverride(e.target.value)}
                    placeholder="DAFTAR NOMINATIF PEJABAT YANG MELAKSANAKAN PERJALANAN DINAS"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Teks Kolom Tujuan (Gabungan):
                  </label>
                  <input
                    type="text"
                    value={kolektifTujuanOverride}
                    onChange={(e) => setKolektifTujuanOverride(e.target.value)}
                    placeholder={defaultTujuan}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0d7a92]"
                  />
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Printable Paper Container (A4 styling - Landscape 297mm when Nominatif) */}
      <div
        className={`bg-white mx-auto p-6 md:p-10 shadow-lg border border-slate-300 print-container font-dinas text-black transition-all ${
          activeDocType === 'nominatif' || activeDocType === 'nominatif-kolektif'
            ? 'max-w-[297mm] px-8 md:px-12'
            : 'max-w-[210mm]'
        }`}
      >
        {/* ======================================================== */}
        {/* DOKUMEN 1: SPD LEMBAR 1 (PERSIS GAMBAR LAMPIRAN USER) */}
        {/* ======================================================== */}
        {activeDocType === 'lembar1' && (
          <div>
            {/* Header / Identitas Atas */}
            <table className="w-full border-collapse mb-3 text-[10.5pt] leading-tight">
              <tbody>
                <tr>
                  <td className="w-[58%] align-top">
                    <strong>Kementerian Negara / Lembaga :</strong><br />
                    <span className="font-bold text-[11pt]">Kantor Kementerian Agama Kabupaten Lebak</span><br />
                    Jl. Siliwangi No. 2 Rangkasbitung
                  </td>
                  <td className="w-[42%] align-top font-mono text-[10pt]">
                    <div className="grid grid-cols-[80px_10px_1fr]">
                      <span>Lembar Ke</span><span>:</span><span>{spd.lembarKe || 'I'}</span>
                      <span>Kode No</span><span>:</span><span>&nbsp;</span>
                      <span>Nomor</span><span>:</span><span className="font-bold">{spd.nomorSpd}</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Judul Utama */}
            <div className="text-center font-bold text-[12pt] underline tracking-wide my-3">
              SURAT PERJALANAN DINAS (SPD)
            </div>

            {/* Tabel Utama Lembar 1: Baris 1 s.d. 10 */}
            <table className="w-full border-collapse border-[1.5px] border-black text-[10.5pt]">
              <tbody>
                {/* 1 */}
                <tr className="border-b border-black">
                  <td className="w-[4%] p-1.5 text-center align-top border-r border-black font-semibold">1</td>
                  <td className="w-[38%] p-1.5 align-top border-r border-black font-medium">
                    Pejabat Pembuat Komitmen
                  </td>
                  <td className="w-[58%] p-1.5 align-top font-medium">
                    <strong>{lembar1Ppk.nama}</strong>
                    {lembar1Ppk.nip && lembar1Ppk.nip !== '-' && (
                      <>
                        <br />
                        <span className="text-[9.5pt]">NIP. {lembar1Ppk.nip}</span>
                      </>
                    )}
                  </td>
                </tr>

                {/* 2 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">2</td>
                  <td className="p-1.5 align-top border-r border-black font-medium">
                    Nama/NIP Pegawai yang melaksanakan perjalanan dinas
                  </td>
                  <td className="p-1.5 align-top">
                    <strong>{spd.namaPegawai}</strong> / <span className="font-mono">{spd.nip}</span>
                  </td>
                </tr>

                {/* 3 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">3</td>
                  <td className="p-1.5 align-top border-r border-black font-medium leading-relaxed">
                    a. Pangkat dan Golongan<br />
                    b. Jabatan / Instansi<br />
                    c. Tingkat Biaya Perjalanan Dinas
                  </td>
                  <td className="p-1.5 align-top leading-relaxed">
                    a. {spd.pangkatGolongan}<br />
                    b. {spd.jabatan}<br />
                    c. {spd.tingkatBiaya}
                  </td>
                </tr>

                {/* 4 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">4</td>
                  <td className="p-1.5 align-top border-r border-black font-medium">
                    Maksud Perjalanan Dinas
                  </td>
                  <td className="p-1.5 align-top leading-normal">
                    {spd.maksudTujuan}
                  </td>
                </tr>

                {/* 5 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">5</td>
                  <td className="p-1.5 align-top border-r border-black font-medium">
                    Alat angkutan yang dipergunakan
                  </td>
                  <td className="p-1.5 align-top">
                    {spd.alatAngkutan || 'Angkutan Darat'}
                  </td>
                </tr>

                {/* 6 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">6</td>
                  <td className="p-1.5 align-top border-r border-black font-medium leading-relaxed">
                    a. Tempat berangkat<br />
                    b. Tempat tujuan
                  </td>
                  <td className="p-1.5 align-top leading-relaxed">
                    a. {spd.dariKabKota || 'Rangkasbitung'}<br />
                    b. {spd.keKabKota}
                  </td>
                </tr>

                {/* 7 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">7</td>
                  <td className="p-1.5 align-top border-r border-black font-medium leading-relaxed">
                    a. Lamanya Perjalanan Dinas<br />
                    b. Tanggal berangkat<br />
                    c. Tanggal harus kembali / <span className="line-through">tiba di tempat baru</span> *)
                  </td>
                  <td className="p-1.5 align-top leading-relaxed">
                    a. {spd.lamaHari} hari<br />
                    b. {formatTanggalIndo(spd.tanggalBerangkat)}<br />
                    c. {formatTanggalIndo(spd.tanggalKembali)}
                  </td>
                </tr>

                {/* 8: Pengikut */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">8</td>
                  <td className="p-0 align-top" colSpan={2}>
                    <table className="w-full table-fixed border-collapse text-[10pt]">
                      <colgroup>
                        <col style={{ width: '39.5833%' }} />
                        <col style={{ width: '27.4167%' }} />
                        <col style={{ width: '33%' }} />
                      </colgroup>
                      <thead>
                        <tr className="h-[8mm] border-b border-black">
                          <th className="p-1 border-r border-black text-left font-normal">
                            Pengikut : Nama
                          </th>
                          <th className="p-1 border-r border-black text-center font-normal">
                            Tanggal Lahir
                          </th>
                          <th className="p-1 text-center font-normal">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {spd.pengikut && spd.pengikut.length > 0 ? (
                          spd.pengikut.map((pg, i) => (
                            <tr
                              key={pg.id}
                              className={`${i === 0 ? 'h-[40mm]' : ''} border-b border-black last:border-b-0`}
                            >
                              <td className="p-1 border-r border-black align-top">
                                {i + 1}. {pg.nama}
                              </td>
                              <td className="p-1 border-r border-black text-center align-top">
                                {formatTanggalSlash(pg.tanggalLahir)}
                              </td>
                              <td className="p-1 text-center align-top">{pg.keterangan || '-'}</td>
                            </tr>
                          ))
                        ) : (
                          <tr className="h-[40mm]">
                            <td className="p-1 border-r border-black align-top">1. -</td>
                            <td className="p-1 border-r border-black text-center align-top">-</td>
                            <td className="p-1 text-center align-top">-</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </td>
                </tr>

                {/* 9 */}
                <tr className="border-b border-black">
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">9</td>
                  <td className="p-1.5 align-top border-r border-black font-medium leading-relaxed">
                    Pembebanan Anggaran<br />
                    a. Instansi<br />
                    b. Akun
                  </td>
                  <td className="p-1.5 align-top leading-relaxed">
                    <br />
                    a. {spd.instansiPembeban || 'Kementerian Agama Kab. Lebak'}<br />
                    b. {spd.kodeAkun || '524111'}
                    {(() => {
                      const pembebanan = spd.pembebananPerAkun || spd.keuangan?.pembebananPerAkun;
                      if (!pembebanan) return null;
                      const active = Object.entries(pembebanan).filter(([_, v]) => (v || 0) > 0);
                      if (active.length <= 1) return null;
                      return ` (${active.map(([acc, v]) => `${acc}: ${formatRupiah(v || 0)}`).join(', ')})`;
                    })()}
                  </td>
                </tr>

                {/* 10 */}
                <tr>
                  <td className="p-1.5 text-center align-top border-r border-black font-semibold">10</td>
                  <td className="p-1.5 align-top border-r border-black font-medium">
                    Keterangan lain-lain
                  </td>
                  <td className="p-1.5 align-top">
                    {spd.keteranganLain || '-'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Keterangan Coret */}
            <div className="text-[8.5pt] mt-1.5 italic">
              *) coret yang tidak perlu
            </div>

            {/* Blok Tanda Tangan PPK Kanan Bawah */}
            <div className="mt-4 flex justify-end text-[10.5pt]">
              <div className="w-[50%] text-left">
                <table className="w-full">
                  <tbody>
                    <tr>
                      <td className="w-32">Dikeluarkan di</td>
                      <td className="w-4">:</td>
                      <td>{spd.dariKabKota || 'Rangkasbitung'}</td>
                    </tr>
                    <tr>
                      <td>Tanggal</td>
                      <td>:</td>
                      <td>{formatTanggalIndo(spd.tanggalSpd)}</td>
                    </tr>
                  </tbody>
                </table>
                <div className="mt-4">
                  <strong>Pejabat Pembuat Komitmen</strong>
                  <div className="h-20" />
                  <strong><u>{lembar1Ppk.nama}</u></strong><br />
                  NIP : {lembar1Ppk.nip}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 2: SPD LEMBAR 2 (PERSIS GAMBAR LAMPIRAN USER) */}
        {/* ======================================================== */}
        {activeDocType === 'lembar2' && (
          <div>
            <div className="text-right text-[9pt] font-mono mb-2">
              Lampiran SPD No: {spd.nomorSpd}
            </div>

            <table className="w-full border-collapse border-[1.5px] border-black text-[10pt] leading-tight">
              <tbody>
                {/* Baris I */}
                <tr className="border-b border-black">
                  <td className="w-1/2 p-2 align-top border-r border-black h-36">
                    {/* Sisi kiri kosong sesuai template baku */}
                  </td>
                  <td className="w-1/2 p-2 align-top">
                    <table className="w-full text-[10pt]">
                      <tbody>
                        <tr>
                          <td className="w-36 align-top">I. Berangkat dari</td>
                          <td className="w-3">:</td>
                          <td className="font-semibold">{spd.dariKabKota || 'Rangkasbitung'}</td>
                        </tr>
                        <tr>
                          <td className="pl-4 text-[9pt] text-slate-700">(Tempat kedudukan)</td>
                          <td></td>
                          <td></td>
                        </tr>
                        <tr>
                          <td>Ke</td>
                          <td>:</td>
                          <td className="font-semibold">{spd.keKabKota}</td>
                        </tr>
                        <tr>
                          <td>Pada Tanggal</td>
                          <td>:</td>
                          <td>{formatTanggalIndo(spd.tanggalBerangkat)}</td>
                        </tr>
                      </tbody>
                    </table>
                    <div className="mt-2 text-left">
                      {(() => {
                        const lembar2Nama =
                          spd.penandatanganLembar2Nama || spd.kpaNama || spd.namaPpk;
                        const lembar2Nip =
                          spd.penandatanganLembar2Nip || spd.kpaNip || spd.nipPpk;
                        const lembar2Jabatan = spd.penandatanganLembar2Jabatan || '';
                        const isAnKepala =
                          spd.isAnKepalaKantor !== undefined
                            ? spd.isAnKepalaKantor
                            : Boolean(
                                lembar2Jabatan &&
                                  lembar2Jabatan !== 'KPA' &&
                                  lembar2Jabatan !== 'Kepala Kantor' &&
                                  lembar2Jabatan !== 'Kepala Kantor merangkap KPA'
                              );

                        return (
                          <>
                            {isAnKepala ? (
                              <>
                                <strong>An. Kepala Kantor</strong>
                                <br />
                                <strong>{lembar2Jabatan}</strong>
                              </>
                            ) : (
                              <strong>
                                {lembar2Jabatan === 'KPA' ? 'KPA / Kepala Kantor' : 'Kepala Kantor'}
                              </strong>
                            )}
                            <div className="h-14" />
                            <strong>
                              <u>{lembar2Nama}</u>
                            </strong>
                            <br />
                            NIP : {lembar2Nip}
                          </>
                        );
                      })()}
                    </div>
                  </td>
                </tr>

                {/* Baris II */}
                <tr className="border-b border-black">
                  <td className="p-2 align-top border-r border-black h-28">
                    II. Tiba di &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {spd.keKabKota}<br />
                    Pada Tanggal &nbsp;&nbsp;: {formatTanggalIndo(spd.tanggalBerangkat)}<br />
                    <div className="h-10" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                  <td className="p-2 align-top">
                    Berangkat dari : {spd.keKabKota}<br />
                    Ke &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {spd.dariKabKota || 'Rangkasbitung'}<br />
                    Pada Tanggal &nbsp;&nbsp;: {formatTanggalIndo(spd.tanggalKembali)}<br />
                    <div className="h-8" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                </tr>

                {/* Baris III */}
                <tr className="border-b border-black">
                  <td className="p-2 align-top border-r border-black h-28">
                    III. Tiba di &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <br />
                    Pada Tanggal &nbsp;&nbsp;: <br />
                    <div className="h-10" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                  <td className="p-2 align-top">
                    Berangkat dari : <br />
                    Ke &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <br />
                    Pada Tanggal &nbsp;&nbsp;: <br />
                    <div className="h-8" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                </tr>

                {/* Baris IV */}
                <tr className="border-b border-black">
                  <td className="p-2 align-top border-r border-black h-28">
                    IV. Tiba di &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <br />
                    Pada Tanggal &nbsp;&nbsp;: <br />
                    <div className="h-10" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                  <td className="p-2 align-top">
                    Berangkat dari : <br />
                    Ke &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <br />
                    Pada Tanggal &nbsp;&nbsp;: <br />
                    <div className="h-8" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                </tr>

                {/* Baris V */}
                <tr className="border-b border-black">
                  <td className="p-2 align-top border-r border-black h-28">
                    V. Tiba di &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <br />
                    Pada Tanggal &nbsp;&nbsp;: <br />
                    <div className="h-10" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                  <td className="p-2 align-top">
                    Berangkat dari : <br />
                    Ke &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <br />
                    Pada Tanggal &nbsp;&nbsp;: <br />
                    <div className="h-8" />
                    (&nbsp;..........................................................&nbsp;)<br />
                    NIP :
                  </td>
                </tr>

                {/* Baris VI (Tiba kembali di tempat kedudukan & Pernyataan Sah PPK) */}
                <tr className="border-b border-black">
                  <td className="p-2 align-top border-r border-black">
                    VI. Tiba di &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {spd.dariKabKota || 'Rangkasbitung'}<br />
                    (Tempat kedudukan)<br />
                    Pada Tanggal &nbsp;&nbsp;: {formatTanggalIndo(spd.tanggalKembali)}<br /><br />
                    <strong>Pejabat Pembuat Komitmen</strong>
                    <div className="h-16" />
                    <strong><u>{spd.namaPpk}</u></strong><br />
                    NIP : {spd.nipPpk}
                  </td>
                  <td className="p-2 align-top">
                    Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya.<br /><br />
                    <strong>Pejabat Pembuat Komitmen</strong>
                    <div className="h-16" />
                    <strong><u>{spd.namaPpk}</u></strong><br />
                    NIP : {spd.nipPpk}
                  </td>
                </tr>

                {/* Baris VII */}
                <tr className="border-b border-black">
                  <td colSpan={2} className="p-2 align-top">
                    VII. Catatan Lain-Lain : -
                  </td>
                </tr>

                {/* Baris VIII: PERHATIAN Pertanggungjawaban Keuangan Negara */}
                <tr>
                  <td colSpan={2} className="p-2.5 align-top text-[8.5pt] leading-normal bg-slate-50/50">
                    <strong>VIII. PERHATIAN :</strong><br />
                    PPK yang menerbitkan SPD, pegawai yang melakukan perjalanan dinas, para pejabat yang mengesahkan tanggal berangkat/tiba, serta bendahara pengeluaran bertanggung jawab berdasarkan peraturan-peraturan Keuangan Negara apabila negara menderita kerugian akibat kesalahan, kelalaian dan kealpaannya.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 3: SURAT TUGAS (ST) */}
        {/* ======================================================== */}
        {activeDocType === 'surat-tugas' && (
          <div>
            {/* Kop Resmi Kemenag Lebak */}
            <div className="border-b-4 border-double border-black pb-3 text-center">
              <div className="flex items-center justify-center gap-4">
                <img
                  src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                  alt="Logo Kemenag"
                  className="w-16 h-16 object-contain"
                />
                <div>
                  <h3 className="font-bold text-[13pt] tracking-wide">
                    KEMENTERIAN AGAMA REPUBLIK INDONESIA
                  </h3>
                  <h2 className="font-bold text-[14pt] tracking-wider">
                    KANTOR KEMENTERIAN AGAMA KABUPATEN LEBAK
                  </h2>
                  <p className="text-[9.5pt]">
                    Jl. Siliwangi No. 2 Rangkasbitung 42314 | Telp: (0252) 201319 | Email: sekjen_416610@kemenag.go.id
                  </p>
                </div>
              </div>
            </div>

            {/* Judul ST */}
            <div className="text-center my-6">
              <h4 className="font-bold text-[13pt] underline">SURAT TUGAS</h4>
              <p className="font-mono text-[10.5pt] whitespace-pre">
                Nomor: {nomorSuratTugasFormatted}
              </p>
            </div>

            <div className="text-[11pt] space-y-4 leading-relaxed">
              <table className="w-full">
                <tbody>
                  <tr>
                    <td className="w-28 align-top font-semibold">Menimbang</td>
                    <td className="w-4 align-top">:</td>
                    <td>
                      Bahwa dalam rangka kelancaran pelaksanaan tugas kedinasan dan pelayanan masyarakat pada Kantor Kementerian Agama Kabupaten Lebak, dipandang perlu menugaskan Pegawai Negeri Sipil yang namanya tercantum dalam Surat Tugas ini.
                    </td>
                  </tr>
                  <tr>
                    <td className="align-top font-semibold pt-2">Dasar</td>
                    <td className="align-top pt-2">:</td>
                    <td className="pt-2">
                      1. Peraturan Menteri Keuangan No. 119 Tahun 2023 tentang Perubahan atas PMK No. 113/PMK.05/2012 tentang Perjalanan Dinas Dalam Negeri;<br />
                      2. DIPA Kantor Kementerian Agama Kabupaten Lebak Tahun Anggaran {tahunAnggaranBerjalan}
                      {hasUndanganDasar ? ';' : '.'}
                      {hasUndanganDasar && (
                        <>
                          <br />
                          3. {undanganDasarText}.
                        </>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="text-center font-bold my-4">MEMBERI TUGAS:</div>

              <table className="w-full">
                <tbody>
                  <tr>
                    <td className="w-28 align-top font-semibold">Kepada</td>
                    <td className="w-4 align-top">:</td>
                    <td>
                      <table className="w-full border-collapse border border-black text-[9.5pt] leading-snug">
                        <thead>
                          <tr className="bg-slate-100 border-b border-black font-bold text-center">
                            <th className="p-1.5 border-r border-black w-8">No</th>
                            <th className="p-1.5 border-r border-black text-left">Nama Pegawai (NIP)</th>
                            <th className="p-1.5 border-r border-black text-left">Pangkat / Gol</th>
                            <th className="p-1.5 border-r border-black text-left">Jabatan</th>
                            <th className="p-1.5 text-left">Unit Kerja</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-black last:border-b-0">
                            <td className="p-1.5 border-r border-black text-center align-top">1</td>
                            <td className="p-1.5 border-r border-black align-top">
                              <strong>{spd.namaPegawai}</strong>{' '}
                              <span className="font-mono text-[9pt]">({spd.nip})</span>
                            </td>
                            <td className="p-1.5 border-r border-black align-top">
                              {spd.pangkatGolongan || '-'}
                            </td>
                            <td className="p-1.5 border-r border-black align-top">
                              {spd.jabatan || '-'}
                            </td>
                            <td className="p-1.5 align-top">{spd.unitKerja || '-'}</td>
                          </tr>
                          {spd.pengikut &&
                            spd.pengikut.map((p, idx) => (
                              <tr key={p.id} className="border-b border-black last:border-b-0">
                                <td className="p-1.5 border-r border-black text-center align-top">
                                  {idx + 2}
                                </td>
                                <td className="p-1.5 border-r border-black align-top">
                                  <strong>{p.nama}</strong>{' '}
                                  {p.nip ? (
                                    <span className="font-mono text-[9pt]">({p.nip})</span>
                                  ) : null}
                                </td>
                                <td className="p-1.5 border-r border-black align-top">
                                  {p.pangkatGolongan || '-'}
                                </td>
                                <td className="p-1.5 border-r border-black align-top">
                                  {p.keterangan || 'Pengikut'}
                                </td>
                                <td className="p-1.5 align-top">{spd.unitKerja || '-'}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td className="align-top font-semibold pt-3">Untuk</td>
                    <td className="align-top pt-3">:</td>
                    <td className="pt-3">
                      1. Melaksanakan tugas perjalanan dinas dalam rangka: <strong>{spd.maksudTujuan}</strong>.<br />
                      2. Tempat Tujuan: <strong>{spd.keKabKota}</strong>.<br />
                      3. Lamanya Penugasan: <strong>{spd.lamaHari} ({spd.lamaHari === 1 ? 'Satu' : 'Dua'}) Hari Kerja</strong>, tanggal {formatTanggalIndo(spd.tanggalBerangkat)} s.d. {formatTanggalIndo(spd.tanggalKembali)}.<br />
                      4. Melaporkan hasil pelaksanaan tugas kedinasan kepada Kepala Kantor setelah selesai melaksanakan perjalanan dinas.
                    </td>
                  </tr>
                </tbody>
              </table>

              <p className="pt-2">
                Demikian Surat Tugas ini dibuat untuk dilaksanakan dengan penuh rasa tanggung jawab.
              </p>

              {/* Ttd & Titi Mangsa Kepala Kantor (Format TTE Srikandi) */}
              <div className="flex justify-end pt-4">
                <div className="w-72 text-left leading-normal">
                  <div>Rangkasbitung, {'${tanggal_naskah}'}</div>
                  <div>Kepala,</div>
                  <div className="my-7 pl-8">{'${ttd_pengirim}'}</div>
                  <div>{'${nama_pengirim}'}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {isPaymentDoc && (!isSpdApprovedByPpk || !isBendaharaApproved) && (
          <div className="p-10 text-center space-y-2 text-slate-600">
            <Lock className="w-8 h-8 text-amber-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">
              Dokumen Biaya & Pembayaran Belum Tersedia
            </h3>
            <p className="text-xs max-w-md mx-auto">
              Rincian biaya perjalanan dinas dan dokumen pembayaran baru dapat diproses setelah PPK dan Bendahara Satker memverifikasi dan menyetujui SPD ini.
            </p>
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 4: KUITANSI PEMBAYARAN BIAYA HARIAN & TRANSPORT */}
        {/* ======================================================== */}
        {activeDocType === 'kwitansi' && isSpdApprovedByPpk && isBendaharaApproved && (
          <div>
            {(() => {
              const hasFollowers = Boolean(spd.pengikut && spd.pengikut.length > 0);
              const baseKwitansiNo = spd.keuangan?.nomorKwitansi || 'KW-028/SPD/2026';
              const tahunAnggaranStr =
                (spd.tanggalBerangkat || spd.tanggalSpd || '').slice(0, 4) || '2026';

              const defaultDaily = spd.keuangan?.uangHarianPerHari || 370000;
              const defaultTotalDaily = spd.keuangan?.totalUangHarian ?? defaultDaily * lamaHari;
              const defaultTransport = spd.keuangan?.biayaTransport ?? 150000;
              const defaultLodgingType = spd.keuangan?.jenisPenginapan || 'TIDAK_MENGINAP';
              const defaultLodging = spd.keuangan?.biayaPenginapan || 0;
              const defaultOther = spd.keuangan?.biayaLainLain || 0;
              const defaultTotal =
                defaultTotalDaily + defaultTransport + defaultLodging + defaultOther;

              const akunHarian =
                spd.akunUangHarian || spd.keuangan?.akunUangHarian || spd.kodeAkun || '524111';
              const akunTrans =
                spd.akunTransport || spd.keuangan?.akunTransport || spd.kodeAkun || '524111';
              const akunInap =
                spd.akunPenginapan || spd.keuangan?.akunPenginapan || spd.kodeAkun || '524111';

              const savedPersonil = spd.keuangan?.rincianPerPersonil;
              const kwitansiRecipients: RincianBiayaPersonil[] = hasFollowers
                ? savedPersonil && savedPersonil.length > 0
                  ? savedPersonil
                  : [
                      {
                        id: 'pelaksana',
                        peran: 'PELAKSANA',
                        nama: spd.namaPegawai,
                        nip: spd.nip,
                        pangkatGolongan: spd.pangkatGolongan,
                        jabatanAtauKeterangan: spd.jabatan,
                        uangHarianPerHari: defaultDaily,
                        lamaHari,
                        totalUangHarian: defaultTotalDaily,
                        biayaTransport: defaultTransport,
                        jenisPenginapan: defaultLodgingType,
                        biayaPenginapan: defaultLodging,
                        biayaLainLain: defaultOther,
                        totalBiaya: defaultTotal,
                        akunUangHarian: akunHarian,
                        akunTransport: akunTrans,
                        akunPenginapan: akunInap,
                      },
                      ...(spd.pengikut || []).map((pg) => ({
                        id: pg.id,
                        peran: 'PENGIKUT' as const,
                        nama: pg.nama,
                        nip: pg.nip,
                        pangkatGolongan: pg.pangkatGolongan,
                        jabatanAtauKeterangan: pg.keterangan || 'Pengikut SPD',
                        uangHarianPerHari: defaultDaily,
                        lamaHari,
                        totalUangHarian: defaultTotalDaily,
                        biayaTransport: defaultTransport,
                        jenisPenginapan: defaultLodgingType,
                        biayaPenginapan: defaultLodging,
                        biayaLainLain: 0,
                        totalBiaya: defaultTotalDaily + defaultTransport + defaultLodging,
                        akunUangHarian: akunHarian,
                        akunTransport: akunTrans,
                        akunPenginapan: akunInap,
                      })),
                    ]
                : [
                    {
                      id: 'pelaksana',
                      peran: 'PELAKSANA',
                      nama: spd.namaPegawai,
                      nip: spd.nip,
                      pangkatGolongan: spd.pangkatGolongan,
                      jabatanAtauKeterangan: spd.jabatan,
                      uangHarianPerHari: defaultDaily,
                      lamaHari,
                      totalUangHarian: defaultTotalDaily,
                      biayaTransport: defaultTransport,
                      jenisPenginapan: defaultLodgingType,
                      biayaPenginapan: defaultLodging,
                      biayaLainLain: defaultOther,
                      totalBiaya: totalBiaya || defaultTotal,
                      akunUangHarian: akunHarian,
                      akunTransport: akunTrans,
                      akunPenginapan: akunInap,
                    },
                  ];

              return (
                <>
                  {hasFollowers && (
                    <div className="no-print mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-2">
                      <div>
                        <strong>Mode Kuitansi Per Pelaksana SPD:</strong> SPD ini memiliki{' '}
                        <strong>{kwitansiRecipients.length} personil</strong> (1 Pelaksana Utama +{' '}
                        {spd.pengikut.length} Pengikut). Dokumen kuitansi / pembayaran lumpsum
                        dicetak terpisah untuk masing-masing pelaksana SPD di bawah ini.
                      </div>
                    </div>
                  )}

                  {kwitansiRecipients.map((person, idx) => {
                    const personTotal = Number(person.totalBiaya) || 0;
                    const personTerbilang = terbilang(personTotal);
                    const personAkunHarian = person.akunUangHarian || akunHarian;
                    const personAkunTrans = person.akunTransport || akunTrans;
                    const personAkunInap = person.akunPenginapan || akunInap;
                    const uniqueAkunCodes = Array.from(
                      new Set([
                        personAkunHarian,
                        personAkunTrans,
                        ...(person.jenisPenginapan !== 'TIDAK_MENGINAP' ? [personAkunInap] : []),
                      ])
                    );
                    const personNomorBukti =
                      kwitansiRecipients.length > 1
                        ? `${baseKwitansiNo}-${String(idx + 1).padStart(2, '0')}`
                        : baseKwitansiNo;
                    const isLast = idx === kwitansiRecipients.length - 1;

                    return (
                      <div
                        key={person.id}
                        className={
                          !isLast
                            ? 'break-after-page mb-12 pb-10 border-b-2 border-dashed border-slate-300 print:border-b-0 print:mb-0 print:pb-0'
                            : ''
                        }
                      >
                        {kwitansiRecipients.length > 1 && (
                          <div className="no-print mb-2 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded inline-block">
                            Lembar Kuitansi {idx + 1} dari {kwitansiRecipients.length} —{' '}
                            {person.peran === 'PELAKSANA' ? 'Pelaksana Utama' : 'Pengikut SPD'}:{' '}
                            {person.nama}
                          </div>
                        )}

                        {/* Kop Resmi Kemenag Lebak */}
                        <div className="border-b-2 border-black pb-2 text-center mb-4">
                          <div className="flex items-center justify-center gap-3">
                            <img
                              src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                              alt="Logo Kemenag"
                              className="w-14 h-14 object-contain"
                            />
                            <div>
                              <h4 className="font-bold text-[12pt]">
                                KEMENTERIAN AGAMA REPUBLIK INDONESIA
                              </h4>
                              <h3 className="font-bold text-[13pt]">
                                KANTOR KEMENTERIAN AGAMA KABUPATEN LEBAK
                              </h3>
                              <p className="text-[9pt]">
                                Jl. Siliwangi No. 2 Rangkasbitung 42314 | Telp: (0252) 201319 | Email: sekjen_416610@kemenag.go.id
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-between items-start text-[10pt] mb-3">
                          <div>
                            <strong>Tahun Anggaran :</strong> {tahunAnggaranStr}
                            <br />
                            <strong>Kode Satker &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</strong> {spdSatker} — Kemenag Kab. Lebak
                            {spd.namaKegiatan && (
                              <>
                                <br />
                                <strong>Kegiatan &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</strong>{' '}
                                {spd.namaKegiatan}
                              </>
                            )}
                          </div>
                          <div className="text-right font-mono">
                            No. Bukti : {personNomorBukti}
                            <br />
                            Mata Anggaran Akun : {uniqueAkunCodes.join(', ')}
                          </div>
                        </div>

                        <h3 className="text-center font-bold text-[13pt] underline my-3">
                          KUITANSI / BUKTI PEMBAYARAN
                        </h3>

                        <table className="w-full text-[10.5pt] border-collapse my-3">
                          <tbody>
                            <tr>
                              <td className="w-40 align-top py-1">Sudah Terima Dari</td>
                              <td className="w-3 align-top py-1">:</td>
                              <td className="py-1">
                                Kuasa Pengguna Anggaran / Pejabat Pembuat Komitmen Kantor Kementerian Agama Kabupaten Lebak
                              </td>
                            </tr>
                            <tr>
                              <td className="align-top py-2">Jumlah Uang</td>
                              <td className="align-top py-2">:</td>
                              <td className="py-2">
                                <div className="inline-block border-2 border-black px-4 py-1.5 font-bold font-mono text-[13pt] bg-slate-50">
                                  {formatRupiah(personTotal)},-
                                </div>
                              </td>
                            </tr>
                            <tr>
                              <td className="align-top py-1">Terbilang</td>
                              <td className="align-top py-1">:</td>
                              <td className="py-1 italic font-bold bg-slate-100 p-2 border border-slate-300">
                                "{personTerbilang}"
                              </td>
                            </tr>
                            <tr>
                              <td className="align-top py-2">Untuk Pembayaran</td>
                              <td className="align-top py-2">:</td>
                              <td className="py-2 leading-relaxed">
                                Biaya perjalanan dinas a.n. <strong>{person.nama}</strong>
                                {person.nip ? ` (NIP. ${person.nip})` : ''} dalam rangka:{' '}
                                <strong>{spd.maksudTujuan}</strong> dari {spd.dariKabKota} ke{' '}
                                {spd.keKabKota} selama {lamaHari} hari kerja.
                                <br />
                                Berdasarkan Surat Perjalanan Dinas (SPD) Nomor:{' '}
                                <strong>{spd.nomorSpd}</strong> tanggal{' '}
                                {formatTanggalIndo(spd.tanggalSpd)}.
                              </td>
                            </tr>
                            <tr>
                              <td className="align-top py-1">Rincian Pembayaran</td>
                              <td className="align-top py-1">:</td>
                              <td className="py-1">
                                <table className="w-full border-collapse border border-black text-[10pt] mt-1">
                                  <tbody>
                                    <tr className="border-b border-black">
                                      <td className="p-1 border-r border-black w-2/3">
                                        1. Uang Harian Lumpsum ({lamaHari} hari ×{' '}
                                        {formatRupiah(person.uangHarianPerHari)}) —{' '}
                                        <span className="font-mono text-[9pt]">
                                          Akun {personAkunHarian}
                                        </span>
                                      </td>
                                      <td className="p-1 text-right font-mono font-semibold">
                                        {formatRupiah(person.totalUangHarian)}
                                      </td>
                                    </tr>
                                    <tr className="border-b border-black">
                                      <td className="p-1 border-r border-black">
                                        2. Biaya Transportasi Darat PP —{' '}
                                        <span className="font-mono text-[9pt]">
                                          Akun {personAkunTrans}
                                        </span>
                                      </td>
                                      <td className="p-1 text-right font-mono font-semibold">
                                        {formatRupiah(person.biayaTransport)}
                                      </td>
                                    </tr>
                                    <tr className="border-b border-black">
                                      <td className="p-1 border-r border-black">
                                        3. Biaya Penginapan (
                                        {person.jenisPenginapan === 'LUMPSUM_30_PERSEN'
                                          ? '30% Lumpsum PMK 119'
                                          : person.jenisPenginapan === 'RIIL_HOTEL'
                                          ? 'Riil Hotel'
                                          : 'Tidak Menginap'}
                                        )
                                        {person.jenisPenginapan !== 'TIDAK_MENGINAP' && (
                                          <>
                                            {' '}
                                            —{' '}
                                            <span className="font-mono text-[9pt]">
                                              Akun {personAkunInap}
                                            </span>
                                          </>
                                        )}
                                      </td>
                                      <td className="p-1 text-right font-mono font-semibold">
                                        {formatRupiah(person.biayaPenginapan)}
                                      </td>
                                    </tr>
                                    {person.biayaLainLain > 0 && (
                                      <tr className="border-b border-black">
                                        <td className="p-1 border-r border-black">
                                          4. Biaya Lain-Lain Disetujui
                                        </td>
                                        <td className="p-1 text-right font-mono font-semibold">
                                          {formatRupiah(person.biayaLainLain)}
                                        </td>
                                      </tr>
                                    )}
                                    <tr className="font-bold bg-slate-50">
                                      <td className="p-1 border-r border-black text-right">
                                        Jumlah Total:
                                      </td>
                                      <td className="p-1 text-right font-mono">
                                        {formatRupiah(personTotal)}
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        {/* 3 Tanda Tangan Resmi Keuangan Negara */}
                        <div className="grid grid-cols-3 gap-2 text-center text-[10pt] mt-8 pt-4">
                          <div>
                            Setuju Dibayar:
                            <br />
                            <strong>Pejabat Pembuat Komitmen</strong>
                            <div className="h-20" />
                            <strong>
                              <u>{spd.namaPpk}</u>
                            </strong>
                            <br />
                            NIP. {spd.nipPpk}
                          </div>
                          <div>
                            Lunas Dibayar Tanggal{' '}
                            {formatTanggalIndo(spd.keuangan?.tanggalKwitansi || spd.tanggalKembali)}
                            <br />
                            <strong>Bendahara Pengeluaran (Satker {spdSatker})</strong>
                            <div className="h-20" />
                            <strong>
                              <u>{bendaharaSatker.nama}</u>
                            </strong>
                            <br />
                            NIP. {bendaharaSatker.nip}
                          </div>
                          <div>
                            Rangkasbitung,{' '}
                            {formatTanggalIndo(spd.keuangan?.tanggalKwitansi || spd.tanggalKembali)}
                            <br />
                            Yang Menerima /{' '}
                            {person.peran === 'PELAKSANA' ? 'Pelaksana SPD' : 'Pengikut SPD'}
                            <div className="h-20" />
                            <strong>
                              <u>{person.nama}</u>
                            </strong>
                            <br />
                            {person.nip
                              ? `NIP. ${person.nip}`
                              : person.jabatanAtauKeterangan || 'Pengikut SPD'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 4B: RINCIAN BIAYA PERJALANAN DINAS (LUMPSUM) */}
        {/* ======================================================== */}
        {activeDocType === 'rincian-lumpsum' && isSpdApprovedByPpk && isBendaharaApproved && (
          <div className="font-sans text-black">
            {(() => {
              const hasFollowers = Boolean(spd.pengikut && spd.pengikut.length > 0);
              const defaultDaily = spd.keuangan?.uangHarianPerHari || 370000;
              const defaultTotalDaily = spd.keuangan?.totalUangHarian ?? defaultDaily * lamaHari;
              const defaultTransport = spd.keuangan?.biayaTransport ?? 150000;
              const defaultLodgingType = spd.keuangan?.jenisPenginapan || 'TIDAK_MENGINAP';
              const defaultLodging = spd.keuangan?.biayaPenginapan || 0;
              const defaultOther =
                spd.keuangan?.biayaLainLain || spd.keuangan?.totalRiil || 0;
              const defaultTotal =
                defaultTotalDaily + defaultTransport + defaultLodging + defaultOther;

              const savedPersonil = spd.keuangan?.rincianPerPersonil;
              const recipients: RincianBiayaPersonil[] = hasFollowers
                ? savedPersonil && savedPersonil.length > 0
                  ? savedPersonil
                  : [
                      {
                        id: 'pelaksana',
                        peran: 'PELAKSANA',
                        nama: spd.namaPegawai,
                        nip: spd.nip,
                        pangkatGolongan: spd.pangkatGolongan,
                        jabatanAtauKeterangan: spd.jabatan,
                        uangHarianPerHari: defaultDaily,
                        lamaHari,
                        totalUangHarian: defaultTotalDaily,
                        biayaTransport: defaultTransport,
                        jenisPenginapan: defaultLodgingType,
                        biayaPenginapan: defaultLodging,
                        biayaLainLain: defaultOther,
                        totalBiaya: defaultTotal,
                      },
                      ...(spd.pengikut || []).map((pg) => ({
                        id: pg.id,
                        peran: 'PENGIKUT' as const,
                        nama: pg.nama,
                        nip: pg.nip,
                        pangkatGolongan: pg.pangkatGolongan,
                        jabatanAtauKeterangan: pg.keterangan || 'Pengikut SPD',
                        uangHarianPerHari: defaultDaily,
                        lamaHari,
                        totalUangHarian: defaultTotalDaily,
                        biayaTransport: defaultTransport,
                        jenisPenginapan: defaultLodgingType,
                        biayaPenginapan: defaultLodging,
                        biayaLainLain: 0,
                        totalBiaya: defaultTotalDaily + defaultTransport + defaultLodging,
                      })),
                    ]
                : [
                    {
                      id: 'pelaksana',
                      peran: 'PELAKSANA',
                      nama: spd.namaPegawai,
                      nip: spd.nip,
                      pangkatGolongan: spd.pangkatGolongan,
                      jabatanAtauKeterangan: spd.jabatan,
                      uangHarianPerHari: defaultDaily,
                      lamaHari,
                      totalUangHarian: defaultTotalDaily,
                      biayaTransport: defaultTransport,
                      jenisPenginapan: defaultLodgingType,
                      biayaPenginapan: defaultLodging,
                      biayaLainLain: defaultOther,
                      totalBiaya: totalBiaya || defaultTotal,
                    },
                  ];

              const tanggalPembayaranSlash = formatTanggalSlash(
                spd.keuangan?.tanggalKwitansi || spd.tanggalKembali || spd.tanggalSpd
              );
              const tanggalLampiranIndo = formatTanggalIndo(
                spd.tanggalSpd || spd.keuangan?.tanggalKwitansi || ''
              );

              return (
                <>
                  {hasFollowers && (
                    <div className="no-print mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                      <strong>Mode Rincian Biaya Per Pelaksana SPD:</strong> SPD ini memiliki{' '}
                      <strong>{recipients.length} personil</strong> (1 Pelaksana Utama +{' '}
                      {spd.pengikut.length} Pengikut). Dokumen Rincian Biaya Perjalanan Dinas
                      dicetak terpisah untuk masing-masing personil di bawah ini.
                    </div>
                  )}

                  {recipients.map((person, idx) => {
                    const personDays = person.lamaHari || lamaHari;
                    const personTotalUangHarian = Number(person.totalUangHarian) || 0;
                    const personUangHarianPerHari =
                      Number(person.uangHarianPerHari) ||
                      (personDays > 0 ? Math.round(personTotalUangHarian / personDays) : 0);
                    const personTransport = Number(person.biayaTransport) || 0;
                    const personPenginapan = Number(person.biayaPenginapan) || 0;
                    const personLain =
                      Number(person.biayaLainLain) ||
                      (person.peran === 'PELAKSANA'
                        ? Number(spd.keuangan?.totalRiil) || 0
                        : 0);

                    const rincianRows: Array<{ uraian: string; jumlah: number }> = [];
                    if (personTransport > 0) {
                      rincianRows.push({
                        uraian: `Transport ${spd.dariKabKota || 'Rangkasbitung'} - ${spd.keKabKota} PP${
                          spd.alatAngkutan ? ` (${spd.alatAngkutan})` : ''
                        }`,
                        jumlah: personTransport,
                      });
                    }
                    if (personTotalUangHarian > 0) {
                      rincianRows.push({
                        uraian: `Uang Harian ${personDays} hr @${formatNominalAngka(
                          personUangHarianPerHari
                        )}`,
                        jumlah: personTotalUangHarian,
                      });
                    }
                    if (personPenginapan > 0) {
                      rincianRows.push({
                        uraian: `Biaya Penginapan ${
                          person.jenisPenginapan === 'LUMPSUM_30_PERSEN'
                            ? '(30% Lumpsum PMK 119)'
                            : '(Riil Hotel)'
                        }`,
                        jumlah: personPenginapan,
                      });
                    }
                    if (personLain > 0) {
                      rincianRows.push({
                        uraian: 'Pengeluaran Riil / Biaya Lain-Lain',
                        jumlah: personLain,
                      });
                    }
                    if (rincianRows.length === 0) {
                      rincianRows.push({
                        uraian: `Biaya Perjalanan Dinas (${spd.dariKabKota} - ${spd.keKabKota})`,
                        jumlah: Number(person.totalBiaya) || 0,
                      });
                    }

                    const personSum = rincianRows.reduce((acc, item) => acc + item.jumlah, 0);
                    const isLast = idx === recipients.length - 1;

                    return (
                      <div
                        key={person.id}
                        className={
                          !isLast
                            ? 'break-after-page mb-12 pb-10 border-b-2 border-dashed border-slate-300 print:border-b-0 print:mb-0 print:pb-0'
                            : ''
                        }
                      >
                        {recipients.length > 1 && (
                          <div className="no-print mb-3 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded inline-block">
                            Lembar Rincian Biaya {idx + 1} dari {recipients.length} —{' '}
                            {person.peran === 'PELAKSANA' ? 'Pelaksana Utama' : 'Pengikut SPD'}:{' '}
                            {person.nama}
                          </div>
                        )}

                        {/* Judul Utama */}
                        <h3 className="text-center font-bold text-[13.5pt] tracking-wide mb-5">
                          RINCIAN BIAYA PERJALANAN DINAS
                        </h3>

                        {/* Metadata Lampiran SPD */}
                        <div className="grid grid-cols-[150px_10px_1fr] gap-y-0.5 text-[10pt] mb-4 leading-snug">
                          <span>Lampiran SPD No</span>
                          <span>:</span>
                          <span>{spd.nomorSpd}</span>
                          <span>Tanggal</span>
                          <span>:</span>
                          <span>{tanggalLampiranIndo}</span>
                        </div>

                        {/* Tabel Rincian Biaya */}
                        <table className="w-full border-collapse text-[10pt] leading-snug">
                          <thead>
                            <tr className="border-t-[1.5px] border-b-[1.5px] border-black font-bold text-center">
                              <th className="w-[7%] py-1 px-1.5 border-r border-black">No.</th>
                              <th className="w-[48%] py-1 px-2 border-r border-black">
                                PERINCIAN BIAYA
                              </th>
                              <th className="w-[22%] py-1 px-2 border-r border-black">JUMLAH</th>
                              <th className="w-[23%] py-1 px-2">KETERANGAN</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rincianRows.map((item, rowIdx) => {
                              const isFirstRow = rowIdx === 0;
                              const isLastItemRow = rowIdx === rincianRows.length - 1;
                              return (
                                <tr key={rowIdx}>
                                  <td
                                    className={`text-center align-top border-r border-black px-1.5 ${
                                      isFirstRow ? 'pt-1.5' : 'pt-4'
                                    } ${isLastItemRow ? 'pb-5' : 'pb-1'}`}
                                  >
                                    {rowIdx + 1}
                                  </td>
                                  <td
                                    className={`align-top border-r border-black px-2 ${
                                      isFirstRow ? 'pt-1.5' : 'pt-4'
                                    } ${isLastItemRow ? 'pb-5' : 'pb-1'}`}
                                  >
                                    {item.uraian}
                                  </td>
                                  <td
                                    className={`align-top border-r border-black px-2 ${
                                      isFirstRow ? 'pt-1.5' : 'pt-4'
                                    } ${isLastItemRow ? 'pb-5' : 'pb-1'}`}
                                  >
                                    <div className="flex justify-between items-baseline">
                                      <span>Rp</span>
                                      <span className="tabular-nums text-right">
                                        {formatNominalAngka(item.jumlah)}
                                      </span>
                                    </div>
                                  </td>
                                  {isFirstRow && (
                                    <td
                                      rowSpan={rincianRows.length + 1}
                                      className="align-top px-2 pt-1.5 pb-1"
                                    />
                                  )}
                                </tr>
                              );
                            })}

                            {/* Baris JUMLAH dengan garis ganda di atas kolom No, Perincian, Jumlah */}
                            <tr className="font-bold">
                              <td className="border-r border-r-black [border-right-style:solid] border-t-[3px] border-t-black [border-top-style:double] py-1 px-1.5" />
                              <td className="border-r border-r-black [border-right-style:solid] border-t-[3px] border-t-black [border-top-style:double] py-1 px-2">
                                J U M L A H :
                              </td>
                              <td className="border-r border-r-black [border-right-style:solid] border-t-[3px] border-t-black [border-top-style:double] py-1 px-2">
                                <div className="flex justify-between items-baseline">
                                  <span>Rp</span>
                                  <span className="tabular-nums text-right">
                                    {formatNominalAngka(personSum)}
                                  </span>
                                </div>
                              </td>
                            </tr>

                            {/* Baris Terbilang Berarsir Abu-Abu */}
                            <tr className="border-t border-b-[1.5px] border-black bg-[#cccccc] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                              <td className="py-1" />
                              <td colSpan={3} className="py-1 px-2">
                                Terbilang : {formatTerbilangKalimat(personSum)}
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        {/* Blok Penerimaan & Pembayaran Bendahara + Penerima */}
                        <div className="pl-[7%] grid grid-cols-[52%_48%] mt-4 text-[10pt] leading-snug">
                          <div>
                            <div className="invisible select-none" aria-hidden="true">
                              Tanggal
                            </div>
                            <div>Telah dibayar sejumlah</div>
                            <div className="flex justify-between w-36 mt-0.5">
                              <span>Rp</span>
                              <span className="tabular-nums">
                                {formatNominalAngka(personSum)}
                              </span>
                            </div>
                            <div className="mt-5">Bendahara Pengeluaran</div>
                            <div className="h-16" />
                            <div className="font-bold">{bendaharaSatker.nama}</div>
                            <div className="font-bold">NIP : {bendaharaSatker.nip}</div>
                          </div>
                          <div>
                            <div className="flex justify-between w-52">
                              <span>Rangkasbitung,</span>
                              <span>{tanggalPembayaranSlash}</span>
                            </div>
                            <div>Telah menerima jumlah uang sebesar</div>
                            <div className="flex justify-between w-36 mt-0.5">
                              <span>Rp</span>
                              <span className="tabular-nums">
                                {formatNominalAngka(personSum)}
                              </span>
                            </div>
                            <div className="mt-5">Yang Menerima</div>
                            <div className="h-16" />
                            <div className="font-bold">{person.nama}</div>
                            <div className="font-bold">
                              {person.nip
                                ? `NIP : ${person.nip}`
                                : person.jabatanAtauKeterangan || 'Pengikut SPD'}
                            </div>
                          </div>
                        </div>

                        {/* Garis Pembatas Horizontal */}
                        <div className="border-t-[1.5px] border-black mt-3 mb-3" />

                        {/* Bagian PERHITUNGAN SPD RAMPUNG */}
                        <div className="text-center text-[10pt] tracking-wide mb-4">
                          PERHITUNGAN SPD RAMPUNG
                        </div>

                        <div className="pl-[7%] grid grid-cols-[52%_48%] text-[10pt] leading-snug">
                          <div className="space-y-0.5">
                            <div>Ditetapkan sejumlah</div>
                            <div>Yang telah dibayar semula</div>
                            <div>Sisa kurang / lebih</div>
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex justify-between w-36">
                              <span>Rp</span>
                              <span className="tabular-nums">
                                {formatNominalAngka(personSum)}
                              </span>
                            </div>
                            <div className="flex justify-between w-36">
                              <span>Rp</span>
                              <span className="tabular-nums">
                                {formatNominalAngka(personSum)}
                              </span>
                            </div>
                            <div className="flex justify-between w-36">
                              <span>Rp</span>
                              <span className="tabular-nums pr-1">-</span>
                            </div>
                          </div>
                        </div>

                        <div className="pl-[7%] grid grid-cols-[52%_48%] text-[10pt] leading-snug mt-4">
                          <div />
                          <div>
                            <div className="font-bold">Pejabat Pembuat Komitmen</div>
                            <div className="h-16" />
                            <div className="font-bold">{lembar1Ppk.nama}</div>
                            <div className="font-bold">NIP : {lembar1Ppk.nip}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 5: DAFTAR PENGELUARAN RIIL (PMK 119/2023) */}
        {/* ======================================================== */}
        {activeDocType === 'riil' && isSpdApprovedByPpk && isBendaharaApproved && (
          <div>
            <div className="text-right text-[9pt] font-mono mb-2">
              Lampiran PMK No. 119 Tahun 2023
            </div>

            <h3 className="text-center font-bold text-[12pt] underline my-3">
              DAFTAR PENGELUARAN RIIL
            </h3>

            <p className="text-[10.5pt] leading-relaxed mb-3">
              Yang bertanda tangan di bawah ini:<br />
              Nama &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <strong>{spd.namaPegawai}</strong><br />
              NIP &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <span className="font-mono">{spd.nip}</span><br />
              Jabatan &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {spd.jabatan}<br />
              Unit Kerja &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {spd.unitKerja}
            </p>

            <p className="text-[10pt] leading-normal mb-3">
              Berdasarkan Surat Perjalanan Dinas (SPD) Nomor: <strong>{spd.nomorSpd}</strong> tanggal {formatTanggalIndo(spd.tanggalSpd)}, dengan ini menyatakan dengan sesungguhnya bahwa:
            </p>

            <ol className="list-decimal pl-6 text-[10pt] space-y-1 mb-4">
              <li>Biaya transpor pegawai dan/atau biaya penginapan di bawah ini yang tidak dapat diperoleh bukti-bukti pengeluarannya, meliputi:</li>
            </ol>

            <table className="w-full border-collapse border border-black text-[10pt] mb-3">
              <thead>
                <tr className="bg-slate-50 border-b border-black">
                  <th className="p-1.5 border-r border-black w-12 text-center">No</th>
                  <th className="p-1.5 border-r border-black">Uraian Pengeluaran</th>
                  <th className="p-1.5 border-r border-black w-40 text-center">Jumlah (Rp)</th>
                  <th className="p-1.5">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {spd.keuangan?.daftarRiil && spd.keuangan.daftarRiil.length > 0 ? (
                  spd.keuangan.daftarRiil.map((r) => (
                    <tr key={r.id} className="border-b border-black last:border-b-0">
                      <td className="p-1.5 text-center border-r border-black font-mono">{r.no}</td>
                      <td className="p-1.5 border-r border-black">{r.uraian}</td>
                      <td className="p-1.5 text-right font-mono border-r border-black">{formatRupiah(r.jumlah)}</td>
                      <td className="p-1.5">{r.keterangan}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="p-1.5 text-center border-r border-black">1</td>
                    <td className="p-1.5 border-r border-black">Biaya Transportasi Lokal Angkutan / Ojek Terminal PP</td>
                    <td className="p-1.5 text-right font-mono border-r border-black">Rp 50.000</td>
                    <td className="p-1.5">Tidak diperoleh kuitansi resmi</td>
                  </tr>
                )}
                <tr className="font-bold border-t border-black bg-slate-50">
                  <td colSpan={2} className="p-1.5 text-right border-r border-black">Total Jumlah Riil :</td>
                  <td className="p-1.5 text-right font-mono border-r border-black">
                    {formatRupiah(spd.keuangan?.totalRiil || 50000)}
                  </td>
                  <td className="p-1.5"></td>
                </tr>
              </tbody>
            </table>

            <ol start={2} className="list-decimal pl-6 text-[10pt] space-y-1 mb-6">
              <li>Jumlah uang tersebut pada angka 1 di atas benar-benar dikeluarkan untuk pelaksanaan perjalanan dinas dimaksud dan apabila di kemudian hari terdapat kelebihan atas pembayaran, kami bersedia untuk menyetorkan kelebihan tersebut ke Kas Negara.</li>
            </ol>

            <p className="text-[10pt] mb-4">
              Demikian pernyataan ini kami buat dengan sebenarnya, untuk dipergunakan sebagaimana mestinya.
            </p>

            <div className="grid grid-cols-2 gap-4 text-[10pt] mt-8">
              <div>
                Mengetahui / Menyetujui:<br />
                <strong>Pejabat Pembuat Komitmen</strong>
                <div className="h-20" />
                <strong><u>{spd.namaPpk}</u></strong><br />
                NIP. {spd.nipPpk}
              </div>
              <div className="text-right">
                Rangkasbitung, {formatTanggalIndo(spd.tanggalKembali)}<br />
                Pegawai yang melakukan perjalanan dinas
                <div className="h-20" />
                <strong><u>{spd.namaPegawai}</u></strong><br />
                NIP. {spd.nip}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 6: DAFTAR NOMINATIF PEGAWAI */}
        {/* ======================================================== */}
        {/* ======================================================== */}
        {/* DOKUMEN 6: DAFTAR NOMINATIF PEGAWAI (LANDSCAPE PMK 119) */}
        {/* ======================================================== */}
        {activeDocType === 'nominatif' && isSpdApprovedByPpk && isBendaharaApproved && (
          <div>
            <style
              dangerouslySetInnerHTML={{
                __html: `
              @media print {
                @page {
                  size: A4 landscape !important;
                  margin: 8mm 12mm 10mm 12mm !important;
                  @bottom-right {
                    content: "Halaman " counter(page) " dari " counter(pages);
                    font-family: 'Times New Roman', Times, serif;
                    font-size: 8pt;
                    color: #444;
                  }
                  @bottom-left {
                    content: "Daftar Nominatif SPD: ${spd.nomorSpd}";
                    font-family: 'Times New Roman', Times, serif;
                    font-size: 8pt;
                    color: #666;
                  }
                }
                table {
                  page-break-inside: auto !important;
                }
                thead {
                  display: table-header-group !important;
                }
                tfoot {
                  display: table-row-group !important;
                }
                tr {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                td, th {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                .nominatif-sign-block {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
              }
            `,
              }}
            />

            {/* Kop Resmi Kemenag Lebak dengan Logo Kemenag */}
            <div className="border-b-2 border-black pb-3 text-center mb-4">
              <div className="flex items-center justify-center gap-4">
                <img
                  src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                  alt="Logo Kemenag"
                  className="w-16 h-16 object-contain shrink-0"
                />
                <div>
                  <h4 className="font-bold text-[12pt] tracking-wide">
                    KEMENTERIAN AGAMA REPUBLIK INDONESIA
                  </h4>
                  <h3 className="font-bold text-[13.5pt] tracking-wide">
                    KANTOR KEMENTERIAN AGAMA KABUPATEN LEBAK
                  </h3>
                  <p className="text-[9pt]">
                    Jl. Siliwangi No. 2 Rangkasbitung 42314 | Telp: (0252) 201319 | Email: sekjen_416610@kemenag.go.id
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center my-2.5">
              <h3 className="font-bold text-[11pt] underline uppercase tracking-normal">
                DAFTAR NOMINATIF PEGAWAI PELAKSANA PERJALANAN DINAS
              </h3>
            </div>

            <div className="flex justify-between items-start text-[10pt] mb-2.5 leading-snug">
              <div>
                <strong>Kegiatan &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</strong> {spd.namaKegiatan || spd.maksudTujuan}
                <br />
                <strong>Maksud / Tujuan :</strong> {spd.maksudTujuan} ({spd.keKabKota})
                <br />
                <strong>Nomor SPD &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</strong> {spd.nomorSpd}
              </div>
              <div className="text-right font-mono text-[9.5pt]">
                <strong>Tahun Anggaran :</strong> {(spd.tanggalBerangkat || spd.tanggalSpd || '').slice(0, 4) || '2026'}
                <br />
                <strong>Kode Satker &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</strong> {spdSatker} — Kemenag Kab. Lebak
                <br />
                <strong>Mata Anggaran &nbsp;&nbsp;:</strong> {spd.akunUangHarian || spd.keuangan?.akunUangHarian || spd.kodeAkun || '524111'}
              </div>
            </div>

            {(() => {
              const personilList = spd.keuangan?.rincianPerPersonil;
              const pelaksanaCost = personilList?.find(
                (r) => r.peran === 'PELAKSANA' || r.id === 'pelaksana'
              );
              const hasPerPersonil = Boolean(personilList && personilList.length > 0);
              const pelaksanaHarian =
                pelaksanaCost?.totalUangHarian ?? (spd.keuangan?.totalUangHarian || 370000);
              const pelaksanaTransport =
                (pelaksanaCost?.biayaTransport ?? (spd.keuangan?.biayaTransport || 150000)) +
                (pelaksanaCost?.biayaLainLain ?? (spd.keuangan?.biayaLainLain || 0));
              const pelaksanaPenginapan =
                pelaksanaCost?.biayaPenginapan ?? (spd.keuangan?.biayaPenginapan || 0);
              const pelaksanaTotal = pelaksanaCost?.totalBiaya ?? totalBiaya;
              const grandTotalNominatif = hasPerPersonil
                ? totalBiaya
                : totalBiaya * (1 + (spd.pengikut?.length || 0));

              return (
                <>
                  <table className="w-full border-collapse border border-black text-[9.5pt] my-2.5">
                    <thead>
                      <tr className="bg-slate-100 border-b border-black text-center font-bold">
                        <th className="p-1.5 border-r border-black w-8">No</th>
                        <th className="p-1.5 border-r border-black w-72 text-left">Nama Pegawai / NIP</th>
                        <th className="p-1.5 border-r border-black w-32">Pangkat (Gol) / Jabatan</th>
                        <th className="p-1.5 border-r border-black w-36">Tujuan / Tanggal</th>
                        <th className="p-1.5 border-r border-black w-12">Lama</th>
                        <th className="p-1.5 border-r border-black w-24">Uang Harian</th>
                        <th className="p-1.5 border-r border-black w-24">Transport PP</th>
                        <th className="p-1.5 border-r border-black w-24">Penginapan</th>
                        <th className="p-1.5 border-r border-black w-28">Jumlah Diterima</th>
                        <th className="p-1.5 border-black w-20 text-center">Tanda Tangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* ASN Utama */}
                      <tr className="border-b border-black">
                        <td className="p-1.5 text-center border-r border-black font-semibold">1</td>
                        <td className="p-1.5 border-r border-black">
                          <strong className="text-[10pt] text-slate-950 block">{spd.namaPegawai}</strong>
                          <span className="font-mono text-[8.5pt] text-slate-700">NIP. {spd.nip}</span>
                        </td>
                        <td className="p-1.5 border-r border-black text-center">
                          <div className="font-medium text-[9pt]">{spd.pangkatGolongan.split(',')[1] || spd.pangkatGolongan}</div>
                          <span className="text-[8pt] text-slate-600 leading-tight block">{spd.jabatan}</span>
                        </td>
                        <td className="p-1.5 border-r border-black text-center">
                          <div className="font-medium text-[9pt]">{spd.keKabKota}</div>
                          <span className="text-[8pt] text-slate-600 leading-tight block">
                            {formatTanggalIndo(spd.tanggalBerangkat)}
                            {spd.tanggalKembali !== spd.tanggalBerangkat
                              ? ` s.d. ${formatTanggalIndo(spd.tanggalKembali)}`
                              : ''}
                          </span>
                        </td>
                        <td className="p-1.5 border-r border-black text-center font-mono font-medium">
                          {spd.lamaHari} hr
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono">
                          {formatRupiah(pelaksanaHarian)}
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono">
                          {formatRupiah(pelaksanaTransport)}
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono">
                          {formatRupiah(pelaksanaPenginapan)}
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono font-bold text-[10pt]">
                          {formatRupiah(pelaksanaTotal)}
                        </td>
                        <td className="p-1 border-black text-left font-mono text-[8.5pt] align-bottom pb-1.5 h-10 w-20">
                          1. ..........
                        </td>
                      </tr>

                      {/* Pengikut jika ada */}
                      {spd.pengikut &&
                        spd.pengikut.map((pg, idx) => {
                          const pgCost = personilList?.find((r) => r.id === pg.id);
                          const pgHarian =
                            pgCost?.totalUangHarian ?? (spd.keuangan?.totalUangHarian || 370000);
                          const pgTransport =
                            (pgCost?.biayaTransport ?? (spd.keuangan?.biayaTransport || 150000)) +
                            (pgCost?.biayaLainLain ?? (spd.keuangan?.biayaLainLain || 0));
                          const pgPenginapan =
                            pgCost?.biayaPenginapan ?? (spd.keuangan?.biayaPenginapan || 0);
                          const pgTotal = pgCost?.totalBiaya ?? totalBiaya;
                          return (
                            <tr key={pg.id} className="border-b border-black">
                              <td className="p-1.5 text-center border-r border-black font-semibold">
                                {idx + 2}
                              </td>
                              <td className="p-1.5 border-r border-black">
                                <strong className="text-[10pt] text-slate-950 block">{pg.nama}</strong>
                                <span className="font-mono text-[8.5pt] text-slate-700">
                                  NIP. {pg.nip || '-'}
                                </span>
                              </td>
                              <td className="p-1.5 border-r border-black text-center">
                                <div className="font-medium text-[9pt]">{pg.pangkatGolongan || '-'}</div>
                                <span className="text-[8pt] text-slate-600 leading-tight block">
                                  {pg.keterangan || 'Pengikut SPD'}
                                </span>
                              </td>
                              <td className="p-1.5 border-r border-black text-center">
                                <div className="font-medium text-[9pt]">{spd.keKabKota}</div>
                                <span className="text-[8pt] text-slate-600 leading-tight block">
                                  {formatTanggalIndo(spd.tanggalBerangkat)}
                                  {spd.tanggalKembali !== spd.tanggalBerangkat
                                    ? ` s.d. ${formatTanggalIndo(spd.tanggalKembali)}`
                                    : ''}
                                </span>
                              </td>
                              <td className="p-1.5 border-r border-black text-center font-mono font-medium">
                                {spd.lamaHari} hr
                              </td>
                              <td className="p-1.5 border-r border-black text-right font-mono">
                                {formatRupiah(pgHarian)}
                              </td>
                              <td className="p-1.5 border-r border-black text-right font-mono">
                                {formatRupiah(pgTransport)}
                              </td>
                              <td className="p-1.5 border-r border-black text-right font-mono">
                                {formatRupiah(pgPenginapan)}
                              </td>
                              <td className="p-1.5 border-r border-black text-right font-mono font-bold text-[10pt]">
                                {formatRupiah(pgTotal)}
                              </td>
                              <td className="p-1 border-black text-left font-mono text-[8.5pt] align-bottom pb-1.5 h-10 w-20">
                                {idx + 2}. ..........
                              </td>
                            </tr>
                          );
                        })}

                      {/* Baris Total (Ukuran huruf diperkecil sesuai permintaan) */}
                      <tr className="font-bold bg-slate-50 border-t-2 border-black">
                        <td colSpan={8} className="p-1.5 text-right border-r border-black uppercase text-[8pt] text-slate-800">
                          Jumlah Total Pembayaran :
                        </td>
                        <td className="p-1.5 text-right font-mono text-emerald-950 border-r border-black text-[8.5pt] font-bold">
                          {formatRupiah(grandTotalNominatif)}
                        </td>
                        <td className="p-1.5 border-black"></td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Blok Penandatangan (dilindungi agar tidak terpotong halaman, pindah ke lembar berikutnya jika tidak cukup) */}
                  <div className="nominatif-sign-block mt-4 pt-1">
                    <div className="text-[9pt] italic my-1.5">
                      Terbilang: <strong>"{terbilang(grandTotalNominatif)}"</strong>
                    </div>

                    <div className="grid grid-cols-2 gap-8 text-[9.5pt] mt-6 pt-2">
                      <div className="text-center">
                        Setuju Dibayar:<br />
                        <strong>Pejabat Pembuat Komitmen</strong>
                        <div className="h-20" />
                        <strong>
                          <u>{spd.namaPpk}</u>
                        </strong>
                        <br />
                        NIP. {spd.nipPpk}
                      </div>
                      <div className="text-center">
                        Rangkasbitung, {formatTanggalIndo(spd.keuangan?.tanggalKwitansi || spd.tanggalKembali)}
                        <br />
                        <strong>Bendahara Pengeluaran (Satker {spdSatker})</strong>
                        <div className="h-20" />
                        <strong>
                          <u>{bendaharaSatker.nama}</u>
                        </strong>
                        <br />
                        NIP. {bendaharaSatker.nip}
                      </div>
                    </div>

                    {/* Running footer resmi */}
                    <div className="hidden print:flex justify-between items-center text-[7.5pt] text-slate-600 font-mono pt-3 mt-4 border-t border-slate-300">
                      <span>Lampiran Daftar Nominatif &bull; SPD No. {spd.nomorSpd}</span>
                      <span>Kantor Kemenag Kab. Lebak &bull; My SPD</span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 6B: DAFTAR NOMINATIF KOLEKTIF PER NO. SURAT TUGAS */}
        {/* ======================================================== */}
        {activeDocType === 'nominatif-kolektif' && isSpdApprovedByPpk && isBendaharaApproved && (
          <div className="font-sans text-black">
            <style
              dangerouslySetInnerHTML={{
                __html: `
              @media print {
                @page {
                  size: A4 landscape !important;
                  margin: 10mm 12mm !important;
                }
                table {
                  page-break-inside: auto !important;
                }
                thead {
                  display: table-header-group !important;
                }
                tr {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                .nominatif-sign-block {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
              }
            `,
              }}
            />

            {(() => {
              const selectedSpds = (
                kolektifSpdIds
                  .map((id) => scopedSpdList.find((s) => s.id === id))
                  .filter((s): s is PerjalananDinas => Boolean(s))
              );
              const effectiveSpds = selectedSpds.length > 0 ? selectedSpds : [spd];

              interface KolektifRow {
                key: string;
                nama: string;
                nip: string;
                jabatan: string;
                pangkatGolongan: string;
                tanggalBerangkat: string;
                lamaHari: number;
                biayaTransport: number;
                uangHarian: number;
                penginapan: number;
                jumlah: number;
              }

              const kolektifRows: KolektifRow[] = [];
              effectiveSpds.forEach((itemSpd) => {
                const savedPersonil = itemSpd.keuangan?.rincianPerPersonil;
                if (savedPersonil && savedPersonil.length > 0) {
                  savedPersonil.forEach((p, pIdx) => {
                    const isPelaksana = p.peran === 'PELAKSANA' || p.id === 'pelaksana';
                    const lain =
                      Number(p.biayaLainLain) ||
                      (isPelaksana ? Number(itemSpd.keuangan?.totalRiil) || 0 : 0);
                    const tr = (Number(p.biayaTransport) || 0) + lain;
                    const uh = Number(p.totalUangHarian) || 0;
                    const inap = Number(p.biayaPenginapan) || 0;
                    kolektifRows.push({
                      key: `${itemSpd.id}-${p.id || pIdx}`,
                      nama: p.nama || itemSpd.namaPegawai,
                      nip: p.nip || (isPelaksana ? itemSpd.nip : ''),
                      jabatan:
                        p.jabatanAtauKeterangan ||
                        (isPelaksana ? itemSpd.jabatan : 'Pengikut SPD'),
                      pangkatGolongan:
                        p.pangkatGolongan ||
                        (isPelaksana ? itemSpd.pangkatGolongan : ''),
                      tanggalBerangkat: itemSpd.tanggalBerangkat,
                      lamaHari: p.lamaHari || itemSpd.lamaHari || 1,
                      biayaTransport: tr,
                      uangHarian: uh,
                      penginapan: inap,
                      jumlah: tr + uh + inap,
                    });
                  });
                } else {
                  const lain =
                    Number(itemSpd.keuangan?.biayaLainLain) ||
                    Number(itemSpd.keuangan?.totalRiil) ||
                    0;
                  const tr = (Number(itemSpd.keuangan?.biayaTransport) || 0) + lain;
                  const uh = Number(itemSpd.keuangan?.totalUangHarian) || 0;
                  const inap = Number(itemSpd.keuangan?.biayaPenginapan) || 0;
                  kolektifRows.push({
                    key: itemSpd.id,
                    nama: itemSpd.namaPegawai,
                    nip: itemSpd.nip,
                    jabatan: itemSpd.jabatan,
                    pangkatGolongan: itemSpd.pangkatGolongan,
                    tanggalBerangkat: itemSpd.tanggalBerangkat,
                    lamaHari: itemSpd.lamaHari || 1,
                    biayaTransport: tr,
                    uangHarian: uh,
                    penginapan: inap,
                    jumlah: tr + uh + inap,
                  });

                  if (itemSpd.pengikut && itemSpd.pengikut.length > 0) {
                    itemSpd.pengikut.forEach((pg) => {
                      const pgTr = Number(itemSpd.keuangan?.biayaTransport) || 0;
                      const pgUh = Number(itemSpd.keuangan?.totalUangHarian) || 0;
                      const pgInap = Number(itemSpd.keuangan?.biayaPenginapan) || 0;
                      kolektifRows.push({
                        key: `${itemSpd.id}-${pg.id}`,
                        nama: pg.nama,
                        nip: pg.nip || '',
                        jabatan: pg.keterangan || 'Pengikut SPD',
                        pangkatGolongan: pg.pangkatGolongan || '',
                        tanggalBerangkat: itemSpd.tanggalBerangkat,
                        lamaHari: itemSpd.lamaHari || 1,
                        biayaTransport: pgTr,
                        uangHarian: pgUh,
                        penginapan: pgInap,
                        jumlah: pgTr + pgUh + pgInap,
                      });
                    });
                  }
                }
              });

              const totalTransportAll = kolektifRows.reduce((a, r) => a + r.biayaTransport, 0);
              const totalUangHarianAll = kolektifRows.reduce((a, r) => a + r.uangHarian, 0);
              const totalPenginapanAll = kolektifRows.reduce((a, r) => a + r.penginapan, 0);
              const grandTotalAll = kolektifRows.reduce((a, r) => a + r.jumlah, 0);

              const defaultTujuanText = `${spd.maksudTujuan}${
                spd.keKabKota &&
                !normalizeText(spd.maksudTujuan).includes(normalizeText(spd.keKabKota))
                  ? ` ke ${spd.keKabKota}`
                  : ''
              }`;
              const tujuanText = kolektifTujuanOverride.trim() || defaultTujuanText;
              const judulDokumen =
                kolektifJudulOverride.trim() ||
                'DAFTAR NOMINATIF PEJABAT YANG MELAKSANAKAN PERJALANAN DINAS';
              const tanggalTtd = formatTanggalIndo(
                spd.keuangan?.tanggalKwitansi || spd.tanggalSpd || spd.tanggalKembali || ''
              );

              return (
                <>
                  <h3 className="text-center font-bold text-[12pt] uppercase tracking-wide mb-4">
                    {judulDokumen}
                  </h3>

                  <table className="w-full border-collapse border border-black text-[8.5pt] leading-snug">
                    <thead>
                      <tr className="border-b border-black font-bold text-center">
                        <th rowSpan={2} className="border border-black px-1.5 py-1.5 w-[3.5%]">
                          NO.
                        </th>
                        <th rowSpan={2} className="border border-black px-2 py-1.5 w-[18%]">
                          NAMA / NIP
                        </th>
                        <th rowSpan={2} className="border border-black px-2 py-1.5 w-[14%]">
                          JABATAN / PANGKAT / GOL. RUANG
                        </th>
                        <th rowSpan={2} className="border border-black px-2 py-1.5 w-[16%]">
                          TUJUAN
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1.5 w-[8.5%]">
                          TANGGAL BERANGKAT
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1.5 w-[8%]">
                          LAMANYA PERJALANAN
                        </th>
                        <th colSpan={3} className="border border-black px-2 py-1">
                          RINCIAN PERJALANAN
                        </th>
                        <th rowSpan={2} className="border border-black px-2 py-1.5 w-[8.5%]">
                          JUMLAH
                        </th>
                        <th rowSpan={2} className="border border-black px-2 py-1.5 w-[9%]">
                          TANDA TANGAN
                        </th>
                      </tr>
                      <tr className="border-b border-black font-bold text-center">
                        <th className="border border-black px-1.5 py-1 w-[8.5%]">
                          Biaya Transport
                        </th>
                        <th className="border border-black px-1.5 py-1 w-[8.5%]">
                          Uang Harian
                        </th>
                        <th className="border border-black px-1.5 py-1 w-[8%]">Penginapan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kolektifRows.map((row, idx) => {
                        const { pangkat, golongan } = splitPangkatGolongan(row.pangkatGolongan);
                        return (
                          <tr key={row.key} className="border-b border-black">
                            <td className="border border-black px-1.5 py-1.5 text-center align-top">
                              {idx + 1}
                            </td>
                            <td className="border border-black px-2 py-1.5 align-top font-bold">
                              <div>{row.nama}</div>
                              <div className="mt-0.5 tabular-nums">{row.nip || '-'}</div>
                            </td>
                            <td className="border border-black px-1.5 py-1.5 text-center align-top leading-snug">
                              <div>{row.jabatan || '-'}</div>
                              {golongan && <div>{golongan}</div>}
                              {pangkat && <div>{pangkat}</div>}
                            </td>
                            {idx === 0 && (
                              <td
                                rowSpan={kolektifRows.length}
                                className="border border-black px-2 py-2 text-center align-top leading-snug"
                              >
                                {tujuanText}
                              </td>
                            )}
                            <td className="border border-black px-1.5 py-1.5 text-center align-top tabular-nums">
                              {formatTanggalSlash(row.tanggalBerangkat)}
                            </td>
                            <td className="border border-black px-1.5 py-1.5 text-center align-top">
                              {row.lamaHari} hari
                            </td>
                            <td className="border border-black px-1.5 py-1.5 align-top">
                              <div className="flex justify-between items-baseline">
                                <span>Rp</span>
                                <span className="tabular-nums">
                                  {row.biayaTransport > 0
                                    ? formatNominalAngka(row.biayaTransport)
                                    : '-'}
                                </span>
                              </div>
                            </td>
                            <td className="border border-black px-1.5 py-1.5 align-top">
                              <div className="flex justify-between items-baseline">
                                <span>Rp</span>
                                <span className="tabular-nums">
                                  {row.uangHarian > 0 ? formatNominalAngka(row.uangHarian) : '-'}
                                </span>
                              </div>
                            </td>
                            <td className="border border-black px-1.5 py-1.5 align-top">
                              <div className="flex justify-between items-baseline">
                                <span>Rp</span>
                                <span className="tabular-nums">
                                  {row.penginapan > 0 ? formatNominalAngka(row.penginapan) : '-'}
                                </span>
                              </div>
                            </td>
                            <td className="border border-black px-1.5 py-1.5 align-top">
                              <div className="flex justify-between items-baseline">
                                <span>Rp</span>
                                <span className="tabular-nums">
                                  {row.jumlah > 0 ? formatNominalAngka(row.jumlah) : '-'}
                                </span>
                              </div>
                            </td>
                            <td className="border border-black px-2 pb-1.5 pt-6 align-bottom text-left whitespace-nowrap">
                              {idx + 1} ......................
                            </td>
                          </tr>
                        );
                      })}

                      {/* Baris Jumlah Total */}
                      <tr className="font-bold">
                        <td
                          colSpan={6}
                          className="border border-black py-1.5 px-2 text-center tracking-wide"
                        >
                          JUMLAH
                        </td>
                        <td className="border border-black py-1.5 px-1.5">
                          <div className="flex justify-between items-baseline">
                            <span>Rp</span>
                            <span className="tabular-nums">
                              {totalTransportAll > 0 ? formatNominalAngka(totalTransportAll) : '-'}
                            </span>
                          </div>
                        </td>
                        <td className="border border-black py-1.5 px-1.5">
                          <div className="flex justify-between items-baseline">
                            <span>Rp</span>
                            <span className="tabular-nums">
                              {totalUangHarianAll > 0
                                ? formatNominalAngka(totalUangHarianAll)
                                : '-'}
                            </span>
                          </div>
                        </td>
                        <td className="border border-black py-1.5 px-1.5">
                          <div className="flex justify-between items-baseline">
                            <span>Rp</span>
                            <span className="tabular-nums">
                              {totalPenginapanAll > 0
                                ? formatNominalAngka(totalPenginapanAll)
                                : '-'}
                            </span>
                          </div>
                        </td>
                        <td className="border border-black py-1.5 px-1.5">
                          <div className="flex justify-between items-baseline">
                            <span>Rp</span>
                            <span className="tabular-nums">
                              {grandTotalAll > 0 ? formatNominalAngka(grandTotalAll) : '-'}
                            </span>
                          </div>
                        </td>
                        <td className="border border-black py-1.5 px-2" />
                      </tr>
                    </tbody>
                  </table>

                  {/* Blok Penandatangan PPK & Bendahara */}
                  <div className="nominatif-sign-block flex justify-between items-start text-[8.5pt] font-bold leading-snug mt-6 px-[4%]">
                    <div>
                      <div>Mengetahui</div>
                      <div>Pejabat Pembuat Komitmen,</div>
                      <div className="h-16" />
                      <div>{lembar1Ppk.nama}</div>
                      <div>NIP : {lembar1Ppk.nip}</div>
                    </div>
                    <div className="w-[28%]">
                      <div>Rangkasbitung, {tanggalTtd}</div>
                      <div>Bendahara Pengeluaran,</div>
                      <div className="h-16" />
                      <div>{bendaharaSatker.nama}</div>
                      <div>NIP : {bendaharaSatker.nip}</div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ======================================================== */}
        {/* DOKUMEN 7: LAPORAN HASIL PERJALANAN DINAS + FOTO */}
        {/* ======================================================== */}
        {activeDocType === 'laporan-foto' && (
          <div>
            {/* Kop Resmi Kemenag Lebak */}
            <div className="border-b-4 border-double border-black pb-3 text-center mb-4">
              <div className="flex items-center justify-center gap-4">
                <img
                  src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                  alt="Logo Kemenag"
                  className="w-16 h-16 object-contain"
                />
                <div>
                  <h3 className="font-bold text-[12pt]">KEMENTERIAN AGAMA REPUBLIK INDONESIA</h3>
                  <h2 className="font-bold text-[14pt]">KANTOR KEMENTERIAN AGAMA KABUPATEN LEBAK</h2>
                  <p className="text-[9.5pt]">Jl. Siliwangi No. 2 Rangkasbitung 42314 | Telp: (0252) 201319 | Email: sekjen_416610@kemenag.go.id</p>
                </div>
              </div>
            </div>

            <h3 className="text-center font-bold text-[12pt] underline uppercase mb-4">
              LAPORAN PELAKSANAAN PERJALANAN DINAS
            </h3>

            <div className="text-[10.5pt] space-y-3 leading-relaxed">
              <table className="w-full border-collapse">
                <tbody>
                  <tr>
                    <td className="w-44 font-semibold align-top py-1">1. Dasar Pelaksanaan</td>
                    <td className="w-4 align-top py-1">:</td>
                    <td className="py-1 whitespace-pre-line">{spd.laporan?.dasarHukum || buildDefaultDasarHukum(spd)}</td>
                  </tr>
                  <tr>
                    <td className="font-semibold align-top py-1">2. Maksud & Tujuan</td>
                    <td className="align-top py-1">:</td>
                    <td className="py-1">{spd.laporan?.maksudTujuan || spd.maksudTujuan}</td>
                  </tr>
                  <tr>
                    <td className="font-semibold align-top py-1">3. Pelaksana Tugas</td>
                    <td className="align-top py-1">:</td>
                    <td className="py-1">
                      <strong>{spd.namaPegawai}</strong> (NIP. {spd.nip}) - {spd.jabatan}
                      {spd.pengikut && spd.pengikut.length > 0 && (
                        <span> bersama {spd.pengikut.map((p) => p.nama).join(', ')}</span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold align-top py-1">4. Waktu & Tempat</td>
                    <td className="align-top py-1">:</td>
                    <td className="py-1">
                      {spd.laporan?.waktuPelaksanaan || `${formatTanggalIndo(spd.tanggalBerangkat)} (${spd.lamaHari} Hari Kerja)`} di {spd.laporan?.tempatKegiatan || spd.keKabKota}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold align-top py-1">5. Pejabat Ditemui</td>
                    <td className="align-top py-1">:</td>
                    <td className="py-1">{spd.laporan?.pejabatDitemui || 'Pihak Berwenang di Lokasi'}</td>
                  </tr>
                </tbody>
              </table>

              <div className="pt-2">
                <strong className="block font-semibold mb-1">6. Hasil Pelaksanaan Tugas :</strong>
                <div className="p-3 bg-slate-50 border border-slate-300 rounded whitespace-pre-line text-[10pt] leading-normal">
                  {spd.laporan?.hasilPelaksanaan || 'Telah dilaksanakan koordinasi dan konsultasi kedinasan sesuai penugasan dengan hasil memuaskan dan administrasi lengkap.'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <strong className="block font-semibold mb-1">7. Permasalahan / Hambatan :</strong>
                  <div className="p-2.5 bg-slate-50 border border-slate-300 rounded text-[9.5pt]">
                    {spd.laporan?.hambatanPermasalahan || 'Tidak ada hambatan yang berarti.'}
                  </div>
                </div>
                <div>
                  <strong className="block font-semibold mb-1">8. Tindak Lanjut / Saran :</strong>
                  <div className="p-2.5 bg-slate-50 border border-slate-300 rounded text-[9.5pt]">
                    {spd.laporan?.tindakLanjutSaran || 'Menyampaikan laporan kepada Kepala Kantor dan PPK.'}
                  </div>
                </div>
              </div>

              {/* LAMPIRAN FOTO DOKUMENTASI KEGIATAN */}
              <div className="pt-4 border-t border-black print-page-break">
                <div className="text-center font-bold underline mb-3 text-[11pt]">
                  LAMPIRAN FOTO DOKUMENTASI KEGIATAN PERJALANAN DINAS
                </div>

                {spd.laporan?.fotoDokumentasi && spd.laporan.fotoDokumentasi.length > 0 ? (
                  <div className="grid grid-cols-2 gap-4">
                    {spd.laporan.fotoDokumentasi.map((foto, index) => (
                      <div key={foto.id} className="border border-black p-2 rounded text-center">
                        <img
                          src={foto.url}
                          alt={foto.judul}
                          className="w-full h-44 object-cover border border-slate-300 mb-2"
                        />
                        <div className="text-[9.5pt] font-semibold">{foto.judul}</div>
                        <div className="text-[8.5pt] text-slate-600">
                          Lokasi: {foto.lokasi} | {foto.tanggal}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 border border-dashed border-slate-400 text-center text-slate-500 text-[10pt]">
                    (Foto dokumentasi tersimpan dalam berkas lampiran digital)
                  </div>
                )}
              </div>

              {/* Tanda Tangan Pelaksana & Pejabat Unit Kerja / Satker */}
              <div className="grid grid-cols-2 gap-4 text-[10.5pt] mt-6 pt-4">
                <div>
                  Mengetahui:<br />
                  <strong>{activeLaporanPejabat.displayJabatan}</strong>
                  <div className="h-16" />
                  <strong><u>{activeLaporanPejabat.nama}</u></strong><br />
                  NIP. {activeLaporanPejabat.nip}
                </div>
                <div className="text-right">
                  Rangkasbitung, {formatTanggalIndo(spd.laporan?.tanggalLaporan || spd.tanggalKembali)}<br />
                  Pelaksana Perjalanan Dinas
                  <div className="h-16" />
                  <strong><u>{spd.namaPegawai}</u></strong><br />
                  NIP. {spd.nip}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
