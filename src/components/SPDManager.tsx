import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  PerjalananDinas,
  Pegawai,
  Pejabat,
  SatuanBiaya,
  PengikutSPD,
  TingkatBiaya,
  KODE_SATKER_OPTIONS,
  formatSatkerOption,
  inferSatkerFromUnitKerja,
  UserSession,
  UnitKerja,
  UserAccount,
  AnggaranSatker,
} from '../types';
import { formatRupiah, formatTanggalIndo } from '../utils/terbilang';
import { isSpdApprovedByPpk } from '../utils/spdStatus';
import { resolveBendaharaBySatker } from '../utils/bendahara';
import {
  getPpkOptionsByRoleAndUnit,
  getPpkPoolBySatker,
  isSpdVisibleForPpkOrOperatorUnit,
  matchesPpkUnitKerja,
  resolveEffectiveSpdPpkSatker,
  resolveSpdPpkUnitKerja,
} from '../utils/ppk';
import {
  canSatkerAccessSpd,
  isUnitInSatker416610,
  matchesUnitText,
  resolveEffectiveSpdSatker,
  resolveEffectiveUserSatker,
  SATKER_416610_CODE,
} from '../utils/satkerScope';
import {
  FilePlus,
  Search,
  Trash2,
  Edit3,
  X,
  Check,
  Users,
  Plus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  AlertTriangle,
  Clock,
  Upload,
  Eye,
  FileText,
  Download,
  ChevronDown,
} from 'lucide-react';

export interface SPDFilterState {
  searchTerm: string;
  statusFilter: string;
  unitKerjaFilter: string;
  pageSize: 10 | 25 | 50;
  currentPage: number;
}

interface SPDManagerProps {
  spdList: PerjalananDinas[];
  allSpdList?: PerjalananDinas[];
  pegawaiList: Pegawai[];
  pejabatList: Pejabat[];
  satuanBiayaList: SatuanBiaya[];
  unitKerjaList: UnitKerja[];
  anggaranList?: AnggaranSatker[];
  userList?: UserAccount[];
  currentUser: UserSession;
  filterState: SPDFilterState;
  onFilterChange: (next: SPDFilterState) => void;
  onSaveSpd: (spd: PerjalananDinas) => void;
  onDeleteSpd: (id: string) => void;
}

