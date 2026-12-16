import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PerjalananDinas,
  ItemBiayaRiil,
  JenisPenginapan,
  StatusVerifikasiBiaya,
  UserSession,
  Pejabat,
  UserAccount,
  SatuanBiaya,
  RincianBiayaPersonil,
  formatSatkerOption,
  AnggaranSatker,
  KODE_SATKER_OPTIONS,
  UnitKerja,
} from '../types';
import { formatRupiah, terbilang, formatTanggalIndo } from '../utils/terbilang';
import { isSpdApprovedByPpk, getVerifiedTotalBiaya } from '../utils/spdStatus';
import { resolveBendaharaBySatker } from '../utils/bendahara';
import {
  getPpkPoolBySatker,
  getPpkOptionsByRoleAndUnit,
  resolveSpdPpkUnitKerja,
  resolveEffectiveSpdPpkSatker,
  matchesPpkUnitKerja,
  isSpdVisibleForPpkOrOperatorUnit,
  isValidSingleUnitKerja,
} from '../utils/ppk';
import {
  isUnitInSatker416610,
  resolveEffectiveUserSatker,
  SATKER_416610_CODE,
} from '../utils/satkerScope';
import { inferSatkerFromUnitKerja } from '../types';
import {
  ShieldCheck,
  Receipt,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  Trash2,
  Printer,
  Check,
  FileSpreadsheet,
  Search,
  Send,
  RotateCcw,
  XCircle,
  Lock,
  FileCheck2,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Users,
  RefreshCw,
  Eye,
} from 'lucide-react';

export const AKUN_PEMBEBANAN_LIST: {
  code: '524111' | '524113' | '524114' | '524119';
  label: string;
  shortLabel: string;
}[] = [
  { code: '524111', label: 'Belanja Perjalanan Dinas Biasa', shortLabel: 'Biasa' },
  { code: '524113', label: 'Belanja Perjalanan Dinas Dalam Kota', shortLabel: 'Dalam Kota' },
  {
    code: '524114',
    label: 'Belanja Perjalanan Dinas Paket Meeting Dalam Kota',
    shortLabel: 'Meeting Dlm Kota',
  },
  {
    code: '524119',
    label: 'Belanja Perjalanan Dinas Paket Meeting Luar Kota',
    shortLabel: 'Meeting Luar Kota',
  },
];

export type AkunPembebananRecord = Record<'524111' | '524113' | '524114' | '524119', number>;

type PendingDecisionAction = 'DIKEMBALIKAN' | 'DITOLAK';

export interface VerifikasiFilterState {
  searchTerm: string;
  filterStatus: 'ALL' | StatusVerifikasiBiaya;
  pageSize: 10 | 25 | 50;
  currentPage: number;
}

interface VerifikasiBiayaManagerProps {
  authorityMode?: 'ppk' | 'bendahara';
  spdList: PerjalananDinas[];
  allSpdList?: PerjalananDinas[];
  selectedSpdId?: string;
  currentUser: UserSession;
  pejabatList?: Pejabat[];
  userList?: UserAccount[];
  satuanBiayaList?: SatuanBiaya[];
  anggaranList?: AnggaranSatker[];
  unitKerjaList?: UnitKerja[];
  filterState?: VerifikasiFilterState;
  onFilterChange?: (next: VerifikasiFilterState) => void;
  onSaveLpjAndVerifikasi: (
    spdId: string,
    lpjData: any,
    newSpdStatus: PerjalananDinas['status'],
    ppkOverride?: { ppkId: string; namaPpk: string; nipPpk: string; jabatanPpk: string },
    spdOverrides?: Partial<PerjalananDinas>
  ) => void;
  onSaveSpd?: (spd: PerjalananDinas) => void;
  onPrintDocument: (
    docType: 'kwitansi' | 'rincian-lumpsum' | 'riil' | 'nominatif' | 'nominatif-kolektif',
    spdId: string
  ) => void;
}

const SPD_STATUS_BADGE: Record<
  PerjalananDinas['status'],
  { label: string; className: string }
> = {
  DRAFT: { label: 'Menunggu Verifikasi PPK', className: 'bg-slate-100 text-slate-700' },
  PERBAIKI_SPD: {
    label: 'Dikembalikan ke Operator/Pelaksana SPD',
    className: 'bg-orange-100 text-orange-800',
  },
  DIKEMBALIKAN: { label: 'Dikembalikan Ke PPK', className: 'bg-orange-100 text-orange-800' },
  DITOLAK: { label: 'Ditolak PPK', className: 'bg-red-100 text-red-800' },
  DISETUJUI: { label: 'Disetujui PPK', className: 'bg-indigo-100 text-indigo-800' },
  BERJALAN: { label: 'Sedang Berjalan', className: 'bg-amber-100 text-amber-800' },
  SELESAI_LPJ: { label: 'Laporan Selesai', className: 'bg-blue-100 text-blue-800' },
  MENUNGGU_BENDAHARA: {
    label: 'Menunggu Verifikasi Bendahara',
    className: 'bg-sky-100 text-sky-800',
  },
  DISETUJUI_BENDAHARA: {
    label: 'Disetujui Bendahara',
    className: 'bg-teal-100 text-teal-800',
  },
  TERBAYAR: { label: 'Telah Dibayar', className: 'bg-emerald-100 text-emerald-800' },
};

