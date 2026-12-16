import React, { useState, useMemo, useEffect } from 'react';
import {
  AnggaranSatker,
  UnitKerja,
  PerjalananDinas,
  Pejabat,
  UserAccount,
  UserSession,
  KODE_SATKER_OPTIONS,
  TAHUN_ANGGARAN_OPTIONS,
  SATKER_NAMA_DEFAULT,
  formatSatkerOption,
  inferSatkerFromUnitKerja,
} from '../types';
import { formatRupiah, formatTanggalIndo } from '../utils/terbilang';
import { isSpdApprovedByPpk, getVerifiedTotalBiaya } from '../utils/spdStatus';
import { resolveBendaharaBySatker } from '../utils/bendahara';
import {
  getPpkPoolBySatker,
  PpkOption,
  resolveEffectiveSpdPpkSatker,
  resolveSpdPpkUnitKerja,
} from '../utils/ppk';
import {
  isUnitInSatker416610,
  resolveEffectiveUserSatker,
  SATKER_416610_CODE,
} from '../utils/satkerScope';
import {
  Wallet,
  PlusCircle,
  Edit2,
  Trash2,
  X,
  Check,
  Search,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Calculator,
  TrendingUp,
  PiggyBank,
  FileBarChart2,
  Printer,
  ArrowLeft,
} from 'lucide-react';

interface AnggaranManagerProps {
  anggaranList: AnggaranSatker[];
  unitKerjaList: UnitKerja[];
  spdList: PerjalananDinas[];
  pejabatList?: Pejabat[];
  userList?: UserAccount[];
  currentUser: UserSession;
  onSaveAnggaran: (item: AnggaranSatker) => void;
  onDeleteAnggaran: (id: string) => void;
}

const CURRENT_TAHUN_ANGGARAN = String(new Date().getFullYear());
const TAHUN_OPTIONS: string[] = [
  ...new Set([...TAHUN_ANGGARAN_OPTIONS, CURRENT_TAHUN_ANGGARAN]),
].sort();
const ANGGARAN_AKUN_CODES = ['524111', '524113', '524114', '524119'] as const;
type AnggaranAkunCode = (typeof ANGGARAN_AKUN_CODES)[number];

const AKUN_LABELS: Record<AnggaranAkunCode, string> = {
  '524111': 'Belanja Perjalanan Dinas Biasa',
  '524113': 'Belanja Perjalanan Dinas Dalam Kota',
  '524114': 'Belanja Perjalanan Dinas Paket Meeting Dalam Kota',
  '524119': 'Belanja Perjalanan Dinas Paket Meeting Luar Kota',
};

const BULAN_OPTIONS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'Semua Bulan (Kumulatif TA)' },
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

const BULAN_LABEL_MAP: Record<string, string> = Object.fromEntries(
  BULAN_OPTIONS.map((b) => [b.value, b.label])
);

const getReportSignatureDate = (tahun: string, bulan: string): string => {
  if (bulan !== 'ALL' && tahun !== 'ALL') {
    const yearNum = Number(tahun);
    const monthNum = Number(bulan);
    if (!Number.isNaN(yearNum) && !Number.isNaN(monthNum) && monthNum >= 1 && monthNum <= 12) {
      const lastDay = new Date(yearNum, monthNum, 0).getDate();
      return `${lastDay} ${BULAN_LABEL_MAP[bulan]} ${yearNum}`;
    }
  }
  return formatTanggalIndo(new Date().toISOString());
};

const normalizeUnitLabel = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/bimbingan masyarakat/g, 'bimas')
    .replace(/pend\./g, 'pendidikan')
    .replace(/pontren/g, 'pondok pesantren')
    .replace(/tata usaha/g, 'tu')
    .replace(/\s+/g, ' ');

const matchesUnitKerja = (a?: string, b?: string): boolean => {
  const na = normalizeUnitLabel(a || '');
  const nb = normalizeUnitLabel(b || '');
  if (!na || !nb || na === '-' || nb === '-' || na === 'all' || nb === 'all') {
    return false;
  }
  if (na === nb) return true;
  return na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na));
};