export const SPDManager: React.FC<SPDManagerProps> = ({
  spdList,
  allSpdList,
  pegawaiList,
  pejabatList,
  satuanBiayaList,
  unitKerjaList,
  anggaranList = [],
  userList = [],
  currentUser,
  filterState,
  onFilterChange,
  onSaveSpd,
  onDeleteSpd,
}) => {
  const isPegawaiOnly = currentUser.role === 'pegawai';
  const isPpk = currentUser.role === 'ppk';
  const isBendahara = currentUser.role === 'bendahara';
  const isOperator = currentUser.role === 'operator';
  const isStatusLockedRole = isPegawaiOnly || isOperator;
  const isSatkerScoped = isPpk || isBendahara || isOperator;
  const activeSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);
  const currentUserUnitKerja = (currentUser.unitKerja || '').trim();
  const hasCurrentUserUnitKerja = Boolean(
    !isBendahara &&
      currentUserUnitKerja &&
      currentUserUnitKerja !== '-' &&
      currentUserUnitKerja.toLowerCase() !== 'all' &&
      currentUserUnitKerja.toLowerCase() !== 'seluruh unit kerja' &&
      currentUserUnitKerja.toLowerCase() !== 'semua unit kerja'
  );
  const isPpkUnitScoped =
    (isPpk || isOperator) &&
    activeSatker !== SATKER_416610_CODE &&
    hasCurrentUserUnitKerja;
  const cleanUserNip = currentUser.nip.replace(/\s+/g, '');
  const matchedOwnPegawai = pegawaiList.find(
    (p) =>
      p.id === currentUser.id ||
      p.username === currentUser.username ||
      p.nip.replace(/\s+/g, '') === cleanUserNip
  );
  const { searchTerm, statusFilter, unitKerjaFilter, pageSize, currentPage } = filterState;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSpd, setEditingSpd] = useState<PerjalananDinas | null>(null);
  const [spdToDelete, setSpdToDelete] = useState<PerjalananDinas | null>(null);
  const [approvalNotice, setApprovalNotice] = useState('');
  const [uploadErrorNotice, setUploadErrorNotice] = useState('');
  const [pdfViewerSpd, setPdfViewerSpd] = useState<PerjalananDinas | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfUploadTargetSpd, setPdfUploadTargetSpd] = useState<PerjalananDinas | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const [undanganInfoSpd, setUndanganInfoSpd] = useState<PerjalananDinas | null>(null);
  const [inputNomorUndangan, setInputNomorUndangan] = useState('');
  const [inputPerihalUndangan, setInputPerihalUndangan] = useState('');
  const [stViewerSpd, setStViewerSpd] = useState<PerjalananDinas | null>(null);
  const [stPdfBlobUrl, setStPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    const dataUrl = stViewerSpd?.suratTugasTteDataUrl;
    if (!dataUrl || !dataUrl.startsWith('data:application/pdf;base64,')) {
      setStPdfBlobUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    try {
      const base64 = dataUrl.split(',')[1] || '';
      const binaryStr = atob(base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'application/pdf' });
      objectUrl = URL.createObjectURL(blob);
      setStPdfBlobUrl(objectUrl);
    } catch {
      setStPdfBlobUrl(null);
    }
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [stViewerSpd?.id, stViewerSpd?.suratTugasTteDataUrl]);

  useEffect(() => {
    const dataUrl = pdfViewerSpd?.suratUndanganDataUrl;
    if (!dataUrl || !dataUrl.startsWith('data:application/pdf;base64,')) {
      setPdfBlobUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    try {
      const base64 = dataUrl.split(',')[1] || '';
      const binaryStr = atob(base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'application/pdf' });
      objectUrl = URL.createObjectURL(blob);
      setPdfBlobUrl(objectUrl);
    } catch {
      setPdfBlobUrl(null);
    }
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [pdfViewerSpd?.id, pdfViewerSpd?.suratUndanganDataUrl]);

  const triggerUploadSuratUndangan = (spd: PerjalananDinas) => {
    if (isSatkerScoped && !canSatkerAccessSpd(spd, activeSatker, unitKerjaList)) {
      setUploadErrorNotice(
        `Akses ditolak: Anda hanya dapat mengunggah surat undangan untuk Satker ${activeSatker}.`
      );
      setTimeout(() => setUploadErrorNotice(''), 5000);
      return;
    }
    setUploadErrorNotice('');
    setPdfUploadTargetSpd(spd);
    if (pdfFileInputRef.current) {
      pdfFileInputRef.current.value = '';
      pdfFileInputRef.current.click();
    }
  };

  const handleSuratUndanganFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetSpd = pdfUploadTargetSpd;
    e.target.value = '';
    if (!file || !targetSpd) return;

    const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = file.type === 'application/pdf' || file.type === '';
    if (!isPdfExt || !isPdfMime) {
      setUploadErrorNotice(
        `File "${file.name}" ditolak. Surat undangan wajib berupa file PDF (.pdf).`
      );
      setTimeout(() => setUploadErrorNotice(''), 5000);
      return;
    }

    const maxBytes = 2.5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadErrorNotice(
        `Ukuran file "${file.name}" melebihi batas maksimal 2,5 MB. Silakan kompres file PDF terlebih dahulu.`
      );
      setTimeout(() => setUploadErrorNotice(''), 5000);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.includes(';base64,')) {
        setUploadErrorNotice('Gagal membaca file PDF surat undangan.');
        setTimeout(() => setUploadErrorNotice(''), 5000);
        return;
      }
      const base64Part = result.split(';base64,')[1] || '';
      const normalizedDataUrl = `data:application/pdf;base64,${base64Part}`;
      const updatedSpd: PerjalananDinas = {
        ...targetSpd,
        suratUndanganNama: file.name,
        suratUndanganDataUrl: normalizedDataUrl,
        suratUndanganUploadedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      onSaveSpd(updatedSpd);
      if (pdfViewerSpd && pdfViewerSpd.id === targetSpd.id) {
        setPdfViewerSpd(updatedSpd);
      }
      setApprovalNotice(
        `Surat undangan PDF "${file.name}" berhasil diunggah untuk SPD No. ${targetSpd.nomorSpd}.`
      );
      setTimeout(() => setApprovalNotice(''), 5000);
    };
    reader.onerror = () => {
      setUploadErrorNotice('Terjadi kesalahan saat membaca file PDF.');
      setTimeout(() => setUploadErrorNotice(''), 5000);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteSuratUndangan = (spd: PerjalananDinas) => {
    const updatedSpd: PerjalananDinas = {
      ...spd,
      suratUndanganNama: undefined,
      suratUndanganDataUrl: undefined,
      suratUndanganUploadedAt: undefined,
      nomorUndangan: undefined,
      perihalUndangan: undefined,
      updatedAt: new Date().toISOString(),
    };
    onSaveSpd(updatedSpd);
    if (pdfViewerSpd && pdfViewerSpd.id === spd.id) {
      setPdfViewerSpd(null);
    }
    setApprovalNotice(`Lampiran surat undangan PDF untuk SPD No. ${spd.nomorSpd} telah dihapus.`);
    setTimeout(() => setApprovalNotice(''), 4500);
  };

  const handleOpenUndanganInfoModal = (spd: PerjalananDinas) => {
    if (isSatkerScoped && (spd.kodeSatker || '416610') !== activeSatker) {
      setUploadErrorNotice(
        `Akses ditolak: Anda hanya dapat mengisi data undangan untuk Satker ${activeSatker}.`
      );
      setTimeout(() => setUploadErrorNotice(''), 5000);
      return;
    }
    setUploadErrorNotice('');
    setUndanganInfoSpd(spd);
    setInputNomorUndangan(spd.nomorUndangan || '');
    setInputPerihalUndangan(spd.perihalUndangan || '');
  };

  const handleSaveUndanganInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!undanganInfoSpd) return;
    const cleanNo = inputNomorUndangan.trim();
    const cleanPerihal = inputPerihalUndangan.trim();
    const updatedSpd: PerjalananDinas = {
      ...undanganInfoSpd,
      nomorUndangan: cleanNo || undefined,
      perihalUndangan: cleanPerihal || undefined,
      updatedAt: new Date().toISOString(),
    };
    onSaveSpd(updatedSpd);
    if (pdfViewerSpd && pdfViewerSpd.id === undanganInfoSpd.id) {
      setPdfViewerSpd(updatedSpd);
    }
    setUndanganInfoSpd(null);
    setApprovalNotice(
      `Nomor & perihal surat undangan untuk SPD No. ${undanganInfoSpd.nomorSpd} berhasil disimpan ke Dasar Surat Tugas.`
    );
    setTimeout(() => setApprovalNotice(''), 5000);
  };

  // Form State
  const [nomorSpd, setNomorSpd] = useState('');
  const [nomorSuratTugas, setNomorSuratTugas] = useState('${nomor_naskah}');
  const [tanggalSpd, setTanggalSpd] = useState(new Date().toISOString().split('T')[0]);
  const [selectedPegawaiId, setSelectedPegawaiId] = useState(pegawaiList[0]?.id || '');
  const [tingkatBiaya, setTingkatBiaya] = useState<TingkatBiaya>('C');
  const [kelasPerjalanan, setKelasPerjalanan] = useState('Ekonomi');
  const [maksudTujuan, setMaksudTujuan] = useState('');
  const [alatAngkutan, setAlatAngkutan] = useState('Angkutan Darat');
  const [dariKabKota, setDariKabKota] = useState('Rangkasbitung');
  const [keKabKota, setKeKabKota] = useState('Pandeglang');
  const [tanggalBerangkat, setTanggalBerangkat] = useState(new Date().toISOString().split('T')[0]);
  const [tanggalKembali, setTanggalKembali] = useState(new Date().toISOString().split('T')[0]);
  const [kodeSatker, setKodeSatker] = useState<string>(isSatkerScoped ? activeSatker : '416610');
  const [instansiPembeban, setInstansiPembeban] = useState('Kantor Kementerian Agama Kab. Lebak');
  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [kodeAkun, setKodeAkun] = useState('524111');
  const [sumberAnggaran, setSumberAnggaran] = useState('DIPA Kantor Kemenag Kab. Lebak TA 2026');

  const AKUN_META_LIST: {
    code: '524111' | '524113' | '524114' | '524119';
    label: string;
  }[] = [
    { code: '524111', label: '524111 - Belanja Perjalanan Dinas Biasa (Luar Kota)' },
    { code: '524113', label: '524113 - Belanja Perjalanan Dinas Dalam Kota' },
    { code: '524114', label: '524114 - Belanja Perjalanan Dinas Paket Meeting Dalam Kota' },
    { code: '524119', label: '524119 - Belanja Perjalanan Dinas Paket Meeting Luar Kota' },
  ];

  const getSatkerKegiatanOptions = (
    targetSatker: string,
    ppkUnitKerja?: string,
    targetYear?: string
  ): AnggaranSatker[] => {
    const cleanSatker = (targetSatker || '416610').trim();
    const cleanPpkUnit = (ppkUnitKerja || '').trim();
    const satkerRows = anggaranList.filter(
      (a) => (a.kodeSatker || '416610').trim() === cleanSatker
    );

    let unitFiltered = satkerRows;
    if (
      cleanPpkUnit &&
      cleanPpkUnit !== '-' &&
      cleanPpkUnit.toLowerCase() !== 'all' &&
      cleanPpkUnit.toLowerCase() !== 'seluruh unit kerja' &&
      cleanPpkUnit.toLowerCase() !== 'semua unit kerja'
    ) {
      const exactMatched = satkerRows.filter((a) =>
        matchesUnitText(a.unitKerja, cleanPpkUnit)
      );
      if (exactMatched.length > 0) {
        unitFiltered = exactMatched;
      } else if (
        cleanSatker === SATKER_416610_CODE &&
        isUnitInSatker416610(cleanPpkUnit, unitKerjaList)
      ) {
        unitFiltered = satkerRows.filter((a) =>
          isUnitInSatker416610(a.unitKerja, unitKerjaList)
        );
      } else {
        unitFiltered = [];
      }
    }

    return [...unitFiltered].sort((a, b) => {
      if (targetYear) {
        const aYearMatch = a.tahunAnggaran === targetYear ? 0 : 1;
        const bYearMatch = b.tahunAnggaran === targetYear ? 0 : 1;
        if (aYearMatch !== bYearMatch) return aYearMatch - bYearMatch;
      }
      return a.namaKegiatan.localeCompare(b.namaKegiatan);
    });
  };

  const getAkunOptionsForKegiatan = (
    targetSatker: string,
    kegiatanName: string
  ): { code: '524111' | '524113' | '524114' | '524119'; label: string; pagu: number }[] => {
    const cleanSatker = (targetSatker || '416610').trim();
    const cleanKeg = (kegiatanName || '').trim().toLowerCase();
    const matched = anggaranList.find(
      (a) =>
        (a.kodeSatker || '416610').trim() === cleanSatker &&
        a.namaKegiatan.trim().toLowerCase() === cleanKeg
    );
    if (!matched) {
      return AKUN_META_LIST.map((m) => ({ ...m, pagu: 0 }));
    }
    const paguMap: Record<'524111' | '524113' | '524114' | '524119', number> = {
      '524111': Number(matched.pagu524111 || 0),
      '524113': Number(matched.pagu524113 || 0),
      '524114': Number(matched.pagu524114 || 0),
      '524119': Number(matched.pagu524119 || 0),
    };
    const active = AKUN_META_LIST.filter((m) => paguMap[m.code] > 0).map((m) => ({
      ...m,
      pagu: paguMap[m.code],
    }));
    return active.length > 0
      ? active
      : AKUN_META_LIST.map((m) => ({ ...m, pagu: paguMap[m.code] }));
  };

  const resolveKegiatanAndAkun = (
    targetSatker: string,
    preferredUnit?: string,
    targetYear?: string,
    preferredKegiatan?: string,
    preferredAkun?: string
  ) => {
    const kegList = getSatkerKegiatanOptions(targetSatker, preferredUnit, targetYear);
    const chosenKeg =
      (preferredKegiatan
        ? kegList.find(
            (k) => k.namaKegiatan.trim().toLowerCase() === preferredKegiatan.trim().toLowerCase()
          )
        : undefined) || kegList[0];
    const nextKegName = chosenKeg?.namaKegiatan || '';
    const akunOpts = getAkunOptionsForKegiatan(targetSatker, nextKegName);
    const validAkun = akunOpts.some((a) => a.code === preferredAkun)
      ? (preferredAkun as string)
      : akunOpts[0]?.code || '524111';
    return { kegiatan: nextKegName, akun: validAkun };
  };

  const getPpkPoolForSpdForm = (
    targetSatker: string,
    targetUnitKerja?: string,
    includeId?: string
  ) => {
    if (currentUser.role === 'admin') {
      return getPpkOptionsByRoleAndUnit(
        targetSatker,
        '',
        pejabatList,
        userList,
        includeId
      );
    }
    if (isBendahara) {
      return getPpkPoolBySatker(targetSatker, pejabatList, userList, includeId);
    }
    return getPpkOptionsByRoleAndUnit(
      targetSatker,
      targetUnitKerja,
      pejabatList,
      userList,
      includeId
    );
  };

  const getDefaultPpkId = (
    targetSatker = isSatkerScoped ? activeSatker : kodeSatker,
    preferredUnit?: string
  ) => {
    const res = getPpkPoolForSpdForm(
      targetSatker,
      preferredUnit || currentUser.unitKerja
    );
    return res.explicitPpkList[0]?.id || res.pool[0]?.id || '';
  };

  const [selectedPpkId, setSelectedPpkId] = useState(() =>
    getDefaultPpkId(isSatkerScoped ? activeSatker : '416610', currentUser.unitKerja)
  );
  const [selectedLembar2PejabatId, setSelectedLembar2PejabatId] = useState(
    pejabatList.find((pj) => pj.jabatan === 'KPA' || pj.jabatan === 'Kepala Kantor')?.id ||
      pejabatList[0]?.id ||
      ''
  );
  const [keteranganLain, setKeteranganLain] = useState('');
  const [status, setStatus] = useState<PerjalananDinas['status']>('DRAFT');

  // Search picker ASN Pelaksana
  const [pelaksanaSearch, setPelaksanaSearch] = useState('');
  const [isPelaksanaDropdownOpen, setIsPelaksanaDropdownOpen] = useState(false);
  const pelaksanaPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        pelaksanaPickerRef.current &&
        !pelaksanaPickerRef.current.contains(event.target as Node)
      ) {
        setIsPelaksanaDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Pengikut
  const [pengikutList, setPengikutList] = useState<PengikutSPD[]>([]);
  const [pengikutSearch, setPengikutSearch] = useState('');
  const [newPengikutNama, setNewPengikutNama] = useState('');
  const [newPengikutNip, setNewPengikutNip] = useState('');
  const [newPengikutTglLahir, setNewPengikutTglLahir] = useState('');
  const [newPengikutKet, setNewPengikutKet] = useState('Pendamping Pelaksana');

  // Hitung hari otomatis
  const calculateDays = (start: string, end: string) => {
    try {
      const d1 = new Date(start);
      const d2 = new Date(end);
      const diffTime = Math.abs(d2.getTime() - d1.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      return isNaN(diffDays) ? 1 : Math.max(1, diffDays);
    } catch {
      return 1;
    }
  };

  // Format otomatis Nomor SPD: {kode unit kerja}/{no. spd}/KU.00/{bulan}/{tahun}
  const generateAutoNomorSpd = (pegawaiId: string, tglSpd: string, preferredUnitKerja?: string) => {
    const peg = pegawaiList.find((p) => p.id === pegawaiId) || pegawaiList[0];
    const targetUnitName = (
      preferredUnitKerja ||
      (!isPegawaiOnly && hasCurrentUserUnitKerja ? currentUserUnitKerja : peg?.unitKerja) ||
      ''
    ).trim();
    const unit = unitKerjaList.find(
      (u) =>
        u.nama.trim().toLowerCase() === targetUnitName.toLowerCase() ||
        u.kode.trim().toLowerCase() === targetUnitName.toLowerCase()
    );
    const kodeUnit = unit?.kode || 'Kk.28.02.01';

    const sourceList = allSpdList || spdList;
    let maxSeq = sourceList.length;
    for (const s of sourceList) {
      const m = s.nomorSpd.match(/^[^/]+\/(\d+)\/KU\.00\//i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }
    const nextSeqStr = String(maxSeq + 1).padStart(3, '0');

    const parts = (tglSpd || new Date().toISOString().split('T')[0]).split('-');
    const tahunStr = parts[0] || String(new Date().getFullYear());
    const bulanStr = parts[1] || String(new Date().getMonth() + 1).padStart(2, '0');

    return `${kodeUnit}/${nextSeqStr}/KU.00/${bulanStr}/${tahunStr}`;
  };

  const handleOpenAddModal = () => {
    setEditingSpd(null);
    const unitMatchedPegawai =
      isSatkerScoped || (!isPegawaiOnly && hasCurrentUserUnitKerja)
        ? pegawaiList.find(
            (p) =>
              canSatkerAccessSpd(
                { kodeSatker: p.kodeSatker, unitKerja: p.unitKerja, nomorSpd: '' },
                activeSatker,
                unitKerjaList
              ) && matchesPpkUnitKerja(p.unitKerja, currentUser.unitKerja)
          ) ||
          pegawaiList.find((p) =>
            canSatkerAccessSpd(
              { kodeSatker: p.kodeSatker, unitKerja: p.unitKerja, nomorSpd: '' },
              activeSatker,
              unitKerjaList
            )
          )
        : undefined;
    const defaultPegawaiId = isPegawaiOnly
      ? matchedOwnPegawai?.id || pegawaiList[0]?.id || ''
      : unitMatchedPegawai?.id || pegawaiList[0]?.id || '';
    const defaultPeg =
      pegawaiList.find((p) => p.id === defaultPegawaiId) || pegawaiList[0];
    const todayStr = new Date().toISOString().split('T')[0];
    const currentYearStr = todayStr.slice(0, 4) || '2026';

    const matchedPegUnit = unitKerjaList.find(
      (u) => u.nama.trim().toLowerCase() === (defaultPeg?.unitKerja || '').trim().toLowerCase()
    );
    const initialSatker = !isPegawaiOnly
      ? activeSatker
      : defaultPeg?.kodeSatker ||
        (matchedPegUnit ? inferSatkerFromUnitKerja(matchedPegUnit) : activeSatker);
    const anchorUnitKerja =
      !isPegawaiOnly && hasCurrentUserUnitKerja
        ? currentUserUnitKerja
        : defaultPeg?.unitKerja || '';

    setNomorSpd(generateAutoNomorSpd(defaultPegawaiId, todayStr, anchorUnitKerja));
    setNomorSuratTugas('${nomor_naskah}');
    setTanggalSpd(todayStr);
    setSelectedPegawaiId(defaultPegawaiId);
    setPelaksanaSearch('');
    setIsPelaksanaDropdownOpen(false);
    setTingkatBiaya('C');
    setKelasPerjalanan('Ekonomi');
    setMaksudTujuan('Koordinasi dan konsultasi kedinasan');
    setAlatAngkutan('Angkutan Darat');
    setDariKabKota('Rangkasbitung');
    setKeKabKota('Kota Serang');
    setTanggalBerangkat(todayStr);
    setTanggalKembali(todayStr);
    setInstansiPembeban('Kantor Kementerian Agama Kab. Lebak');
    const initialPpkPool = getPpkPoolForSpdForm(initialSatker, anchorUnitKerja).pool;
    const initialPpk =
      initialPpkPool.find((pj) => matchesPpkUnitKerja(pj.satuanKerja, anchorUnitKerja)) ||
      initialPpkPool[0];
    const initialFormSatker = isPegawaiOnly
      ? initialPpk?.kodeSatker?.trim() || initialSatker
      : initialSatker;
    const initPool =
      initialFormSatker === initialSatker
        ? initialPpkPool
        : getPpkPoolForSpdForm(initialFormSatker, anchorUnitKerja).pool;
    const preferredInitPpk =
      initPool.find((pj) => pj.id === initialPpk?.id) ||
      initPool.find((pj) => matchesPpkUnitKerja(pj.satuanKerja, anchorUnitKerja)) ||
      initPool[0];
    setKodeSatker(initialFormSatker);
    const initPpkId = preferredInitPpk?.id || '';
    const initPpkUnit =
      preferredInitPpk?.satuanKerja && preferredInitPpk.satuanKerja.trim() !== '-'
        ? preferredInitPpk.satuanKerja.trim()
        : anchorUnitKerja;
    const resolvedInit = resolveKegiatanAndAkun(
      initialSatker,
      initPpkUnit,
      currentYearStr
    );
    setNamaKegiatan(isPegawaiOnly ? '' : resolvedInit.kegiatan);
    setKodeAkun(isPegawaiOnly ? '' : resolvedInit.akun);
    setSumberAnggaran(`DIPA Satker ${initialFormSatker} TA ${currentYearStr}`);
    setSelectedPpkId(initPpkId);
    setSelectedLembar2PejabatId(
      pejabatList.find((pj) => pj.jabatan === 'KPA' || pj.jabatan === 'Kepala Kantor')?.id ||
        pejabatList[0]?.id ||
        ''
    );
    setKeteranganLain('Sesuai PMK No. 119 Tahun 2023');
    setStatus('DRAFT');
    setPengikutList([]);
    setPengikutSearch('');
    setIsModalOpen(true);
  };

  const isSpdLockedByPpk = (item: PerjalananDinas) =>
    isSpdApprovedByPpk(item) || Boolean(item.keuangan?.ppkValidasiPembayaran);

  const canRoleEditSpd = (item: PerjalananDinas) => !isSpdLockedByPpk(item);

  const isSpdVerifiedByPpk = (item: PerjalananDinas) => isSpdApprovedByPpk(item);

  const handleOpenDeleteModal = (item: PerjalananDinas) => {
    if (isSatkerScoped && !canSatkerAccessSpd(item, activeSatker, unitKerjaList)) {
      setApprovalNotice(
        `Akses ditolak: SPD No. ${item.nomorSpd} milik Satker ${
          resolveEffectiveSpdSatker(item, unitKerjaList)
        }, sedangkan akun Anda hanya dapat mengakses Satker ${activeSatker}.`
      );
      setTimeout(() => setApprovalNotice(''), 5000);
      return;
    }
    if (isSpdLockedByPpk(item)) {
      setApprovalNotice(
        `SPD No. ${item.nomorSpd} telah diverifikasi & divalidasi oleh PPK sehingga tidak dapat dihapus. Tombol hapus aktif kembali jika dikembalikan oleh Bendahara.`
      );
      setTimeout(() => setApprovalNotice(''), 5000);
      return;
    }
    setSpdToDelete(item);
  };

  const handleOpenEditModal = (item: PerjalananDinas) => {
    if (isSatkerScoped && !canSatkerAccessSpd(item, activeSatker, unitKerjaList)) {
      setApprovalNotice(
        `Akses ditolak: SPD No. ${item.nomorSpd} milik Satker ${
          resolveEffectiveSpdSatker(item, unitKerjaList)
        }, sedangkan akun Anda hanya dapat mengakses Satker ${activeSatker}.`
      );
      setTimeout(() => setApprovalNotice(''), 5000);
      return;
    }
    if (!canRoleEditSpd(item)) {
      setApprovalNotice(
        `SPD No. ${item.nomorSpd} telah diverifikasi & divalidasi oleh PPK sehingga tidak dapat diedit. Tombol edit aktif kembali jika dikembalikan oleh Bendahara.`
      );
      setTimeout(() => setApprovalNotice(''), 5000);
      return;
    }
    const itemSatker = isPegawaiOnly
      ? resolveEffectiveSpdPpkSatker(item, pejabatList, userList, unitKerjaList)
      : isSatkerScoped
        ? activeSatker
        : resolveEffectiveSpdSatker(item, unitKerjaList);
    const editAnchorUnit =
      !isPegawaiOnly && hasCurrentUserUnitKerja && itemSatker === activeSatker
        ? currentUserUnitKerja
        : item.unitKerja ||
          pegawaiList.find((pg) => pg.id === item.pegawaiId)?.unitKerja ||
          currentUser.unitKerja;
    setEditingSpd(item);
    setNomorSpd(item.nomorSpd);
    setNomorSuratTugas(item.nomorSuratTugas);
    setTanggalSpd(item.tanggalSpd);
    setSelectedPegawaiId(item.pegawaiId);
    setPelaksanaSearch('');
    setIsPelaksanaDropdownOpen(false);
    setTingkatBiaya(item.tingkatBiaya);
    setKelasPerjalanan(item.kelasPerjalanan);
    setMaksudTujuan(item.maksudTujuan);
    setAlatAngkutan(item.alatAngkutan);
    setDariKabKota(item.dariKabKota);
    setKeKabKota(item.keKabKota);
    setTanggalBerangkat(item.tanggalBerangkat);
    setTanggalKembali(item.tanggalKembali);
    setKodeSatker(itemSatker);
    setInstansiPembeban(item.instansiPembeban);
    const satkerPool = getPpkPoolForSpdForm(itemSatker, editAnchorUnit, item.ppkId).pool;
    const matchedEditPpk =
      satkerPool.find((pj) => pj.id === item.ppkId) ||
      satkerPool.find(
        (pj) =>
          (item.nipPpk &&
            item.nipPpk !== '-' &&
            pj.nip.replace(/\s+/g, '') === item.nipPpk.replace(/\s+/g, '')) ||
          (item.namaPpk &&
            item.namaPpk !== '-' &&
            pj.nama.trim().toLowerCase() === item.namaPpk.trim().toLowerCase())
      ) ||
      satkerPool.find((pj) => matchesPpkUnitKerja(pj.satuanKerja, editAnchorUnit)) ||
      satkerPool[0];
    const resolvedEditPpkId = matchedEditPpk?.id || '';
    const resolvedEditPpkUnit =
      matchedEditPpk?.satuanKerja && matchedEditPpk.satuanKerja.trim() !== '-'
        ? matchedEditPpk.satuanKerja.trim()
        : editAnchorUnit;
    const resolvedEdit = resolveKegiatanAndAkun(
      itemSatker,
      resolvedEditPpkUnit,
      item.tanggalSpd?.slice(0, 4),
      item.namaKegiatan,
      item.kodeAkun
    );
    setNamaKegiatan(isPegawaiOnly ? item.namaKegiatan || '' : resolvedEdit.kegiatan);
    setKodeAkun(isPegawaiOnly ? item.kodeAkun || '' : resolvedEdit.akun);
    setSumberAnggaran(item.sumberAnggaran);
    setSelectedPpkId(resolvedEditPpkId);
    setSelectedLembar2PejabatId(
      item.penandatanganLembar2Id ||
        pejabatList.find((pj) => pj.nama === item.penandatanganLembar2Nama)?.id ||
        pejabatList.find((pj) => pj.jabatan === 'KPA' || pj.jabatan === 'Kepala Kantor')?.id ||
        pejabatList[0]?.id ||
        ''
    );
    setKeteranganLain(item.keteranganLain);
    setStatus(item.status);
    setPengikutList(item.pengikut || []);
    setPengikutSearch('');
    setIsModalOpen(true);
  };

  const addPengikutFromPegawai = (peg: Pegawai) => {
    const cleanNip = peg.nip.replace(/\s+/g, '');
    const alreadyExists = pengikutList.some(
      (pg) => (pg.nip && pg.nip.replace(/\s+/g, '') === cleanNip) || pg.nama === peg.nama
    );
    if (alreadyExists) return;

    const item: PengikutSPD = {
      id: `png-${peg.id}-${Date.now()}`,
      nama: peg.nama,
      nip: peg.nip,
      tanggalLahir: peg.tanggalLahir || '1990-01-01',
      pangkatGolongan: peg.pangkatGolongan,
      keterangan: peg.jabatan || 'Pendamping Pelaksana',
    };
    setPengikutList((prev) => [...prev, item]);
    setPengikutSearch('');
  };

  const addPengikut = () => {
    if (!newPengikutNama.trim()) return;
    const item: PengikutSPD = {
      id: `png-${Date.now()}`,
      nama: newPengikutNama.trim(),
      nip: newPengikutNip.trim() || undefined,
      tanggalLahir: newPengikutTglLahir || '1990-01-01',
      keterangan: newPengikutKet.trim() || 'Pendamping',
    };
    setPengikutList([...pengikutList, item]);
    setNewPengikutNama('');
    setNewPengikutNip('');
    setNewPengikutTglLahir('');
  };

  const removePengikut = (id: string) => {
    setPengikutList(pengikutList.filter((p) => p.id !== id));
  };

  const effectiveFormSatker = isSatkerScoped ? activeSatker : kodeSatker;
  const selectedPegInForm = pegawaiList.find((p) => p.id === selectedPegawaiId);
  // PPK Satker/Unit Kerja tetap mengacu pada Unit Kerja user Operator / Admin Unit Kerja
  // (bukan berubah mengikuti unit kerja ASN Pelaksana yang dipilih)
  const isUnitAnchoredToCurrentUser =
    !isPegawaiOnly &&
    hasCurrentUserUnitKerja &&
    effectiveFormSatker === activeSatker;
  const activeFormUnitKerja = (
    isUnitAnchoredToCurrentUser
      ? currentUserUnitKerja
      : editingSpd?.unitKerja || selectedPegInForm?.unitKerja || currentUserUnitKerja || ''
  ).trim();
  const satkerPpkPoolResult = useMemo(
    () =>
      getPpkPoolForSpdForm(
        effectiveFormSatker,
        activeFormUnitKerja,
        editingSpd?.ppkId
      ),
    [
      currentUser.role,
      isBendahara,
      pejabatList,
      userList,
      effectiveFormSatker,
      activeFormUnitKerja,
      editingSpd?.ppkId,
    ]
  );
  const satkerPpkOptions = satkerPpkPoolResult.pool;

  const chosenPpkInForm =
    satkerPpkOptions.find((pj) => pj.id === selectedPpkId) || satkerPpkOptions[0];
  const selectedPpkUnitKerja = (
    chosenPpkInForm?.satuanKerja && chosenPpkInForm.satuanKerja.trim() !== '-'
      ? chosenPpkInForm.satuanKerja
      : activeFormUnitKerja
  ).trim();

  useEffect(() => {
    if (!isModalOpen) return;
    if (satkerPpkOptions.length === 0) {
      if (selectedPpkId !== '') setSelectedPpkId('');
      return;
    }
    if (!satkerPpkOptions.some((p) => p.id === selectedPpkId)) {
      const preferred =
        satkerPpkOptions.find((pj) =>
          matchesPpkUnitKerja(pj.satuanKerja, activeFormUnitKerja)
        ) || satkerPpkOptions[0];
      setSelectedPpkId(preferred.id);
    }
  }, [isModalOpen, satkerPpkOptions, selectedPpkId, activeFormUnitKerja]);

  useEffect(() => {
    if (!isModalOpen || isPegawaiOnly) return;
    const opts = getSatkerKegiatanOptions(
      effectiveFormSatker,
      selectedPpkUnitKerja,
      tanggalSpd?.slice(0, 4)
    );
    if (opts.length === 0) {
      if (namaKegiatan !== '') setNamaKegiatan('');
      return;
    }
    if (!opts.some((k) => k.namaKegiatan === namaKegiatan)) {
      const nextKeg = opts[0].namaKegiatan;
      setNamaKegiatan(nextKeg);
      const nextAkuns = getAkunOptionsForKegiatan(effectiveFormSatker, nextKeg);
      if (!nextAkuns.some((a) => a.code === kodeAkun)) {
        setKodeAkun(nextAkuns[0]?.code || '524111');
      }
    }
  }, [
    isModalOpen,
    isPegawaiOnly,
    effectiveFormSatker,
    selectedPpkUnitKerja,
    tanggalSpd,
    anggaranList,
  ]);

  const handleSelectPelaksana = (nextPegId: string) => {
    setSelectedPegawaiId(nextPegId);
    setPelaksanaSearch('');
    setIsPelaksanaDropdownOpen(false);
    // Tidak mengubah Kode Satker, Unit Kerja PPK, ataupun PPK Satker ketika memilih pelaksana dari unit lain
  };

  const pelaksanaSearchClean = pelaksanaSearch.trim().toLowerCase();
  const pelaksanaSearchNoSpace = pelaksanaSearchClean.replace(/\s+/g, '');
  const matchedPegawaiForPelaksana = useMemo(() => {
    if (!pelaksanaSearchClean) return pegawaiList;
    return pegawaiList.filter((p) => {
      const matchNama = p.nama.toLowerCase().includes(pelaksanaSearchClean);
      const matchNip =
        p.nip.toLowerCase().includes(pelaksanaSearchClean) ||
        p.nip.replace(/\s+/g, '').includes(pelaksanaSearchNoSpace);
      const matchJabatan = (p.jabatan || '').toLowerCase().includes(pelaksanaSearchClean);
      const matchUnit = (p.unitKerja || '').toLowerCase().includes(pelaksanaSearchClean);
      const matchPangkat = (p.pangkatGolongan || '').toLowerCase().includes(pelaksanaSearchClean);
      return matchNama || matchNip || matchJabatan || matchUnit || matchPangkat;
    });
  }, [pegawaiList, pelaksanaSearchClean, pelaksanaSearchNoSpace]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const peg = pegawaiList.find((p) => p.id === selectedPegawaiId) || pegawaiList[0];
    const selectedSatkerPpk =
      satkerPpkOptions.find((p) => p.id === selectedPpkId) || satkerPpkOptions[0];
    const ppk =
      selectedSatkerPpk ||
      pejabatList.find((p) => p.id === selectedPpkId) ||
      pejabatList[0];
    const formSatker = isPegawaiOnly
      ? selectedSatkerPpk?.kodeSatker || effectiveFormSatker
      : effectiveFormSatker;
    const kpa =
      pejabatList.find((p) => p.jabatan === 'KPA' || p.jabatan === 'Kepala Kantor') ||
      pejabatList[0];
    const bendaharaSatker = resolveBendaharaBySatker(formSatker, pejabatList, userList);
    const lembar2Pejabat =
      pejabatList.find((pj) => pj.id === selectedLembar2PejabatId) || kpa || pejabatList[0];
    const isAnKepalaKantor = lembar2Pejabat
      ? lembar2Pejabat.jabatan !== 'Kepala Kantor' &&
        lembar2Pejabat.jabatan !== 'KPA' &&
        (lembar2Pejabat.jabatan as string) !== 'Kepala Kantor merangkap KPA'
      : false;

    const lamaHari = calculateDays(tanggalBerangkat, tanggalKembali);

    const nextStatus: PerjalananDinas['status'] = !editingSpd
      ? 'DRAFT'
      : isStatusLockedRole
      ? editingSpd.status === 'PERBAIKI_SPD' ||
        editingSpd.status === 'DIKEMBALIKAN' ||
        editingSpd.status === 'DITOLAK'
        ? 'DRAFT'
        : editingSpd.status
      : status;

    const isNextApproved =
      nextStatus !== 'DRAFT' &&
      nextStatus !== 'PERBAIKI_SPD' &&
      nextStatus !== 'DIKEMBALIKAN' &&
      nextStatus !== 'DITOLAK';

    const nextKeuangan = isNextApproved ? editingSpd?.keuangan : undefined;

    const newSpd: PerjalananDinas = {
      id: editingSpd ? editingSpd.id : `spd-${Date.now()}`,
      nomorSpd: nomorSpd.trim(),
      nomorSuratTugas: nomorSuratTugas.trim(),
      lembarKe: 'I',
      kodeNo: 'KU.03/VII',
      tanggalSpd,
      pegawaiId: peg.id,
      namaPegawai: peg.nama,
      nip: peg.nip,
      pangkatGolongan: peg.pangkatGolongan,
      jabatan: peg.jabatan,
      unitKerja: peg.unitKerja,
      tingkatBiaya,
      kelasPerjalanan,
      maksudTujuan: maksudTujuan.trim(),
      alatAngkutan,
      dariKabKota: dariKabKota.trim(),
      keKabKota: keKabKota.trim(),
      tanggalBerangkat,
      tanggalKembali,
      lamaHari,
      kodeSatker: formSatker,
      instansiPembeban,
      namaKegiatan: namaKegiatan.trim() || editingSpd?.namaKegiatan,
      kodeAkun,
      sumberAnggaran,
      ppkId: ppk?.id || '',
      namaPpk: ppk?.nama || '-',
      nipPpk: ppk?.nip || '-',
      jabatanPpk: ppk ? `${ppk.jabatan} (${ppk.satuanKerja})` : 'Pejabat Pembuat Komitmen',
      kpaNama: kpa?.nama || 'Dr. H. Badrudin, S.Ag., M.Pd.I',
      kpaNip: kpa?.nip || '19700315 199603 1 002',
      bendaharaNama: bendaharaSatker.nama,
      bendaharaNip: bendaharaSatker.nip,
      penandatanganLembar2Id: lembar2Pejabat?.id,
      penandatanganLembar2Nama: lembar2Pejabat?.nama,
      penandatanganLembar2Nip: lembar2Pejabat?.nip,
      penandatanganLembar2Jabatan: lembar2Pejabat?.jabatan,
      isAnKepalaKantor,
      pengikut: pengikutList,
      keteranganLain: keteranganLain.trim(),
      status: nextStatus,
      suratUndanganNama: editingSpd?.suratUndanganNama,
      suratUndanganDataUrl: editingSpd?.suratUndanganDataUrl,
      suratUndanganUploadedAt: editingSpd?.suratUndanganUploadedAt,
      nomorUndangan: editingSpd?.nomorUndangan,
      perihalUndangan: editingSpd?.perihalUndangan,
      laporan: editingSpd?.laporan,
      keuangan: nextKeuangan,
      createdAt: editingSpd ? editingSpd.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onSaveSpd(newSpd);
    setIsModalOpen(false);
    if (!editingSpd || nextStatus === 'DRAFT') {
      setApprovalNotice(
        `Dokumen SPD No. ${newSpd.nomorSpd} berhasil disimpan dan dikirim ke halaman Verifikasi & Validasi PPK Satker ${effectiveFormSatker}.`
      );
      setTimeout(() => setApprovalNotice(''), 5500);
    }
  };

  const confirmDeleteSpd = () => {
    if (!spdToDelete) return;
    if (isSpdLockedByPpk(spdToDelete)) {
      setSpdToDelete(null);
      return;
    }
    const deletedNomor = spdToDelete.nomorSpd;
    onDeleteSpd(spdToDelete.id);
    setSpdToDelete(null);
    setApprovalNotice(`Dokumen SPD No. ${deletedNomor} berhasil dihapus.`);
    setTimeout(() => setApprovalNotice(''), 4000);
  };

  const unitKerjaOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    const addUnit = (rawName?: string, ukObj?: UnitKerja) => {
      const nama = (rawName || '').trim();
      if (!nama || nama === '-') return;
      if (isPpkUnitScoped && !matchesPpkUnitKerja(nama, currentUserUnitKerja)) {
        return;
      }
      if (isSatkerScoped) {
        const satker = ukObj
          ? isUnitInSatker416610(ukObj.kode, unitKerjaList)
            ? SATKER_416610_CODE
            : (ukObj.kodeSatker || '').trim() ||
              inferSatkerFromUnitKerja({ kode: ukObj.kode, nama, kodeSatker: ukObj.kodeSatker })
          : inferSatkerFromUnitKerja({ kode: '', nama });
        if (satker !== activeSatker) return;
      }
      const key = nama.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      options.push(nama);
    };

    unitKerjaList
      .filter((uk) => uk.statusAktif !== false)
      .forEach((uk) => addUnit(uk.nama, uk));

    spdList.forEach((s) => {
      if (isSatkerScoped && !canSatkerAccessSpd(s, activeSatker, unitKerjaList)) return;
      addUnit(resolveSpdPpkUnitKerja(s, pejabatList, userList));
    });

    if (isPpkUnitScoped && options.length === 0 && currentUserUnitKerja) {
      options.push(currentUserUnitKerja);
    }

    return options.sort((a, b) => a.localeCompare(b, 'id'));
  }, [
    unitKerjaList,
    spdList,
    pejabatList,
    userList,
    isSatkerScoped,
    isPpkUnitScoped,
    currentUserUnitKerja,
    activeSatker,
  ]);

  const effectiveUnitKerjaFilter = isPpkUnitScoped
    ? unitKerjaOptions[0] || currentUserUnitKerja
    : unitKerjaFilter;

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const targetUnit = (effectiveUnitKerjaFilter || 'ALL').trim();

    return spdList.filter((s) => {
      const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
      const matchSearch =
        !q ||
        s.nomorSpd.toLowerCase().includes(q) ||
        s.namaPegawai.toLowerCase().includes(q) ||
        s.keKabKota.toLowerCase().includes(q) ||
        s.maksudTujuan.toLowerCase().includes(q) ||
        (s.namaPpk || '').toLowerCase().includes(q) ||
        spdPpkUnit.toLowerCase().includes(q) ||
        (s.unitKerja || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;

      const matchSatkerAndPpkUnit =
        isPpk || isOperator
          ? isSpdVisibleForPpkOrOperatorUnit(
              s,
              currentUser,
              currentUserUnitKerja,
              pejabatList,
              userList,
              unitKerjaList,
              activeSatker
            )
          : !isSatkerScoped || canSatkerAccessSpd(s, activeSatker, unitKerjaList);

      const matchUnitKerja =
        targetUnit === 'ALL' ||
        matchesUnitText(spdPpkUnit, targetUnit) ||
        spdPpkUnit.toLowerCase() === targetUnit.toLowerCase();

      return matchSearch && matchStatus && matchSatkerAndPpkUnit && matchUnitKerja;
    });
  }, [
    spdList,
    unitKerjaList,
    pejabatList,
    userList,
    isSatkerScoped,
    isPpk,
    isOperator,
    currentUser,
    currentUserUnitKerja,
    activeSatker,
    searchTerm,
    statusFilter,
    effectiveUnitKerjaFilter,
  ]);

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRows = filtered.slice(startIndex, startIndex + pageSize);
  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalItems);

  const updateFilter = (patch: Partial<SPDFilterState>, resetPage = true) => {
    onFilterChange({
      ...filterState,
      ...patch,
      currentPage: resetPage ? 1 : patch.currentPage ?? safePage,
    });
  };

  const statusLabels: Record<PerjalananDinas['status'], string> = {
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

  const statusBadgeClasses: Record<PerjalananDinas['status'], string> = {
    TERBAYAR: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    DISETUJUI_BENDAHARA: 'bg-teal-50 text-teal-800 border-teal-200',
    MENUNGGU_BENDAHARA: 'bg-sky-50 text-sky-800 border-sky-200',
    SELESAI_LPJ: 'bg-blue-50 text-blue-800 border-blue-200',
    BERJALAN: 'bg-amber-50 text-amber-800 border-amber-200',
    DISETUJUI: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    PERBAIKI_SPD: 'bg-orange-50 text-orange-800 border-orange-200',
    DIKEMBALIKAN: 'bg-orange-50 text-orange-800 border-orange-200',
    DITOLAK: 'bg-red-50 text-red-800 border-red-200',
    DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const pengikutSearchClean = pengikutSearch.trim().toLowerCase();
  const pengikutSearchNoSpace = pengikutSearchClean.replace(/\s+/g, '');
  const matchedPegawaiForPengikut = pengikutSearchClean
    ? pegawaiList.filter((p) => {
        const matchNama = p.nama.toLowerCase().includes(pengikutSearchClean);
        const matchNip =
          p.nip.toLowerCase().includes(pengikutSearchClean) ||
          p.nip.replace(/\s+/g, '').includes(pengikutSearchNoSpace);
        return matchNama || matchNip;
      })
    : [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
            Modul Utama SPD Kemenag Lebak
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-1.5">
            Entri & Penerbitan Surat Perjalanan Dinas (SPD)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Menerbitkan berkas SPD resmi, penugasan ASN, pengikut, penandatangan PPK, dan estimasi biaya PMK 119/2023.
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-colors shrink-0"
        >
          <FilePlus className="w-4 h-4" />
          <span>Buat SPD Baru</span>
        </button>
      </div>

      {approvalNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3.5 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="font-medium">{approvalNotice}</span>
        </div>
      )}

      {uploadErrorNotice && (
        <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl p-3.5 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
          <span className="font-medium">{uploadErrorNotice}</span>
        </div>
      )}

      <input
        ref={pdfFileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleSuratUndanganFileChange}
        className="hidden"
        aria-label="Upload File Surat Undangan PDF"
      />

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari No. SPD, nama pelaksana, kota tujuan..."
            value={searchTerm}
            onChange={(e) => updateFilter({ searchTerm: e.target.value })}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Unit Kerja:</span>
          <select
            aria-label="Filter Unit Kerja SPD"
            value={effectiveUnitKerjaFilter}
            disabled={isPpkUnitScoped}
            onChange={(e) => updateFilter({ unitKerjaFilter: e.target.value })}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 focus:ring-1 focus:ring-emerald-600 max-w-[230px] disabled:opacity-75 disabled:cursor-not-allowed"
          >
            {!isPpkUnitScoped && <option value="ALL">Semua Unit Kerja</option>}
            {unitKerjaOptions.map((uk) => (
              <option key={uk} value={uk}>
                {uk}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 font-medium ml-1">Status Berkas:</span>
          <select
            aria-label="Filter Status Berkas SPD"
            value={statusFilter}
            onChange={(e) => updateFilter({ statusFilter: e.target.value })}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 focus:ring-1 focus:ring-emerald-600"
          >
            <option value="ALL">Semua Status</option>
            <option value="DRAFT">Menunggu Verifikasi PPK</option>
            <option value="PERBAIKI_SPD">Dikembalikan oleh PPK</option>
            <option value="DIKEMBALIKAN">Dikembalikan Ke PPK</option>
            <option value="DITOLAK">Ditolak PPK</option>
            <option value="DISETUJUI">Disetujui PPK</option>
            <option value="BERJALAN">Sedang Berjalan</option>
            <option value="SELESAI_LPJ">Laporan Selesai</option>
            <option value="MENUNGGU_BENDAHARA">Menunggu Verifikasi Bendahara</option>
            <option value="DISETUJUI_BENDAHARA">Disetujui Bendahara</option>
            <option value="TERBAYAR">Telah Dibayar</option>
          </select>
        </div>
      </div>

      {/* SPD Table with Always-Visible Horizontal Scrollbar & Sticky Pagination Footer */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
        <div className="always-scrollbar overflow-x-scroll overflow-y-auto max-h-[calc(100vh-415px)] min-h-[260px]">
          <table className="w-full min-w-[1220px] text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur-xs shadow-[inset_0_-1px_0_#cbd5e1]">
              <tr className="font-semibold text-slate-700 uppercase text-[11px] tracking-wide">
                <th className="py-3 px-3 w-12 text-center">No</th>
                <th className="py-3 px-3.5 min-w-[210px]">No. SPD & Tanggal</th>
                <th className="py-3 px-3.5 min-w-[205px]">Pegawai Pelaksana</th>
                <th className="py-3 px-3.5 min-w-[235px]">Rute & Maksud Penugasan</th>
                <th className="py-3 px-3.5 min-w-[140px]">Jadwal & Hari</th>
                <th className="py-3 px-3.5 min-w-[155px]">Biaya PMK 119</th>
                <th className="py-3 px-2.5 w-[136px] min-w-[136px] max-w-[136px] text-center">Status</th>
                <th className="py-3 px-3.5 w-[250px] min-w-[250px] text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Tidak ditemukan dokumen SPD yang sesuai kriteria.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((spd, idx) => (
                  <tr
                    key={spd.id}
                    className="odd:bg-white even:bg-slate-50/45 hover:bg-emerald-50/35 transition-colors"
                  >
                    <td className="py-3 px-3 font-mono text-slate-500 text-center align-middle">
                      {startIndex + idx + 1}
                    </td>
                    <td className="py-3 px-3.5 align-top">
                      <div className="font-mono font-bold text-slate-900 leading-snug">
                        {spd.nomorSpd}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        ST: {spd.nomorSuratTugas}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[10px] text-slate-500">
                          Tgl: {formatTanggalIndo(spd.tanggalSpd)}
                        </span>
                        <span className="text-[10px] font-mono bg-slate-100 border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                          Satker {spd.kodeSatker || '416610'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3.5 align-top">
                      <div className="font-bold text-slate-900 leading-snug">{spd.namaPegawai}</div>
                      <div className="font-mono text-slate-500 text-[11px] mt-0.5">
                        NIP. {spd.nip}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{spd.pangkatGolongan}</div>
                      {spd.pengikut && spd.pengikut.length > 0 && (
                        <span className="inline-block mt-1 text-[10px] bg-slate-100 border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-mono">
                          +{spd.pengikut.length} Pengikut
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3.5 max-w-[270px] align-top">
                      <div className="font-semibold text-emerald-800 leading-snug">
                        {spd.dariKabKota} &rarr; {spd.keKabKota}
                      </div>
                      <div
                        className="text-slate-600 line-clamp-2 text-[11px] mt-0.5 leading-relaxed"
                        title={spd.maksudTujuan}
                      >
                        {spd.maksudTujuan}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        PPK: <span className="font-medium text-slate-700">{spd.namaPpk}</span>
                        {(() => {
                          const ppkUnit = resolveSpdPpkUnitKerja(spd, pejabatList, userList);
                          return ppkUnit && ppkUnit !== '-' ? (
                            <span className="text-slate-400"> &middot; {ppkUnit}</span>
                          ) : null;
                        })()}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap align-top">
                      <div className="text-slate-800 font-medium">
                        {formatTanggalIndo(spd.tanggalBerangkat)}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        s.d. {formatTanggalIndo(spd.tanggalKembali)}
                      </div>
                      <span className="inline-block mt-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 rounded">
                        {spd.lamaHari} Hari Kerja
                      </span>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap align-top">
                      {isSpdVerifiedByPpk(spd) ? (
                        <div className="font-mono font-bold text-slate-900">
                          {formatRupiah(spd.keuangan?.totalBiaya || 0)}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                          <Clock className="w-3 h-3" />
                          Belum diverifikasi PPK
                        </span>
                      )}
                      <div className="text-[10px] text-slate-500 mt-1">Akun: {spd.kodeAkun}</div>
                      <div className="text-[10px] text-slate-400">
                        Tingkat: {spd.tingkatBiaya} ({spd.kelasPerjalanan})
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 w-[136px] min-w-[136px] max-w-[136px] align-middle text-center">
                      <div className="w-[120px] mx-auto flex flex-col items-center justify-center gap-1">
                        <span
                          className={`inline-flex items-center justify-center w-full px-2 py-1 rounded-md border text-[11px] font-semibold leading-tight text-center ${
                            statusBadgeClasses[spd.status]
                          }`}
                        >
                          {statusLabels[spd.status]}
                        </span>
                        {(spd.status === 'PERBAIKI_SPD' ||
                          spd.status === 'DIKEMBALIKAN' ||
                          spd.status === 'DITOLAK' ||
                          spd.status === 'DRAFT') &&
                          spd.keuangan?.catatanVerifikasi && (
                            <div
                              className="text-[10px] text-red-600 w-full truncate leading-tight"
                              title={spd.keuangan.catatanVerifikasi}
                            >
                              {spd.keuangan.catatanVerifikasi}
                            </div>
                          )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-middle text-center w-[250px] min-w-[250px]">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        {/* Baris 1: Lampiran Surat Undangan */}
                        <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
                          <button
                            type="button"
                            onClick={() => triggerUploadSuratUndangan(spd)}
                            className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 border whitespace-nowrap ${
                              spd.suratUndanganDataUrl
                                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                            title={
                              spd.suratUndanganDataUrl
                                ? `Ganti Surat Undangan PDF (${spd.suratUndanganNama || 'surat-undangan.pdf'})`
                                : 'Upload File Surat Undangan (PDF)'
                            }
                          >
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span>{spd.suratUndanganDataUrl ? 'Ganti PDF' : 'Upload Undangan PDF'}</span>
                          </button>

                          {spd.suratTugasTteDataUrl && (
                            <button
                              type="button"
                              onClick={() => setStViewerSpd(spd)}
                              className="h-7 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-md text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                              title={`Lihat Surat Tugas TTE: ${spd.suratTugasTteNama || 'surat-tugas.pdf'}`}
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>Lihat ST</span>
                            </button>
                          )}

                          {spd.suratUndanganDataUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPdfViewerSpd(spd)}
                                className="h-7 px-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                                title={`Lihat Surat Undangan PDF: ${spd.suratUndanganNama || 'surat-undangan.pdf'}`}
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>Lihat PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenUndanganInfoModal(spd)}
                                className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 border whitespace-nowrap ${
                                  spd.nomorUndangan || spd.perihalUndangan
                                    ? 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-300'
                                    : 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                                }`}
                                title={
                                  spd.nomorUndangan
                                    ? `No. Undangan: ${spd.nomorUndangan}${spd.perihalUndangan ? ` — ${spd.perihalUndangan}` : ''}`
                                    : 'Input Nomor Surat & Perihal Undangan untuk Dasar Surat Tugas'
                                }
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span>No. Undangan</span>
                              </button>
                            </>
                          )}
                        </div>

                        {/* Baris 2: Aksi Pengelolaan Data SPD */}
                        {(() => {
                          const isLocked = isSpdLockedByPpk(spd);
                          return (
                            <div className="grid grid-cols-2 gap-1.5 w-full max-w-[220px]">
                              <button
                                type="button"
                                disabled={isLocked}
                                onClick={() => handleOpenEditModal(spd)}
                                className="h-7 px-2.5 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100 disabled:hover:text-slate-400 disabled:opacity-60 disabled:cursor-not-allowed rounded-md text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1"
                                title={
                                  isLocked
                                    ? 'Edit dinonaktifkan karena SPD telah diverifikasi & divalidasi PPK (aktif kembali jika dikembalikan Bendahara)'
                                    : 'Edit Data SPD'
                                }
                              >
                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={isLocked}
                                onClick={() => handleOpenDeleteModal(spd)}
                                className="h-7 px-2.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100 disabled:hover:text-slate-400 disabled:opacity-60 disabled:cursor-not-allowed rounded-md text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1"
                                title={
                                  isLocked
                                    ? 'Hapus dinonaktifkan karena SPD telah diverifikasi & divalidasi PPK (aktif kembali jika dikembalikan Bendahara)'
                                    : 'Hapus Data SPD'
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar (Always Visible Footer Tabel) */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600">Tampilkan:</span>
              <select
                aria-label="Jumlah baris SPD per halaman"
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

      {/* Modal Add / Edit SPD */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-3xl w-full my-8 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <div>
                <h3 className="font-bold text-base">
                  {editingSpd ? 'Edit Surat Perjalanan Dinas (SPD)' : 'Formulir Penerbitan SPD Baru'}
                </h3>
                <p className="text-xs text-emerald-100">
                  Format Baku Kementerian Agama Kab. Lebak (PMK No. 119 Tahun 2023)
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              {/* Bagian 1: Nomor dan Dasar */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <span className="font-bold text-slate-800 block text-xs">
                  1. Nomor Administrasi & Tanggal Surat
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor SPD (Otomatis) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      readOnly={!editingSpd}
                      value={nomorSpd}
                      onChange={(e) => setNomorSpd(e.target.value)}
                      placeholder="Kk.28.02.01/001/KU.00/11/2026"
                      className={`w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono ${
                        !editingSpd ? 'bg-emerald-50/60 text-emerald-900 font-semibold' : 'bg-white'
                      }`}
                    />
                    <span className="block text-[10px] text-slate-500 mt-1">
                      Format: Kode Unit / No. Urut / KU.00 / Bulan / Tahun
                    </span>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor Surat Tugas (ST) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={nomorSuratTugas}
                      onChange={(e) => setNomorSuratTugas(e.target.value)}
                      placeholder="${nomor_naskah}"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                    />
                    <span className="block text-[10px] text-slate-500 mt-1">
                      Default TTE Srikandi: <code className="font-mono">{'${nomor_naskah}'}</code>
                    </span>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Penerbitan SPD
                    </label>
                    <input
                      type="date"
                      value={tanggalSpd}
                      onChange={(e) => {
                        const nextTgl = e.target.value;
                        setTanggalSpd(nextTgl);
                        if (!editingSpd) {
                          setNomorSpd(generateAutoNomorSpd(selectedPegawaiId, nextTgl));
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 2: Pegawai & Pejabat PPK */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 block text-xs">
                    2. Pegawai yang Melaksanakan Perjalanan Dinas
                  </span>
                  <div>
                    <label
                      htmlFor="search-asn-pelaksana"
                      className="block font-semibold text-slate-700 mb-1"
                    >
                      Pilih ASN Pelaksana <span className="text-red-500">*</span>
                    </label>
                    {isPegawaiOnly && !!matchedOwnPegawai ? (
                      <div className="p-2.5 bg-slate-100 border border-slate-300 rounded-lg text-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {selectedPegInForm?.nama || matchedOwnPegawai.nama}
                          </span>
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                          NIP. {selectedPegInForm?.nip || matchedOwnPegawai.nip}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {selectedPegInForm?.pangkatGolongan || matchedOwnPegawai.pangkatGolongan} ·{' '}
                          {selectedPegInForm?.jabatan || matchedOwnPegawai.jabatan} ({selectedPegInForm?.unitKerja || matchedOwnPegawai.unitKerja})
                        </div>
                      </div>
                    ) : (
                      <div ref={pelaksanaPickerRef} className="relative space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="search-asn-pelaksana"
                            type="text"
                            value={pelaksanaSearch}
                            onFocus={() => setIsPelaksanaDropdownOpen(true)}
                            onClick={() => setIsPelaksanaDropdownOpen(true)}
                            onChange={(e) => {
                              setPelaksanaSearch(e.target.value);
                              setIsPelaksanaDropdownOpen(true);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setIsPelaksanaDropdownOpen(false);
                              } else if (e.key === 'Enter' && isPelaksanaDropdownOpen) {
                                e.preventDefault();
                                if (matchedPegawaiForPelaksana.length > 0) {
                                  handleSelectPelaksana(matchedPegawaiForPelaksana[0].id);
                                }
                              }
                            }}
                            placeholder="Cari nama pegawai, NIP, jabatan, atau unit kerja..."
                            className="w-full pl-8 pr-14 py-2 bg-white border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none text-xs"
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {pelaksanaSearch && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPelaksanaSearch('');
                                  setIsPelaksanaDropdownOpen(true);
                                }}
                                title="Bersihkan pencarian"
                                className="p-0.5 text-slate-400 hover:text-slate-700"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setIsPelaksanaDropdownOpen((prev) => !prev)}
                              title="Tampilkan / sembunyikan daftar pegawai"
                              className="p-0.5 text-slate-500 hover:text-slate-800"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform ${
                                  isPelaksanaDropdownOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {isPelaksanaDropdownOpen && (
                          <div className="absolute z-30 left-0 right-0 top-[38px] bg-white border border-slate-300 rounded-lg shadow-lg overflow-hidden">
                            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600 flex items-center justify-between">
                              <span>
                                Menampilkan {matchedPegawaiForPelaksana.length} dari {pegawaiList.length} pegawai
                              </span>
                              <span className="text-emerald-700">Lintas unit kerja didukung</span>
                            </div>
                            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                              {matchedPegawaiForPelaksana.length === 0 ? (
                                <div className="px-3 py-4 text-center text-[11px] text-slate-500">
                                  Tidak ada pegawai yang cocok dengan pencarian &ldquo;{pelaksanaSearch}&rdquo;.
                                </div>
                              ) : (
                                matchedPegawaiForPelaksana.map((p) => {
                                  const isSelected = p.id === selectedPegawaiId;
                                  const isCrossUnit =
                                    Boolean(activeFormUnitKerja) &&
                                    !matchesPpkUnitKerja(p.unitKerja, activeFormUnitKerja);
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => handleSelectPelaksana(p.id)}
                                      className={`w-full px-3 py-2 text-left transition-colors flex items-start justify-between gap-2 ${
                                        isSelected
                                          ? 'bg-emerald-50 hover:bg-emerald-100/70'
                                          : 'hover:bg-slate-50'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-semibold text-slate-900 text-xs">
                                            {p.nama}
                                          </span>
                                          <span
                                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                                              isCrossUnit
                                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                                : 'bg-slate-100 text-slate-700'
                                            }`}
                                          >
                                            {p.unitKerja || '-'}
                                          </span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 mt-0.5">
                                          <span className="font-mono">NIP. {p.nip}</span> ·{' '}
                                          {p.pangkatGolongan} · {p.jabatan}
                                        </div>
                                      </div>
                                      {isSelected && (
                                        <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                      )}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}

                        {selectedPegInForm ? (
                          <div className="p-2.5 bg-white border border-emerald-200 rounded-lg">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                  ASN Pelaksana Terpilih
                                </div>
                                <div className="font-bold text-slate-900 text-xs mt-0.5">
                                  {selectedPegInForm.nama}
                                </div>
                                <div className="text-[11px] text-slate-600 font-mono">
                                  NIP. {selectedPegInForm.nip}
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  {selectedPegInForm.pangkatGolongan} · {selectedPegInForm.jabatan}
                                </div>
                                <div className="text-[11px] text-slate-700 font-medium mt-0.5">
                                  Unit Kerja Pelaksana: <strong>{selectedPegInForm.unitKerja}</strong>
                                </div>
                              </div>
                            </div>
                            {Boolean(activeFormUnitKerja) &&
                              !matchesPpkUnitKerja(
                                selectedPegInForm.unitKerja,
                                activeFormUnitKerja
                              ) && (
                                <div className="mt-2 px-2 py-1 rounded bg-blue-50 border border-blue-200 text-[10.5px] text-blue-900">
                                  Pelaksana berasal dari unit kerja lain (
                                  <strong>{selectedPegInForm.unitKerja}</strong>). PPK dan Satker
                                  tetap menggunakan{' '}
                                  <strong>
                                    {activeFormUnitKerja} ({formatSatkerOption(effectiveFormSatker)})
                                  </strong>
                                  .
                                </div>
                              )}
                          </div>
                        ) : (
                          <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                            Silakan cari dan pilih ASN Pelaksana pada kotak pencarian di atas.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tingkat Biaya</label>
                      <select
                        value={tingkatBiaya}
                        onChange={(e) => setTingkatBiaya(e.target.value as TingkatBiaya)}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
                      >
                        <option value="A">Tingkat A (Eselon I / Pimpinan)</option>
                        <option value="B">Tingkat B (Eselon II / Kakan Kemenag)</option>
                        <option value="C">Tingkat C (Eselon III, IV, Pelaksana, Fungsional)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Kelas Perjalanan</label>
                      <input
                        type="text"
                        value={kelasPerjalanan}
                        onChange={(e) => setKelasPerjalanan(e.target.value)}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 block text-xs">
                    3. Pejabat Pembuat Komitmen (PPK) — {formatSatkerOption(effectiveFormSatker)}
                    {currentUser.role === 'admin'
                      ? ' · Seluruh Unit Kerja'
                      : activeFormUnitKerja
                      ? ` · ${activeFormUnitKerja}`
                      : ''}
                  </span>
                  {(satkerPpkPoolResult.hasMultipleExplicitPpk || satkerPpkOptions.length > 1) && (
                    <div className="text-[11px] px-2.5 py-1.5 rounded bg-blue-50 border border-blue-200 text-blue-900 font-medium">
                      Terdapat{' '}
                      {satkerPpkPoolResult.hasMultipleExplicitPpk
                        ? satkerPpkPoolResult.explicitPpkList.length
                        : satkerPpkOptions.length}{' '}
                      {currentUser.role === 'admin' ? (
                        <>
                          pilihan PPK dari seluruh unit kerja di{' '}
                          <strong>{formatSatkerOption(effectiveFormSatker)}</strong>
                        </>
                      ) : (
                        <>
                          pilihan PPK untuk unit kerja{' '}
                          <strong>{activeFormUnitKerja || formatSatkerOption(effectiveFormSatker)}</strong>
                        </>
                      )}{' '}
                      — silakan pilih nama PPK Satker di bawah ini:
                    </div>
                  )}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pilih Nama PPK Satker <span className="text-red-500">*</span>
                    </label>
                    <select
                      aria-label="Pilih Nama PPK Satker"
                      value={selectedPpkId}
                      onChange={(e) => {
                        const nextPpkId = e.target.value;
                        setSelectedPpkId(nextPpkId);
                        const nextPpk = satkerPpkOptions.find((pj) => pj.id === nextPpkId);
                        if (isPegawaiOnly) {
                          setKodeSatker(nextPpk?.kodeSatker || effectiveFormSatker);
                          if (nextPpkId !== selectedPpkId) {
                            setNamaKegiatan('');
                            setKodeAkun('');
                          }
                          return;
                        }
                        const nextPpkUnit =
                          nextPpk?.satuanKerja && nextPpk.satuanKerja.trim() !== '-'
                            ? nextPpk.satuanKerja.trim()
                            : activeFormUnitKerja;
                        const synced = resolveKegiatanAndAkun(
                          effectiveFormSatker,
                          nextPpkUnit,
                          tanggalSpd?.slice(0, 4)
                        );
                        setNamaKegiatan(synced.kegiatan);
                        setKodeAkun(synced.akun);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-medium bg-white"
                    >
                      {satkerPpkOptions.length === 0 ? (
                        <option value="">
                          Belum ada Pejabat/PPK pada Satker {effectiveFormSatker}
                        </option>
                      ) : (
                        satkerPpkOptions.map((pj) => (
                          <option key={pj.id} value={pj.id}>
                            {pj.nama} — {pj.jabatan} ({pj.satuanKerja})
                          </option>
                        ))
                      )}
                    </select>
                    {(() => {
                      const chosenPpk =
                        satkerPpkOptions.find((pj) => pj.id === selectedPpkId) ||
                        satkerPpkOptions[0];
                      if (!chosenPpk) {
                        return (
                          <div className="mt-1.5 text-[11px] px-2.5 py-1 rounded border bg-amber-50 border-amber-200 text-amber-900">
                            Silakan tambahkan Pejabat Perbendaharaan untuk Satker {effectiveFormSatker}.
                          </div>
                        );
                      }
                      return (
                        <div className="mt-1.5 text-[11px] px-2.5 py-1 rounded border bg-emerald-50/70 border-emerald-200 text-emerald-900">
                          Penandatangan PPK ({formatSatkerOption(effectiveFormSatker)}):{' '}
                          <strong>{chosenPpk.nama}</strong> · NIP.{' '}
                          <span className="font-mono">{chosenPpk.nip}</span>
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Alat Angkutan</label>
                    <select
                      value={alatAngkutan}
                      onChange={(e) => setAlatAngkutan(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    >
                      <option value="Angkutan Darat">Angkutan Darat (Umum / Dinas)</option>
                      <option value="Kendaraan Dinas Roda 4">Kendaraan Dinas Roda 4</option>
                      <option value="Kendaraan Dinas Roda 2">Kendaraan Dinas Roda 2</option>
                      <option value="Kereta Api / Commuter Line">Kereta Api / Commuter Line</option>
                      <option value="Angkutan Udara (Pesawat)">Angkutan Udara (Pesawat)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Bagian 3: Maksud dan Tujuan Perjalanan */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Maksud Perjalanan Dinas <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={maksudTujuan}
                  onChange={(e) => setMaksudTujuan(e.target.value)}
                  placeholder="Contoh: Koordinasi dan konsultasi terkait implementasi Coretax dalam proses pungut PPN dan Pph oleh Bendahara Pengeluaran"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                />
              </div>

              {/* Bagian 4: Rute & Jadwal */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tempat Berangkat</label>
                  <input
                    type="text"
                    value={dariKabKota}
                    onChange={(e) => setDariKabKota(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tempat Tujuan</label>
                  <input
                    type="text"
                    required
                    value={keKabKota}
                    onChange={(e) => setKeKabKota(e.target.value)}
                    placeholder="Pandeglang / Serang / Jakarta"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tgl Berangkat</label>
                  <input
                    type="date"
                    required
                    value={tanggalBerangkat}
                    onChange={(e) => setTanggalBerangkat(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tgl Harus Kembali</label>
                  <input
                    type="date"
                    required
                    value={tanggalKembali}
                    onChange={(e) => setTanggalKembali(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Kalkulasi Hari Info */}
              <div className="flex items-center justify-between text-xs px-2 py-1 bg-emerald-50 text-emerald-900 rounded-md">
                <span className="font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  Lamanya Perjalanan Dinas: {calculateDays(tanggalBerangkat, tanggalKembali)} Hari Kerja
                </span>
                <span className="text-[11px] text-emerald-700">
                  Otomatis terhitung sesuai PMK 119/2023
                </span>
              </div>

              {/* Bagian 5: Pembebanan Anggaran, Kegiatan & Kode Satker */}
              {(() => {
                const selectedPeg = pegawaiList.find((p) => p.id === selectedPegawaiId);
                const satkerKegiatanOptions = getSatkerKegiatanOptions(
                  effectiveFormSatker,
                  selectedPpkUnitKerja,
                  tanggalSpd?.slice(0, 4)
                );
                const akunOptions = getAkunOptionsForKegiatan(effectiveFormSatker, namaKegiatan);
                return (
                  <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Kode Satker</label>
                        <select
                          value={kodeSatker}
                          onChange={(e) => {
                            const nextSatker = e.target.value;
                            setKodeSatker(nextSatker);
                            const nextUnitAnchor =
                              !isPegawaiOnly &&
                              hasCurrentUserUnitKerja &&
                              nextSatker === activeSatker
                                ? currentUserUnitKerja
                                : selectedPeg?.unitKerja;
                            const nextPool = getPpkPoolForSpdForm(nextSatker, nextUnitAnchor).pool;
                            const nextPpk =
                              nextPool.find((pj) =>
                                matchesPpkUnitKerja(pj.satuanKerja, nextUnitAnchor)
                              ) || nextPool[0];
                            setSelectedPpkId(nextPpk?.id || '');
                            const nextPpkUnit =
                              nextPpk?.satuanKerja && nextPpk.satuanKerja.trim() !== '-'
                                ? nextPpk.satuanKerja.trim()
                                : nextUnitAnchor;
                            const synced = resolveKegiatanAndAkun(
                              nextSatker,
                              nextPpkUnit,
                              tanggalSpd?.slice(0, 4)
                            );
                            setNamaKegiatan(synced.kegiatan);
                            setKodeAkun(synced.akun);
                          }}
                          disabled={isSatkerScoped || isPegawaiOnly}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold bg-white disabled:bg-slate-100 disabled:text-slate-700"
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
                          Nama Kegiatan ({selectedPpkUnitKerja ? `${selectedPpkUnitKerja} · ` : ''}Satker {effectiveFormSatker})
                        </label>
                        <select
                          aria-label="Nama Kegiatan Satker"
                          value={namaKegiatan}
                          onChange={(e) => {
                            const nextKeg = e.target.value;
                            setNamaKegiatan(nextKeg);
                            const nextAkuns = getAkunOptionsForKegiatan(effectiveFormSatker, nextKeg);
                            if (!nextAkuns.some((a) => a.code === kodeAkun)) {
                              setKodeAkun(nextAkuns[0]?.code || '524111');
                            }
                          }}
                          disabled={isPegawaiOnly}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                        >
                          {isPegawaiOnly && !namaKegiatan ? (
                            <option value="">Menunggu pembebanan oleh PPK Satker</option>
                          ) : satkerKegiatanOptions.length === 0 ? (
                            <option value="">
                              {namaKegiatan ||
                                `Belum ada kegiatan DIPA untuk unit kerja ${
                                  selectedPpkUnitKerja || `Satker ${effectiveFormSatker}`
                                }`}
                            </option>
                          ) : (
                            <>
                              {isPegawaiOnly &&
                                !satkerKegiatanOptions.some(
                                  (keg) => keg.namaKegiatan === namaKegiatan
                                ) && <option value={namaKegiatan}>{namaKegiatan}</option>}
                              {satkerKegiatanOptions.map((keg) => (
                                <option key={keg.id} value={keg.namaKegiatan}>
                                  {keg.namaKegiatan} ({keg.unitKerja})
                                </option>
                              ))}
                            </>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Mata Anggaran Akun (Sesuai Kegiatan)
                        </label>
                        <select
                          aria-label="Mata Anggaran Akun"
                          value={kodeAkun}
                          onChange={(e) => setKodeAkun(e.target.value)}
                          disabled={isPegawaiOnly}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                        >
                          {isPegawaiOnly && !kodeAkun && (
                            <option value="">Menunggu pembebanan oleh PPK Satker</option>
                          )}
                          {akunOptions.map((ak) => (
                            <option key={ak.code} value={ak.code}>
                              {ak.label}
                              {!isPegawaiOnly && ak.pagu > 0
                                ? ` · Pagu ${formatRupiah(ak.pagu)}`
                                : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Instansi Pembeban
                        </label>
                        <input
                          type="text"
                          value={instansiPembeban}
                          onChange={(e) => setInstansiPembeban(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Status Dokumen
                        </label>
                        {isStatusLockedRole || !editingSpd ? (
                          <div
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-700 font-medium flex items-center gap-1.5 cursor-not-allowed"
                            title="Setelah disimpan, SPD otomatis dikirim ke halaman Verifikasi & Validasi PPK"
                          >
                            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="truncate">
                              {!editingSpd ? 'Menunggu Verifikasi PPK' : statusLabels[status]}
                            </span>
                          </div>
                        ) : (
                          <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value as any)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium bg-white"
                          >
                            <option value="DRAFT">Menunggu Verifikasi PPK</option>
                            <option value="PERBAIKI_SPD">Dikembalikan oleh PPK</option>
                            <option value="DIKEMBALIKAN">Dikembalikan Ke PPK</option>
                            <option value="DITOLAK">Ditolak PPK</option>
                            <option value="DISETUJUI">Disetujui PPK</option>
                            <option value="BERJALAN">Sedang Berjalan</option>
                            <option value="SELESAI_LPJ">Laporan Selesai</option>
                            <option value="MENUNGGU_BENDAHARA">Menunggu Verifikasi Bendahara</option>
                            <option value="DISETUJUI_BENDAHARA">Disetujui Bendahara</option>
                            <option value="TERBAYAR">Telah Dibayar</option>
                          </select>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Bagian 6: Pengikut SPD */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span>Daftar Pengikut Perjalanan Dinas (Tabel 8 SPD)</span>
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {pengikutList.length} Orang Terdaftar
                  </span>
                </div>

                {/* Search Pegawai / NIP untuk Daftar Pengikut */}
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200 space-y-2">
                  <label className="block text-[11px] font-semibold text-emerald-900">
                    Cari & Tambahkan Pengikut dari Data Pegawai (Nama atau NIP):
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Ketik Nama Pegawai atau NIP untuk mencari..."
                      value={pengikutSearch}
                      onChange={(e) => setPengikutSearch(e.target.value)}
                      className="w-full pl-8 pr-8 py-1.5 border border-slate-300 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    />
                    {pengikutSearch && (
                      <button
                        type="button"
                        onClick={() => setPengikutSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {pengikutSearchClean && (
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md bg-slate-50">
                      {matchedPegawaiForPengikut.length === 0 ? (
                        <div className="p-2.5 text-center text-[11px] text-slate-500">
                          Tidak ditemukan pegawai dengan nama/NIP "{pengikutSearch}".
                        </div>
                      ) : (
                        matchedPegawaiForPengikut.map((peg) => {
                          const cleanNip = peg.nip.replace(/\s+/g, '');
                          const isAlreadyAdded = pengikutList.some(
                            (pg) =>
                              (pg.nip && pg.nip.replace(/\s+/g, '') === cleanNip) ||
                              pg.nama === peg.nama
                          );
                          const isPrimaryPelaksana = peg.id === selectedPegawaiId;

                          return (
                            <div
                              key={peg.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white hover:bg-emerald-50/60 transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {peg.nama}
                                  {isPrimaryPelaksana && (
                                    <span className="ml-1.5 text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                      Pelaksana Utama
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono truncate">
                                  NIP. {peg.nip} · {peg.pangkatGolongan} · {peg.unitKerja}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isAlreadyAdded || isPrimaryPelaksana}
                                onClick={() => addPengikutFromPegawai(peg)}
                                className="px-2.5 py-1 rounded text-[11px] font-semibold shrink-0 bg-[#006837] hover:bg-[#00522c] text-white disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
                              >
                                {isAlreadyAdded
                                  ? 'Terdaftar'
                                  : isPrimaryPelaksana
                                  ? 'Pelaksana Utama'
                                  : '+ Pilih'}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* List Pengikut */}
                {pengikutList.length > 0 && (
                  <div className="space-y-1.5">
                    {pengikutList.map((pg, idx) => (
                      <div
                        key={pg.id}
                        className="flex items-center justify-between bg-white p-2 rounded border border-slate-200 text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-900 mr-2">{idx + 1}. {pg.nama}</span>
                          {pg.nip && <span className="font-mono text-slate-500 mr-2">NIP. {pg.nip}</span>}
                          <span className="text-slate-500">({pg.keterangan})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removePengikut(pg.id)}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Input Manual Pengikut */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200">
                  <input
                    type="text"
                    placeholder="Atau input manual Nama Pengikut"
                    value={newPengikutNama}
                    onChange={(e) => setNewPengikutNama(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                  />
                  <input
                    type="text"
                    placeholder="NIP (jika ASN)"
                    value={newPengikutNip}
                    onChange={(e) => setNewPengikutNip(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs font-mono bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Keterangan / Peran"
                    value={newPengikutKet}
                    onChange={(e) => setNewPengikutKet(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={addPengikut}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded px-2 py-1.5 text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Manual</span>
                  </button>
                </div>
              </div>

              {/* Keterangan Lain */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Keterangan Lain-Lain (Tabel 10)
                </label>
                <input
                  type="text"
                  value={keteranganLain}
                  onChange={(e) => setKeteranganLain(e.target.value)}
                  placeholder="Misal: Biaya perjalanan dibebankan pada DIPA Kantor Kemenag Kab. Lebak"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {/* Footer Buttons + Penandatangan SPD Lembar 2 */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-4 border-t border-slate-200">
                <div className="w-full sm:max-w-sm">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pejabat Penandatangan SPD Lembar 2 <span className="text-red-500">*</span>
                  </label>
                  <select
                    aria-label="Pejabat Penandatangan SPD Lembar 2"
                    value={selectedLembar2PejabatId}
                    onChange={(e) => setSelectedLembar2PejabatId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-medium bg-white"
                  >
                    {pejabatList.map((pj) => (
                      <option key={pj.id} value={pj.id}>
                        {pj.nama} ({pj.jabatan})
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const pj =
                      pejabatList.find((item) => item.id === selectedLembar2PejabatId) ||
                      pejabatList[0];
                    if (!pj) return null;
                    const bukanKepala =
                      pj.jabatan !== 'Kepala Kantor' &&
                      pj.jabatan !== 'KPA' &&
                      (pj.jabatan as string) !== 'Kepala Kantor merangkap KPA';
                    return (
                      <div
                        className={`mt-1.5 text-[11px] px-2.5 py-1 rounded border font-medium ${
                          bukanKepala
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        }`}
                      >
                        {bukanKepala
                          ? `Tanda tangan Lembar 2: An. Kepala Kantor (${pj.jabatan})`
                          : 'Tanda tangan Lembar 2: Kepala Kantor'}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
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
                    <span>Simpan Dokumen SPD</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Konfirmasi Hapus Data SPD */}
      {spdToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-bold text-sm">Konfirmasi Hapus Data SPD</h3>
              </div>
              <button
                type="button"
                onClick={() => setSpdToDelete(null)}
                className="text-red-100 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                Apakah Anda yakin ingin menghapus data Surat Perjalanan Dinas (SPD) berikut? Tindakan ini tidak dapat dibatalkan.
              </p>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div>
                  <span className="text-slate-500">Nomor SPD:</span>{' '}
                  <strong className="font-mono text-slate-900">{spdToDelete.nomorSpd}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Pelaksana:</span>{' '}
                  <strong className="text-slate-900">{spdToDelete.namaPegawai}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Tujuan:</span>{' '}
                  <span className="text-slate-800">{spdToDelete.keKabKota}</span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSpdToDelete(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteSpd}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold flex items-center gap-1.5 shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Ya, Hapus Data SPD</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Popup Lihat File Surat Undangan (PDF) */}
      {pdfViewerSpd && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 bg-[#006837] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-emerald-200 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm truncate">
                    Surat Undangan Perjalanan Dinas (PDF)
                  </h3>
                  <p className="text-[11px] text-emerald-100 truncate">
                    SPD No. {pdfViewerSpd.nomorSpd} &middot;{' '}
                    {pdfViewerSpd.suratUndanganNama || 'surat-undangan.pdf'}
                    {pdfViewerSpd.suratUndanganUploadedAt
                      ? ` (Diunggah ${new Date(pdfViewerSpd.suratUndanganUploadedAt).toLocaleString('id-ID')})`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPdfViewerSpd(null)}
                className="text-emerald-100 hover:text-white shrink-0"
                aria-label="Tutup Preview PDF"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-100 flex-1 overflow-hidden">
              {pdfBlobUrl ? (
                <iframe
                  src={pdfBlobUrl}
                  title={`Preview Surat Undangan ${pdfViewerSpd.suratUndanganNama || ''}`}
                  className="w-full h-[65vh] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <div className="h-[50vh] flex flex-col items-center justify-center text-slate-600 text-xs gap-2 bg-white rounded-lg border border-slate-200 p-6">
                  <AlertTriangle className="w-8 h-8 text-amber-500" />
                  <p className="font-semibold">File PDF tidak dapat ditampilkan langsung di pratinjau.</p>
                  <p className="text-slate-500">
                    Gunakan tombol Unduh PDF di bawah untuk membuka dokumen secara lokal.
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerUploadSuratUndangan(pdfViewerSpd)}
                  className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Ganti File PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSuratUndangan(pdfViewerSpd)}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Lampiran</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                {pdfBlobUrl && (
                  <a
                    href={pdfBlobUrl}
                    download={pdfViewerSpd.suratUndanganNama || 'surat-undangan.pdf'}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh PDF</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPdfViewerSpd(null)}
                  className="px-4 py-1.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Popup Isian Nomor & Perihal Surat Undangan */}
      {undanganInfoSpd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-[#006837] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-emerald-200 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm truncate">Nomor &amp; Perihal Surat Undangan</h3>
                  <p className="text-[11px] text-emerald-100 truncate">
                    SPD No. {undanganInfoSpd.nomorSpd} &middot; {undanganInfoSpd.suratUndanganNama || 'surat-undangan.pdf'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUndanganInfoSpd(null)}
                className="text-emerald-100 hover:text-white"
                aria-label="Tutup Form Undangan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUndanganInfo} className="p-5 space-y-3 text-xs">
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px]">
                Data nomor surat dan perihal undangan ini akan otomatis dicantumkan pada dokumen{' '}
                <strong>Surat Tugas</strong> sebagai bagian dari <strong>Dasar</strong> penugasan.
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor Surat Undangan <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={inputNomorUndangan}
                  onChange={(e) => setInputNomorUndangan(e.target.value)}
                  placeholder="Contoh: B-145/Kw.28/1/PP.00/12/2026"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Perihal Undangan <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={inputPerihalUndangan}
                  onChange={(e) => setInputPerihalUndangan(e.target.value)}
                  placeholder="Contoh: Undangan Rapat Koordinasi dan Evaluasi Pelaksanaan Anggaran Tahun 2026"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUndanganInfoSpd(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#006837] hover:bg-[#00522c] text-white rounded-lg font-semibold flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan ke Dasar Surat Tugas</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {stViewerSpd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white shrink-0">
              <div>
                <h3 className="font-bold text-sm">
                  Dokumen Surat Tugas TTE &mdash; SPD No. {stViewerSpd.nomorSpd}
                </h3>
                <p className="text-[11px] text-emerald-100">
                  {stViewerSpd.suratTugasTteNama || 'surat-tugas.pdf'}
                  {stViewerSpd.suratTugasTteUploadedAt
                    ? ` (Diunggah ${new Date(stViewerSpd.suratTugasTteUploadedAt).toLocaleString('id-ID')})`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStViewerSpd(null)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex-1 overflow-y-auto flex items-center justify-center min-h-[450px]">
              {stPdfBlobUrl ? (
                <iframe
                  src={stPdfBlobUrl}
                  title="PDF Surat Tugas TTE"
                  className="w-full h-[600px] border border-slate-300 rounded-lg shadow-sm bg-white"
                />
              ) : (
                <div className="text-center py-12 text-slate-500 text-xs space-y-2">
                  <FileText className="w-10 h-10 mx-auto text-slate-400" />
                  <p>Gagal memuat pratinjau PDF Surat Tugas TTE.</p>
                  {stViewerSpd.suratTugasTteDataUrl && (
                    <a
                      href={stViewerSpd.suratTugasTteDataUrl}
                      download={stViewerSpd.suratTugasTteNama || 'surat-tugas.pdf'}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#006837] text-white rounded-md text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF Surat Tugas</span>
                    </a>
                  )}
                </div>
              )}
            </div>
            <div className="px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setStViewerSpd(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium text-xs"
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