export const VerifikasiBiayaManager: React.FC<VerifikasiBiayaManagerProps> = ({
  authorityMode = 'ppk',
  spdList,
  allSpdList,
  selectedSpdId,
  currentUser,
  pejabatList = [],
  userList = [],
  satuanBiayaList = [],
  anggaranList = [],
  unitKerjaList = [],
  filterState: externalFilterState,
  onFilterChange,
  onSaveLpjAndVerifikasi,
  onSaveSpd,
  onPrintDocument,
}) => {
  const realizationSpdSource = allSpdList ?? spdList;
  const isPpkMode = authorityMode === 'ppk';
  const isBendaharaMode = authorityMode === 'bendahara';
  const isBendahara = currentUser.role === 'bendahara';
  const isPpk = currentUser.role === 'ppk';
  const isAdmin = currentUser.role === 'admin';
  const canPpkVerify = isPpkMode && (isPpk || isAdmin);
  const canBendaharaVerify = isBendaharaMode && (isBendahara || isAdmin);
  const activeSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);
  const isSatkerScoped = isPpk || isBendahara;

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

  // PPK Satker 416610 mengelola seluruh unit kerja dengan kode Kk.28.02 dan Kk.28.02.01
  const isPpkUnitScoped =
    currentUser.role === 'ppk' &&
    activeSatker !== SATKER_416610_CODE &&
    isValidSingleUnitKerja(resolvedUserUnitKerja);

  const [adminSatkerFilter, setAdminSatkerFilter] = useState<'ALL' | string>('ALL');
  const [ppkUnitFilter, setPpkUnitFilter] = useState<'ALL' | string>('ALL');
  const [showAlurVerifikasi, setShowAlurVerifikasi] = useState<boolean>(false);
  const [viewingSpd, setViewingSpd] = useState<PerjalananDinas | null>(null);

  const isSpdSentToBendahara = (s: PerjalananDinas) =>
    s.keuangan?.ppkValidasiPembayaran === true ||
    s.status === 'MENUNGGU_BENDAHARA' ||
    s.status === 'DISETUJUI_BENDAHARA' ||
    s.status === 'TERBAYAR';

  // Pastikan data yang diproses oleh PPK sesuai unit kerja PPK SPD & Bendahara sesuai Kode Satker
  const satkerMatchedList = useMemo(() => {
    if (isPpkMode && isPpk) {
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
    if (isSatkerScoped) {
      return spdList.filter(
        (s) =>
          resolveEffectiveSpdPpkSatker(s, pejabatList, userList, unitKerjaList) === activeSatker
      );
    }
    if (adminSatkerFilter !== 'ALL') {
      return spdList.filter(
        (s) =>
          resolveEffectiveSpdPpkSatker(s, pejabatList, userList, unitKerjaList) ===
          adminSatkerFilter
      );
    }
    return spdList;
  }, [
    spdList,
    isPpkMode,
    isPpk,
    isSatkerScoped,
    currentUser,
    resolvedUserUnitKerja,
    pejabatList,
    userList,
    unitKerjaList,
    activeSatker,
    adminSatkerFilter,
  ]);

  const ppkUnitOptions = useMemo(() => {
    if (!isPpkMode) return [];
    const seen = new Set<string>();
    const opts: string[] = [];
    const targetSatkerFilter = isPpk ? activeSatker : adminSatkerFilter;
    const addOpt = (rawName?: string, ukObj?: UnitKerja) => {
      const nama = (rawName || '').trim();
      if (!nama || nama === '-') return;
      if (isPpkUnitScoped && !matchesPpkUnitKerja(nama, resolvedUserUnitKerja)) {
        return;
      }
      if (targetSatkerFilter !== 'ALL') {
        const satker = ukObj
          ? isUnitInSatker416610(ukObj.kode, unitKerjaList)
            ? SATKER_416610_CODE
            : (ukObj.kodeSatker || '').trim() ||
              inferSatkerFromUnitKerja({ kode: ukObj.kode, nama, kodeSatker: ukObj.kodeSatker })
          : inferSatkerFromUnitKerja({ kode: '', nama });
        if (satker !== targetSatkerFilter) return;
      }
      const key = nama.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      opts.push(nama);
    };

    unitKerjaList
      .filter((uk) => uk.statusAktif !== false)
      .forEach((uk) => addOpt(uk.nama, uk));

    satkerMatchedList.forEach((s) => {
      addOpt(resolveSpdPpkUnitKerja(s, pejabatList, userList));
    });

    if (isPpkUnitScoped && opts.length === 0 && resolvedUserUnitKerja) {
      opts.push(resolvedUserUnitKerja);
    }

    return opts.sort((a, b) => a.localeCompare(b, 'id'));
  }, [
    isPpkMode,
    isPpk,
    isPpkUnitScoped,
    activeSatker,
    adminSatkerFilter,
    resolvedUserUnitKerja,
    unitKerjaList,
    satkerMatchedList,
    pejabatList,
    userList,
  ]);

  const effectivePpkUnitFilter = isPpkUnitScoped
    ? ppkUnitOptions[0] || resolvedUserUnitKerja
    : ppkUnitFilter;

  const ppkUnitFilteredList = useMemo(() => {
    if (!isPpkMode || !effectivePpkUnitFilter || effectivePpkUnitFilter === 'ALL') {
      return satkerMatchedList;
    }
    return satkerMatchedList.filter((s) => {
      const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
      return (
        matchesPpkUnitKerja(spdPpkUnit, effectivePpkUnitFilter) ||
        matchesUnitKerja(spdPpkUnit, effectivePpkUnitFilter)
      );
    });
  }, [isPpkMode, effectivePpkUnitFilter, satkerMatchedList, pejabatList, userList]);

  // Pemisahan antrean berdasarkan kewenangan halaman:
  // - Verifikasi & Validasi Bendahara: hanya menerima SPD yang telah divalidasi & dikirim PPK Satker
  // - Verifikasi & Validasi PPK: menampilkan usulan SPD sesuai unit kerja dari PPK SPD yang dipilih
  const scopedSpdList = isBendaharaMode
    ? satkerMatchedList.filter((s) => isSpdSentToBendahara(s))
    : ppkUnitFilteredList;

  const [currentSpdId, setCurrentSpdId] = useState<string>(
    selectedSpdId || scopedSpdList[0]?.id || ''
  );
  const spdRowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const tahap1PpkCardRef = useRef<HTMLDivElement | null>(null);
  const pemeriksaanBiayaCardRef = useRef<HTMLDivElement | null>(null);
  const panelValidasiCardRef = useRef<HTMLDivElement | null>(null);
  const focusSpdQueueRow = (spdId: string) => {
    if (!spdId) return;
    window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        const rowEl = spdRowRefs.current[spdId];
        if (rowEl) {
          rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          rowEl.focus({ preventScroll: true });
        }
      });
    }, 60);
  };
  const focusDetailTargetCard = () => {
    window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        const targetEl = isPpkMode
          ? tahap1PpkCardRef.current || pemeriksaanBiayaCardRef.current
          : pemeriksaanBiayaCardRef.current || panelValidasiCardRef.current;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          targetEl.focus({ preventScroll: true });
        }
      });
    }, 80);
  };
  const [internalFilterState, setInternalFilterState] = useState<VerifikasiFilterState>({
    searchTerm: '',
    filterStatus: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });
  const filterState = externalFilterState ?? internalFilterState;
  const { searchTerm, filterStatus, pageSize, currentPage } = filterState;
  const setFilterState = onFilterChange ?? setInternalFilterState;

  const currentSpd =
    scopedSpdList.find((s) => s.id === currentSpdId) || scopedSpdList[0];
  const spdSatker = currentSpd
    ? resolveEffectiveSpdPpkSatker(currentSpd, pejabatList, userList, unitKerjaList)
    : activeSatker;
  const currentSpdPpkUnit = currentSpd
    ? resolveSpdPpkUnitKerja(currentSpd, pejabatList, userList)
    : '';
  const isCrossUnitPpk = Boolean(
    currentSpd &&
      isValidSingleUnitKerja(currentSpdPpkUnit) &&
      currentSpd.unitKerja &&
      !matchesUnitKerja(currentSpd.unitKerja, currentSpdPpkUnit)
  );
  const satkerPpkResult = getPpkOptionsByRoleAndUnit(
    spdSatker,
    currentSpdPpkUnit || currentSpd?.unitKerja,
    pejabatList,
    userList,
    currentSpd?.ppkId
  );
  const satkerPpkSelectOptions = satkerPpkResult.hasMultipleExplicitPpk
    ? satkerPpkResult.explicitPpkList
    : satkerPpkResult.pool;
  const [selectedVerifPpkId, setSelectedVerifPpkId] = useState<string>(
    currentSpd?.ppkId || satkerPpkSelectOptions[0]?.id || ''
  );

  useEffect(() => {
    if (!currentSpd) return;
    const matched =
      satkerPpkSelectOptions.find((p) => p.id === currentSpd.ppkId) ||
      satkerPpkSelectOptions.find(
        (p) =>
          (p.nip || '').replace(/\s+/g, '') === (currentSpd.nipPpk || '').replace(/\s+/g, '') ||
          (p.nama || '').trim().toLowerCase() === (currentSpd.namaPpk || '').trim().toLowerCase()
      ) ||
      satkerPpkSelectOptions[0];
    setSelectedVerifPpkId(matched?.id || '');
  }, [currentSpd?.id, currentSpd?.ppkId, spdSatker]);

  const activeChosenPpk =
    satkerPpkSelectOptions.find((p) => p.id === selectedVerifPpkId) ||
    satkerPpkSelectOptions[0];
  const bendaharaSatker = currentSpd
    ? resolveBendaharaBySatker(
        spdSatker,
        pejabatList,
        userList,
        currentSpd.bendaharaNama,
        currentSpd.bendaharaNip
      )
    : null;
  const isPpkMismatch =
    isPpk &&
    Boolean(currentSpd) &&
    !isSpdVisibleForPpkOrOperatorUnit(
      currentSpd!,
      currentUser,
      resolvedUserUnitKerja,
      pejabatList,
      userList,
      unitKerjaList,
      activeSatker
    );
  const isBendaharaMismatch =
    isBendahara &&
    Boolean(currentSpd) &&
    resolveEffectiveSpdPpkSatker(currentSpd!, pejabatList, userList, unitKerjaList) !==
      activeSatker;

  const matchedAnggaranItem = useMemo(() => {
    if (!currentSpd) return undefined;
    const satker = resolveEffectiveSpdPpkSatker(currentSpd, pejabatList, userList, unitKerjaList);
    const satkerRows = anggaranList.filter((a) => {
      const aSatker = (a.kodeSatker || '416610').trim();
      if (satker === SATKER_416610_CODE) {
        return aSatker === SATKER_416610_CODE || isUnitInSatker416610(a.unitKerja, unitKerjaList);
      }
      return aSatker === satker;
    });
    const normKeg = (currentSpd.namaKegiatan || '').trim().toLowerCase();
    const ppkUnit = (
      resolveSpdPpkUnitKerja(currentSpd, pejabatList, userList) ||
      currentSpd.unitKerja ||
      ''
    ).trim();
    const ppkUnitRows = isValidSingleUnitKerja(ppkUnit)
      ? satkerRows.filter((a) => matchesUnitKerja(a.unitKerja, ppkUnit))
      : [];
    const candidateRows = ppkUnitRows.length > 0 ? ppkUnitRows : satkerRows;
    return (
      (normKeg
        ? candidateRows.find((a) => (a.namaKegiatan || '').trim().toLowerCase() === normKeg)
        : undefined) ||
      candidateRows[0]
    );
  }, [anggaranList, currentSpd, pejabatList, userList, unitKerjaList]);

  const activeNamaKegiatan =
    matchedAnggaranItem?.namaKegiatan ||
    currentSpd?.namaKegiatan ||
    '';

  // Form states synced with selected SPD
  const [nomorKwitansi, setNomorKwitansi] = useState(
    currentSpd?.keuangan?.nomorKwitansi || `KW-${Math.floor(100 + Math.random() * 900)}/SPD/2025`
  );
  const [tanggalKwitansi, setTanggalKwitansi] = useState(
    currentSpd?.keuangan?.tanggalKwitansi || currentSpd?.tanggalKembali || new Date().toISOString().split('T')[0]
  );
  const [uangHarianPerHari, setUangHarianPerHari] = useState<number>(
    currentSpd?.keuangan?.uangHarianPerHari || 370000
  );
  const [biayaTransport, setBiayaTransport] = useState<number>(
    currentSpd?.keuangan?.biayaTransport || 150000
  );
  const [jenisPenginapan, setJenisPenginapan] = useState<JenisPenginapan>(
    currentSpd?.keuangan?.jenisPenginapan ||
      (currentSpd?.lamaHari && currentSpd.lamaHari > 1 ? 'LUMPSUM_30_PERSEN' : 'TIDAK_MENGINAP')
  );
  const [biayaPenginapan, setBiayaPenginapan] = useState<number>(
    currentSpd?.keuangan?.biayaPenginapan || 0
  );
  const [biayaLainLain, setBiayaLainLain] = useState<number>(
    currentSpd?.keuangan?.biayaLainLain || 0
  );
  const [catatanKeuangan, setCatatanKeuangan] = useState(
    currentSpd?.keuangan?.catatanKeuangan || 'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.'
  );
  const [statusVerifikasi, setStatusVerifikasi] = useState<StatusVerifikasiBiaya>(
    currentSpd?.keuangan?.statusVerifikasi || 'MENUNGGU_VERIFIKASI'
  );
  const [catatanVerifikasi, setCatatanVerifikasi] = useState(
    currentSpd?.keuangan?.catatanVerifikasi || ''
  );
  const [selectedKegiatanAnggaranId, setSelectedKegiatanAnggaranId] = useState<string>('');
  const [akunUangHarian, setAkunUangHarian] = useState<string>(
    currentSpd?.akunUangHarian || currentSpd?.keuangan?.akunUangHarian || currentSpd?.kodeAkun || '524111'
  );
  const [akunTransport, setAkunTransport] = useState<string>(
    currentSpd?.akunTransport || currentSpd?.keuangan?.akunTransport || '524111'
  );
  const [akunPenginapan, setAkunPenginapan] = useState<string>(
    currentSpd?.akunPenginapan || currentSpd?.keuangan?.akunPenginapan || '524111'
  );

  // Daftar Pengeluaran Riil
  const [daftarRiil, setDaftarRiil] = useState<ItemBiayaRiil[]>(
    currentSpd?.keuangan?.daftarRiil || []
  );
  const [rincianPersonil, setRincianPersonil] = useState<RincianBiayaPersonil[]>([]);
  const [newRiilUraian, setNewRiilUraian] = useState('');
  const [newRiilJumlah, setNewRiilJumlah] = useState<number>(0);
  const [newRiilKeterangan, setNewRiilKeterangan] = useState('Tidak diperoleh bukti kuitansi');
  const [saveMessage, setSaveMessage] = useState('');
  const [reasonModal, setReasonModal] = useState<{
    spd: PerjalananDinas;
    action: PendingDecisionAction;
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState('');

  // Perhitungan data anggaran unit kerja per kegiatan & akun
  const enrichedAnggaranList = useMemo(() => {
    return anggaranList.map((item) => {
      const paguPerAkun: AkunPembebananRecord = {
        '524111': Number(item.pagu524111) || 0,
        '524113': Number(item.pagu524113) || 0,
        '524114': Number(item.pagu524114) || 0,
        '524119': Number(item.pagu524119) || 0,
      };

      const totalPagu =
        paguPerAkun['524111'] +
        paguPerAkun['524113'] +
        paguPerAkun['524114'] +
        paguPerAkun['524119'];

      const targetSatker = (item.kodeSatker || '').trim();
      const targetUnit = (item.unitKerja || '').trim().toLowerCase();
      const targetKegiatan = (item.namaKegiatan || '').trim().toLowerCase();
      const targetTahun = (item.tahunAnggaran || '').trim();

      let spdRealisasi = 0;
      const realisasiPerAkun: AkunPembebananRecord = {
        '524111': 0,
        '524113': 0,
        '524114': 0,
        '524119': 0,
      };

      for (const s of realizationSpdSource) {
        if (!isSpdApprovedByPpk(s)) continue;
        const sSatker = resolveEffectiveSpdPpkSatker(s, pejabatList, userList, unitKerjaList);
        if (targetSatker && sSatker !== targetSatker) continue;
        const dateSource = s.tanggalBerangkat || s.tanggalSpd || '';
        const sTahun = dateSource.slice(0, 4);
        if (targetTahun && sTahun && sTahun !== targetTahun) continue;

        const sPpkUnit = (resolveSpdPpkUnitKerja(s, pejabatList, userList) || s.unitKerja || '').trim();
        const sKegiatan = (s.namaKegiatan || '').trim().toLowerCase();
        const unitMatchesBudget =
          Boolean(sPpkUnit) &&
          Boolean(item.unitKerja) &&
          (matchesUnitKerja(sPpkUnit, item.unitKerja) ||
            (targetSatker === SATKER_416610_CODE &&
              isUnitInSatker416610(sPpkUnit, unitKerjaList) &&
              isUnitInSatker416610(item.unitKerja, unitKerjaList)));

        if (sKegiatan && targetKegiatan) {
          if (sKegiatan !== targetKegiatan) continue;
          if (sPpkUnit && targetUnit && !unitMatchesBudget) continue;
        } else if (sPpkUnit && targetUnit) {
          if (!unitMatchesBudget) continue;
        }

        const biaya = getVerifiedTotalBiaya(s);
        spdRealisasi += biaya;

        const pembebanan = s.pembebananPerAkun || s.keuangan?.pembebananPerAkun;
        if (pembebanan && Object.values(pembebanan).some((v) => (v || 0) > 0)) {
          for (const [accCode, amt] of Object.entries(pembebanan)) {
            if (accCode in realisasiPerAkun) {
              realisasiPerAkun[accCode as keyof AkunPembebananRecord] += Number(amt) || 0;
            }
          }
        } else {
          const acc = (s.kodeAkun || '524111') as keyof AkunPembebananRecord;
          if (acc in realisasiPerAkun) {
            realisasiPerAkun[acc] += biaya;
          }
        }
      }

      const totalRealisasi = spdRealisasi + (Number(item.realisasiManual) || 0);
      const sisaAnggaran = totalPagu - totalRealisasi;
      const persenSerapan =
        totalPagu > 0 ? Math.round((totalRealisasi / totalPagu) * 1000) / 10 : 0;

      const sisaPerAkun: AkunPembebananRecord = {
        '524111': paguPerAkun['524111'] - realisasiPerAkun['524111'],
        '524113': paguPerAkun['524113'] - realisasiPerAkun['524113'],
        '524114': paguPerAkun['524114'] - realisasiPerAkun['524114'],
        '524119': paguPerAkun['524119'] - realisasiPerAkun['524119'],
      };

      return {
        ...item,
        paguPerAkun,
        realisasiPerAkun,
        sisaPerAkun,
        totalPagu,
        totalRealisasi,
        sisaAnggaran,
        persenSerapan,
      };
    });
  }, [anggaranList, realizationSpdSource, pejabatList, userList, unitKerjaList]);

  const getSatkerKegiatanList = (spd?: PerjalananDinas) => {
    if (!spd) return enrichedAnggaranList;
    const satker = resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList);
    const spdPpkUnit = (
      resolveSpdPpkUnitKerja(spd, pejabatList, userList) ||
      spd.unitKerja ||
      ''
    ).trim();
    const unit = spdPpkUnit.toLowerCase();
    const spdYear = (spd.tanggalBerangkat || spd.tanggalSpd || '').slice(0, 4);

    // Filter ketat berdasarkan Kode Satker PPK SPD agar akun antar-Satker tidak tercampur
    let matchedSatker = enrichedAnggaranList.filter((a) => {
      const aSatker = (a.kodeSatker || '416610').trim();
      if (satker === SATKER_416610_CODE) {
        return aSatker === SATKER_416610_CODE || isUnitInSatker416610(a.unitKerja, unitKerjaList);
      }
      return aSatker === satker;
    });

    // Pembebanan anggaran wajib mengikuti unit kerja PPK pada SPD apabila tersedia pada Data Anggaran
    if (isValidSingleUnitKerja(spdPpkUnit)) {
      const ppkUnitRows = matchedSatker.filter((a) =>
        matchesUnitKerja(a.unitKerja, spdPpkUnit)
      );
      if (ppkUnitRows.length > 0) {
        matchedSatker = ppkUnitRows;
      } else if (isPpkUnitScoped && resolvedUserUnitKerja && resolvedUserUnitKerja !== '-') {
        matchedSatker = matchedSatker.filter((a) =>
          matchesUnitKerja(a.unitKerja, resolvedUserUnitKerja)
        );
      }
    } else if (isPpkUnitScoped && resolvedUserUnitKerja && resolvedUserUnitKerja !== '-') {
      matchedSatker = matchedSatker.filter((a) =>
        matchesUnitKerja(a.unitKerja, resolvedUserUnitKerja)
      );
    }

    return [...matchedSatker].sort((a, b) => {
      const aUnitMatch =
        (a.unitKerja || '').trim().toLowerCase() === unit || matchesUnitKerja(a.unitKerja, spdPpkUnit)
          ? 1
          : 0;
      const bUnitMatch =
        (b.unitKerja || '').trim().toLowerCase() === unit || matchesUnitKerja(b.unitKerja, spdPpkUnit)
          ? 1
          : 0;
      if (aUnitMatch !== bUnitMatch) return bUnitMatch - aUnitMatch;

      const aYearMatch = spdYear && a.tahunAnggaran === spdYear ? 1 : 0;
      const bYearMatch = spdYear && b.tahunAnggaran === spdYear ? 1 : 0;
      if (aYearMatch !== bYearMatch) return bYearMatch - aYearMatch;

      if (b.tahunAnggaran !== a.tahunAnggaran) {
        return b.tahunAnggaran.localeCompare(a.tahunAnggaran);
      }
      return (a.namaKegiatan || '').localeCompare(b.namaKegiatan || '');
    });
  };

  const resolveKegiatanForSpd = (
    spd: PerjalananDinas | undefined,
    satkerList: typeof enrichedAnggaranList
  ) => {
    if (!spd || satkerList.length === 0) return satkerList[0];
    const normKeg = (spd.namaKegiatan || '').trim().toLowerCase();
    const spdPpkUnit = (
      resolveSpdPpkUnitKerja(spd, pejabatList, userList) ||
      spd.unitKerja ||
      ''
    ).trim();
    const normUnit = spdPpkUnit.toLowerCase();
    return (
      (normKeg
        ? satkerList.find((a) => (a.namaKegiatan || '').trim().toLowerCase() === normKeg)
        : undefined) ||
      satkerList.find(
        (a) =>
          (a.unitKerja || '').trim().toLowerCase() === normUnit ||
          matchesUnitKerja(a.unitKerja, spdPpkUnit)
      ) ||
      satkerList[0]
    );
  };

  const getAkunOptionsForKegiatan = (
    kegiatanItem?: (typeof enrichedAnggaranList)[number]
  ) => {
    if (!kegiatanItem) {
      return AKUN_PEMBEBANAN_LIST.map((acc) => ({
        ...acc,
        pagu: 0,
        sisa: 0,
      }));
    }
    const allMapped = AKUN_PEMBEBANAN_LIST.map((acc) => ({
      ...acc,
      pagu: kegiatanItem.paguPerAkun[acc.code] || 0,
      sisa: kegiatanItem.sisaPerAkun[acc.code] || 0,
    }));
    const activeOnly = allMapped.filter((acc) => acc.pagu > 0);
    return activeOnly.length > 0 ? activeOnly : allMapped;
  };

  const availableKegiatanList = useMemo(
    () => getSatkerKegiatanList(currentSpd),
    [
      enrichedAnggaranList,
      currentSpd?.kodeSatker,
      currentSpd?.unitKerja,
      currentSpd?.ppkId,
      currentSpd?.nipPpk,
      currentSpd?.namaPpk,
      currentSpd?.jabatanPpk,
      currentSpd?.tanggalBerangkat,
      currentSpd?.tanggalSpd,
      pejabatList,
      userList,
      unitKerjaList,
      isPpkUnitScoped,
      resolvedUserUnitKerja,
    ]
  );

  const currentKegiatanItem = useMemo(() => {
    return (
      availableKegiatanList.find((a) => a.id === selectedKegiatanAnggaranId) ||
      resolveKegiatanForSpd(currentSpd, availableKegiatanList)
    );
  }, [availableKegiatanList, selectedKegiatanAnggaranId, currentSpd]);

  useEffect(() => {
    if (!currentSpd) return;
    const matched = resolveKegiatanForSpd(currentSpd, availableKegiatanList);
    setSelectedKegiatanAnggaranId(matched?.id || '');
  }, [currentSpd?.id, currentSpd?.namaKegiatan, currentSpd?.kodeSatker, availableKegiatanList]);

  const kegiatanAkunOptions = useMemo(
    () => getAkunOptionsForKegiatan(currentKegiatanItem),
    [currentKegiatanItem]
  );

  useEffect(() => {
    if (kegiatanAkunOptions.length === 0) return;
    const validCodes = new Set<string>(kegiatanAkunOptions.map((a) => a.code));
    const fallbackCode = kegiatanAkunOptions[0].code;
    const nextUh = validCodes.has(akunUangHarian) ? akunUangHarian : fallbackCode;
    const nextTr = validCodes.has(akunTransport) ? akunTransport : fallbackCode;
    const nextPg = validCodes.has(akunPenginapan) ? akunPenginapan : fallbackCode;
    if (nextUh !== akunUangHarian) setAkunUangHarian(nextUh);
    if (nextTr !== akunTransport) setAkunTransport(nextTr);
    if (nextPg !== akunPenginapan) setAkunPenginapan(nextPg);
    setRincianPersonil((prev) =>
      prev.map((row) => ({
        ...row,
        akunUangHarian:
          row.akunUangHarian && validCodes.has(row.akunUangHarian) ? row.akunUangHarian : nextUh,
        akunTransport:
          row.akunTransport && validCodes.has(row.akunTransport) ? row.akunTransport : nextTr,
        akunPenginapan:
          row.akunPenginapan && validCodes.has(row.akunPenginapan) ? row.akunPenginapan : nextPg,
      }))
    );
  }, [currentKegiatanItem?.id, kegiatanAkunOptions]);

  const getInitialRatesForSpd = (spd: PerjalananDinas) => {
    const matchingSb =
      satuanBiayaList.find(
        (sb) =>
          spd.keKabKota.toLowerCase().includes(sb.kotaTujuan.toLowerCase()) ||
          sb.kotaTujuan.toLowerCase().includes(spd.keKabKota.toLowerCase())
      ) || satuanBiayaList[0];
    const dailyRate =
      spd.keuangan?.uangHarianPerHari ?? (matchingSb ? matchingSb.uangHarianLumpsum : 370000);
    const transportRate =
      spd.keuangan?.biayaTransport ?? (matchingSb ? matchingSb.biayaTransport : 150000);
    const days = spd.lamaHari || 1;
    const lodgingType: JenisPenginapan =
      spd.keuangan?.jenisPenginapan || (days > 1 ? 'LUMPSUM_30_PERSEN' : 'TIDAK_MENGINAP');
    const lodgingCost =
      spd.keuangan?.biayaPenginapan ??
      (days > 1 ? (matchingSb?.penginapanLumpsum30 || 171000) * Math.max(1, days - 1) : 0);
    const otherCost = spd.keuangan?.biayaLainLain ?? 0;
    const totalDaily = dailyRate * days;
    const grandTotal = totalDaily + transportRate + lodgingCost + otherCost;
    return {
      dailyRate,
      transportRate,
      lodgingType,
      lodgingCost,
      otherCost,
      totalDaily,
      grandTotal,
    };
  };

  const buildInitialPersonilCosts = (
    spd: PerjalananDinas,
    ratesOverride?: ReturnType<typeof getInitialRatesForSpd>,
    defaultAccounts?: { uh: string; tr: string; pg: string }
  ): RincianBiayaPersonil[] => {
    const rates = ratesOverride || getInitialRatesForSpd(spd);
    const days = spd.lamaHari || 1;
    const existingList = spd.keuangan?.rincianPerPersonil || [];
    const existingPelaksana = existingList.find(
      (r) => r.peran === 'PELAKSANA' || r.id === 'pelaksana'
    );
    const fallbackUh = defaultAccounts?.uh || spd.akunUangHarian || spd.kodeAkun || '524111';
    const fallbackTr = defaultAccounts?.tr || spd.akunTransport || spd.kodeAkun || '524111';
    const fallbackPg = defaultAccounts?.pg || spd.akunPenginapan || fallbackUh;

    const pelaksanaDaily = existingPelaksana?.uangHarianPerHari ?? rates.dailyRate;
    const pelaksanaTotalDaily = pelaksanaDaily * days;
    const pelaksanaTransport = existingPelaksana?.biayaTransport ?? rates.transportRate;
    const pelaksanaLodgingType = existingPelaksana?.jenisPenginapan ?? rates.lodgingType;
    const pelaksanaLodging = existingPelaksana?.biayaPenginapan ?? rates.lodgingCost;
    const pelaksanaOther = existingPelaksana?.biayaLainLain ?? rates.otherCost;
    const pelaksanaTotal =
      existingPelaksana?.totalBiaya ??
      pelaksanaTotalDaily + pelaksanaTransport + pelaksanaLodging + pelaksanaOther;

    const pelaksanaRow: RincianBiayaPersonil = {
      id: 'pelaksana',
      peran: 'PELAKSANA',
      nama: spd.namaPegawai,
      nip: spd.nip,
      pangkatGolongan: spd.pangkatGolongan,
      jabatanAtauKeterangan: spd.jabatan,
      uangHarianPerHari: pelaksanaDaily,
      lamaHari: days,
      totalUangHarian: pelaksanaTotalDaily,
      biayaTransport: pelaksanaTransport,
      jenisPenginapan: pelaksanaLodgingType,
      biayaPenginapan: pelaksanaLodging,
      biayaLainLain: pelaksanaOther,
      totalBiaya: pelaksanaTotal,
      akunUangHarian: existingPelaksana?.akunUangHarian || fallbackUh,
      akunTransport: existingPelaksana?.akunTransport || fallbackTr,
      akunPenginapan: existingPelaksana?.akunPenginapan || fallbackPg,
    };

    const pengikutRows: RincianBiayaPersonil[] = (spd.pengikut || []).map((pg) => {
      const existing = existingList.find((r) => r.id === pg.id);
      const daily = existing?.uangHarianPerHari ?? pelaksanaDaily;
      const totalDaily = daily * days;
      const transport = existing?.biayaTransport ?? pelaksanaTransport;
      const lodgingType = existing?.jenisPenginapan ?? pelaksanaLodgingType;
      const lodging = existing?.biayaPenginapan ?? pelaksanaLodging;
      const other = existing?.biayaLainLain ?? 0;
      const total = existing?.totalBiaya ?? totalDaily + transport + lodging + other;

      return {
        id: pg.id,
        peran: 'PENGIKUT',
        nama: pg.nama,
        nip: pg.nip,
        pangkatGolongan: pg.pangkatGolongan,
        jabatanAtauKeterangan: pg.keterangan || 'Pengikut SPD',
        uangHarianPerHari: daily,
        lamaHari: days,
        totalUangHarian: totalDaily,
        biayaTransport: transport,
        jenisPenginapan: lodgingType,
        biayaPenginapan: lodging,
        biayaLainLain: other,
        totalBiaya: total,
        akunUangHarian: existing?.akunUangHarian || fallbackUh,
        akunTransport: existing?.akunTransport || fallbackTr,
        akunPenginapan: existing?.akunPenginapan || fallbackPg,
      };
    });

    return [pelaksanaRow, ...pengikutRows];
  };

  const syncFromSpd = (spd: PerjalananDinas) => {
    const satkerKegList = getSatkerKegiatanList(spd);
    const matchedKeg = resolveKegiatanForSpd(spd, satkerKegList);
    setSelectedKegiatanAnggaranId(matchedKeg?.id || '');

    const akunOpts = getAkunOptionsForKegiatan(matchedKeg);
    const validCodes = new Set<string>(akunOpts.map((a) => a.code));
    const fallbackAkun = akunOpts[0]?.code || spd.kodeAkun || '524111';

    const rawUh = spd.akunUangHarian || spd.keuangan?.akunUangHarian || spd.kodeAkun || fallbackAkun;
    const rawTr = spd.akunTransport || spd.keuangan?.akunTransport || spd.kodeAkun || fallbackAkun;
    const rawPg = spd.akunPenginapan || spd.keuangan?.akunPenginapan || rawUh || fallbackAkun;

    const resolvedUh = validCodes.has(rawUh) ? rawUh : fallbackAkun;
    const resolvedTr = validCodes.has(rawTr) ? rawTr : fallbackAkun;
    const resolvedPg = validCodes.has(rawPg) ? rawPg : fallbackAkun;

    const rates = getInitialRatesForSpd(spd);
    const personil = buildInitialPersonilCosts(spd, rates, {
      uh: resolvedUh,
      tr: resolvedTr,
      pg: resolvedPg,
    });
    const pelaksanaRow = personil[0];
    setNomorKwitansi(
      spd.keuangan?.nomorKwitansi || `KW-${Math.floor(100 + Math.random() * 900)}/SPD/2025`
    );
    setTanggalKwitansi(spd.keuangan?.tanggalKwitansi || spd.tanggalKembali);
    setUangHarianPerHari(pelaksanaRow?.uangHarianPerHari ?? rates.dailyRate);
    setBiayaTransport(pelaksanaRow?.biayaTransport ?? rates.transportRate);
    setJenisPenginapan(pelaksanaRow?.jenisPenginapan ?? rates.lodgingType);
    setBiayaPenginapan(pelaksanaRow?.biayaPenginapan ?? rates.lodgingCost);
    setBiayaLainLain(pelaksanaRow?.biayaLainLain ?? rates.otherCost);
    setCatatanKeuangan(
      spd.keuangan?.catatanKeuangan || 'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.'
    );
    setStatusVerifikasi(spd.keuangan?.statusVerifikasi || 'MENUNGGU_VERIFIKASI');
    setCatatanVerifikasi(spd.keuangan?.catatanVerifikasi || '');
    setDaftarRiil(spd.keuangan?.daftarRiil || []);
    setRincianPersonil(personil);
    setAkunUangHarian(resolvedUh);
    setAkunTransport(resolvedTr);
    setAkunPenginapan(resolvedPg);
    setSaveMessage('');
  };

  useEffect(() => {
    if (selectedSpdId && scopedSpdList.some((s) => s.id === selectedSpdId)) {
      setCurrentSpdId(selectedSpdId);
    } else if (!scopedSpdList.some((s) => s.id === currentSpdId)) {
      setCurrentSpdId(scopedSpdList[0]?.id || '');
    }
  }, [selectedSpdId, scopedSpdList.length, authorityMode]);

  useEffect(() => {
    if (currentSpd) {
      syncFromSpd(currentSpd);
    }
  }, [currentSpd?.id]);

  const handleSelectSpd = (id: string) => {
    setCurrentSpdId(id);
    const spd = scopedSpdList.find((s) => s.id === id);
    if (spd) {
      syncFromSpd(spd);
    }
  };

  const lamaHari = currentSpd?.lamaHari || 1;
  const hasPengikut = (currentSpd?.pengikut?.length || 0) > 0;
  const totalUangHarian = uangHarianPerHari * lamaHari;
  const totalRiil = daftarRiil.reduce((acc, curr) => acc + (curr.jumlah || 0), 0);

  useEffect(() => {
    if (totalRiil !== biayaLainLain) {
      setBiayaLainLain(totalRiil);
      syncPelaksanaFieldsToPersonil({ biayaLainLain: totalRiil });
    }
  }, [totalRiil]);

  const pelaksanaComputedTotal =
    totalUangHarian + biayaTransport + biayaPenginapan + totalRiil;
  const pelaksanaPersonilRow = rincianPersonil.find(
    (r) => r.peran === 'PELAKSANA' || r.id === 'pelaksana'
  );
  const pengikutPersonilRows = rincianPersonil.filter((r) => r.peran === 'PENGIKUT');
  const totalBiayaPelaksana = hasPengikut
    ? pelaksanaPersonilRow?.totalBiaya ?? pelaksanaComputedTotal
    : pelaksanaComputedTotal;
  const totalBiayaPengikut = pengikutPersonilRows.reduce(
    (acc, r) => acc + (Number(r.totalBiaya) || 0),
    0
  );
  const totalBiaya = hasPengikut
    ? rincianPersonil.reduce((acc, r) => acc + (Number(r.totalBiaya) || 0), 0)
    : pelaksanaComputedTotal;
  const terbilangRupiah = terbilang(totalBiaya);

  const computePembebananFromComponents = (): AkunPembebananRecord => {
    const result: AkunPembebananRecord = {
      '524111': 0,
      '524113': 0,
      '524114': 0,
      '524119': 0,
    };

    const addAmount = (akunCode: string | undefined, amount: number) => {
      const code = (akunCode || '524111') as keyof AkunPembebananRecord;
      if (code in result) {
        result[code] += Math.max(0, Number(amount) || 0);
      } else {
        result['524111'] += Math.max(0, Number(amount) || 0);
      }
    };

    if (hasPengikut && rincianPersonil.length > 0) {
      for (const p of rincianPersonil) {
        addAmount(p.akunUangHarian || akunUangHarian, p.totalUangHarian);
        addAmount(p.akunTransport || akunTransport, p.biayaTransport);
        if (p.jenisPenginapan !== 'TIDAK_MENGINAP' && p.biayaPenginapan > 0) {
          addAmount(p.akunPenginapan || akunPenginapan, p.biayaPenginapan);
        }
        if (p.biayaLainLain > 0) {
          addAmount(
            p.jenisPenginapan !== 'TIDAK_MENGINAP'
              ? p.akunPenginapan || akunPenginapan
              : p.akunUangHarian || akunUangHarian,
            p.biayaLainLain
          );
        }
      }
    } else {
      addAmount(akunUangHarian, totalUangHarian);
      addAmount(akunTransport, biayaTransport);
      if (jenisPenginapan !== 'TIDAK_MENGINAP' && biayaPenginapan > 0) {
        addAmount(akunPenginapan, biayaPenginapan);
      }
      if (biayaLainLain > 0) {
        addAmount(
          jenisPenginapan !== 'TIDAK_MENGINAP' ? akunPenginapan : akunUangHarian,
          biayaLainLain
        );
      }
    }

    return result;
  };

  const handleSelectNamaKegiatan = (anggaranId: string) => {
    setSelectedKegiatanAnggaranId(anggaranId);
    const chosen =
      availableKegiatanList.find((a) => a.id === anggaranId) ||
      enrichedAnggaranList.find((a) => a.id === anggaranId);
    if (!chosen || !currentSpd) return;

    const validCodes = AKUN_PEMBEBANAN_LIST.filter(
      (acc) => (chosen.paguPerAkun[acc.code] || 0) > 0
    ).map((acc) => acc.code);
    const fallbackAkun = validCodes[0] || currentSpd.kodeAkun || '524111';

    const nextAkunHarian =
      validCodes.length === 0 || validCodes.includes(akunUangHarian as any)
        ? akunUangHarian
        : fallbackAkun;
    const nextAkunTransport =
      validCodes.length === 0 || validCodes.includes(akunTransport as any)
        ? akunTransport
        : fallbackAkun;
    const nextAkunPenginapan =
      validCodes.length === 0 || validCodes.includes(akunPenginapan as any)
        ? akunPenginapan
        : fallbackAkun;

    setAkunUangHarian(nextAkunHarian);
    setAkunTransport(nextAkunTransport);
    setAkunPenginapan(nextAkunPenginapan);

    const updatedPersonil = rincianPersonil.map((row) => ({
      ...row,
      akunUangHarian: nextAkunHarian,
      akunTransport: nextAkunTransport,
      akunPenginapan:
        row.jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : undefined,
    }));
    setRincianPersonil(updatedPersonil);

    const recomputedBeban: AkunPembebananRecord = {
      '524111': 0,
      '524113': 0,
      '524114': 0,
      '524119': 0,
    };
    const addBeban = (code: string | undefined, amt: number) => {
      const k = (code || fallbackAkun) as keyof AkunPembebananRecord;
      if (k in recomputedBeban) recomputedBeban[k] += Math.max(0, Number(amt) || 0);
    };
    if (hasPengikut && updatedPersonil.length > 0) {
      for (const p of updatedPersonil) {
        addBeban(nextAkunHarian, p.totalUangHarian);
        addBeban(nextAkunTransport, p.biayaTransport);
        if (p.jenisPenginapan !== 'TIDAK_MENGINAP' && p.biayaPenginapan > 0) {
          addBeban(nextAkunPenginapan, p.biayaPenginapan);
        }
        if (p.biayaLainLain > 0) {
          addBeban(
            p.jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : nextAkunHarian,
            p.biayaLainLain
          );
        }
      }
    } else {
      addBeban(nextAkunHarian, totalUangHarian);
      addBeban(nextAkunTransport, biayaTransport);
      if (jenisPenginapan !== 'TIDAK_MENGINAP' && biayaPenginapan > 0) {
        addBeban(nextAkunPenginapan, biayaPenginapan);
      }
      if (biayaLainLain > 0) {
        addBeban(
          jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : nextAkunHarian,
          biayaLainLain
        );
      }
    }

    const updatedSumber = `DIPA ${chosen.namaSatker || 'Kantor Kemenag Kab. Lebak'} TA ${chosen.tahunAnggaran || '2026'}`;
    if (onSaveSpd) {
      onSaveSpd({
        ...currentSpd,
        kodeSatker: spdSatker,
        namaKegiatan: chosen.namaKegiatan,
        sumberAnggaran: updatedSumber,
        instansiPembeban: chosen.namaSatker || currentSpd.instansiPembeban,
        kodeAkun: nextAkunHarian,
        akunUangHarian: nextAkunHarian,
        akunTransport: nextAkunTransport,
        akunPenginapan:
          jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : undefined,
        pembebananPerAkun: recomputedBeban,
        keuangan: currentSpd.keuangan
          ? {
              ...currentSpd.keuangan,
              akunUangHarian: nextAkunHarian,
              akunTransport: nextAkunTransport,
              akunPenginapan:
                jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : undefined,
              pembebananPerAkun: recomputedBeban,
              rincianPerPersonil: hasPengikut ? updatedPersonil : undefined,
            }
          : currentSpd.keuangan,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onSaveLpjAndVerifikasi(
        currentSpd.id,
        {
          ...(currentSpd.keuangan || buildBaseKeuanganPayload(statusVerifikasi)),
          akunUangHarian: nextAkunHarian,
          akunTransport: nextAkunTransport,
          akunPenginapan:
            jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : undefined,
          pembebananPerAkun: recomputedBeban,
          rincianPerPersonil: hasPengikut ? updatedPersonil : undefined,
        },
        currentSpd.status,
        undefined,
        {
          kodeSatker: spdSatker,
          namaKegiatan: chosen.namaKegiatan,
          sumberAnggaran: updatedSumber,
          instansiPembeban: chosen.namaSatker || currentSpd.instansiPembeban,
          kodeAkun: nextAkunHarian,
          akunUangHarian: nextAkunHarian,
          akunTransport: nextAkunTransport,
          akunPenginapan:
            jenisPenginapan !== 'TIDAK_MENGINAP' ? nextAkunPenginapan : undefined,
          pembebananPerAkun: recomputedBeban,
        }
      );
    }
    setSaveMessage(
      `Nama kegiatan Satker ${spdSatker} diubah ke "${chosen.namaKegiatan}". Akun pembiayaan disesuaikan dengan DIPA kegiatan terpilih.`
    );
    setTimeout(() => setSaveMessage(''), 4000);
  };

  const syncPelaksanaFieldsToPersonil = (
    patch: Partial<{
      uangHarianPerHari: number;
      biayaTransport: number;
      jenisPenginapan: JenisPenginapan;
      biayaPenginapan: number;
      biayaLainLain: number;
    }>
  ) => {
    setRincianPersonil((prev) =>
      prev.map((row) => {
        if (row.peran !== 'PELAKSANA' && row.id !== 'pelaksana') return row;
        const nextDaily = patch.uangHarianPerHari ?? row.uangHarianPerHari;
        const nextTotalDaily = nextDaily * lamaHari;
        const nextTransport = patch.biayaTransport ?? row.biayaTransport;
        const nextLodgingType = patch.jenisPenginapan ?? row.jenisPenginapan;
        const nextLodging = patch.biayaPenginapan ?? row.biayaPenginapan;
        const nextOther = patch.biayaLainLain ?? row.biayaLainLain;
        return {
          ...row,
          uangHarianPerHari: nextDaily,
          lamaHari,
          totalUangHarian: nextTotalDaily,
          biayaTransport: nextTransport,
          jenisPenginapan: nextLodgingType,
          biayaPenginapan: nextLodging,
          biayaLainLain: nextOther,
          totalBiaya: nextTotalDaily + nextTransport + nextLodging + nextOther,
        };
      })
    );
  };

  const handleUpdatePersonilRow = (
    personilId: string,
    patch: Partial<RincianBiayaPersonil>,
    recalculateTotal = true
  ) => {
    setRincianPersonil((prev) =>
      prev.map((row) => {
        if (row.id !== personilId) return row;
        const nextDaily = patch.uangHarianPerHari ?? row.uangHarianPerHari;
        const nextTotalDaily = nextDaily * lamaHari;
        const nextTransport = patch.biayaTransport ?? row.biayaTransport;
        const nextLodgingType = patch.jenisPenginapan ?? row.jenisPenginapan;
        const nextLodging = patch.biayaPenginapan ?? row.biayaPenginapan;
        const nextOther = patch.biayaLainLain ?? row.biayaLainLain;
        const nextTotal = recalculateTotal
          ? nextTotalDaily + nextTransport + nextLodging + nextOther
          : patch.totalBiaya ?? row.totalBiaya;

        const updated: RincianBiayaPersonil = {
          ...row,
          ...patch,
          lamaHari,
          totalUangHarian: nextTotalDaily,
          biayaTransport: nextTransport,
          jenisPenginapan: nextLodgingType,
          biayaPenginapan: nextLodging,
          biayaLainLain: nextOther,
          totalBiaya: nextTotal,
        };

        if (row.peran === 'PELAKSANA' || row.id === 'pelaksana') {
          setUangHarianPerHari(updated.uangHarianPerHari);
          setBiayaTransport(updated.biayaTransport);
          setJenisPenginapan(updated.jenisPenginapan);
          setBiayaPenginapan(updated.biayaPenginapan);
          setBiayaLainLain(updated.biayaLainLain);
        }

        return updated;
      })
    );
  };

  const handleApplyPelaksanaRatesToPengikut = () => {
    const pelaksanaRow = rincianPersonil.find(
      (r) => r.peran === 'PELAKSANA' || r.id === 'pelaksana'
    );
    const sourceDaily = pelaksanaRow?.uangHarianPerHari ?? uangHarianPerHari;
    const sourceTotalDaily = sourceDaily * lamaHari;
    const sourceTransport = pelaksanaRow?.biayaTransport ?? biayaTransport;
    const sourceLodgingType = pelaksanaRow?.jenisPenginapan ?? jenisPenginapan;
    const sourceLodging = pelaksanaRow?.biayaPenginapan ?? biayaPenginapan;
    const sourceOther = pelaksanaRow?.biayaLainLain ?? biayaLainLain;

    setRincianPersonil((prev) =>
      prev.map((row) => {
        if (row.peran !== 'PENGIKUT') return row;
        return {
          ...row,
          uangHarianPerHari: sourceDaily,
          lamaHari,
          totalUangHarian: sourceTotalDaily,
          biayaTransport: sourceTransport,
          jenisPenginapan: sourceLodgingType,
          biayaPenginapan: sourceLodging,
          biayaLainLain: sourceOther,
          totalBiaya: sourceTotalDaily + sourceTransport + sourceLodging + sourceOther,
        };
      })
    );
  };

  const handleRecalculatePersonilRow = (personilId: string) => {
    setRincianPersonil((prev) =>
      prev.map((row) => {
        if (row.id !== personilId) return row;
        const nextTotalDaily = row.uangHarianPerHari * lamaHari;
        return {
          ...row,
          lamaHari,
          totalUangHarian: nextTotalDaily,
          totalBiaya:
            nextTotalDaily + row.biayaTransport + row.biayaPenginapan + row.biayaLainLain,
        };
      })
    );
  };

  const handleAddRiil = () => {
    if (!newRiilUraian.trim() || newRiilJumlah <= 0) return;
    const item: ItemBiayaRiil = {
      id: `riil-${Date.now()}`,
      no: daftarRiil.length + 1,
      uraian: newRiilUraian.trim(),
      jumlah: newRiilJumlah,
      keterangan: newRiilKeterangan.trim(),
    };
    setDaftarRiil([...daftarRiil, item]);
    setNewRiilUraian('');
    setNewRiilJumlah(0);
  };

  const handleRemoveRiil = (id: string) => {
    const updated = daftarRiil.filter((r) => r.id !== id).map((r, i) => ({ ...r, no: i + 1 }));
    setDaftarRiil(updated);
  };

  const buildBaseKeuanganPayload = (targetVerifStatus: StatusVerifikasiBiaya) => {
    const computedPembebanan = computePembebananFromComponents();
    return {
      ...(currentSpd?.keuangan || {}),
      nomorKwitansi,
      tanggalKwitansi,
      uangHarianPerHari,
      totalUangHarian,
      biayaTransport,
      jenisPenginapan,
      biayaPenginapan,
      biayaLainLain,
      totalBiaya,
      terbilang: terbilangRupiah,
      daftarRiil,
      totalRiil,
      catatanKeuangan,
      akunUangHarian,
      akunTransport,
      akunPenginapan: jenisPenginapan !== 'TIDAK_MENGINAP' ? akunPenginapan : undefined,
      pembebananPerAkun: computedPembebanan,
      rincianPerPersonil: hasPengikut ? rincianPersonil : undefined,
      statusVerifikasi: targetVerifStatus,
      diverifikasiOleh: currentUser.nama,
      tanggalVerifikasi: new Date().toISOString().split('T')[0],
    };
  };

  const buildSpdBudgetOverrides = (): Partial<PerjalananDinas> => {
    const computedPembebanan = computePembebananFromComponents();
    const kegItem = currentKegiatanItem;
    return {
      kodeSatker: spdSatker,
      namaKegiatan: kegItem?.namaKegiatan || activeNamaKegiatan,
      ...(kegItem
        ? {
            sumberAnggaran: `DIPA ${kegItem.namaSatker || 'Kantor Kemenag Kab. Lebak'} TA ${kegItem.tahunAnggaran || '2026'}`,
            instansiPembeban: kegItem.namaSatker || currentSpd?.instansiPembeban,
          }
        : {}),
      kodeAkun: akunUangHarian || currentSpd?.kodeAkun || '524111',
      akunUangHarian,
      akunTransport,
      akunPenginapan: jenisPenginapan !== 'TIDAK_MENGINAP' ? akunPenginapan : undefined,
      pembebananPerAkun: computedPembebanan,
    };
  };

  // Tahap 1: PPK Satker memverifikasi dokumen SPD (Setujui / Kembalikan / Tolak)
  const handlePpkSpdDecision = (decision: 'DISETUJUI' | 'DIKEMBALIKAN' | 'DITOLAK') => {
    if (!currentSpd) return;
    if (isPpkMismatch) {
      setSaveMessage(
        `Verifikasi SPD Satker ${spdSatker} hanya dapat diproses oleh PPK Satker ${spdSatker}.`
      );
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const targetVerif: StatusVerifikasiBiaya =
      decision === 'DISETUJUI' ? 'MENUNGGU_VERIFIKASI' : 'PERLU_REVISI';
    const defaultNote =
      decision === 'DISETUJUI'
        ? `Usulan SPD disetujui oleh PPK Satker ${spdSatker} (${currentUser.nama}) pada ${today}. Siap dilakukan pemeriksaan rincian biaya pada Tahap 2.`
        : decision === 'DIKEMBALIKAN'
        ? 'Dokumen SPD dikembalikan oleh PPK Satker untuk diperbaiki Operator/Pegawai.'
        : 'Pengajuan SPD ditolak oleh PPK Satker.';

    let lpjPayload: any;
    let spdOverrides: Partial<PerjalananDinas> | undefined;
    if (decision === 'DISETUJUI') {
      const satkerKegList = getSatkerKegiatanList(currentSpd);
      const matchedKeg = resolveKegiatanForSpd(currentSpd, satkerKegList);
      const akunOpts = getAkunOptionsForKegiatan(matchedKeg);
      const validCodes = new Set<string>(akunOpts.map((a) => a.code));
      const fallbackAkun = akunOpts[0]?.code || currentSpd.kodeAkun || '524111';
      const resolvedUh = validCodes.has(akunUangHarian) ? akunUangHarian : fallbackAkun;
      const resolvedTr = validCodes.has(akunTransport) ? akunTransport : fallbackAkun;
      const resolvedPg = validCodes.has(akunPenginapan) ? akunPenginapan : fallbackAkun;

      const rates = getInitialRatesForSpd(currentSpd);
      const personilList = buildInitialPersonilCosts(currentSpd, rates, {
        uh: resolvedUh,
        tr: resolvedTr,
        pg: resolvedPg,
      });
      const pelaksanaRow = personilList[0];
      const hasFollowers = (currentSpd.pengikut?.length || 0) > 0;
      const combinedTotal = hasFollowers
        ? personilList.reduce((sum, r) => sum + (Number(r.totalBiaya) || 0), 0)
        : rates.grandTotal;

      setUangHarianPerHari(pelaksanaRow?.uangHarianPerHari ?? rates.dailyRate);
      setBiayaTransport(pelaksanaRow?.biayaTransport ?? rates.transportRate);
      setJenisPenginapan(pelaksanaRow?.jenisPenginapan ?? rates.lodgingType);
      setBiayaPenginapan(pelaksanaRow?.biayaPenginapan ?? rates.lodgingCost);
      setBiayaLainLain(pelaksanaRow?.biayaLainLain ?? rates.otherCost);
      setAkunUangHarian(resolvedUh);
      setAkunTransport(resolvedTr);
      setAkunPenginapan(resolvedPg);
      setRincianPersonil(personilList);

      const chosenPpkName =
        satkerPpkResult.hasMultipleExplicitPpk && activeChosenPpk
          ? activeChosenPpk.nama
          : currentUser.nama;
      lpjPayload = {
        ...(currentSpd.keuangan || {}),
        nomorKwitansi,
        tanggalKwitansi,
        uangHarianPerHari: pelaksanaRow?.uangHarianPerHari ?? rates.dailyRate,
        totalUangHarian: pelaksanaRow?.totalUangHarian ?? rates.totalDaily,
        biayaTransport: pelaksanaRow?.biayaTransport ?? rates.transportRate,
        jenisPenginapan: pelaksanaRow?.jenisPenginapan ?? rates.lodgingType,
        biayaPenginapan: pelaksanaRow?.biayaPenginapan ?? rates.lodgingCost,
        biayaLainLain: pelaksanaRow?.biayaLainLain ?? rates.otherCost,
        totalBiaya: combinedTotal,
        terbilang: terbilang(combinedTotal),
        daftarRiil,
        totalRiil,
        catatanKeuangan,
        akunUangHarian: resolvedUh,
        akunTransport: resolvedTr,
        akunPenginapan:
          (pelaksanaRow?.jenisPenginapan ?? rates.lodgingType) !== 'TIDAK_MENGINAP'
            ? resolvedPg
            : undefined,
        rincianPerPersonil: hasFollowers ? personilList : undefined,
        ppkValidasiPembayaran: false,
        bendaharaVerified: false,
        statusVerifikasi: targetVerif,
        diverifikasiOleh: chosenPpkName,
        tanggalVerifikasi: today,
        catatanVerifikasi: catatanVerifikasi.trim() || defaultNote,
      };
      spdOverrides = {
        kodeSatker: spdSatker,
        namaKegiatan: matchedKeg?.namaKegiatan || activeNamaKegiatan,
        ...(matchedKeg
          ? {
              sumberAnggaran: `DIPA ${matchedKeg.namaSatker || 'Kantor Kemenag Kab. Lebak'} TA ${matchedKeg.tahunAnggaran || '2026'}`,
              instansiPembeban: matchedKeg.namaSatker || currentSpd.instansiPembeban,
            }
          : {}),
        kodeAkun: resolvedUh,
        akunUangHarian: resolvedUh,
        akunTransport: resolvedTr,
        akunPenginapan:
          (pelaksanaRow?.jenisPenginapan ?? rates.lodgingType) !== 'TIDAK_MENGINAP'
            ? resolvedPg
            : undefined,
      };
    } else {
      lpjPayload = {
        ...buildBaseKeuanganPayload(targetVerif),
        totalBiaya: 0,
        ppkValidasiPembayaran: false,
        bendaharaVerified: false,
        catatanVerifikasi: catatanVerifikasi.trim() || defaultNote,
      };
    }

    // Tahap 1: Setujui SPD -> DISETUJUI; Dikembalikan / Tolak SPD oleh PPK -> PERBAIKI_SPD (Dikembalikan ke Operator/Pelaksana SPD)
    const nextSpdStatus: PerjalananDinas['status'] =
      decision === 'DISETUJUI' ? 'DISETUJUI' : 'PERBAIKI_SPD';

    const ppkOverride =
      satkerPpkResult.hasMultipleExplicitPpk && activeChosenPpk
        ? {
            ppkId: activeChosenPpk.id,
            namaPpk: activeChosenPpk.nama,
            nipPpk: activeChosenPpk.nip,
            jabatanPpk: `${activeChosenPpk.jabatan} (${activeChosenPpk.satuanKerja})`,
          }
        : undefined;

    setStatusVerifikasi(targetVerif);
    onSaveLpjAndVerifikasi(currentSpd.id, lpjPayload, nextSpdStatus, ppkOverride, spdOverrides);
    setSaveMessage(
      decision === 'DISETUJUI'
        ? `Tahap 1 selesai: SPD No. ${currentSpd.nomorSpd} berstatus Disetujui PPK. Silakan periksa rincian biaya pada Tahap 2 lalu klik "Validasi PPK & Kirim ke Bendahara".`
        : decision === 'DIKEMBALIKAN'
        ? `SPD No. ${currentSpd.nomorSpd} dikembalikan ke Operator/Pelaksana SPD untuk perbaikan.`
        : `SPD No. ${currentSpd.nomorSpd} ditolak PPK dan dikembalikan ke Operator/Pelaksana SPD.`
    );
    setTimeout(() => setSaveMessage(''), 4500);
  };

  // Tahap 2: PPK Satker Validasi Biaya & Kirim ke Bendahara Satker
  const handlePpkValidateAndSendToBendahara = () => {
    if (!currentSpd) return;
    if (isPpkValidated) return;
    if (isPpkMismatch) {
      setSaveMessage(
        `Validasi PPK Satker ${spdSatker} hanya dapat diproses oleh PPK Satker ${spdSatker}.`
      );
      return;
    }
    if (!isSpdApprovedByPpk(currentSpd)) {
      setSaveMessage('SPD harus disetujui pada Tahap 1 terlebih dahulu sebelum divalidasi & dikirim ke Bendahara.');
      return;
    }
    const targetSpdId = currentSpd.id;
    const today = new Date().toISOString().split('T')[0];
    const chosenPpkName =
      satkerPpkResult.hasMultipleExplicitPpk && activeChosenPpk
        ? activeChosenPpk.nama
        : currentUser.nama;
    const lpjPayload = {
      ...buildBaseKeuanganPayload('MENUNGGU_VERIFIKASI'),
      ppkValidasiPembayaran: true,
      ppkValidasiOleh: chosenPpkName,
      ppkValidasiTanggal: today,
      bendaharaVerified: false,
      catatanVerifikasi:
        catatanVerifikasi.trim() ||
        `Tahap 2 selesai: Divalidasi oleh PPK Satker ${spdSatker}; dikirim ke Bendahara Pengeluaran Satker ${spdSatker}.`,
    };

    const ppkOverride =
      satkerPpkResult.hasMultipleExplicitPpk && activeChosenPpk
        ? {
            ppkId: activeChosenPpk.id,
            namaPpk: activeChosenPpk.nama,
            nipPpk: activeChosenPpk.nip,
            jabatanPpk: `${activeChosenPpk.jabatan} (${activeChosenPpk.satuanKerja})`,
          }
        : undefined;

    setStatusVerifikasi('MENUNGGU_VERIFIKASI');
    onSaveLpjAndVerifikasi(
      targetSpdId,
      lpjPayload,
      'MENUNGGU_BENDAHARA',
      ppkOverride,
      buildSpdBudgetOverrides()
    );
    setSaveMessage(
      `Usulan SPD No. ${currentSpd.nomorSpd} telah divalidasi PPK dan dikirim ke halaman Verifikasi & Validasi Bendahara Satker ${spdSatker}.`
    );
    focusSpdQueueRow(targetSpdId);
    setTimeout(() => setSaveMessage(''), 5000);
  };

  // Tahap 3: Bendahara Pengeluaran Satker memeriksa & menyetujui rincian biaya
  const handleBendaharaVerify = () => {
    if (!currentSpd) return;
    if (isBendaharaApproved) return;
    if (isBendaharaMismatch) {
      setSaveMessage(
        `Pembayaran SPD Satker ${spdSatker} hanya dapat diproses oleh Bendahara Pengeluaran Satker ${spdSatker}.`
      );
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const lpjPayload = {
      ...buildBaseKeuanganPayload('TERVALIDASI'),
      ppkValidasiPembayaran: true,
      bendaharaVerified: true,
      bendaharaVerifiedOleh: currentUser.nama,
      bendaharaVerifiedTanggal: today,
      catatanVerifikasi:
        catatanVerifikasi.trim() ||
        `Rincian biaya diperiksa & disetujui oleh Bendahara Pengeluaran Satker ${spdSatker} (${currentUser.nama}).`,
    };

    setStatusVerifikasi('TERVALIDASI');
    onSaveLpjAndVerifikasi(
      currentSpd.id,
      lpjPayload,
      'DISETUJUI_BENDAHARA',
      undefined,
      buildSpdBudgetOverrides()
    );
    setSaveMessage(
      currentSpd.laporan
        ? `SPD No. ${currentSpd.nomorSpd} disetujui Bendahara dan Laporan SPD sudah Selesai. Cetak Kwitansi, Daftar Riil, dan Nominatif kini aktif.`
        : `SPD No. ${currentSpd.nomorSpd} disetujui Bendahara. Menunggu Pegawai/Operator mengisi Laporan SPD hingga berstatus Selesai untuk mengaktifkan cetak pembayaran.`
    );
    setTimeout(() => setSaveMessage(''), 5500);
  };

  const submitVerifikasi = (targetVerifStatus: StatusVerifikasiBiaya) => {
    if (!currentSpd) return;
    if ((isBendaharaMode && isBendaharaMismatch) || (isPpkMode && isPpkMismatch)) {
      setSaveMessage(
        `SPD Satker ${spdSatker} hanya dapat diproses oleh pejabat berwenang Satker ${spdSatker}.`
      );
      return;
    }

    const lpjPayload = {
      ...buildBaseKeuanganPayload(targetVerifStatus),
      ...(targetVerifStatus === 'PERLU_REVISI'
        ? { ppkValidasiPembayaran: false, bendaharaVerified: false }
        : {
            ppkValidasiPembayaran: isBendaharaMode
              ? true
              : Boolean(currentSpd.keuangan?.ppkValidasiPembayaran),
          }),
      catatanVerifikasi:
        catatanVerifikasi.trim() ||
        (targetVerifStatus === 'PERLU_REVISI'
          ? 'Mohon lengkapi bukti pengeluaran riil / laporan.'
          : 'Rincian biaya perjalanan dinas disimpan sementara.'),
    };

    const nextSpdStatus: PerjalananDinas['status'] =
      targetVerifStatus === 'PERLU_REVISI'
        ? isPpkMode
          ? 'PERBAIKI_SPD'
          : 'DIKEMBALIKAN'
        : currentSpd.status;

    setStatusVerifikasi(targetVerifStatus);
    onSaveLpjAndVerifikasi(
      currentSpd.id,
      lpjPayload,
      nextSpdStatus,
      undefined,
      buildSpdBudgetOverrides()
    );
    setSaveMessage(
      targetVerifStatus === 'PERLU_REVISI'
        ? 'Berkas dikembalikan untuk revisi kelengkapan biaya/dokumen.'
        : 'Perubahan rincian biaya SPD berhasil disimpan.'
    );
    setTimeout(() => setSaveMessage(''), 4000);
  };

  const handleMarkRowLunasBayar = (spd: PerjalananDinas) => {
    setCurrentSpdId(spd.id);
    syncFromSpd(spd);
    if (isBendaharaMismatch) {
      setSaveMessage(
        `Pembayaran SPD Satker ${spdSatker} hanya dapat diproses oleh Bendahara Pengeluaran Satker ${spdSatker}.`
      );
      return;
    }
    if (spd.status === 'TERBAYAR') {
      setSaveMessage(`SPD No. ${spd.nomorSpd} sudah berstatus Lunas Bayar (Telah Dibayar).`);
      setTimeout(() => setSaveMessage(''), 4000);
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const rates = getInitialRatesForSpd(spd);
    const hasFollowers = (spd.pengikut?.length || 0) > 0;
    const personilList = hasFollowers ? buildInitialPersonilCosts(spd, rates) : undefined;
    const finalTotalBiaya =
      hasFollowers && personilList
        ? personilList.reduce((sum, r) => sum + (Number(r.totalBiaya) || 0), 0)
        : rates.grandTotal;
    const lpjPayload = {
      ...(spd.keuangan || {}),
      nomorKwitansi: spd.keuangan?.nomorKwitansi || nomorKwitansi,
      tanggalKwitansi: spd.keuangan?.tanggalKwitansi || spd.tanggalKembali || today,
      uangHarianPerHari: rates.dailyRate,
      totalUangHarian: rates.totalDaily,
      biayaTransport: rates.transportRate,
      jenisPenginapan: rates.lodgingType,
      biayaPenginapan: rates.lodgingCost,
      biayaLainLain: rates.otherCost,
      totalBiaya: finalTotalBiaya,
      terbilang: terbilang(finalTotalBiaya),
      daftarRiil: spd.keuangan?.daftarRiil || [],
      totalRiil: spd.keuangan?.totalRiil || 0,
      catatanKeuangan:
        spd.keuangan?.catatanKeuangan || 'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.',
      rincianPerPersonil: personilList,
      statusVerifikasi: 'TERVALIDASI' as const,
      ppkValidasiPembayaran: true,
      bendaharaVerified: true,
      bendaharaVerifiedOleh: spd.keuangan?.bendaharaVerifiedOleh || currentUser.nama,
      bendaharaVerifiedTanggal: spd.keuangan?.bendaharaVerifiedTanggal || today,
      tanggalPembayaran: spd.keuangan?.tanggalPembayaran || today,
      catatanVerifikasi:
        spd.keuangan?.catatanVerifikasi ||
        `SPD No. ${spd.nomorSpd} dinyatakan Lunas Bayar pada ${today}.`,
    };
    setStatusVerifikasi('TERVALIDASI');
    onSaveLpjAndVerifikasi(spd.id, lpjPayload, 'TERBAYAR');
    setSaveMessage(`SPD No. ${spd.nomorSpd} berhasil ditetapkan sebagai SPD Lunas Bayar.`);
    setTimeout(() => setSaveMessage(''), 4500);
  };

  const openReasonModal = (spd: PerjalananDinas, action: PendingDecisionAction) => {
    const targetSatker = resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList);
    if (isBendahara && targetSatker !== activeSatker) {
      setSaveMessage(
        `Pembayaran SPD Satker ${targetSatker} hanya dapat diproses oleh Bendahara Pengeluaran Satker ${targetSatker}.`
      );
      return;
    }
    if (spd.id !== currentSpd?.id) {
      setCurrentSpdId(spd.id);
      syncFromSpd(spd);
    }
    setReasonText('');
    setReasonError('');
    setReasonModal({ spd, action });
  };

  const handleConfirmReasonModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonModal) return;
    const trimmed = reasonText.trim();
    if (!trimmed) {
      setReasonError('Harap isi alasan, keterangan, atau arahan terlebih dahulu.');
      return;
    }

    const { spd, action } = reasonModal;
    const today = new Date().toISOString().split('T')[0];
    const rates = getInitialRatesForSpd(spd);
    const isCurrent = spd.id === currentSpd?.id;
    const targetVerif: StatusVerifikasiBiaya = 'PERLU_REVISI';

    const isPpkReturnOrReject =
      isPpkMode && (action === 'DIKEMBALIKAN' || action === 'DITOLAK');
    const nextSpdStatus: PerjalananDinas['status'] = isPpkReturnOrReject ? 'PERBAIKI_SPD' : action;
    const savedCatatan =
      isPpkReturnOrReject && action === 'DITOLAK'
        ? `Ditolak PPK (dikembalikan ke Operator/Pelaksana SPD): ${trimmed}`
        : trimmed;

    const lpjPayload = {
      ...(spd.keuangan || {}),
      nomorKwitansi: isCurrent ? nomorKwitansi : spd.keuangan?.nomorKwitansi || nomorKwitansi,
      tanggalKwitansi: isCurrent
        ? tanggalKwitansi
        : spd.keuangan?.tanggalKwitansi || spd.tanggalKembali || today,
      uangHarianPerHari: isCurrent ? uangHarianPerHari : rates.dailyRate,
      totalUangHarian: isCurrent ? totalUangHarian : rates.totalDaily,
      biayaTransport: isCurrent ? biayaTransport : rates.transportRate,
      jenisPenginapan: isCurrent ? jenisPenginapan : rates.lodgingType,
      biayaPenginapan: isCurrent ? biayaPenginapan : rates.lodgingCost,
      biayaLainLain: isCurrent ? biayaLainLain : rates.otherCost,
      totalBiaya: 0,
      terbilang: isCurrent ? terbilangRupiah : spd.keuangan?.terbilang || terbilang(rates.grandTotal),
      daftarRiil: isCurrent ? daftarRiil : spd.keuangan?.daftarRiil || [],
      totalRiil: isCurrent ? totalRiil : spd.keuangan?.totalRiil || 0,
      catatanKeuangan: isCurrent
        ? catatanKeuangan
        : spd.keuangan?.catatanKeuangan || 'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.',
      statusVerifikasi: targetVerif,
      diverifikasiOleh: currentUser.nama,
      tanggalVerifikasi: today,
      ppkValidasiPembayaran: false,
      bendaharaVerified: false,
      catatanVerifikasi: savedCatatan,
    };

    setStatusVerifikasi(targetVerif);
    setCatatanVerifikasi(savedCatatan);
    onSaveLpjAndVerifikasi(spd.id, lpjPayload, nextSpdStatus);
    setReasonModal(null);
    setReasonText('');
    setReasonError('');

    const actionMessageMap: Record<PendingDecisionAction, string> = {
      DIKEMBALIKAN: isPpkMode
        ? `SPD No. ${spd.nomorSpd} dikembalikan ke Operator/Pelaksana SPD. Alasan/arahan: "${trimmed}"`
        : `SPD No. ${spd.nomorSpd} dikembalikan ke PPK untuk perbaikan. Alasan/arahan: "${trimmed}"`,
      DITOLAK: isPpkMode
        ? `SPD No. ${spd.nomorSpd} ditolak PPK dan status diubah menjadi Dikembalikan ke Operator/Pelaksana SPD. Alasan/keterangan: "${trimmed}"`
        : `SPD No. ${spd.nomorSpd} ditolak. Alasan/keterangan: "${trimmed}"`,
    };
    setSaveMessage(actionMessageMap[action]);
    setTimeout(() => setSaveMessage(''), 5500);
  };

  const handleRevisiRow = (spd: PerjalananDinas) => {
    const targetSatker = resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList);
    if (isBendahara && targetSatker !== activeSatker) {
      setSaveMessage(
        `Pembayaran SPD Satker ${targetSatker} hanya dapat diproses oleh Bendahara Pengeluaran Satker ${targetSatker}.`
      );
      return;
    }

    setCurrentSpdId(spd.id);
    syncFromSpd(spd);

    const rates = getInitialRatesForSpd(spd);
    const hasFollowers = (spd.pengikut?.length || 0) > 0;
    const existingPersonil = spd.keuangan?.rincianPerPersonil;
    const personilList =
      existingPersonil && existingPersonil.length > 0
        ? existingPersonil
        : hasFollowers
        ? buildInitialPersonilCosts(spd, rates)
        : undefined;
    const computedTotal =
      spd.keuangan?.totalBiaya ??
      (hasFollowers && personilList
        ? personilList.reduce((sum, r) => sum + (Number(r.totalBiaya) || 0), 0)
        : rates.grandTotal);

    const lpjPayload = {
      ...(spd.keuangan || {}),
      nomorKwitansi: spd.keuangan?.nomorKwitansi || nomorKwitansi,
      tanggalKwitansi:
        spd.keuangan?.tanggalKwitansi || spd.tanggalKembali || new Date().toISOString().split('T')[0],
      uangHarianPerHari: spd.keuangan?.uangHarianPerHari ?? rates.dailyRate,
      totalUangHarian: spd.keuangan?.totalUangHarian ?? rates.totalDaily,
      biayaTransport: spd.keuangan?.biayaTransport ?? rates.transportRate,
      jenisPenginapan: spd.keuangan?.jenisPenginapan ?? rates.lodgingType,
      biayaPenginapan: spd.keuangan?.biayaPenginapan ?? rates.lodgingCost,
      biayaLainLain: spd.keuangan?.biayaLainLain ?? rates.otherCost,
      totalBiaya: computedTotal,
      terbilang: spd.keuangan?.terbilang || terbilang(computedTotal),
      daftarRiil: spd.keuangan?.daftarRiil || [],
      totalRiil: spd.keuangan?.totalRiil || 0,
      catatanKeuangan:
        spd.keuangan?.catatanKeuangan ||
        'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.',
      rincianPerPersonil: personilList,
      statusVerifikasi: 'MENUNGGU_VERIFIKASI' as const,
      ppkValidasiPembayaran: true,
      bendaharaVerified: false,
      bendaharaVerifiedOleh: undefined,
      bendaharaVerifiedTanggal: undefined,
      tanggalPembayaran: undefined,
      catatanVerifikasi:
        spd.keuangan?.catatanVerifikasi ||
        `Verifikasi Bendahara untuk SPD No. ${spd.nomorSpd} dibuka kembali (Revisi) oleh ${currentUser.nama}.`,
    };

    setStatusVerifikasi('MENUNGGU_VERIFIKASI');
    onSaveLpjAndVerifikasi(spd.id, lpjPayload, 'MENUNGGU_BENDAHARA');
    setSaveMessage(
      `Revisi diaktifkan untuk SPD No. ${spd.nomorSpd}. Tombol aksi dan form isian rincian biaya kini aktif kembali.`
    );
    setTimeout(() => setSaveMessage(''), 5000);
  };

  const isLaporanSelesai = Boolean(currentSpd?.laporan);
  const isTerbayar = currentSpd?.status === 'TERBAYAR';
  const isBendaharaApproved =
    currentSpd?.status === 'DISETUJUI_BENDAHARA' ||
    isTerbayar ||
    Boolean(currentSpd?.keuangan?.bendaharaVerified);
  const isPpkValidated = Boolean(
    currentSpd?.keuangan?.ppkValidasiPembayaran ||
      currentSpd?.status === 'MENUNGGU_BENDAHARA' ||
      currentSpd?.status === 'DISETUJUI_BENDAHARA' ||
      currentSpd?.status === 'TERBAYAR'
  );
  const isFormRincianDisabled = isBendaharaMode
    ? isTerbayar || isBendaharaApproved || isBendaharaMismatch
    : isTerbayar || isBendaharaApproved || isPpkValidated || isPpkMismatch;
  const canBendaharaPrintPayment =
    isBendaharaMode && isBendaharaApproved && isLaporanSelesai && !isBendaharaMismatch;
  const isPaymentPrintDisabled = !canBendaharaPrintPayment;

  const getPpkBucket = (s: PerjalananDinas): StatusVerifikasiBiaya => {
    if (
      s.status === 'DIKEMBALIKAN' ||
      s.status === 'DITOLAK' ||
      s.status === 'PERBAIKI_SPD' ||
      s.keuangan?.statusVerifikasi === 'PERLU_REVISI'
    ) {
      return 'PERLU_REVISI';
    }
    if (isSpdSentToBendahara(s)) return 'TERVALIDASI';
    return 'MENUNGGU_VERIFIKASI';
  };

  // Summary counts for verification queue
  const queueList = scopedSpdList.filter((s) => {
    const vStatus = isPpkMode
      ? getPpkBucket(s)
      : s.keuangan?.statusVerifikasi || 'MENUNGGU_VERIFIKASI';
    const matchStatus = filterStatus === 'ALL' || vStatus === filterStatus;
    const q = searchTerm.trim().toLowerCase();
    const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
    const matchSearch =
      !q ||
      s.nomorSpd.toLowerCase().includes(q) ||
      s.namaPegawai.toLowerCase().includes(q) ||
      s.keKabKota.toLowerCase().includes(q) ||
      (s.namaPpk || '').toLowerCase().includes(q) ||
      spdPpkUnit.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const totalItems = queueList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedQueue = queueList.slice(startIndex, startIndex + pageSize);
  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalItems);

  const updateFilter = (patch: Partial<VerifikasiFilterState>, resetPage = true) => {
    setFilterState({
      ...filterState,
      ...patch,
      currentPage: resetPage ? 1 : patch.currentPage ?? safePage,
    });
  };

  const countMenunggu = isPpkMode
    ? scopedSpdList.filter((s) => getPpkBucket(s) === 'MENUNGGU_VERIFIKASI').length
    : scopedSpdList.filter(
        (s) =>
          (!s.keuangan?.statusVerifikasi || s.keuangan.statusVerifikasi === 'MENUNGGU_VERIFIKASI') &&
          s.status !== 'DISETUJUI_BENDAHARA' &&
          s.status !== 'TERBAYAR'
      ).length;
  const countValid = isPpkMode
    ? scopedSpdList.filter((s) => getPpkBucket(s) === 'TERVALIDASI').length
    : scopedSpdList.filter(
        (s) =>
          s.keuangan?.statusVerifikasi === 'TERVALIDASI' ||
          s.status === 'DISETUJUI_BENDAHARA' ||
          s.status === 'TERBAYAR'
      ).length;
  const countRevisi = isPpkMode
    ? scopedSpdList.filter((s) => getPpkBucket(s) === 'PERLU_REVISI').length
    : scopedSpdList.filter((s) => s.keuangan?.statusVerifikasi === 'PERLU_REVISI').length;

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="bento-card px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 leading-tight">
            {isPpkMode
              ? 'Verifikasi & Validasi PPK'
              : 'Verifikasi & Validasi Bendahara'}
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isPpkMode
              ? 'Persetujuan usulan SPD serta pemeriksaan rincian biaya dan pembebanan akun Satker sebelum dikirim ke Bendahara.'
              : 'Pemeriksaan rincian biaya, persetujuan Bendahara, penetapan Lunas Bayar, dan pencetakan dokumen pembayaran.'}
          </p>
        </div>

        {currentSpd && isBendaharaMode && (
          <div className="flex flex-col lg:items-end gap-1 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isPaymentPrintDisabled}
                onClick={() => onPrintDocument('kwitansi', currentSpd.id)}
                title={
                  isPaymentPrintDisabled
                    ? 'Aktif setelah Bendahara menyetujui rincian biaya dan Laporan SPD berstatus Selesai'
                    : 'Cetak Kwitansi Pembayaran'
                }
                className="flex items-center gap-1 bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shadow-xs transition-colors"
              >
                {isPaymentPrintDisabled ? <Lock className="w-3 h-3" /> : <Printer className="w-3 h-3" />}
                <span>Kwitansi</span>
              </button>
              <button
                type="button"
                disabled={isPaymentPrintDisabled}
                onClick={() => onPrintDocument('rincian-lumpsum', currentSpd.id)}
                title={
                  isPaymentPrintDisabled
                    ? 'Aktif setelah Bendahara menyetujui rincian biaya dan Laporan SPD berstatus Selesai'
                    : 'Cetak Rincian Biaya Perjalanan Dinas (Lumpsum)'
                }
                className="flex items-center gap-1 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shadow-xs transition-colors"
              >
                {isPaymentPrintDisabled ? <Lock className="w-3 h-3" /> : <Printer className="w-3 h-3" />}
                <span>Rincian Lumpsum</span>
              </button>
              <button
                type="button"
                disabled={isPaymentPrintDisabled}
                onClick={() => onPrintDocument('riil', currentSpd.id)}
                title={
                  isPaymentPrintDisabled
                    ? 'Aktif setelah Bendahara menyetujui rincian biaya dan Laporan SPD berstatus Selesai'
                    : 'Cetak Daftar Pengeluaran Riil'
                }
                className="flex items-center gap-1 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors"
              >
                {isPaymentPrintDisabled ? <Lock className="w-3 h-3" /> : <Printer className="w-3 h-3" />}
                <span>Daftar Riil</span>
              </button>
              <button
                type="button"
                disabled={isPaymentPrintDisabled}
                onClick={() => onPrintDocument('nominatif', currentSpd.id)}
                title={
                  isPaymentPrintDisabled
                    ? 'Aktif setelah Bendahara menyetujui rincian biaya dan Laporan SPD berstatus Selesai'
                    : 'Cetak Daftar Nominatif'
                }
                className="flex items-center gap-1 bg-yellow-600 hover:bg-yellow-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors"
              >
                {isPaymentPrintDisabled ? <Lock className="w-3 h-3" /> : <FileSpreadsheet className="w-3 h-3" />}
                <span>Nominatif</span>
              </button>
              <button
                type="button"
                disabled={isPaymentPrintDisabled}
                onClick={() => onPrintDocument('nominatif-kolektif', currentSpd.id)}
                title={
                  isPaymentPrintDisabled
                    ? 'Aktif setelah Bendahara menyetujui rincian biaya dan Laporan SPD berstatus Selesai'
                    : 'Cetak Daftar Nominatif Kolektif (Gabungan SPD per No. Surat Tugas)'
                }
                className="flex items-center gap-1 bg-amber-700 hover:bg-amber-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors"
              >
                {isPaymentPrintDisabled ? <Lock className="w-3 h-3" /> : <FileSpreadsheet className="w-3 h-3" />}
                <span>Nominatif ST</span>
              </button>
            </div>
            {isPaymentPrintDisabled && (
              <span className="text-[10px] text-amber-700 font-medium">
                {!isBendaharaApproved
                  ? 'Cetak terkunci: lakukan Verifikasi & Setuju Bendahara terlebih dahulu.'
                  : 'Cetak terkunci: menunggu Pegawai/Operator menyelesaikan Laporan SPD.'}
              </span>
            )}
          </div>
        )}

        {currentSpd && isPpkMode && (
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                isPpkValidated
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : isSpdApprovedByPpk(currentSpd)
                  ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {isPpkValidated ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Terkirim ke Bendahara</span>
                </>
              ) : isSpdApprovedByPpk(currentSpd) ? (
                <>
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Tahap 2 · Pemeriksaan Biaya PPK</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Tahap 1 · Persetujuan Usulan SPD</span>
                </>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Slim Status Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="bento-card px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 font-medium block truncate">
              {isPpkMode ? 'Menunggu Proses PPK' : 'Menunggu Verifikasi Bendahara'}
            </span>
            <div className="text-xl font-bold font-mono text-amber-600 leading-tight mt-0.5 tabular-nums">
              {countMenunggu}
            </div>
          </div>
          <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        </div>
        <div className="bento-card px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 font-medium block truncate">
              {isPpkMode ? 'Terkirim ke Bendahara / Selesai' : 'Disetujui Bendahara / Lunas'}
            </span>
            <div className="text-xl font-bold font-mono text-emerald-700 leading-tight mt-0.5 tabular-nums">
              {countValid}
            </div>
          </div>
          <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div className="bento-card px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 font-medium block truncate">
              {isPpkMode ? 'Dikembalikan / Ditolak' : 'Dikembalikan / Perlu Revisi'}
            </span>
            <div className="text-xl font-bold font-mono text-red-600 leading-tight mt-0.5 tabular-nums">
              {countRevisi}
            </div>
          </div>
          <div className="p-2 bg-red-50 text-red-600 rounded-lg shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Antrean Verifikasi Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari No. SPD atau nama pelaksana..."
              value={searchTerm}
              onChange={(e) => updateFilter({ searchTerm: e.target.value })}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isAdmin && (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Satker:</span>
                <select
                  aria-label="Filter Kode Satker"
                  value={adminSatkerFilter}
                  onChange={(e) => {
                    setAdminSatkerFilter(e.target.value);
                    setPpkUnitFilter('ALL');
                    updateFilter({ currentPage: 1 }, false);
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800"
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
            {isPpkMode && (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Unit Kerja PPK:</span>
                <select
                  aria-label="Filter Unit Kerja PPK SPD"
                  value={effectivePpkUnitFilter}
                  disabled={isPpkUnitScoped}
                  onChange={(e) => {
                    setPpkUnitFilter(e.target.value);
                    updateFilter({ currentPage: 1 }, false);
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 max-w-[230px] disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {!isPpkUnitScoped && <option value="ALL">Semua Unit Kerja</option>}
                  {ppkUnitOptions.map((uk) => (
                    <option key={uk} value={uk}>
                      {uk}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Filter Status:</span>
              <select
                aria-label="Filter Status Verifikasi"
                value={filterStatus}
                onChange={(e) =>
                  updateFilter({ filterStatus: e.target.value as 'ALL' | StatusVerifikasiBiaya })
                }
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800"
              >
                <option value="ALL">Semua Berkas</option>
                <option value="MENUNGGU_VERIFIKASI">
                  {isPpkMode ? 'Menunggu Proses PPK' : 'Menunggu Verifikasi Bendahara'}
                </option>
                <option value="TERVALIDASI">
                  {isPpkMode ? 'Sudah Divalidasi & Dikirim ke Bendahara' : 'Disetujui Bendahara / Lunas'}
                </option>
                <option value="PERLU_REVISI">
                  {isPpkMode ? 'Dikembalikan / Ditolak' : 'Dikembalikan / Perlu Revisi'}
                </option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase text-[11px]">
                <th className="py-2.5 px-4 w-10">No</th>
                <th className="py-2.5 px-4">No. SPD</th>
                <th className="py-2.5 px-4">Pegawai & Unit Kerja</th>
                <th className="py-2.5 px-4">Tujuan & Lama</th>
                <th className="py-2.5 px-4">Total Diajukan</th>
                <th className="py-2.5 px-4">Tahap & Laporan</th>
                <th className="py-2.5 px-4 text-center">Pilih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedQueue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    {isBendaharaMode
                      ? 'Belum ada usulan SPD yang selesai divalidasi oleh PPK Satker untuk diperiksa Bendahara.'
                      : 'Tidak ada data SPD yang sesuai kriteria pencarian.'}
                  </td>
                </tr>
              ) : (
                paginatedQueue.map((spd, idx) => {
                  const isSelected = spd.id === currentSpd?.id;
                  const stageBadge = SPD_STATUS_BADGE[spd.status] || SPD_STATUS_BADGE.DRAFT;
                  return (
                    <tr
                      key={spd.id}
                      ref={(el) => {
                        spdRowRefs.current[spd.id] = el;
                      }}
                      tabIndex={-1}
                      aria-selected={isSelected}
                      onClick={() => handleSelectSpd(spd.id)}
                      className={`cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#006837] ${
                        isSelected
                          ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-400'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {startIndex + idx + 1}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-bold text-slate-900">{spd.nomorSpd}</div>
                        <span className="inline-block mt-0.5 text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                          Satker {resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{spd.namaPegawai}</div>
                        <div className="text-[11px] text-slate-500">{spd.unitKerja}</div>
                        {(() => {
                          const spdPpkUnit = resolveSpdPpkUnitKerja(spd, pejabatList, userList);
                          return (
                            spdPpkUnit &&
                            !matchesUnitKerja(spdPpkUnit, spd.unitKerja) && (
                              <div className="text-[10px] font-medium text-indigo-700 mt-0.5">
                                Beban PPK: {spdPpkUnit}
                              </div>
                            )
                          );
                        })()}
                        {spd.pengikut && spd.pengikut.length > 0 && (
                          <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                            <Users className="w-2.5 h-2.5" />
                            +{spd.pengikut.length} Pengikut
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-800">{spd.keKabKota}</div>
                        <div className="text-[11px] text-slate-500">
                          {spd.lamaHari} Hari ({formatTanggalIndo(spd.tanggalBerangkat)})
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                        {isSpdApprovedByPpk(spd) ? (
                          formatRupiah(spd.keuangan?.totalBiaya || 0)
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-sans text-[10px] font-semibold">
                            <Clock className="w-3 h-3" />
                            Belum disetujui PPK
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 space-y-1">
                        <div>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${stageBadge.className}`}
                          >
                            {stageBadge.label}
                          </span>
                        </div>
                        <div className="text-[10px]">
                          Laporan:{' '}
                          <span
                            className={`font-semibold ${
                              spd.laporan ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {spd.laporan ? 'Selesai' : 'Belum Diisi'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingSpd(spd);
                            }}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            title="Lihat detail perjalanan dinas SPD"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Lihat SPD</span>
                          </button>

                          {isBendaharaMode &&
                          (spd.status === 'DISETUJUI_BENDAHARA' || spd.status === 'TERBAYAR') ? (
                            <>
                              {Boolean(spd.laporan) ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMarkRowLunasBayar(spd);
                                  }}
                                  className={`px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                                    isSelected
                                      ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  }`}
                                  title={
                                    spd.status === 'TERBAYAR'
                                      ? 'SPD sudah Lunas Bayar'
                                      : 'Tetapkan sebagai SPD Lunas Bayar'
                                  }
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>SPD Lunas Bayar</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectSpd(spd.id);
                                  }}
                                  className={`px-2 py-1 rounded-md text-[11px] font-semibold ${
                                    isSelected
                                      ? 'bg-[#006837] text-white'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                  }`}
                                >
                                  {isSelected ? 'Sedang Diperiksa' : 'Periksa'}
                                </button>
                              )}
                              {canBendaharaVerify && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRevisiRow(spd);
                                  }}
                                  className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                                  title="Aktifkan kembali form & tombol verifikasi Bendahara untuk record SPD ini"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Revisi</span>
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectSpd(spd.id);
                              }}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold ${
                                isSelected
                                  ? 'bg-[#006837] text-white'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {isSelected ? 'Sedang Diperiksa' : 'Periksa'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600">Tampilkan:</span>
              <select
                aria-label="Jumlah baris Verifikasi SPD per halaman"
                value={pageSize}
                onChange={(e) =>
                  updateFilter({ pageSize: Number(e.target.value) as 10 | 25 | 50 })
                }
                className="bg-white border border-slate-300 rounded-md px-2 py-1 font-mono font-semibold text-slate-800 focus:ring-1 focus:ring-emerald-600"
              >
                <option value={10}>10 baris</option>
                <option value={25}>25 baris</option>
                <option value={50}>50 baris</option>
              </select>
            </div>
            <span className="text-slate-600">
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
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev page</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => updateFilter({ currentPage: safePage + 1 }, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <span>Next page</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {saveMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* Detail Verifikasi & Perhitungan Biaya */}
      {currentSpd && (
        <div className="space-y-3.5">
          {/* Indikator Alur 3 Tahap Verifikasi & Validasi SPD */}
          <div className="bento-card px-4 py-2.5">
            <div
              className={`flex flex-wrap items-center justify-between gap-2 ${
                showAlurVerifikasi ? 'mb-3' : ''
              }`}
            >
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Alur Verifikasi &amp; Validasi SPD (3 Tahap &middot; Satker {spdSatker})
              </div>
              <button
                type="button"
                onClick={() => setShowAlurVerifikasi((prev) => !prev)}
                aria-expanded={showAlurVerifikasi}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title={
                  showAlurVerifikasi
                    ? 'Minimize tampilan alur verifikasi'
                    : 'Maximize tampilan alur verifikasi'
                }
              >
                {showAlurVerifikasi ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            {showAlurVerifikasi && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div
                  className={`p-3 rounded-lg border flex items-start justify-between gap-2 ${
                    isSpdApprovedByPpk(currentSpd)
                      ? 'bg-emerald-50 border-emerald-200'
                      : currentSpd.status === 'PERBAIKI_SPD' ||
                        currentSpd.status === 'DIKEMBALIKAN' ||
                        currentSpd.status === 'DITOLAK'
                      ? 'bg-orange-50 border-orange-200'
                      : 'bg-indigo-50 border-indigo-200'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      Tahap 1 &middot; Persetujuan Usulan SPD (PPK)
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Persetujuan dokumen SPD (Setujui / Dikembalikan / Tolak) agar cetak SPD &amp; Laporan aktif.
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded font-semibold text-[11px] bg-white border border-slate-200 text-slate-800">
                    {isSpdApprovedByPpk(currentSpd)
                      ? 'Disetujui PPK'
                      : currentSpd.status === 'PERBAIKI_SPD' ||
                        (isPpkMode && currentSpd.status === 'DITOLAK')
                      ? 'Dikembalikan ke Operator/Pelaksana SPD'
                      : currentSpd.status === 'DIKEMBALIKAN'
                      ? 'Dikembalikan Ke PPK'
                      : currentSpd.status === 'DITOLAK'
                      ? 'Ditolak'
                      : 'Menunggu PPK'}
                  </span>
                </div>

                <div
                  className={`p-3 rounded-lg border flex items-start justify-between gap-2 ${
                    isPpkValidated
                      ? 'bg-emerald-50 border-emerald-200'
                      : isSpdApprovedByPpk(currentSpd)
                      ? 'bg-indigo-50 border-indigo-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      Tahap 2 &middot; Pemeriksaan Biaya &amp; Validasi PPK
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Pemilihan kegiatan &amp; akun DIPA Satker, pemeriksaan biaya, lalu kirim ke Bendahara.
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded font-semibold text-[11px] bg-white border border-slate-200 text-slate-800">
                    {isPpkValidated
                      ? 'Terkirim ke Bendahara'
                      : isSpdApprovedByPpk(currentSpd)
                      ? 'Siap Diperiksa PPK'
                      : 'Menunggu Tahap 1'}
                  </span>
                </div>

                <div
                  className={`p-3 rounded-lg border flex items-start justify-between gap-2 ${
                    currentSpd.status === 'TERBAYAR'
                      ? 'bg-emerald-50 border-emerald-200'
                      : currentSpd.status === 'DISETUJUI_BENDAHARA'
                      ? 'bg-teal-50 border-teal-200'
                      : isPpkValidated
                      ? 'bg-sky-50 border-sky-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      Tahap 3 &middot; Verifikasi &amp; Pembayaran (Bendahara)
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Verifikasi akhir rincian biaya, pencetakan dokumen pembayaran, &amp; Lunas Bayar.
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded font-semibold text-[11px] bg-white border border-slate-200 text-slate-800">
                    {currentSpd.status === 'TERBAYAR'
                      ? 'Telah Dibayar'
                      : currentSpd.status === 'DISETUJUI_BENDAHARA'
                      ? 'Disetujui Bendahara'
                      : isPpkValidated
                      ? 'Menunggu Bendahara'
                      : 'Menunggu Tahap 2'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Tahap 1: Panel Verifikasi Persetujuan Dokumen SPD oleh PPK Satker */}
          {canPpkVerify && (
            <div
              ref={tahap1PpkCardRef}
              tabIndex={-1}
              className="bento-card border-indigo-200 p-4 space-y-2.5 scroll-mt-4 focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      Tahap 1 · Verifikasi Usulan SPD oleh PPK Satker {formatSatkerOption(spdSatker)}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        (SPD_STATUS_BADGE[currentSpd.status] || SPD_STATUS_BADGE.DRAFT).className
                      }`}
                    >
                      Status Saat Ini: {(SPD_STATUS_BADGE[currentSpd.status] || SPD_STATUS_BADGE.DRAFT).label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Periksa kelengkapan usulan SPD No. <strong className="font-mono text-slate-900">{currentSpd.nomorSpd}</strong> ({currentSpd.namaPegawai}). Setujui agar Operator Satker dapat mencetak SPD serta membuka Tahap 2 Pemeriksaan Biaya PPK, atau Kembalikan / Tolak bila ada perbaikan.
                  </p>
                  {isCrossUnitPpk && (
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900">
                      <span>Unit Pelaksana: <strong>{currentSpd.unitKerja}</strong></span>
                      <span>→</span>
                      <span>Pembebanan Anggaran (Unit Kerja PPK): <strong>{currentSpdPpkUnit}</strong></span>
                    </div>
                  )}
                  {satkerPpkResult.hasMultipleExplicitPpk && (
                    <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-2 text-xs bg-indigo-50/70 border border-indigo-200 rounded-lg p-2">
                      <label className="font-semibold text-indigo-950 whitespace-nowrap">
                        Pilih Nama PPK Satker ({satkerPpkSelectOptions.length} PPK):
                      </label>
                      <select
                        aria-label="Pilih Nama PPK Satker Verifikasi"
                        disabled={isTerbayar || isPpkValidated || isPpkMismatch}
                        value={selectedVerifPpkId}
                        onChange={(e) => setSelectedVerifPpkId(e.target.value)}
                        className="w-full sm:w-auto flex-1 px-2.5 py-1 bg-white border border-indigo-300 rounded-md font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        {satkerPpkSelectOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.nama} — {opt.jabatan} ({opt.satuanKerja})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={
                      isTerbayar ||
                      isPpkValidated ||
                      isSpdApprovedByPpk(currentSpd) ||
                      isPpkMismatch
                    }
                    onClick={() => handlePpkSpdDecision('DISETUJUI')}
                    className="px-3 py-1.5 bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-xs transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Setujui SPD</span>
                  </button>
                  <button
                    type="button"
                    disabled={isTerbayar || isPpkValidated || isBendaharaApproved || isPpkMismatch}
                    onClick={() => openReasonModal(currentSpd, 'DIKEMBALIKAN')}
                    className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-orange-800 border border-orange-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Dikembalikan</span>
                  </button>
                  <button
                    type="button"
                    disabled={isTerbayar || isPpkValidated || isBendaharaApproved || isPpkMismatch}
                    onClick={() => openReasonModal(currentSpd, 'DITOLAK')}
                    className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-red-700 border border-red-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Tolak SPD</span>
                  </button>
                </div>
              </div>
              {currentSpd.keuangan?.catatanVerifikasi && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Alasan / Keterangan / Arahan Terakhir: </span>
                  <span>{currentSpd.keuangan.catatanVerifikasi}</span>
                </div>
              )}
            </div>
          )}

          {!isSpdApprovedByPpk(currentSpd) ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center space-y-2 shadow-xs">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-amber-950">
                Perhitungan Rincian Biaya & Total Diajukan Belum Aktif
              </h3>
              <p className="text-xs text-amber-800 max-w-xl mx-auto leading-relaxed">
                SPD nomor <strong className="font-mono">{currentSpd.nomorSpd}</strong> saat ini berstatus{' '}
                <strong>{(SPD_STATUS_BADGE[currentSpd.status] || SPD_STATUS_BADGE.DRAFT).label}</strong>.
                Perhitungan rincian biaya perjalanan dinas dan total biaya diajukan (PMK 119/2023) baru dapat diproses setelah PPK Satker menyetujui permohonan SPD pada Tahap 1 di atas.
              </p>
              {currentSpd.keuangan?.catatanVerifikasi && (
                <div className="mt-2 inline-block px-3 py-2 rounded-lg bg-white border border-amber-300 text-xs text-amber-950 max-w-xl">
                  <span className="font-semibold">Alasan / Arahan: </span>
                  <span>{currentSpd.keuangan.catatanVerifikasi}</span>
                </div>
              )}
            </div>
          ) : (
          <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Form Rincian Biaya (Disembunyikan jika tahap sudah Telah Dibayar) */}
            {!isTerbayar && (
            <div
              ref={pemeriksaanBiayaCardRef}
              tabIndex={-1}
              className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs scroll-mt-4 focus:outline-none focus:ring-2 focus:ring-[#006837]/60"
            >
              <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-emerald-700" />
                    <span>Pemeriksaan Rincian Biaya: {currentSpd.nomorSpd}</span>
                  </h3>
                  {bendaharaSatker && (
                    <div className="text-[11px] text-emerald-800 mt-1 font-medium">
                      Bendahara Pengeluaran Satker{' '}
                      <span className="font-mono font-bold">{spdSatker}</span>:{' '}
                      <strong>{bendaharaSatker.nama}</strong> (NIP.{' '}
                      <span className="font-mono">{bendaharaSatker.nip}</span>)
                    </div>
                  )}
                  <div className="mt-2.5 p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
                      <div className="flex-1 min-w-[260px]">
                        <label
                          htmlFor="select-nama-kegiatan"
                          className="block text-[11px] font-bold text-emerald-950 mb-1"
                        >
                          Nama Kegiatan Anggaran DIPA ({currentSpdPpkUnit || currentSpd.unitKerja} · Satker {spdSatker}):
                        </label>
                        <select
                          id="select-nama-kegiatan"
                          aria-label="Pilih Nama Kegiatan"
                          disabled={isFormRincianDisabled || availableKegiatanList.length === 0}
                          value={currentKegiatanItem?.id || ''}
                          onChange={(e) => handleSelectNamaKegiatan(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                        >
                          {availableKegiatanList.length === 0 ? (
                            <option value="">
                              {activeNamaKegiatan ||
                                `Belum ada kegiatan anggaran terdaftar untuk ${currentSpdPpkUnit || `Satker ${spdSatker}`}`}
                            </option>
                          ) : (
                            Object.entries(
                              availableKegiatanList.reduce((acc, keg) => {
                                const u = keg.unitKerja || 'Unit Lainnya';
                                if (!acc[u]) acc[u] = [];
                                acc[u].push(keg);
                                return acc;
                              }, {} as Record<string, typeof availableKegiatanList>)
                            ).map(([unitName, kegList]) => (
                              <optgroup key={unitName} label={`Unit Kerja: ${unitName}`}>
                                {kegList.map((keg) => (
                                  <option key={keg.id} value={keg.id}>
                                    {keg.namaKegiatan} (TA {keg.tahunAnggaran} | Sisa: {formatRupiah(keg.sisaAnggaran)})
                                  </option>
                                ))}
                              </optgroup>
                            ))
                          )}
                        </select>
                        {availableKegiatanList.length === 0 && (
                          <p className="text-[10px] text-amber-800 mt-1 font-medium">
                            Data kegiatan DIPA untuk unit kerja PPK {currentSpdPpkUnit || spdSatker} (Satker {spdSatker}) belum tersedia pada menu Data Anggaran.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-600 pt-1 border-t border-emerald-200/70">
                      <span>Unit Pelaksana: <strong>{currentSpd.unitKerja}</strong></span>
                      {isCrossUnitPpk && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                            Pembebanan Biaya (Unit PPK): <strong>{currentSpdPpkUnit}</strong>
                          </span>
                        </>
                      )}
                      <span>•</span>
                      <span>Satker Anggaran: <strong>{spdSatker}</strong></span>
                      <span>•</span>
                      <span className="font-mono text-emerald-900 bg-white border border-emerald-300 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                        Akun Utama {akunUangHarian || currentSpd.kodeAkun || '524111'}
                      </span>
                      {(() => {
                        const liveBeban = computePembebananFromComponents();
                        const activeAllocations = Object.entries(liveBeban).filter(([_, v]) => (v || 0) > 0);
                        if (activeAllocations.length === 0) return null;
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-emerald-100 text-emerald-900 border border-emerald-300">
                            <span className="font-sans font-bold">Beban Akun:</span>
                            {activeAllocations.map(([code, val]) => `${code}: ${formatRupiah(val || 0)}`).join(' | ')}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="font-mono text-slate-500 text-[11px]">
                    Pelaksana: {currentSpd.namaPegawai}
                  </span>
                  {hasPengikut && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      <Users className="w-3 h-3" />
                      <span>+{currentSpd.pengikut.length} Pengikut SPD</span>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                      isLaporanSelesai
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <FileCheck2 className="w-3 h-3" />
                    <span>Laporan SPD: {isLaporanSelesai ? 'Selesai' : 'Belum Diisi'}</span>
                  </span>
                </div>
              </div>

              {isFormRincianDisabled && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-center gap-2 text-[11px] font-medium">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    {isBendaharaApproved
                      ? 'Form isian pemeriksaan rincian biaya dan tombol aksi dinonaktifkan (disabled) karena SPD telah diverifikasi & disetujui Bendahara. Klik tombol Revisi pada baris data SPD jika ingin mengaktifkan kembali untuk perbaikan.'
                      : 'Form isian pemeriksaan rincian biaya dinonaktifkan (disabled) karena SPD telah divalidasi oleh PPK. Apabila diperlukan perbaikan, kembalikan berkas ke PPK terlebih dahulu.'}
                  </span>
                </div>
              )}

              {hasPengikut && (
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-[11px] text-sky-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold">SPD Berangkat Bersama Pengikut ({currentSpd.pengikut.length} Orang):</span>{' '}
                    <span>
                      Rincian biaya Pelaksana Utama di bawah otomatis tersinkron dengan Tabel Data Pelaksana &amp; Pengikut di bagian bawah. Anda dapat mengedit biaya per orang secara terpisah pada tabel tersebut.
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nomor Bukti Kuitansi
                  </label>
                  <input
                    type="text"
                    disabled={isFormRincianDisabled}
                    value={nomorKwitansi}
                    onChange={(e) => setNomorKwitansi(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Kuitansi
                  </label>
                  <input
                    type="date"
                    disabled={isFormRincianDisabled}
                    value={tanggalKwitansi}
                    onChange={(e) => setTanggalKwitansi(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="p-3 bg-emerald-50/50 rounded-lg border border-emerald-200 space-y-3">
                <span className="font-bold text-emerald-900 block text-xs">
                  A. Uang Harian {hasPengikut ? 'Pelaksana Utama ' : ''}(Lumpsum SBM PMK 119/2023)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tarif Harian (Rp/hari)
                    </label>
                    <input
                      type="number"
                      disabled={isFormRincianDisabled}
                      value={uangHarianPerHari}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setUangHarianPerHari(val);
                        syncPelaksanaFieldsToPersonil({ uangHarianPerHari: val });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Lama Hari</label>
                    <input
                      type="text"
                      disabled
                      value={`${lamaHari} Hari`}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Subtotal Uang Harian
                    </label>
                    <div className="px-3 py-2 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-emerald-800">
                      {formatRupiah(totalUangHarian)}
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Akun Pembiayaan Uang Harian
                    </label>
                    <select
                      aria-label="Pilih Akun Pembiayaan Uang Harian"
                      disabled={isFormRincianDisabled}
                      value={akunUangHarian}
                      onChange={(e) => setAkunUangHarian(e.target.value)}
                      className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white font-mono text-xs font-semibold text-emerald-900 focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                    >
                      {kegiatanAkunOptions.map((acc) => (
                        <option key={acc.code} value={acc.code}>
                          {acc.code} - {acc.shortLabel} (Sisa: {formatRupiah(acc.sisa)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      B. Biaya Transportasi Darat PP {hasPengikut ? 'Pelaksana ' : ''}(Rp)
                    </label>
                    <input
                      type="number"
                      disabled={isFormRincianDisabled}
                      value={biayaTransport}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBiayaTransport(val);
                        syncPelaksanaFieldsToPersonil({ biayaTransport: val });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 text-[11px]">
                      Akun Pembiayaan Transportasi
                    </label>
                    <select
                      aria-label="Pilih Akun Pembiayaan Transportasi"
                      disabled={isFormRincianDisabled}
                      value={akunTransport}
                      onChange={(e) => setAkunTransport(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-mono text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      {kegiatanAkunOptions.map((acc) => (
                        <option key={acc.code} value={acc.code}>
                          {acc.code} - {acc.shortLabel} (Sisa: {formatRupiah(acc.sisa)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      C. Ketentuan Fasilitas Penginapan
                    </label>
                    <select
                      disabled={isFormRincianDisabled}
                      value={jenisPenginapan}
                      onChange={(e) => {
                        const type = e.target.value as JenisPenginapan;
                        const nextLodging =
                          type === 'TIDAK_MENGINAP'
                            ? 0
                            : type === 'LUMPSUM_30_PERSEN'
                            ? 171000 * Math.max(1, lamaHari - 1)
                            : 570000 * Math.max(1, lamaHari - 1);
                        setJenisPenginapan(type);
                        setBiayaPenginapan(nextLodging);
                        syncPelaksanaFieldsToPersonil({
                          jenisPenginapan: type,
                          biayaPenginapan: nextLodging,
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      <option value="TIDAK_MENGINAP">Tidak Menginap (PP / 1 Hari)</option>
                      <option value="LUMPSUM_30_PERSEN">30% Lumpsum (PMK 119/2023 Pasal 14)</option>
                      <option value="RIIL_HOTEL">Riil Hotel (Kuitansi Penuh)</option>
                    </select>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {jenisPenginapan === 'TIDAK_MENGINAP'
                      ? 'Tidak menggunakan anggaran biaya penginapan.'
                      : 'Pilih akun pembebanan biaya penginapan pada kolom di bawah.'}
                  </div>
                </div>
              </div>

              {jenisPenginapan !== 'TIDAK_MENGINAP' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">
                      Nominal Biaya Penginapan (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={isFormRincianDisabled}
                      value={biayaPenginapan}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBiayaPenginapan(val);
                        syncPelaksanaFieldsToPersonil({ biayaPenginapan: val });
                      }}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg font-mono bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">
                      Akun Pembebanan Biaya Penginapan
                    </label>
                    <select
                      aria-label="Pilih Akun Pembebanan Penginapan"
                      disabled={isFormRincianDisabled}
                      value={akunPenginapan}
                      onChange={(e) => setAkunPenginapan(e.target.value)}
                      className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-mono text-xs font-semibold text-amber-950 focus:ring-1 focus:ring-amber-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                    >
                      {kegiatanAkunOptions.map((acc) => (
                        <option key={acc.code} value={acc.code}>
                          {acc.code} - {acc.shortLabel} (Sisa: {formatRupiah(acc.sisa)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">
                      Biaya Lain-Lain Disetujui (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={isFormRincianDisabled}
                      value={biayaLainLain}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBiayaLainLain(val);
                        syncPelaksanaFieldsToPersonil({ biayaLainLain: val });
                      }}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg font-mono bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              )}

              {hasPengikut && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Ringkasan Biaya Pelaksana &amp; Pengikut SPD</span>
                    </span>
                    <span className="font-mono font-bold text-emerald-800 text-xs">
                      Total: {formatRupiah(totalBiaya)}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {rincianPersonil.map((person, idx) => (
                      <div
                        key={person.id}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                          <span className="font-semibold text-slate-900">{person.nama}</span>
                          <span
                            className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              person.peran === 'PELAKSANA'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {person.peran === 'PELAKSANA' ? 'Pelaksana Utama' : 'Pengikut'}
                          </span>
                        </div>
                        <div className="text-slate-600 font-mono">
                          Harian {formatRupiah(person.totalUangHarian)} + Transport{' '}
                          {formatRupiah(person.biayaTransport)} + Penginapan{' '}
                          {formatRupiah(person.biayaPenginapan)}
                          {person.biayaLainLain > 0
                            ? ` + Lain ${formatRupiah(person.biayaLainLain)}`
                            : ''}{' '}
                          ={' '}
                          <strong className="text-slate-900">
                            {formatRupiah(person.totalBiaya)}
                          </strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Pemeriksaan / Verifikasi PPK & Bendahara
                </label>
                <textarea
                  rows={2}
                  disabled={isFormRincianDisabled}
                  value={catatanVerifikasi}
                  onChange={(e) => setCatatanVerifikasi(e.target.value)}
                  placeholder="Tuliskan hasil pemeriksaan kelengkapan bukti riil, ST, dan lembar II SPD..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                />
              </div>
            </div>
            )}

            {/* Panel Aksi Validasi */}
            <div
              ref={panelValidasiCardRef}
              tabIndex={-1}
              className={`${isTerbayar ? 'lg:col-span-3' : 'lg:col-span-1'} bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 flex flex-col justify-between scroll-mt-4 focus:outline-none focus:ring-2 focus:ring-[#006837]/60`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Panel Validasi Biaya
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      (SPD_STATUS_BADGE[currentSpd.status] || SPD_STATUS_BADGE.DRAFT).className
                    }`}
                  >
                    {(SPD_STATUS_BADGE[currentSpd.status] || SPD_STATUS_BADGE.DRAFT).label}
                  </span>
                </div>

                <div className="p-4 bg-slate-900 text-white rounded-xl space-y-2">
                  <span className="text-xs text-slate-400 block">
                    {hasPengikut
                      ? `Total Biaya Tervalidasi (Pelaksana + ${currentSpd.pengikut.length} Pengikut):`
                      : 'Total Biaya Tervalidasi:'}
                  </span>
                  <div className="text-2xl font-bold font-mono text-yellow-400">
                    {formatRupiah(totalBiaya)}
                  </div>
                  <div className="text-[11px] text-slate-300 italic pt-2 border-t border-slate-800">
                    "{terbilangRupiah}"
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
                  {hasPengikut ? (
                    <>
                      <div className="flex justify-between">
                        <span>Biaya Pelaksana Utama:</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {formatRupiah(totalBiayaPelaksana)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Biaya Pengikut ({pengikutPersonilRows.length} Orang):</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {formatRupiah(totalBiayaPengikut)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pengeluaran Riil (Info):</span>
                        <span className="font-mono">{formatRupiah(totalRiil)}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span>Uang Harian ({lamaHari} hr):</span>
                        <span className="font-mono">{formatRupiah(totalUangHarian)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Transportasi PP:</span>
                        <span className="font-mono">{formatRupiah(biayaTransport)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Penginapan:</span>
                        <span className="font-mono">{formatRupiah(biayaPenginapan)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pengeluaran Riil (Info):</span>
                        <span className="font-mono">{formatRupiah(totalRiil)}</span>
                      </div>
                    </>
                  )}
                </div>

                {/* Info alur status */}
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
                  <div className="flex justify-between">
                    <span>Validasi PPK:</span>
                    <span className="font-semibold text-slate-800">
                      {currentSpd.keuangan?.ppkValidasiPembayaran ? 'Setuju Bayar' : 'Belum'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Verifikasi Bendahara:</span>
                    <span className="font-semibold text-slate-800">
                      {isBendaharaApproved ? 'Disetujui Bendahara' : 'Menunggu'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Laporan SPD:</span>
                    <span
                      className={`font-semibold ${
                        isLaporanSelesai ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isLaporanSelesai ? 'Selesai' : 'Belum Diisi'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-slate-200">
                {canPpkVerify && (
                  <>
                    <button
                      type="button"
                      disabled={
                        isTerbayar ||
                        isPpkValidated ||
                        isBendaharaApproved ||
                        !isSpdApprovedByPpk(currentSpd) ||
                        isPpkMismatch
                      }
                      onClick={handlePpkValidateAndSendToBendahara}
                      className="w-full bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white py-2 px-3 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Tahap 2 · Validasi PPK & Kirim ke Bendahara</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={isFormRincianDisabled}
                        onClick={() => submitVerifikasi('MENUNGGU_VERIFIKASI')}
                        className="bg-slate-100 hover:bg-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-800 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan Rincian</span>
                      </button>
                      <button
                        type="button"
                        disabled={isTerbayar || isPpkValidated || isBendaharaApproved || isPpkMismatch}
                        onClick={() => openReasonModal(currentSpd, 'DIKEMBALIKAN')}
                        className="bg-orange-50 hover:bg-orange-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-orange-800 border border-orange-200 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Dikembalikan</span>
                      </button>
                    </div>
                  </>
                )}

                {canBendaharaVerify && (
                  <>
                    <button
                      type="button"
                      disabled={isTerbayar || isBendaharaApproved || isBendaharaMismatch}
                      onClick={handleBendaharaVerify}
                      className="w-full bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white py-2 px-3 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Tahap 3 · Verifikasi & Setuju Bendahara</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={isFormRincianDisabled}
                        onClick={() => submitVerifikasi('MENUNGGU_VERIFIKASI')}
                        className="bg-slate-100 hover:bg-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-800 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan Rincian</span>
                      </button>
                      <button
                        type="button"
                        disabled={isTerbayar || isBendaharaApproved || isBendaharaMismatch}
                        onClick={() => openReasonModal(currentSpd, 'DIKEMBALIKAN')}
                        className="bg-orange-50 hover:bg-orange-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-orange-800 border border-orange-200 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Dikembalikan</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isTerbayar || isBendaharaApproved || isBendaharaMismatch}
                      onClick={() => openReasonModal(currentSpd, 'DITOLAK')}
                      className="w-full bg-red-50 hover:bg-red-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-red-700 border border-red-200 py-1.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Tolak SPD</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Tabel Data Pelaksana & Pengikut SPD (Rincian Biaya & Total Biaya Editable oleh PPK / Bendahara) */}
          {!isTerbayar && hasPengikut && (
            <div className="bg-white rounded-xl border border-emerald-200 p-6 shadow-xs space-y-4 text-xs">
              <div className="border-b border-slate-200 pb-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span>
                      Tabel Rincian Biaya Pelaksana &amp; Pengikut SPD ({rincianPersonil.length} Orang)
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    PPK Satker atau Bendahara dapat mengedit tarif uang harian, transportasi, penginapan, biaya lain-lain, maupun total biaya masing-masing pelaksana dan pengikut secara langsung.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isFormRincianDisabled}
                  onClick={handleApplyPelaksanaRatesToPengikut}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                  title="Salin rincian biaya Pelaksana Utama ke seluruh Pengikut"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Samakan Tarif Pengikut dengan Pelaksana</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 text-[11px]">
                      <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">No</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[200px]">
                        Data Pelaksana / Pengikut
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[140px]">
                        Uang Harian / Hari (Rp)
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[130px]">
                        Transport PP (Rp)
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[165px]">
                        Penginapan (Rp)
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[125px]">
                        Biaya Lain-Lain (Rp)
                      </th>
                      <th className="py-2.5 px-3 min-w-[155px]">
                        Total Biaya (Rp)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rincianPersonil.map((person, idx) => (
                      <tr
                        key={person.id}
                        className={
                          person.peran === 'PELAKSANA' ? 'bg-emerald-50/30' : 'hover:bg-slate-50/60'
                        }
                      >
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900">{person.nama}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                person.peran === 'PELAKSANA'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              {person.peran === 'PELAKSANA' ? 'Pelaksana Utama' : 'Pengikut'}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                            NIP. {person.nip || '-'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {person.jabatanAtauKeterangan || '-'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <input
                            type="number"
                            aria-label={`Uang Harian per Hari ${person.nama}`}
                            disabled={isFormRincianDisabled}
                            value={person.uangHarianPerHari}
                            onChange={(e) =>
                              handleUpdatePersonilRow(person.id, {
                                uangHarianPerHari: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                          <div className="text-[10px] font-mono text-emerald-700 mt-1">
                            {lamaHari} hr = {formatRupiah(person.totalUangHarian)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <input
                            type="number"
                            aria-label={`Biaya Transport ${person.nama}`}
                            disabled={isFormRincianDisabled}
                            value={person.biayaTransport}
                            onChange={(e) =>
                              handleUpdatePersonilRow(person.id, {
                                biayaTransport: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 space-y-1">
                          <select
                            aria-label={`Jenis Penginapan ${person.nama}`}
                            disabled={isFormRincianDisabled}
                            value={person.jenisPenginapan}
                            onChange={(e) => {
                              const type = e.target.value as JenisPenginapan;
                              const nextLodging =
                                type === 'TIDAK_MENGINAP'
                                  ? 0
                                  : type === 'LUMPSUM_30_PERSEN'
                                  ? 171000 * Math.max(1, lamaHari - 1)
                                  : 570000 * Math.max(1, lamaHari - 1);
                              handleUpdatePersonilRow(person.id, {
                                jenisPenginapan: type,
                                biayaPenginapan: nextLodging,
                              });
                            }}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          >
                            <option value="TIDAK_MENGINAP">Tidak Menginap</option>
                            <option value="LUMPSUM_30_PERSEN">30% Lumpsum</option>
                            <option value="RIIL_HOTEL">Riil Hotel</option>
                          </select>
                          <input
                            type="number"
                            aria-label={`Nominal Penginapan ${person.nama}`}
                            disabled={isFormRincianDisabled}
                            value={person.biayaPenginapan}
                            onChange={(e) =>
                              handleUpdatePersonilRow(person.id, {
                                biayaPenginapan: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2.5 py-1 border border-slate-300 rounded font-mono bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <input
                            type="number"
                            aria-label={`Biaya Lain-Lain ${person.nama}`}
                            disabled={isFormRincianDisabled}
                            value={person.biayaLainLain}
                            onChange={(e) =>
                              handleUpdatePersonilRow(person.id, {
                                biayaLainLain: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              aria-label={`Total Biaya ${person.nama}`}
                              disabled={isFormRincianDisabled}
                              value={person.totalBiaya}
                              onChange={(e) =>
                                handleUpdatePersonilRow(
                                  person.id,
                                  { totalBiaya: Number(e.target.value) || 0 },
                                  false
                                )
                              }
                              className="w-full px-2.5 py-1.5 border border-emerald-400 rounded font-mono font-bold text-emerald-900 bg-emerald-50/40 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                            />
                            <button
                              type="button"
                              disabled={isFormRincianDisabled}
                              onClick={() => handleRecalculatePersonilRow(person.id)}
                              className="p-1.5 border border-slate-200 rounded hover:bg-slate-100 text-slate-500 hover:text-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Hitung ulang otomatis dari rincian komponen"
                            >
                              <RefreshCw className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 mt-1">
                            {formatRupiah(person.totalBiaya)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-bold text-[11px]">
                      <td colSpan={2} className="py-2.5 px-3 border-r border-slate-700 text-right">
                        Total Keseluruhan (Pelaksana + {pengikutPersonilRows.length} Pengikut):
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-700 font-mono">
                        {formatRupiah(
                          rincianPersonil.reduce((sum, r) => sum + (r.totalUangHarian || 0), 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-700 font-mono">
                        {formatRupiah(
                          rincianPersonil.reduce((sum, r) => sum + (r.biayaTransport || 0), 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-700 font-mono">
                        {formatRupiah(
                          rincianPersonil.reduce((sum, r) => sum + (r.biayaPenginapan || 0), 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-700 font-mono">
                        {formatRupiah(
                          rincianPersonil.reduce((sum, r) => sum + (r.biayaLainLain || 0), 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-yellow-400 text-xs">
                        {formatRupiah(totalBiaya)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Daftar Pengeluaran Riil (Disembunyikan jika tahap sudah Telah Dibayar) */}
          {!isTerbayar && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs">
            <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Verifikasi Daftar Pengeluaran Riil (Tanpa Kuitansi Resmi - PMK 119/2023)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>Periksa item transportasi lokal atau pengeluaran lapangan tanpa kuitansi resmi.</span>
                  <span className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-2 py-0.5 rounded font-semibold font-mono">
                    Akun Pembebanan Biaya Riil: {akunTransport || akunUangHarian || '524111'}
                  </span>
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 text-[11px]">
                    <th className="py-2 px-3 border-r border-slate-200 w-12 text-center">No</th>
                    <th className="py-2 px-3 border-r border-slate-200">Uraian Pengeluaran</th>
                    <th className="py-2 px-3 border-r border-slate-200 w-40">Jumlah (Rp)</th>
                    <th className="py-2 px-3 border-r border-slate-200">Keterangan</th>
                    <th className="py-2 px-3 w-16 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {daftarRiil.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-400">
                        Tidak ada pos pengeluaran riil khusus.
                      </td>
                    </tr>
                  ) : (
                    daftarRiil.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono">
                          {item.no}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-900">
                          {item.uraian}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-slate-800">
                          {formatRupiah(item.jumlah)}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-slate-600">
                          {item.keterangan}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            disabled={isFormRincianDisabled}
                            onClick={() => handleRemoveRiil(item.id)}
                            className="text-red-500 hover:text-red-700 disabled:text-slate-300 disabled:cursor-not-allowed p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
              <input
                type="text"
                disabled={isFormRincianDisabled}
                placeholder="Uraian pengeluaran riil..."
                value={newRiilUraian}
                onChange={(e) => setNewRiilUraian(e.target.value)}
                className="sm:col-span-6 px-3 py-1.5 border border-slate-300 rounded text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
              <input
                type="number"
                disabled={isFormRincianDisabled}
                placeholder="Nominal (Rp)"
                value={newRiilJumlah || ''}
                onChange={(e) => setNewRiilJumlah(Number(e.target.value))}
                className="sm:col-span-3 px-3 py-1.5 border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
              <input
                type="text"
                disabled={isFormRincianDisabled}
                placeholder="Keterangan"
                value={newRiilKeterangan}
                onChange={(e) => setNewRiilKeterangan(e.target.value)}
                className="sm:col-span-2 px-3 py-1.5 border border-slate-300 rounded text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
              <button
                type="button"
                disabled={isFormRincianDisabled}
                onClick={handleAddRiil}
                className="sm:col-span-1 bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded px-2 py-1.5 text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </div>
          )}
          </>
          )}
        </div>
      )}

      {/* Popup Form Alasan / Keterangan / Arahan (Dikembalikan / Tolak SPD) */}
      {reasonModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div
              className={`flex items-center justify-between px-5 py-4 text-white ${
                reasonModal.action === 'DITOLAK' ? 'bg-red-600' : 'bg-orange-600'
              }`}
            >
              <div className="flex items-center gap-2">
                {reasonModal.action === 'DITOLAK' ? (
                  <XCircle className="w-5 h-5 shrink-0" />
                ) : (
                  <RotateCcw className="w-5 h-5 shrink-0" />
                )}
                <div>
                  <h3 className="font-bold text-sm">
                    {reasonModal.action === 'DIKEMBALIKAN'
                      ? 'Form Alasan Pengembalian SPD'
                      : 'Form Alasan Penolakan SPD'}
                  </h3>
                  <p className="text-[11px] text-white/90">
                    Verifikasi oleh {isBendaharaMode ? 'Bendahara Satker' : 'PPK Satker'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReasonModal(null)}
                className="text-white/80 hover:text-white"
                aria-label="Tutup Popup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReasonModal} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900">
                    {reasonModal.spd.nomorSpd}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      reasonModal.action === 'DITOLAK'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-orange-100 text-orange-800'
                    }`}
                  >
                    {reasonModal.action === 'DIKEMBALIKAN'
                      ? isPpkMode
                        ? 'Akan Dikembalikan ke Operator/Pelaksana SPD'
                        : 'Akan Dikembalikan Ke PPK'
                      : isPpkMode
                      ? 'Akan Ditolak & Dikembalikan ke Operator/Pelaksana SPD'
                      : 'Akan Ditolak'}
                  </span>
                </div>
                <div className="text-slate-700">
                  Pelaksana: <strong>{reasonModal.spd.namaPegawai}</strong> ({reasonModal.spd.unitKerja})
                </div>
                <div className="text-slate-500">
                  Tujuan: {reasonModal.spd.keKabKota} · {reasonModal.spd.lamaHari} Hari
                </div>
              </div>

              {reasonError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{reasonError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Alasan / Keterangan / Arahan <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  autoFocus
                  value={reasonText}
                  onChange={(e) => {
                    setReasonText(e.target.value);
                    if (reasonError) setReasonError('');
                  }}
                  placeholder={
                    reasonModal.action === 'DIKEMBALIKAN'
                      ? 'Tuliskan alasan pengembalian, kekurangan dokumen, atau arahan perbaikan untuk Operator/Pegawai...'
                      : 'Tuliskan alasan atau keterangan penolakan permohonan SPD...'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReasonModal(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold transition-colors"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-white rounded-lg font-bold shadow-xs transition-colors ${
                    reasonModal.action === 'DITOLAK'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-orange-600 hover:bg-orange-700'
                  }`}
                >
                  OK
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Lihat Detail SPD */}
      {viewingSpd && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#006837] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Eye className="w-4 h-4" />
                  <span>Detail Data Perjalanan Dinas (SPD)</span>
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
                    <span className="text-slate-500 block text-[11px]">Status &amp; Total Biaya</span>
                    <div className="font-semibold text-indigo-800">
                      {(SPD_STATUS_BADGE[viewingSpd.status] || SPD_STATUS_BADGE.DRAFT).label}
                    </div>
                    {isSpdApprovedByPpk(viewingSpd) ? (
                      <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                        {formatRupiah(viewingSpd.keuangan?.totalBiaya || 0)}
                      </div>
                    ) : (
                      <span className="text-[11px] text-amber-700 font-medium">
                        Biaya belum disetujui PPK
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

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  handleSelectSpd(viewingSpd.id);
                  setViewingSpd(null);
                  focusDetailTargetCard();
                }}
                className="px-3.5 py-1.5 bg-[#006837] hover:bg-[#00522c] text-white rounded-lg text-xs font-semibold"
              >
                Periksa SPD Ini
              </button>
              <button
                type="button"
                onClick={() => setViewingSpd(null)}
                className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold"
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