export const AnggaranManager: React.FC<AnggaranManagerProps> = ({
  anggaranList,
  unitKerjaList,
  spdList,
  pejabatList = [],
  userList = [],
  currentUser,
  onSaveAnggaran,
  onDeleteAnggaran,
}) => {
  const isSatkerScoped =
    currentUser.role === 'operator' ||
    currentUser.role === 'ppk' ||
    currentUser.role === 'bendahara';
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

  // PPK Satker 416610 mengelola seluruh unit kerja di Satker 416610 (Kk.28.02 dan Kk.28.02.01)
  const isPpkUnitScoped =
    currentUser.role === 'ppk' &&
    activeSatker !== SATKER_416610_CODE &&
    resolvedUserUnitKerja !== '' &&
    resolvedUserUnitKerja !== '-';

  const ppkScopedUnit = useMemo(() => {
    if (!isPpkUnitScoped) return '';
    const matched = unitKerjaList.find((u) =>
      matchesUnitKerja(u.nama, resolvedUserUnitKerja)
    );
    return matched?.nama || resolvedUserUnitKerja;
  }, [isPpkUnitScoped, resolvedUserUnitKerja, unitKerjaList]);

  const [searchTerm, setSearchTerm] = useState('');
  const [tahunFilter, setTahunFilter] = useState<string>(CURRENT_TAHUN_ANGGARAN);
  const [satkerFilter, setSatkerFilter] = useState<string>(
    isSatkerScoped ? activeSatker : 'ALL'
  );
  const [unitFilter, setUnitFilter] = useState<string>(
    isPpkUnitScoped ? ppkScopedUnit : 'ALL'
  );
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, tahunFilter, satkerFilter, unitFilter]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnggaranSatker | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnggaranSatker | null>(null);
  const [formError, setFormError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Report & Print states
  const [showReport, setShowReport] = useState(false);
  const [reportTahun, setReportTahun] = useState<string>(CURRENT_TAHUN_ANGGARAN);
  const [reportSatker, setReportSatker] = useState<string>(
    isSatkerScoped ? activeSatker : 'ALL'
  );
  const [reportUnitKerja, setReportUnitKerja] = useState<string>(
    isPpkUnitScoped ? ppkScopedUnit : 'ALL'
  );
  const [reportBulan, setReportBulan] = useState<string>('ALL');
  const [selectedPpkByGroup, setSelectedPpkByGroup] = useState<Record<string, string>>({});

  // Form states
  const [tahunAnggaran, setTahunAnggaran] = useState(CURRENT_TAHUN_ANGGARAN);
  const [kodeSatker, setKodeSatker] = useState<string>(isSatkerScoped ? activeSatker : '416610');
  const [namaSatker, setNamaSatker] = useState<string>(
    SATKER_NAMA_DEFAULT[isSatkerScoped ? activeSatker : '416610'] ||
      'Kemenag Kab. Lebak - Setjen'
  );
  const [unitKerja, setUnitKerja] = useState<string>(
    isPpkUnitScoped
      ? ppkScopedUnit
      : unitKerjaList.find(
          (u) => inferSatkerFromUnitKerja(u) === (isSatkerScoped ? activeSatker : '416610')
        )?.nama ||
          unitKerjaList[0]?.nama ||
          ''
  );

  useEffect(() => {
    if (isSatkerScoped) {
      setSatkerFilter(activeSatker);
      setReportSatker(activeSatker);
    }
    if (isPpkUnitScoped && ppkScopedUnit) {
      setUnitFilter(ppkScopedUnit);
      setReportUnitKerja(ppkScopedUnit);
      setUnitKerja(ppkScopedUnit);
    }
  }, [isSatkerScoped, activeSatker, isPpkUnitScoped, ppkScopedUnit]);
  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [pagu524111, setPagu524111] = useState<number>(0);
  const [pagu524113, setPagu524113] = useState<number>(0);
  const [pagu524114, setPagu524114] = useState<number>(0);
  const [pagu524119, setPagu524119] = useState<number>(0);
  const [realisasiManual, setRealisasiManual] = useState<number>(0);
  const [keterangan, setKeterangan] = useState('');

  // Hitung realisasi otomatis dari SPD terverifikasi PPK untuk kombinasi (tahun, kodeSatker, unitKerja, bulan, namaKegiatan)
  // Pembebanan biaya mengikuti unit kerja & satker PPK pada SPD
  const computeSpdRealisasi = (
    targetTahun: string,
    targetSatker: string,
    targetUnitKerja: string,
    targetBulan: string = 'ALL',
    targetNamaKegiatan?: string
  ) => {
    const cleanTargetSatker = targetSatker.trim();
    const normUnit = targetUnitKerja.trim().toLowerCase();
    const normKeg = (targetNamaKegiatan || '').trim().toLowerCase();
    const byAkun: Record<AnggaranAkunCode, number> = {
      '524111': 0,
      '524113': 0,
      '524114': 0,
      '524119': 0,
    };
    let totalSpdRealisasi = 0;
    let jumlahSpd = 0;

    for (const spd of spdList) {
      if (!isSpdApprovedByPpk(spd)) continue;
      const spdSatker = resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList);
      if (cleanTargetSatker !== 'ALL' && spdSatker !== cleanTargetSatker) continue;
      const dateSource = spd.tanggalBerangkat || spd.tanggalSpd || '';
      const spdTahun = dateSource.slice(0, 4);
      if (targetTahun !== 'ALL' && spdTahun !== targetTahun.trim()) continue;
      const spdBulan = dateSource.slice(5, 7);
      if (targetBulan !== 'ALL' && spdBulan !== targetBulan) continue;

      const spdPpkUnit = (
        resolveSpdPpkUnitKerja(spd, pejabatList, userList) ||
        spd.unitKerja ||
        ''
      ).trim();
      const unitMatchesTarget =
        !normUnit ||
        normUnit === 'all' ||
        matchesUnitKerja(spdPpkUnit, targetUnitKerja) ||
        (cleanTargetSatker === SATKER_416610_CODE &&
          isUnitInSatker416610(spdPpkUnit, unitKerjaList) &&
          isUnitInSatker416610(targetUnitKerja, unitKerjaList));
      if (!unitMatchesTarget) continue;

      const spdKeg = (spd.namaKegiatan || '').trim().toLowerCase();
      if (normKeg && spdKeg && spdKeg !== normKeg) continue;

      const biaya = getVerifiedTotalBiaya(spd);
      totalSpdRealisasi += biaya;
      jumlahSpd += 1;
      const pembebanan = spd.pembebananPerAkun || spd.keuangan?.pembebananPerAkun;
      if (pembebanan && Object.values(pembebanan).some((v) => (v || 0) > 0)) {
        for (const [accCode, amt] of Object.entries(pembebanan)) {
          if (accCode in byAkun) {
            byAkun[accCode as AnggaranAkunCode] += Number(amt) || 0;
          }
        }
      } else {
        const akun = spd.kodeAkun as AnggaranAkunCode;
        if (akun in byAkun) {
          byAkun[akun] += biaya;
        }
      }
    }

    return { totalSpdRealisasi, byAkun, jumlahSpd };
  };

  // Resolve penandatangan PPK & Bendahara berdasarkan Satker dan Unit Kerja
  const resolveSignersBySatkerUnit = (
    targetSatker: string,
    targetUnitKerja: string,
    preferredPpkId?: string
  ) => {
    const cleanSatker = (targetSatker || '416610').trim();
    const normUnit = (targetUnitKerja || '').trim().toLowerCase();

    const unitMatches = (candidateUnit?: string) => matchesUnitKerja(candidateUnit, targetUnitKerja);

    const ppkPoolResult = getPpkPoolBySatker(cleanSatker, pejabatList, userList);
    const activePejabat = pejabatList.filter((p) => p.statusAktif !== false);
    const activeUsers = userList.filter((u) => u.statusAktif);

    const matchingUnitRecord = unitKerjaList.find((u) => unitMatches(u.nama));

    // 1. Cari Pejabat PPK spesifik untuk Unit Kerja terlebih dahulu
    const ppkPejabatExact = activePejabat.find(
      (p) =>
        p.jabatan === 'PPK' &&
        (p.kodeSatker || '416610').trim() === cleanSatker &&
        unitMatches(p.satuanKerja)
    );
    const ppkUserExact = activeUsers.find(
      (u) =>
        u.role === 'ppk' &&
        (u.kodeSatker || '416610').trim() === cleanSatker &&
        unitMatches(u.unitKerja)
    );
    const unitPejabatExact = activePejabat.find(
      (p) =>
        p.jabatan !== 'Bendahara Pengeluaran' &&
        (p.kodeSatker || '416610').trim() === cleanSatker &&
        unitMatches(p.satuanKerja)
    );
    const ppkPejabatSatker = activePejabat.find(
      (p) => p.jabatan === 'PPK' && (p.kodeSatker || '416610').trim() === cleanSatker
    );
    const ppkUserSatker = activeUsers.find(
      (u) => u.role === 'ppk' && (u.kodeSatker || '416610').trim() === cleanSatker
    );
    const matchingSpdPpk = spdList.find(
      (s) =>
        (s.kodeSatker || '416610').trim() === cleanSatker &&
        (!normUnit || unitMatches(s.unitKerja)) &&
        s.namaPpk
    );
    const anyPpkPejabat = activePejabat.find((p) => p.jabatan === 'PPK');
    const anyPpkUser = activeUsers.find((u) => u.role === 'ppk');

    const basePpkOptions: PpkOption[] =
      ppkPoolResult.explicitPpkList.length > 1
        ? [...ppkPoolResult.explicitPpkList]
        : ppkPoolResult.explicitPpkList.length === 0 && ppkPoolResult.pool.length > 1
        ? [...ppkPoolResult.pool]
        : [...ppkPoolResult.explicitPpkList];

    const chosenPpkOption = preferredPpkId
      ? basePpkOptions.find((opt) => opt.id === preferredPpkId) ||
        ppkPoolResult.pool.find((opt) => opt.id === preferredPpkId)
      : undefined;

    let ppkNama = '-';
    let ppkNip = '-';
    let ppkJabatanLabel = 'Pejabat Pembuat Komitmen (PPK)';
    let resolvedPpkId = '';
    let resolvedSource = 'Data Pejabat Satker';

    if (chosenPpkOption) {
      ppkNama = chosenPpkOption.nama;
      ppkNip = chosenPpkOption.nip;
      ppkJabatanLabel = `${chosenPpkOption.jabatan} · ${chosenPpkOption.satuanKerja}`;
      resolvedPpkId = chosenPpkOption.id;
      resolvedSource = 'Pilihan PPK Satker';
    } else if (ppkPejabatExact) {
      ppkNama = ppkPejabatExact.nama;
      ppkNip = ppkPejabatExact.nip;
      ppkJabatanLabel = `PPK · ${ppkPejabatExact.satuanKerja}`;
      resolvedPpkId = ppkPejabatExact.id;
      resolvedSource = `Data Pejabat (${ppkPejabatExact.satuanKerja})`;
    } else if (ppkUserExact) {
      ppkNama = ppkUserExact.nama;
      ppkNip = ppkUserExact.nip;
      ppkJabatanLabel = `${ppkUserExact.jabatan || 'Pejabat Pembuat Komitmen'} · ${ppkUserExact.unitKerja}`;
      resolvedPpkId = `user-${ppkUserExact.id}`;
      resolvedSource = `Akun PPK (${ppkUserExact.unitKerja})`;
    } else if (unitPejabatExact) {
      ppkNama = unitPejabatExact.nama;
      ppkNip = unitPejabatExact.nip;
      ppkJabatanLabel = `${unitPejabatExact.jabatan} / PPK · ${unitPejabatExact.satuanKerja}`;
      resolvedPpkId = unitPejabatExact.id;
      resolvedSource = `Data Pejabat (${unitPejabatExact.satuanKerja})`;
    } else if (normUnit && matchingUnitRecord?.kepalaUnit) {
      ppkNama = matchingUnitRecord.kepalaUnit;
      ppkNip = matchingUnitRecord.nipKepala || '-';
      ppkJabatanLabel = `${matchingUnitRecord.jabatanKepala || 'Kepala Unit'} / PPK · ${matchingUnitRecord.nama}`;
      resolvedPpkId = `unit-${matchingUnitRecord.id}`;
      resolvedSource = `Data Pejabat Unit Kerja (${matchingUnitRecord.nama})`;
    } else if (ppkPejabatSatker) {
      ppkNama = ppkPejabatSatker.nama;
      ppkNip = ppkPejabatSatker.nip;
      ppkJabatanLabel = `PPK Satker ${cleanSatker}`;
      resolvedPpkId = ppkPejabatSatker.id;
      resolvedSource = `PPK Satker ${cleanSatker}`;
    } else if (ppkUserSatker) {
      ppkNama = ppkUserSatker.nama;
      ppkNip = ppkUserSatker.nip;
      ppkJabatanLabel = `${ppkUserSatker.jabatan || 'PPK'} Satker ${cleanSatker}`;
      resolvedPpkId = `user-${ppkUserSatker.id}`;
      resolvedSource = `Akun PPK Satker ${cleanSatker}`;
    } else if (matchingSpdPpk) {
      ppkNama = matchingSpdPpk.namaPpk;
      ppkNip = matchingSpdPpk.nipPpk;
      ppkJabatanLabel = matchingSpdPpk.jabatanPpk || `PPK Satker ${cleanSatker}`;
      resolvedPpkId = matchingSpdPpk.ppkId || '';
      resolvedSource = `SPD Unit Kerja (${matchingSpdPpk.unitKerja})`;
    } else if (matchingUnitRecord?.kepalaUnit) {
      ppkNama = matchingUnitRecord.kepalaUnit;
      ppkNip = matchingUnitRecord.nipKepala || '-';
      ppkJabatanLabel = `${matchingUnitRecord.jabatanKepala || 'Kepala Unit'} / PPK`;
      resolvedPpkId = `unit-${matchingUnitRecord.id}`;
      resolvedSource = `Data Pejabat Unit Kerja (${matchingUnitRecord.nama})`;
    } else if (anyPpkPejabat) {
      ppkNama = anyPpkPejabat.nama;
      ppkNip = anyPpkPejabat.nip;
      resolvedPpkId = anyPpkPejabat.id;
    } else if (anyPpkUser) {
      ppkNama = anyPpkUser.nama;
      ppkNip = anyPpkUser.nip;
      resolvedPpkId = `user-${anyPpkUser.id}`;
    }

    const ppkOptions = [...basePpkOptions];
    if (
      resolvedPpkId &&
      ppkNama !== '-' &&
      !ppkOptions.some((opt) => opt.id === resolvedPpkId) &&
      ppkOptions.length > 0
    ) {
      ppkOptions.unshift({
        id: resolvedPpkId,
        nama: ppkNama,
        nip: ppkNip,
        jabatan: ppkJabatanLabel,
        satuanKerja: targetUnitKerja || matchingUnitRecord?.nama || cleanSatker,
        kodeSatker: cleanSatker,
        isExplicitPpk: false,
      });
    }

    // 2. Cari Bendahara sesuai Satker & Unit Kerja
    const bendaharaPejabatExact = activePejabat.find(
      (p) =>
        p.jabatan === 'Bendahara Pengeluaran' &&
        (p.kodeSatker || '416610').trim() === cleanSatker &&
        unitMatches(p.satuanKerja)
    );
    const bendaharaSatkerWide = activePejabat.find(
      (p) =>
        p.jabatan === 'Bendahara Pengeluaran' &&
        (p.kodeSatker || '416610').trim() === cleanSatker &&
        p.satuanKerja === (SATKER_NAMA_DEFAULT[cleanSatker] || `Satker ${cleanSatker}`)
    );
    const bendaharaUserExact = activeUsers.find(
      (u) =>
        u.role === 'bendahara' &&
        (u.kodeSatker || '416610').trim() === cleanSatker &&
        unitMatches(u.unitKerja)
    );
    const resolvedBendaharaFallback = resolveBendaharaBySatker(
      cleanSatker,
      pejabatList,
      userList
    );

    const bendaharaNama =
      bendaharaSatkerWide?.nama ||
      bendaharaPejabatExact?.nama ||
      bendaharaUserExact?.nama ||
      resolvedBendaharaFallback.nama;
    const bendaharaNip =
      bendaharaSatkerWide?.nip ||
      bendaharaPejabatExact?.nip ||
      bendaharaUserExact?.nip ||
      resolvedBendaharaFallback.nip;

    return {
      kodeSatker: cleanSatker,
      unitKerja: targetUnitKerja,
      ppkNama,
      ppkNip,
      ppkJabatanLabel,
      resolvedPpkId,
      resolvedSource,
      ppkOptions,
      bendaharaNama,
      bendaharaNip,
    };
  };

  const getTotalPagu = (item: {
    pagu524111: number;
    pagu524113: number;
    pagu524114: number;
    pagu524119: number;
  }) =>
    (Number(item.pagu524111) || 0) +
    (Number(item.pagu524113) || 0) +
    (Number(item.pagu524114) || 0) +
    (Number(item.pagu524119) || 0);

  const getFirstUnitForSatker = (targetSatker: string) =>
    unitKerjaList.find((u) => inferSatkerFromUnitKerja(u) === targetSatker)?.nama ||
    unitKerjaList[0]?.nama ||
    '';

  const openAddModal = () => {
    const initialSatker = isSatkerScoped ? activeSatker : '416610';
    setEditingItem(null);
    setFormError('');
    setTahunAnggaran(CURRENT_TAHUN_ANGGARAN);
    setKodeSatker(initialSatker);
    setNamaSatker(
      SATKER_NAMA_DEFAULT[initialSatker] || 'Kemenag Kab. Lebak - Setjen'
    );
    setUnitKerja(isPpkUnitScoped ? ppkScopedUnit : getFirstUnitForSatker(initialSatker));
    setNamaKegiatan('Pelayanan Perkantoran, Umum dan Administrasi Kepegawaian');
    setPagu524111(0);
    setPagu524113(0);
    setPagu524114(0);
    setPagu524119(0);
    setRealisasiManual(0);
    setKeterangan('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: AnggaranSatker) => {
    if (isSatkerScoped && item.kodeSatker !== activeSatker) {
      setActionNotice(
        `Akses ditolak: Anda hanya dapat mengubah data anggaran untuk Kode Satker ${activeSatker}.`
      );
      setTimeout(() => setActionNotice(''), 4000);
      return;
    }
    if (isPpkUnitScoped && !matchesUnitKerja(item.unitKerja, ppkScopedUnit)) {
      setActionNotice(
        `Akses ditolak: PPK unit kerja "${ppkScopedUnit}" hanya dapat mengubah data anggaran untuk unit kerja tersebut.`
      );
      setTimeout(() => setActionNotice(''), 4000);
      return;
    }
    setEditingItem(item);
    setFormError('');
    setTahunAnggaran(item.tahunAnggaran);
    setKodeSatker(isSatkerScoped ? activeSatker : item.kodeSatker);
    setNamaSatker(item.namaSatker);
    setUnitKerja(isPpkUnitScoped ? ppkScopedUnit : item.unitKerja);
    setNamaKegiatan(item.namaKegiatan || '');
    setPagu524111(item.pagu524111);
    setPagu524113(item.pagu524113);
    setPagu524114(item.pagu524114);
    setPagu524119(item.pagu524119);
    setRealisasiManual(item.realisasiManual || 0);
    setKeterangan(item.keterangan || '');
    setIsModalOpen(true);
  };

  const handleKodeSatkerChange = (nextKode: string) => {
    const prevDefault = SATKER_NAMA_DEFAULT[kodeSatker] || '';
    setKodeSatker(nextKode);
    if (!namaSatker.trim() || namaSatker === prevDefault) {
      setNamaSatker(
        SATKER_NAMA_DEFAULT[nextKode] || 'Kemenag Kab. Lebak'
      );
    }
    const matchingUnits = unitKerjaList.filter(
      (u) => inferSatkerFromUnitKerja(u) === nextKode
    );
    const stillValid = matchingUnits.some(
      (u) => u.nama.trim().toLowerCase() === unitKerja.trim().toLowerCase()
    );
    if (!stillValid) {
      setUnitKerja(matchingUnits[0]?.nama || '');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const effectiveSatker = (isSatkerScoped ? activeSatker : kodeSatker).trim();
    const effectiveUnitKerja = (isPpkUnitScoped ? ppkScopedUnit : unitKerja).trim();
    if (!tahunAnggaran.trim() || !effectiveSatker || !namaSatker.trim() || !effectiveUnitKerja || !namaKegiatan.trim()) {
      setFormError('Tahun Anggaran, Kode Satker, Nama Satker, Unit Kerja, dan Nama Kegiatan wajib diisi!');
      return;
    }

    const duplicate = anggaranList.find(
      (a) =>
        a.id !== editingItem?.id &&
        a.tahunAnggaran === tahunAnggaran.trim() &&
        a.kodeSatker === effectiveSatker &&
        (a.unitKerja || '').trim().toLowerCase() === effectiveUnitKerja.toLowerCase() &&
        (a.namaKegiatan || '').trim().toLowerCase() === namaKegiatan.trim().toLowerCase()
    );
    if (duplicate) {
      setFormError(
        `Data anggaran Tahun ${tahunAnggaran} untuk Satker ${effectiveSatker}, Unit Kerja "${effectiveUnitKerja}", dan Kegiatan "${namaKegiatan}" sudah terdaftar.`
      );
      return;
    }

    const newItem: AnggaranSatker = {
      id: editingItem ? editingItem.id : `ang-${Date.now()}`,
      tahunAnggaran: tahunAnggaran.trim(),
      kodeSatker: effectiveSatker,
      namaSatker: namaSatker.trim(),
      unitKerja: effectiveUnitKerja,
      namaKegiatan: namaKegiatan.trim(),
      pagu524111: Math.max(0, Number(pagu524111) || 0),
      pagu524113: Math.max(0, Number(pagu524113) || 0),
      pagu524114: Math.max(0, Number(pagu524114) || 0),
      pagu524119: Math.max(0, Number(pagu524119) || 0),
      realisasiManual: Math.max(0, Number(realisasiManual) || 0),
      keterangan: keterangan.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    onSaveAnggaran(newItem);
    setIsModalOpen(false);
    setActionNotice(
      editingItem
        ? `Data anggaran Satker ${newItem.kodeSatker} (${newItem.unitKerja}) TA ${newItem.tahunAnggaran} berhasil diperbarui.`
        : `Data anggaran Satker ${newItem.kodeSatker} (${newItem.unitKerja}) TA ${newItem.tahunAnggaran} berhasil ditambahkan.`
    );
    setTimeout(() => setActionNotice(''), 4000);
  };

  const handleRequestDelete = (item: AnggaranSatker) => {
    if (isSatkerScoped && item.kodeSatker !== activeSatker) {
      setActionNotice(
        `Akses ditolak: Anda hanya dapat menghapus data anggaran untuk Kode Satker ${activeSatker}.`
      );
      setTimeout(() => setActionNotice(''), 4000);
      return;
    }
    if (isPpkUnitScoped && !matchesUnitKerja(item.unitKerja, ppkScopedUnit)) {
      setActionNotice(
        `Akses ditolak: PPK unit kerja "${ppkScopedUnit}" hanya dapat menghapus data anggaran untuk unit kerja tersebut.`
      );
      setTimeout(() => setActionNotice(''), 4000);
      return;
    }
    setDeleteTarget(item);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const label = `Satker ${deleteTarget.kodeSatker} (${deleteTarget.unitKerja}) TA ${deleteTarget.tahunAnggaran}`;
    onDeleteAnggaran(deleteTarget.id);
    setDeleteTarget(null);
    setActionNotice(`Data anggaran ${label} berhasil dihapus.`);
    setTimeout(() => setActionNotice(''), 4000);
  };

  const availableYears = TAHUN_OPTIONS;

  const sortedUnitKerjaOptions = useMemo(() => {
    return [...unitKerjaList].sort((a, b) => a.kode.localeCompare(b.kode));
  }, [unitKerjaList]);

  const effectiveModalSatker = isSatkerScoped ? activeSatker : kodeSatker;
  const modalUnitKerjaOptions = useMemo(() => {
    if (isPpkUnitScoped) {
      const matched = sortedUnitKerjaOptions.filter(
        (u) =>
          inferSatkerFromUnitKerja(u) === effectiveModalSatker &&
          matchesUnitKerja(u.nama, ppkScopedUnit)
      );
      if (matched.length > 0) return matched;
      return [
        {
          id: 'ppk-scoped-unit',
          kode: effectiveModalSatker,
          nama: ppkScopedUnit,
          kodeSatker: effectiveModalSatker,
          kepalaUnit: currentUser.nama,
          statusAktif: true,
        } as UnitKerja,
      ];
    }
    return sortedUnitKerjaOptions.filter((u) =>
      effectiveModalSatker === SATKER_416610_CODE
        ? inferSatkerFromUnitKerja(u) === effectiveModalSatker ||
          isUnitInSatker416610(u.kode, unitKerjaList) ||
          isUnitInSatker416610(u.nama, unitKerjaList)
        : inferSatkerFromUnitKerja(u) === effectiveModalSatker
    );
  }, [
    sortedUnitKerjaOptions,
    unitKerjaList,
    effectiveModalSatker,
    isPpkUnitScoped,
    ppkScopedUnit,
    currentUser.nama,
  ]);

  const effectiveMainSatker = isSatkerScoped ? activeSatker : satkerFilter;
  const mainUnitOptions = useMemo(() => {
    if (isPpkUnitScoped && ppkScopedUnit) {
      return [ppkScopedUnit];
    }
    const setUnits = new Set<string>();
    sortedUnitKerjaOptions.forEach((u) => {
      const uSatker = isUnitInSatker416610(u.kode, unitKerjaList)
        ? SATKER_416610_CODE
        : inferSatkerFromUnitKerja(u);
      if (effectiveMainSatker !== 'ALL' && uSatker !== effectiveMainSatker) {
        return;
      }
      if (u.nama) setUnits.add(u.nama);
    });
    anggaranList.forEach((a) => {
      if (isSatkerScoped && a.kodeSatker !== activeSatker) return;
      if (effectiveMainSatker !== 'ALL' && a.kodeSatker !== effectiveMainSatker) return;
      if (a.unitKerja) setUnits.add(a.unitKerja);
    });
    return Array.from(setUnits).sort((a, b) => a.localeCompare(b, 'id'));
  }, [
    sortedUnitKerjaOptions,
    anggaranList,
    isSatkerScoped,
    activeSatker,
    effectiveMainSatker,
    isPpkUnitScoped,
    ppkScopedUnit,
  ]);

  const effectiveMainUnit = isPpkUnitScoped ? ppkScopedUnit : unitFilter;
  const mainAutoPpkSigner = useMemo(() => {
    if (effectiveMainUnit === 'ALL' || !effectiveMainUnit) return null;
    const matchedUnit = unitKerjaList.find((u) =>
      matchesUnitKerja(u.nama, effectiveMainUnit)
    );
    const resolvedSatker =
      effectiveMainSatker !== 'ALL'
        ? effectiveMainSatker
        : inferSatkerFromUnitKerja(matchedUnit);
    return resolveSignersBySatkerUnit(resolvedSatker, effectiveMainUnit);
  }, [effectiveMainUnit, effectiveMainSatker, unitKerjaList, pejabatList, userList, spdList]);

  const effectiveReportSatker = isSatkerScoped ? activeSatker : reportSatker;
  const reportUnitOptions = useMemo(() => {
    if (isPpkUnitScoped && ppkScopedUnit) {
      return [ppkScopedUnit];
    }
    const setUnits = new Set<string>();
    sortedUnitKerjaOptions.forEach((u) => {
      if (
        effectiveReportSatker !== 'ALL' &&
        inferSatkerFromUnitKerja(u) !== effectiveReportSatker
      ) {
        return;
      }
      if (u.nama) setUnits.add(u.nama);
    });
    anggaranList.forEach((a) => {
      if (isSatkerScoped && a.kodeSatker !== activeSatker) return;
      if (effectiveReportSatker !== 'ALL' && a.kodeSatker !== effectiveReportSatker) return;
      if (a.unitKerja) setUnits.add(a.unitKerja);
    });
    return Array.from(setUnits).sort((a, b) => a.localeCompare(b, 'id'));
  }, [
    sortedUnitKerjaOptions,
    anggaranList,
    isSatkerScoped,
    activeSatker,
    effectiveReportSatker,
    isPpkUnitScoped,
    ppkScopedUnit,
  ]);

  const effectiveReportUnit = isPpkUnitScoped ? ppkScopedUnit : reportUnitKerja;
  const reportAutoPpkSigner = useMemo(() => {
    if (effectiveReportUnit === 'ALL' || !effectiveReportUnit) return null;
    const matchedUnit = unitKerjaList.find((u) =>
      matchesUnitKerja(u.nama, effectiveReportUnit)
    );
    const resolvedSatker =
      effectiveReportSatker !== 'ALL'
        ? effectiveReportSatker
        : inferSatkerFromUnitKerja(matchedUnit);
    return resolveSignersBySatkerUnit(resolvedSatker, effectiveReportUnit);
  }, [effectiveReportUnit, effectiveReportSatker, unitKerjaList, pejabatList, userList, spdList]);

  const enrichedRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return anggaranList
      .filter((item) => {
        if (isSatkerScoped && item.kodeSatker !== activeSatker) return false;
        if (isPpkUnitScoped && !matchesUnitKerja(item.unitKerja, ppkScopedUnit)) return false;
        const matchYear = tahunFilter === 'ALL' || item.tahunAnggaran === tahunFilter;
        const matchSatker =
          isSatkerScoped || satkerFilter === 'ALL' || item.kodeSatker === satkerFilter;
        const matchUnit =
          isPpkUnitScoped ||
          unitFilter === 'ALL' ||
          matchesUnitKerja(item.unitKerja, unitFilter);
        const matchSearch =
          !q ||
          (item.tahunAnggaran || '').toLowerCase().includes(q) ||
          (item.kodeSatker || '').toLowerCase().includes(q) ||
          (item.namaSatker || '').toLowerCase().includes(q) ||
          (item.unitKerja || '').toLowerCase().includes(q) ||
          (item.namaKegiatan || '').toLowerCase().includes(q) ||
          (item.keterangan || '').toLowerCase().includes(q);
        return matchYear && matchSatker && matchUnit && matchSearch;
      })
      .sort((a, b) => {
        if (a.tahunAnggaran !== b.tahunAnggaran) {
          return (b.tahunAnggaran || '').localeCompare(a.tahunAnggaran || '');
        }
        if (a.kodeSatker !== b.kodeSatker) {
          return (a.kodeSatker || '').localeCompare(b.kodeSatker || '');
        }
        return (a.unitKerja || '').localeCompare(b.unitKerja || '', 'id');
      })
      .map((item) => {
        const totalPagu = getTotalPagu(item);
        const spdCalc = computeSpdRealisasi(
          item.tahunAnggaran,
          item.kodeSatker,
          item.unitKerja,
          'ALL',
          item.namaKegiatan
        );
        const realisasiManualVal = Number(item.realisasiManual) || 0;
        const sisa524111 = (Number(item.pagu524111) || 0) - (spdCalc.byAkun['524111'] || 0);
        const sisa524113 = (Number(item.pagu524113) || 0) - (spdCalc.byAkun['524113'] || 0);
        const sisa524114 = (Number(item.pagu524114) || 0) - (spdCalc.byAkun['524114'] || 0);
        const sisa524119 = (Number(item.pagu524119) || 0) - (spdCalc.byAkun['524119'] || 0);
        const totalRealisasi = spdCalc.totalSpdRealisasi + realisasiManualVal;
        const jumlahSisa = totalPagu - totalRealisasi;
        const persenSerapan =
          totalPagu > 0 ? Math.round((totalRealisasi / totalPagu) * 1000) / 10 : 0;

        return {
          ...item,
          totalPagu,
          realisasiSpd: spdCalc.totalSpdRealisasi,
          realisasiByAkun: spdCalc.byAkun,
          sisaByAkun: {
            '524111': sisa524111,
            '524113': sisa524113,
            '524114': sisa524114,
            '524119': sisa524119,
          },
          totalRealisasi,
          jumlahSisa,
          persenSerapan,
        };
      });
  }, [
    anggaranList,
    spdList,
    pejabatList,
    userList,
    unitKerjaList,
    searchTerm,
    tahunFilter,
    satkerFilter,
    unitFilter,
    isSatkerScoped,
    activeSatker,
    isPpkUnitScoped,
    ppkScopedUnit,
  ]);

  const totalRows = enrichedRows.length;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return enrichedRows.slice(start, start + pageSize);
  }, [enrichedRows, currentPage, pageSize]);

  const startRowIndex = totalRows === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRowIndex = Math.min(currentPage * pageSize, totalRows);

  const totals = useMemo(() => {
    return enrichedRows.reduce(
      (acc, r) => ({
        pagu524111: acc.pagu524111 + (Number(r.pagu524111) || 0),
        pagu524113: acc.pagu524113 + (Number(r.pagu524113) || 0),
        pagu524114: acc.pagu524114 + (Number(r.pagu524114) || 0),
        pagu524119: acc.pagu524119 + (Number(r.pagu524119) || 0),
        realisasi524111: acc.realisasi524111 + (r.realisasiByAkun['524111'] || 0),
        realisasi524113: acc.realisasi524113 + (r.realisasiByAkun['524113'] || 0),
        realisasi524114: acc.realisasi524114 + (r.realisasiByAkun['524114'] || 0),
        realisasi524119: acc.realisasi524119 + (r.realisasiByAkun['524119'] || 0),
        sisa524111: acc.sisa524111 + (r.sisaByAkun['524111'] || 0),
        sisa524113: acc.sisa524113 + (r.sisaByAkun['524113'] || 0),
        sisa524114: acc.sisa524114 + (r.sisaByAkun['524114'] || 0),
        sisa524119: acc.sisa524119 + (r.sisaByAkun['524119'] || 0),
        totalPagu: acc.totalPagu + r.totalPagu,
        totalRealisasi: acc.totalRealisasi + r.totalRealisasi,
        jumlahSisa: acc.jumlahSisa + r.jumlahSisa,
      }),
      {
        pagu524111: 0,
        pagu524113: 0,
        pagu524114: 0,
        pagu524119: 0,
        realisasi524111: 0,
        realisasi524113: 0,
        realisasi524114: 0,
        realisasi524119: 0,
        sisa524111: 0,
        sisa524113: 0,
        sisa524114: 0,
        sisa524119: 0,
        totalPagu: 0,
        totalRealisasi: 0,
        jumlahSisa: 0,
      }
    );
  }, [enrichedRows]);

  const overallSerapan =
    totals.totalPagu > 0
      ? Math.round((totals.totalRealisasi / totals.totalPagu) * 1000) / 10
      : 0;

  // Report data computation per Satker, Unit Kerja, dan Bulan
  const reportRows = useMemo(() => {
    const effectiveSatkerFilter = isSatkerScoped ? activeSatker : reportSatker;
    const effectiveUnitFilter = isPpkUnitScoped ? ppkScopedUnit : reportUnitKerja;
    return anggaranList
      .filter((item) => {
        if (isSatkerScoped && item.kodeSatker !== activeSatker) return false;
        if (isPpkUnitScoped && !matchesUnitKerja(item.unitKerja, ppkScopedUnit)) return false;
        const matchYear = reportTahun === 'ALL' || item.tahunAnggaran === reportTahun;
        const matchSatker =
          effectiveSatkerFilter === 'ALL' || item.kodeSatker === effectiveSatkerFilter;
        const matchUnit =
          effectiveUnitFilter === 'ALL' ||
          matchesUnitKerja(item.unitKerja, effectiveUnitFilter);
        return matchYear && matchSatker && matchUnit;
      })
      .sort((a, b) => {
        if (a.kodeSatker !== b.kodeSatker) {
          return (a.kodeSatker || '').localeCompare(b.kodeSatker || '');
        }
        if (a.unitKerja !== b.unitKerja) {
          return (a.unitKerja || '').localeCompare(b.unitKerja || '', 'id');
        }
        return (b.tahunAnggaran || '').localeCompare(a.tahunAnggaran || '');
      })
      .map((item) => {
        const totalPagu = getTotalPagu(item);
        const periodeCalc = computeSpdRealisasi(
          item.tahunAnggaran,
          item.kodeSatker,
          item.unitKerja,
          reportBulan,
          item.namaKegiatan
        );
        const kumulatifCalc = computeSpdRealisasi(
          item.tahunAnggaran,
          item.kodeSatker,
          item.unitKerja,
          'ALL',
          item.namaKegiatan
        );
        const realisasiManualVal =
          reportBulan === 'ALL' ? Number(item.realisasiManual) || 0 : 0;
        const totalRealisasiPeriode = periodeCalc.totalSpdRealisasi + realisasiManualVal;
        const totalRealisasiKumulatif =
          kumulatifCalc.totalSpdRealisasi + (Number(item.realisasiManual) || 0);
        const sisaKumulatif = totalPagu - totalRealisasiKumulatif;
        const persenPeriode =
          totalPagu > 0
            ? Math.round((totalRealisasiPeriode / totalPagu) * 1000) / 10
            : 0;
        const persenKumulatif =
          totalPagu > 0
            ? Math.round((totalRealisasiKumulatif / totalPagu) * 1000) / 10
            : 0;

        return {
          ...item,
          totalPagu,
          periodeByAkun: periodeCalc.byAkun,
          kumulatifByAkun: kumulatifCalc.byAkun,
          jumlahSpdPeriode: periodeCalc.jumlahSpd,
          totalRealisasiPeriode,
          totalRealisasiKumulatif,
          sisaKumulatif,
          persenPeriode,
          persenKumulatif,
        };
      });
  }, [
    anggaranList,
    spdList,
    reportTahun,
    reportSatker,
    reportUnitKerja,
    reportBulan,
    isSatkerScoped,
    activeSatker,
    isPpkUnitScoped,
    ppkScopedUnit,
  ]);

  const reportGrandTotals = useMemo(() => {
    return reportRows.reduce(
      (acc, r) => ({
        totalPagu: acc.totalPagu + r.totalPagu,
        totalRealisasiPeriode: acc.totalRealisasiPeriode + r.totalRealisasiPeriode,
        totalRealisasiKumulatif: acc.totalRealisasiKumulatif + r.totalRealisasiKumulatif,
        sisaKumulatif: acc.sisaKumulatif + r.sisaKumulatif,
        jumlahSpdPeriode: acc.jumlahSpdPeriode + r.jumlahSpdPeriode,
      }),
      {
        totalPagu: 0,
        totalRealisasiPeriode: 0,
        totalRealisasiKumulatif: 0,
        sisaKumulatif: 0,
        jumlahSpdPeriode: 0,
      }
    );
  }, [reportRows]);

  // Daftar penandatangan (Bendahara & PPK) per masing-masing Satker dan Unit Kerja di laporan
  const reportSignerGroups = useMemo(() => {
    const seen = new Map<string, { kodeSatker: string; namaSatker: string; unitKerja: string }>();
    reportRows.forEach((r) => {
      const key = `${r.kodeSatker}__${(r.unitKerja || '').trim().toLowerCase()}`;
      if (!seen.has(key)) {
        seen.set(key, {
          kodeSatker: r.kodeSatker,
          namaSatker: r.namaSatker,
          unitKerja: r.unitKerja,
        });
      }
    });

    if (seen.size === 0) {
      const targetUnitFallback = isPpkUnitScoped ? ppkScopedUnit : reportUnitKerja;
      const matchedFallbackUnit =
        targetUnitFallback !== 'ALL'
          ? unitKerjaList.find((u) => matchesUnitKerja(u.nama, targetUnitFallback))
          : undefined;
      const fallbackSatker = isSatkerScoped
        ? activeSatker
        : reportSatker !== 'ALL'
        ? reportSatker
        : matchedFallbackUnit
        ? inferSatkerFromUnitKerja(matchedFallbackUnit)
        : '416610';
      const fallbackUnit =
        targetUnitFallback !== 'ALL'
          ? targetUnitFallback
          : getFirstUnitForSatker(fallbackSatker);
      seen.set(`${fallbackSatker}__${fallbackUnit.toLowerCase()}`, {
        kodeSatker: fallbackSatker,
        namaSatker:
          SATKER_NAMA_DEFAULT[fallbackSatker] || 'Kemenag Kab. Lebak',
        unitKerja: fallbackUnit,
      });
    }

    return Array.from(seen.entries()).map(([groupKey, entry]) => ({
      groupKey,
      ...entry,
      signers: resolveSignersBySatkerUnit(
        entry.kodeSatker,
        entry.unitKerja,
        selectedPpkByGroup[groupKey]
      ),
    }));
  }, [
    reportRows,
    isSatkerScoped,
    activeSatker,
    isPpkUnitScoped,
    ppkScopedUnit,
    reportSatker,
    reportUnitKerja,
    unitKerjaList,
    pejabatList,
    userList,
    spdList,
    selectedPpkByGroup,
  ]);

  const openReportView = (autoPrint: boolean = false, presetRow?: AnggaranSatker) => {
    setSelectedPpkByGroup({});
    if (presetRow) {
      setReportTahun(presetRow.tahunAnggaran);
      setReportSatker(isSatkerScoped ? activeSatker : presetRow.kodeSatker);
      setReportUnitKerja(isPpkUnitScoped ? ppkScopedUnit : presetRow.unitKerja);
    } else {
      setReportTahun(tahunFilter !== 'ALL' ? tahunFilter : '2026');
      setReportSatker(
        isSatkerScoped ? activeSatker : satkerFilter !== 'ALL' ? satkerFilter : 'ALL'
      );
      setReportUnitKerja(isPpkUnitScoped ? ppkScopedUnit : unitFilter);
    }
    setShowReport(true);
    if (autoPrint) {
      setTimeout(() => {
        window.print();
      }, 150);
    }
  };

  // Live preview calculations inside Add/Edit Modal
  const modalTotalPagu =
    (Number(pagu524111) || 0) +
    (Number(pagu524113) || 0) +
    (Number(pagu524114) || 0) +
    (Number(pagu524119) || 0);
  const modalSpdCalc = computeSpdRealisasi(
    tahunAnggaran,
    isSatkerScoped ? activeSatker : kodeSatker,
    unitKerja,
    'ALL',
    namaKegiatan
  );
  const modalTotalRealisasi = modalSpdCalc.totalSpdRealisasi + (Number(realisasiManual) || 0);
  const modalJumlahSisa = modalTotalPagu - modalTotalRealisasi;

  const signatureDateStr = getReportSignatureDate(reportTahun, reportBulan);
  const reportGrandSerapanKumulatif =
    reportGrandTotals.totalPagu > 0
      ? Math.round((reportGrandTotals.totalRealisasiKumulatif / reportGrandTotals.totalPagu) * 1000) /
        10
      : 0;
  const reportGrandSerapanPeriode =
    reportGrandTotals.totalPagu > 0
      ? Math.round((reportGrandTotals.totalRealisasiPeriode / reportGrandTotals.totalPagu) * 1000) /
        10
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className={`bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
          showReport ? 'no-print' : ''
        }`}
      >
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Data Pagu & Realisasi Anggaran Perjalanan Dinas per Satker
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (showReport ? setShowReport(false) : openReportView(false))}
            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              showReport
                ? 'bg-slate-800 text-white border-slate-800 hover:bg-slate-900'
                : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            {showReport ? (
              <>
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Data Anggaran</span>
              </>
            ) : (
              <>
                <FileBarChart2 className="w-4 h-4" />
                <span>Report Realisasi</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (showReport) {
                window.print();
              } else {
                openReportView(true);
              }
            }}
            className="flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Laporan</span>
          </button>

          {!showReport && (
            <button
              type="button"
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-3 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Tambah Data Anggaran</span>
            </button>
          )}
        </div>
      </div>

      {actionNotice && (
        <div
          className={`bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3.5 text-xs flex items-center justify-between gap-2 ${
            showReport ? 'no-print' : ''
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {actionNotice}
          </span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Tutup Notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showReport ? (
        <div className="space-y-5">
          {/* Report Filter Panel (No Print) */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs no-print space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Filter Laporan Realisasi Anggaran per Satker, Unit Kerja & Bulan
                </h3>
                <p className="text-[11px] text-slate-500">
                  Penandatangan dokumen (PPK & Bendahara Pengeluaran) otomatis menyesuaikan masing-masing Satker dan Unit Kerja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Dokumen Laporan</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tahun Anggaran
                </label>
                <select
                  aria-label="Filter Report Tahun Anggaran"
                  value={reportTahun}
                  onChange={(e) => setReportTahun(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      TA {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Satuan Kerja (Satker)
                </label>
                <select
                  aria-label="Filter Report Kode Satker"
                  value={isSatkerScoped ? activeSatker : reportSatker}
                  onChange={(e) => {
                    setReportSatker(e.target.value);
                    setReportUnitKerja('ALL');
                    setSelectedPpkByGroup({});
                  }}
                  disabled={isSatkerScoped}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100"
                >
                  {!isSatkerScoped && <option value="ALL">Semua Satker</option>}
                  {KODE_SATKER_OPTIONS.map((ks) => (
                    <option key={ks} value={ks}>
                      {formatSatkerOption(ks)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Unit Kerja
                </label>
                <select
                  aria-label="Filter Report Unit Kerja"
                  value={isPpkUnitScoped ? ppkScopedUnit : reportUnitKerja}
                  onChange={(e) => {
                    setReportUnitKerja(e.target.value);
                    setSelectedPpkByGroup({});
                  }}
                  disabled={isPpkUnitScoped}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                >
                  {!isPpkUnitScoped && <option value="ALL">Semua Unit Kerja</option>}
                  {reportUnitOptions.map((unitName) => (
                    <option key={unitName} value={unitName}>
                      {unitName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bulan Realisasi
                </label>
                <select
                  aria-label="Filter Report Bulan"
                  value={reportBulan}
                  onChange={(e) => setReportBulan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  {BULAN_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {reportAutoPpkSigner && (
              <div className="pt-2 border-t border-slate-100">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-emerald-900 block">
                      Pejabat PPK Unit Kerja (Terisi Otomatis):
                    </span>
                    <span className="font-bold text-slate-900">
                      {reportAutoPpkSigner.ppkNama}
                    </span>{' '}
                    <span className="font-mono text-slate-600">
                      (NIP. {reportAutoPpkSigner.ppkNip})
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-800 font-medium">
                    {reportAutoPpkSigner.ppkJabatanLabel} · Sumber: {reportAutoPpkSigner.resolvedSource}
                  </div>
                </div>
              </div>
            )}

            {/* Menu List Pilihan Nama PPK Satker jika dalam 1 Satker terdapat lebih dari 1 PPK */}
            {reportSignerGroups.some((g) => g.signers.ppkOptions.length > 1) && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="text-[11px] font-bold text-emerald-900">
                  Pilihan Nama PPK Satker Penandatangan Dokumen (Terdeteksi Lebih dari 1 PPK dalam 1 Satker):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {reportSignerGroups
                    .filter((g) => g.signers.ppkOptions.length > 1)
                    .map((group) => (
                      <div
                        key={group.groupKey}
                        className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-2.5"
                      >
                        <label className="block font-semibold text-emerald-950 mb-1">
                          PPK {formatSatkerOption(group.kodeSatker)} · {group.unitKerja}
                        </label>
                        <select
                          aria-label={`Pilih Nama PPK Satker ${group.kodeSatker} ${group.unitKerja}`}
                          value={
                            selectedPpkByGroup[group.groupKey] ||
                            group.signers.resolvedPpkId ||
                            group.signers.ppkOptions[0]?.id ||
                            ''
                          }
                          onChange={(e) =>
                            setSelectedPpkByGroup((prev) => ({
                              ...prev,
                              [group.groupKey]: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-md font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        >
                          {group.signers.ppkOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.nama} — {opt.jabatan} ({opt.satuanKerja})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Printable Official Report Sheet */}
          <div className="bg-white p-6 md:p-10 rounded-xl border border-slate-300 shadow-md font-dinas print-container text-black">
            {/* Kop Resmi Kemenag Kab. Lebak */}
            <div className="border-b-4 border-double border-black pb-3 text-center mb-4">
              <div className="flex items-center justify-center gap-4">
                <img
                  src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                  alt="Logo Kemenag"
                  className="w-16 h-16 object-contain"
                />
                <div>
                  <h3 className="font-bold text-[12pt]">
                    KEMENTERIAN AGAMA REPUBLIK INDONESIA
                  </h3>
                  <h2 className="font-bold text-[14pt]">
                    KANTOR KEMENTERIAN AGAMA KABUPATEN LEBAK
                  </h2>
                  <p className="text-[9.5pt]">
                    Jl. Siliwangi No. 2 Rangkasbitung 42314 | Telp: (0252) 201319 | Email: sekjen_416610@kemenag.go.id
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center my-4">
              <h3 className="font-bold text-[12.5pt] underline uppercase">
                LAPORAN REALISASI ANGGARAN PERJALANAN DINAS
              </h3>
              <p className="text-[10pt] font-semibold mt-1 uppercase">
                PERIODE:{' '}
                {reportBulan === 'ALL'
                  ? 'SEMUA BULAN (KUMULATIF)'
                  : `BULAN ${BULAN_LABEL_MAP[reportBulan]}`}{' '}
                {reportTahun !== 'ALL' ? `TAHUN ANGGARAN ${reportTahun}` : ''}
              </p>
            </div>

            {/* Identitas Filter Laporan */}
            <table className="w-full text-[9.5pt] mb-4">
              <tbody>
                <tr>
                  <td className="w-40 py-0.5 font-semibold">Kode / Nama Satker</td>
                  <td className="w-4 py-0.5">:</td>
                  <td className="py-0.5 font-bold">
                    {(isSatkerScoped ? activeSatker : reportSatker) === 'ALL'
                      ? 'Seluruh Satker (416610, 416611, 416612)'
                      : `${isSatkerScoped ? activeSatker : reportSatker} — ${
                          SATKER_NAMA_DEFAULT[
                            isSatkerScoped ? activeSatker : reportSatker
                          ] || 'Kantor Kementerian Agama Kab. Lebak'
                        }`}
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Unit Kerja</td>
                  <td className="py-0.5">:</td>
                  <td className="py-0.5 font-bold">
                    {effectiveReportUnit === 'ALL' ? 'Seluruh Unit Kerja' : effectiveReportUnit}
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Bulan / Tahun</td>
                  <td className="py-0.5">:</td>
                  <td className="py-0.5">
                    {BULAN_LABEL_MAP[reportBulan]}{' '}
                    {reportTahun === 'ALL' ? '(Semua TA)' : `TA ${reportTahun}`}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Tabel Rincian Realisasi Per Nomor Akun */}
            <table className="w-full border-collapse border border-black text-[9pt] my-4 table-dinas">
              <thead>
                <tr className="bg-slate-100 border-b border-black text-center font-bold">
                  <th className="p-1.5 border-r border-black w-8">No</th>
                  <th className="p-1.5 border-r border-black">Satker & Unit Kerja</th>
                  <th className="p-1.5 border-r border-black w-14">Akun</th>
                  <th className="p-1.5 border-r border-black">Uraian Belanja Perjalanan Dinas</th>
                  <th className="p-1.5 border-r border-black text-right w-28">Pagu Anggaran</th>
                  <th className="p-1.5 border-r border-black text-right w-28">
                    {reportBulan === 'ALL' ? 'Realisasi' : `Realisasi ${BULAN_LABEL_MAP[reportBulan]}`}
                  </th>
                  {reportBulan !== 'ALL' && (
                    <th className="p-1.5 border-r border-black text-right w-28">
                      Realisasi s.d. Bulan Ini
                    </th>
                  )}
                  <th className="p-1.5 border-r border-black text-right w-28">Sisa Anggaran</th>
                  <th className="p-1.5 text-center w-14">%</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={reportBulan !== 'ALL' ? 9 : 8}
                      className="p-6 text-center text-slate-600"
                    >
                      Tidak ada data anggaran satker yang sesuai dengan filter Satker, Unit Kerja, dan Tahun Anggaran terpilih.
                    </td>
                  </tr>
                ) : (
                  reportRows.map((row, rowIdx) => (
                    <React.Fragment key={row.id}>
                      {ANGGARAN_AKUN_CODES.map((akun, akunIdx) => {
                        const paguAkun =
                          akun === '524111'
                            ? Number(row.pagu524111) || 0
                            : akun === '524113'
                            ? Number(row.pagu524113) || 0
                            : akun === '524114'
                            ? Number(row.pagu524114) || 0
                            : Number(row.pagu524119) || 0;
                        const realPeriodeAkun = row.periodeByAkun[akun] || 0;
                        const realKumulatifAkun = row.kumulatifByAkun[akun] || 0;
                        const sisaAkun = paguAkun - realKumulatifAkun;
                        const serapanAkun =
                          paguAkun > 0
                            ? Math.round(
                                ((reportBulan === 'ALL' ? realKumulatifAkun : realPeriodeAkun) /
                                  paguAkun) *
                                  1000
                              ) / 10
                            : 0;

                        return (
                          <tr key={`${row.id}-${akun}`} className="border-b border-black">
                            {akunIdx === 0 && (
                              <>
                                <td
                                  rowSpan={ANGGARAN_AKUN_CODES.length}
                                  className="p-1.5 text-center border-r border-black align-top font-mono"
                                >
                                  {rowIdx + 1}
                                </td>
                                <td
                                  rowSpan={ANGGARAN_AKUN_CODES.length}
                                  className="p-1.5 border-r border-black align-top"
                                >
                                  <div className="font-bold">
                                    Satker {row.kodeSatker} (TA {row.tahunAnggaran})
                                  </div>
                                  <div className="text-[8.5pt]">{row.namaSatker}</div>
                                  <div className="font-semibold mt-1">{row.unitKerja}</div>
                                </td>
                              </>
                            )}
                            <td className="p-1.5 text-center border-r border-black font-mono font-bold">
                              {akun}
                            </td>
                            <td className="p-1.5 border-r border-black">{AKUN_LABELS[akun]}</td>
                            <td className="p-1.5 border-r border-black text-right font-mono">
                              {formatRupiah(paguAkun)}
                            </td>
                            <td className="p-1.5 border-r border-black text-right font-mono">
                              {formatRupiah(realPeriodeAkun)}
                            </td>
                            {reportBulan !== 'ALL' && (
                              <td className="p-1.5 border-r border-black text-right font-mono">
                                {formatRupiah(realKumulatifAkun)}
                              </td>
                            )}
                            <td className="p-1.5 border-r border-black text-right font-mono">
                              {formatRupiah(sisaAkun)}
                            </td>
                            <td className="p-1.5 text-center font-mono">{serapanAkun}%</td>
                          </tr>
                        );
                      })}

                      {/* Subtotal per Satker & Unit Kerja */}
                      <tr className="bg-slate-100 border-b border-black font-bold">
                        <td colSpan={4} className="p-1.5 text-right border-r border-black">
                          Subtotal {row.unitKerja} (Satker {row.kodeSatker} · TA {row.tahunAnggaran})
                          {Number(row.realisasiManual) > 0 && reportBulan === 'ALL'
                            ? ` [Termasuk Penyesuaian Manual ${formatRupiah(
                                Number(row.realisasiManual)
                              )}]`
                            : ''}
                          :
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono">
                          {formatRupiah(row.totalPagu)}
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono">
                          {formatRupiah(row.totalRealisasiPeriode)}
                        </td>
                        {reportBulan !== 'ALL' && (
                          <td className="p-1.5 border-r border-black text-right font-mono">
                            {formatRupiah(row.totalRealisasiKumulatif)}
                          </td>
                        )}
                        <td className="p-1.5 border-r border-black text-right font-mono">
                          {formatRupiah(row.sisaKumulatif)}
                        </td>
                        <td className="p-1.5 text-center font-mono">
                          {reportBulan === 'ALL' ? row.persenKumulatif : row.persenPeriode}%
                        </td>
                      </tr>
                    </React.Fragment>
                  ))
                )}

                {reportRows.length > 0 && (
                  <tr className="bg-slate-200 border-t-2 border-black font-bold">
                    <td colSpan={4} className="p-2 text-right border-r border-black uppercase">
                      Total Keseluruhan Realisasi Anggaran ({reportGrandTotals.jumlahSpdPeriode} SPD Terverifikasi PPK):
                    </td>
                    <td className="p-2 border-r border-black text-right font-mono">
                      {formatRupiah(reportGrandTotals.totalPagu)}
                    </td>
                    <td className="p-2 border-r border-black text-right font-mono">
                      {formatRupiah(reportGrandTotals.totalRealisasiPeriode)}
                    </td>
                    {reportBulan !== 'ALL' && (
                      <td className="p-2 border-r border-black text-right font-mono">
                        {formatRupiah(reportGrandTotals.totalRealisasiKumulatif)}
                      </td>
                    )}
                    <td className="p-2 border-r border-black text-right font-mono">
                      {formatRupiah(reportGrandTotals.sisaKumulatif)}
                    </td>
                    <td className="p-2 text-center font-mono">
                      {reportBulan === 'ALL'
                        ? reportGrandSerapanKumulatif
                        : reportGrandSerapanPeriode}
                      %
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Penandatangan Dokumen Bendahara dan PPK Masing-masing Satker & Unit Kerja */}
            <div className="mt-8 space-y-8">
              {reportSignerGroups.map((group, gIdx) => (
                <div
                  key={`${group.kodeSatker}-${group.unitKerja}-${gIdx}`}
                  className="break-inside-avoid border-t border-slate-300 pt-4 first:border-t-0 first:pt-0"
                >
                  {reportSignerGroups.length > 1 && (
                    <div className="text-[9.5pt] font-bold mb-3 uppercase">
                      Pengesahan Satker {group.kodeSatker} — {group.unitKerja}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-8 text-[10pt]">
                    <div>
                      Mengetahui / Menyetujui,
                      <br />
                      <strong>{group.signers.ppkJabatanLabel}</strong>
                      <div className="text-[9pt]">
                        Satker {group.kodeSatker} — {group.unitKerja}
                      </div>
                      <div className="h-20" />
                      <strong>
                        <u>{group.signers.ppkNama}</u>
                      </strong>
                      <br />
                      NIP. {group.signers.ppkNip}
                    </div>
                    <div className="text-right">
                      Rangkasbitung, {signatureDateStr}
                      <br />
                      <strong>Bendahara Pengeluaran</strong>
                      <div className="text-[9pt]">
                        Satker {group.kodeSatker} — {group.unitKerja}
                      </div>
                      <div className="h-20" />
                      <strong>
                        <u>{group.signers.bendaharaNama}</u>
                      </strong>
                      <br />
                      NIP. {group.signers.bendaharaNip}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-emerald-100 via-emerald-50 to-white rounded-xl border border-emerald-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Pagu Anggaran
                </span>
                <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 font-mono font-bold text-lg text-slate-900">
                {formatRupiah(totals.totalPagu)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Akun 524111, 524113, 524114, 524119
              </div>
            </div>

            <div className="bg-gradient-to-br from-sky-100 via-blue-50 to-white rounded-xl border border-sky-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Realisasi
                </span>
                <div className="p-2 bg-blue-50 text-blue-700 rounded-lg">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 font-mono font-bold text-lg text-blue-800">
                {formatRupiah(totals.totalRealisasi)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Dari SPD Terverifikasi PPK & Penyesuaian
              </div>
            </div>

            <div className="bg-gradient-to-br from-amber-100 via-amber-50 to-white rounded-xl border border-amber-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Jumlah Sisa Anggaran
                </span>
                <div className="p-2 bg-amber-50 text-amber-700 rounded-lg">
                  <PiggyBank className="w-4 h-4" />
                </div>
              </div>
              <div
                className={`mt-2 font-mono font-bold text-lg ${
                  totals.jumlahSisa < 0 ? 'text-red-700' : 'text-emerald-800'
                }`}
              >
                {formatRupiah(totals.jumlahSisa)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Pagu dikurangi Total Realisasi
              </div>
            </div>

            <div className="bg-gradient-to-br from-violet-100 via-fuchsia-50 to-white rounded-xl border border-violet-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Serapan Anggaran
                </span>
                <div className="p-2 bg-slate-100 text-slate-700 rounded-lg">
                  <Calculator className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 font-mono font-bold text-lg text-slate-900">
                {overallSerapan}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {enrichedRows.length} Data Anggaran Satker
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-3">
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              <div className="relative w-72 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari kode satker, nama satker, unit kerja, atau tahun..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex flex-nowrap items-center gap-3 text-xs shrink-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-slate-600 font-medium">Tahun:</span>
                  <select
                    aria-label="Filter Tahun Anggaran"
                    value={tahunFilter}
                    onChange={(e) => setTahunFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="ALL">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        TA {yr}
                      </option>
                    ))}
                  </select>
                </div>

                {!isSatkerScoped && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-slate-600 font-medium">Kode Satker:</span>
                    <select
                      aria-label="Filter Kode Satker"
                      value={satkerFilter}
                      onChange={(e) => {
                        setSatkerFilter(e.target.value);
                        setUnitFilter('ALL');
                      }}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    >
                      <option value="ALL">Semua Satker</option>
                      {KODE_SATKER_OPTIONS.map((ks) => (
                        <option key={ks} value={ks}>
                          {formatSatkerOption(ks)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-slate-600 font-medium">Unit Kerja:</span>
                  <select
                    aria-label="Filter Unit Kerja"
                    value={isPpkUnitScoped ? ppkScopedUnit : unitFilter}
                    onChange={(e) => setUnitFilter(e.target.value)}
                    disabled={isPpkUnitScoped}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                  >
                    {!isPpkUnitScoped && <option value="ALL">Semua Unit Kerja</option>}
                    {mainUnitOptions.map((unitName) => (
                      <option key={unitName} value={unitName}>
                        {unitName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {mainAutoPpkSigner && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-emerald-900">
                    Pejabat PPK Unit Kerja (Terisi Otomatis):{' '}
                  </span>
                  <span className="font-bold text-slate-900">
                    {mainAutoPpkSigner.ppkNama}
                  </span>{' '}
                  <span className="font-mono text-slate-600">
                    (NIP. {mainAutoPpkSigner.ppkNip})
                  </span>
                </div>
                <div className="text-[11px] text-emerald-800 font-medium">
                  {mainAutoPpkSigner.ppkJabatanLabel}
                </div>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
                    <th rowSpan={2} className="py-2.5 px-3 w-10 border-r border-slate-200">
                      No
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 w-16 border-r border-slate-200">
                      Tahun
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 min-w-[190px] border-r border-slate-200">
                      Kode & Nama Satker
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 min-w-[165px] border-r border-slate-200">
                      Unit Kerja
                    </th>
                    <th
                      colSpan={3}
                      className="py-2 px-3 text-center border-r border-b border-slate-200 bg-emerald-50/50 text-emerald-900 whitespace-nowrap"
                    >
                      Akun 524111
                    </th>
                    <th
                      colSpan={3}
                      className="py-2 px-3 text-center border-r border-b border-slate-200 bg-emerald-50/50 text-emerald-900 whitespace-nowrap"
                    >
                      Akun 524113
                    </th>
                    <th
                      colSpan={3}
                      className="py-2 px-3 text-center border-r border-b border-slate-200 bg-emerald-50/50 text-emerald-900 whitespace-nowrap"
                    >
                      Akun 524114
                    </th>
                    <th
                      colSpan={3}
                      className="py-2 px-3 text-center border-r border-b border-slate-200 bg-emerald-50/50 text-emerald-900 whitespace-nowrap"
                    >
                      Akun 524119
                    </th>
                    <th
                      rowSpan={2}
                      className="py-2.5 px-3 text-right whitespace-nowrap border-r border-slate-200"
                    >
                      Total Pagu
                    </th>
                    <th
                      rowSpan={2}
                      className="py-2.5 px-3 text-right whitespace-nowrap border-r border-slate-200"
                    >
                      Total Realisasi
                    </th>
                    <th
                      rowSpan={2}
                      className="py-2.5 px-3 text-right whitespace-nowrap border-r border-slate-200"
                    >
                      Jumlah Sisa
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 text-right w-28">
                      Aksi
                    </th>
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200">Pagu</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-blue-700 bg-blue-50/40">Realisasi</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-emerald-800 bg-emerald-50/30">Sisa</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200">Pagu</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-blue-700 bg-blue-50/40">Realisasi</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-emerald-800 bg-emerald-50/30">Sisa</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200">Pagu</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-blue-700 bg-blue-50/40">Realisasi</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-emerald-800 bg-emerald-50/30">Sisa</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200">Pagu</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-blue-700 bg-blue-50/40">Realisasi</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap border-r border-slate-200 text-emerald-800 bg-emerald-50/30">Sisa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={19} className="py-8 text-center text-slate-500">
                        Belum ada data anggaran satker yang sesuai dengan filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 transition-colors align-top">
                        <td className="py-3 px-3 font-mono text-slate-400 border-r border-slate-100">
                          {startRowIndex + idx}
                        </td>
                        <td className="py-3 px-3 border-r border-slate-100">
                          <span className="inline-block font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {row.tahunAnggaran}
                          </span>
                        </td>
                        <td className="py-3 px-3 border-r border-slate-100">
                          <span className="inline-block font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[11px]">
                            {row.kodeSatker}
                          </span>
                          <div className="font-semibold text-slate-900 mt-1">{row.namaSatker}</div>
                          {row.keterangan && (
                            <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                              {row.keterangan}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 border-r border-slate-100">
                          <div className="flex items-start gap-1.5 font-medium text-slate-800">
                            <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            <span>{row.unitKerja}</span>
                          </div>
                          {row.namaKegiatan && (
                            <div className="text-[11px] text-emerald-900 font-semibold mt-1 bg-emerald-50/60 px-2 py-0.5 rounded border border-emerald-200">
                              Kegiatan: {row.namaKegiatan}
                            </div>
                          )}
                        </td>
                        {/* 524111 */}
                        <td className="py-3 px-2 text-right font-mono text-slate-700 whitespace-nowrap border-r border-slate-100">
                          {formatRupiah(row.pagu524111)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold text-blue-700 whitespace-nowrap border-r border-slate-100 bg-blue-50/20">
                          {formatRupiah(row.realisasiByAkun['524111'])}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-emerald-800 whitespace-nowrap border-r border-slate-100 bg-emerald-50/20">
                          {formatRupiah(row.sisaByAkun['524111'])}
                        </td>
                        {/* 524113 */}
                        <td className="py-3 px-2 text-right font-mono text-slate-700 whitespace-nowrap border-r border-slate-100">
                          {formatRupiah(row.pagu524113)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold text-blue-700 whitespace-nowrap border-r border-slate-100 bg-blue-50/20">
                          {formatRupiah(row.realisasiByAkun['524113'])}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-emerald-800 whitespace-nowrap border-r border-slate-100 bg-emerald-50/20">
                          {formatRupiah(row.sisaByAkun['524113'])}
                        </td>
                        {/* 524114 */}
                        <td className="py-3 px-2 text-right font-mono text-slate-700 whitespace-nowrap border-r border-slate-100">
                          {formatRupiah(row.pagu524114)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold text-blue-700 whitespace-nowrap border-r border-slate-100 bg-blue-50/20">
                          {formatRupiah(row.realisasiByAkun['524114'])}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-emerald-800 whitespace-nowrap border-r border-slate-100 bg-emerald-50/20">
                          {formatRupiah(row.sisaByAkun['524114'])}
                        </td>
                        {/* 524119 */}
                        <td className="py-3 px-2 text-right font-mono text-slate-700 whitespace-nowrap border-r border-slate-100">
                          {formatRupiah(row.pagu524119)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold text-blue-700 whitespace-nowrap border-r border-slate-100 bg-blue-50/20">
                          {formatRupiah(row.realisasiByAkun['524119'])}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-emerald-800 whitespace-nowrap border-r border-slate-100 bg-emerald-50/20">
                          {formatRupiah(row.sisaByAkun['524119'])}
                        </td>
                        {/* Totals */}
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap bg-slate-50/50 border-r border-slate-100">
                          {formatRupiah(row.totalPagu)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap border-r border-slate-100">
                          <div className="font-mono font-bold text-blue-800">
                            {formatRupiah(row.totalRealisasi)}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                            {row.persenSerapan}% terserap
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap border-r border-slate-100">
                          <span
                            className={`inline-block font-mono font-bold px-2 py-0.5 rounded ${
                              row.jumlahSisa < 0
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {formatRupiah(row.jumlahSisa)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openReportView(false, row)}
                            className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-md transition-colors"
                            title="Lihat Report Realisasi Unit Ini"
                          >
                            <FileBarChart2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-md transition-colors"
                            title="Edit Data Anggaran"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(row)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Hapus Data Anggaran"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {enrichedRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100/80 border-t-2 border-slate-200 font-bold text-slate-900">
                      <td
                        colSpan={4}
                        className="py-3 px-3 text-right uppercase text-[11px] tracking-wider border-r border-slate-200"
                      >
                        Total Keseluruhan
                      </td>
                      {/* 524111 */}
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap border-r border-slate-200">
                        {formatRupiah(totals.pagu524111)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-blue-800 bg-blue-50/40 border-r border-slate-200">
                        {formatRupiah(totals.realisasi524111)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-emerald-800 bg-emerald-50/30 border-r border-slate-200">
                        {formatRupiah(totals.sisa524111)}
                      </td>
                      {/* 524113 */}
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap border-r border-slate-200">
                        {formatRupiah(totals.pagu524113)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-blue-800 bg-blue-50/40 border-r border-slate-200">
                        {formatRupiah(totals.realisasi524113)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-emerald-800 bg-emerald-50/30 border-r border-slate-200">
                        {formatRupiah(totals.sisa524113)}
                      </td>
                      {/* 524114 */}
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap border-r border-slate-200">
                        {formatRupiah(totals.pagu524114)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-blue-800 bg-blue-50/40 border-r border-slate-200">
                        {formatRupiah(totals.realisasi524114)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-emerald-800 bg-emerald-50/30 border-r border-slate-200">
                        {formatRupiah(totals.sisa524114)}
                      </td>
                      {/* 524119 */}
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap border-r border-slate-200">
                        {formatRupiah(totals.pagu524119)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-blue-800 bg-blue-50/40 border-r border-slate-200">
                        {formatRupiah(totals.realisasi524119)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono whitespace-nowrap text-emerald-800 bg-emerald-50/30 border-r border-slate-200">
                        {formatRupiah(totals.sisa524119)}
                      </td>
                      {/* Overall */}
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap text-slate-950 border-r border-slate-200">
                        {formatRupiah(totals.totalPagu)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap text-blue-800 border-r border-slate-200">
                        {formatRupiah(totals.totalRealisasi)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono whitespace-nowrap border-r border-slate-200 ${
                          totals.jumlahSisa < 0 ? 'text-red-700' : 'text-emerald-800'
                        }`}
                      >
                        {formatRupiah(totals.jumlahSisa)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>Tampilkan</span>
                <select
                  aria-label="Pilih jumlah baris per halaman"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
                <span>data per halaman</span>
              </div>

              <div className="font-medium text-slate-700">
                Menampilkan {startRowIndex}-{endRowIndex} dari {totalRows} data anggaran
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Prev
                </button>
                <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg font-mono font-bold">
                  {currentPage} / {totalPages}
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Modal Add / Edit Anggaran */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-2xl w-full my-8 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <div>
                <h3 className="font-bold text-base">
                  {editingItem ? 'Edit Data Anggaran Satker' : 'Input Data Anggaran Satker Baru'}
                </h3>
                <p className="text-xs text-emerald-100">
                  Pengaturan pagu akun perjalanan dinas (524111, 524113, 524114, 524119) & monitoring sisa pagu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Identitas Anggaran Satker */}
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <div className="font-bold text-slate-800">1. Identitas Satker & Unit Kerja</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tahun Anggaran <span className="text-red-500">*</span>
                    </label>
                    <select
                      aria-label="Tahun Anggaran"
                      value={tahunAnggaran}
                      onChange={(e) => setTahunAnggaran(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono font-semibold bg-white"
                    >
                      {TAHUN_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kode Satker <span className="text-red-500">*</span>
                    </label>
                    <select
                      aria-label="Kode Satker"
                      value={isSatkerScoped ? activeSatker : kodeSatker}
                      onChange={(e) => handleKodeSatkerChange(e.target.value)}
                      disabled={isSatkerScoped}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono font-semibold bg-white disabled:bg-slate-100 disabled:text-slate-700"
                    >
                      {KODE_SATKER_OPTIONS.map((ks) => (
                        <option key={ks} value={ks}>
                          {formatSatkerOption(ks)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Unit Kerja <span className="text-red-500">*</span>
                    </label>
                    <select
                      aria-label="Unit Kerja"
                      required
                      value={isPpkUnitScoped ? ppkScopedUnit : unitKerja}
                      onChange={(e) => setUnitKerja(e.target.value)}
                      disabled={isPpkUnitScoped}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 bg-white font-medium disabled:bg-slate-100 disabled:text-slate-700"
                    >
                      {!isPpkUnitScoped && <option value="">-- Pilih Unit Kerja --</option>}
                      {modalUnitKerjaOptions.map((u) => (
                        <option key={u.id} value={u.nama}>
                          {u.kode} - {u.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Satker <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Kemenag Kab. Lebak - Setjen"
                    value={namaSatker}
                    onChange={(e) => setNamaSatker(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Kegiatan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Pelayanan Perkantoran, Umum dan Administrasi Kepegawaian"
                    value={namaKegiatan}
                    onChange={(e) => setNamaKegiatan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 bg-white font-medium"
                  />
                </div>

                {unitKerja && (() => {
                  const modalPpk = resolveSignersBySatkerUnit(effectiveModalSatker, unitKerja);
                  return (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-[11px] text-emerald-900">
                      <span className="font-bold">Pejabat PPK Unit Kerja (Otomatis): </span>
                      <span className="font-semibold text-slate-900">{modalPpk.ppkNama}</span>{' '}
                      <span className="font-mono text-slate-600">(NIP. {modalPpk.ppkNip})</span>
                    </div>
                  );
                })()}
              </div>

              {/* Pagu Anggaran per Akun */}
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    2. Pagu Anggaran Belanja Perjalanan Dinas (Rp)
                  </span>
                  <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Total Pagu: {formatRupiah(modalTotalPagu)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Akun <span className="font-mono text-emerald-800">524111</span> — Perjalanan Dinas Biasa
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={pagu524111}
                      onChange={(e) => setPagu524111(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Akun <span className="font-mono text-emerald-800">524113</span> — Perjalanan Dinas Dalam Kota
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={pagu524113}
                      onChange={(e) => setPagu524113(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Akun <span className="font-mono text-emerald-800">524114</span> — Paket Meeting Dalam Kota
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={pagu524114}
                      onChange={(e) => setPagu524114(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Akun <span className="font-mono text-emerald-800">524119</span> — Paket Meeting Luar Kota
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={pagu524119}
                      onChange={(e) => setPagu524119(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Realisasi & Jumlah Sisa */}
              <div className="p-3.5 bg-emerald-50/50 rounded-lg border border-emerald-200 space-y-3">
                <div className="font-bold text-emerald-950">
                  3. Realisasi & Jumlah Sisa Anggaran
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Realisasi dari SPD Terverifikasi PPK (Otomatis)
                    </label>
                    <div className="w-full px-3 py-2 border border-emerald-200 rounded-lg bg-white font-mono font-bold text-blue-800">
                      {formatRupiah(modalSpdCalc.totalSpdRealisasi)}
                    </div>
                    <span className="block text-[10px] text-slate-500 mt-1">
                      524111: {formatRupiah(modalSpdCalc.byAkun['524111'])} · 524113:{' '}
                      {formatRupiah(modalSpdCalc.byAkun['524113'])} · 524114:{' '}
                      {formatRupiah(modalSpdCalc.byAkun['524114'])} · 524119:{' '}
                      {formatRupiah(modalSpdCalc.byAkun['524119'])}
                    </span>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Realisasi Tambahan / Penyesuaian Manual (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={realisasiManual}
                      onChange={(e) => setRealisasiManual(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono bg-white"
                    />
                    <span className="block text-[10px] text-slate-500 mt-1">
                      Isi 0 jika seluruh realisasi hanya berasal dari transaksi SPD pada sistem.
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                      Total Pagu
                    </div>
                    <div className="font-mono font-bold text-sm text-slate-900 mt-0.5">
                      {formatRupiah(modalTotalPagu)}
                    </div>
                  </div>
                  <div className="bg-white border border-blue-200 rounded-lg p-2.5">
                    <div className="text-[10px] font-semibold uppercase text-blue-700">
                      Total Realisasi
                    </div>
                    <div className="font-mono font-bold text-sm text-blue-800 mt-0.5">
                      {formatRupiah(modalTotalRealisasi)}
                    </div>
                  </div>
                  <div
                    className={`bg-white border rounded-lg p-2.5 ${
                      modalJumlahSisa < 0 ? 'border-red-300' : 'border-emerald-300'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-semibold uppercase ${
                        modalJumlahSisa < 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      Jumlah Sisa Anggaran
                    </div>
                    <div
                      className={`font-mono font-bold text-sm mt-0.5 ${
                        modalJumlahSisa < 0 ? 'text-red-700' : 'text-emerald-800'
                      }`}
                    >
                      {formatRupiah(modalJumlahSisa)}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Keterangan / Catatan DIPA
                </label>
                <input
                  type="text"
                  placeholder="Contoh: DIPA Petikan Tahun Anggaran 2026"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#006837] hover:bg-[#00522c] text-white rounded-lg font-semibold shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Data Anggaran</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Konfirmasi Hapus Data Anggaran */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-red-600 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm">Konfirmasi Hapus Data Anggaran</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="text-red-100 hover:text-white"
                aria-label="Tutup Konfirmasi Hapus"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Apakah Anda yakin ingin menghapus data anggaran{' '}
                <strong className="text-slate-900">
                  Satker {deleteTarget.kodeSatker} — {deleteTarget.unitKerja} (TA{' '}
                  {deleteTarget.tahunAnggaran})
                </strong>
                ? Tindakan ini tidak dapat dibatalkan.
              </p>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900">{deleteTarget.namaSatker}</div>
                <div className="text-slate-600">
                  Unit Kerja: <span className="text-slate-800">{deleteTarget.unitKerja}</span>
                </div>
                <div className="text-slate-600">
                  Total Pagu:{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {formatRupiah(getTotalPagu(deleteTarget))}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Ya, Hapus Anggaran</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
