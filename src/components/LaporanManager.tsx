import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  PerjalananDinas,
  LaporanPerjalanan,
  FotoDokumentasi,
  KODE_SATKER_OPTIONS,
  formatSatkerOption,
  Pejabat,
  UnitKerja,
  UserAccount,
  UserSession,
} from '../types';
import { formatTanggalIndo } from '../utils/terbilang';
import {
  buildDefaultDasarHukum,
  isLaporanLengkap,
  isSpdApprovedByPpk as checkSpdApprovedByPpk,
} from '../utils/spdStatus';
import { canSatkerAccessSpd, resolveEffectiveUserSatker, SATKER_416610_CODE } from '../utils/satkerScope';
import {
  isSpdVisibleForPpkOrOperatorUnit,
  isValidSingleUnitKerja,
  matchesPpkUnitKerja,
  resolveSpdPpkUnitKerja,
} from '../utils/ppk';
import { compressImageFile } from '../utils/imageCompress';
import { 
  FileText, 
  Image as ImageIcon, 
  Plus, 
  Trash2, 
  Check, 
  Printer, 
  Upload, 
  MapPin, 
  CheckCircle2,
  Lock,
  Search,
  ChevronLeft,
  ChevronRight,
  Edit2,
  FileCheck2,
  X,
  Eye,
  Download,
  AlertTriangle,
} from 'lucide-react';

export interface LaporanFilterState {
  searchTerm: string;
  satkerFilter: string;
  unitKerjaFilter?: string;
  statusFilter: 'ALL' | 'SELESAI' | 'BELUM' | 'MENUNGGU_PPK';
  pageSize: 10 | 25 | 50;
  currentPage: number;
}

interface LaporanManagerProps {
  spdList: PerjalananDinas[];
  pejabatList?: Pejabat[];
  userList?: UserAccount[];
  unitKerjaList?: UnitKerja[];
  selectedSpdId?: string;
  currentUser?: UserSession;
  filterState?: LaporanFilterState;
  onFilterChange?: (next: LaporanFilterState) => void;
  onSaveLaporan: (spdId: string, laporan: LaporanPerjalanan, kodeSatker?: string) => void;
  onSaveSpd?: (spd: PerjalananDinas) => void;
  onPrintLaporan: (spdId: string) => void;
}

export const LaporanManager: React.FC<LaporanManagerProps> = ({
  spdList,
  pejabatList = [],
  userList = [],
  unitKerjaList = [],
  selectedSpdId,
  currentUser,
  filterState: externalFilterState,
  onFilterChange,
  onSaveLaporan,
  onSaveSpd,
  onPrintLaporan,
}) => {
  const isSatkerScoped =
    currentUser?.role === 'operator' ||
    currentUser?.role === 'ppk' ||
    currentUser?.role === 'bendahara';
  const isOperatorOrPpk = currentUser?.role === 'operator' || currentUser?.role === 'ppk';
  const isPegawaiOnly = currentUser?.role === 'pegawai';
  const activeSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);
  const resolvedUserUnitKerja = useMemo(() => {
    const rawUnit = (currentUser?.unitKerja || '').trim();
    if (isValidSingleUnitKerja(rawUnit)) return rawUnit;
    if (currentUser?.role === 'ppk' || currentUser?.role === 'operator') {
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
  }, [currentUser, userList]);
  const isPpkUnitScoped =
    isOperatorOrPpk &&
    activeSatker !== SATKER_416610_CODE &&
    isValidSingleUnitKerja(resolvedUserUnitKerja);

  const [internalFilterState, setInternalFilterState] = useState<LaporanFilterState>({
    searchTerm: '',
    satkerFilter: 'ALL',
    unitKerjaFilter: 'ALL',
    statusFilter: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });
  const filterState = externalFilterState ?? internalFilterState;
  const { searchTerm, satkerFilter, statusFilter, pageSize, currentPage } = filterState;
  const unitKerjaFilter = filterState.unitKerjaFilter || 'ALL';
  const setFilterState = onFilterChange ?? setInternalFilterState;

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

  const ppkUnitOptions = useMemo(() => {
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
    if (isPpkUnitScoped) {
      return [resolvedUserUnitKerja];
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [
    scopedSpdList,
    pejabatList,
    userList,
    unitKerjaList,
    isSatkerScoped,
    activeSatker,
    isPpkUnitScoped,
    resolvedUserUnitKerja,
  ]);

  const effectiveUnitFilter = isPpkUnitScoped ? resolvedUserUnitKerja : unitKerjaFilter;

  const ppkUnitFilteredSpdList = useMemo(() => {
    if (!effectiveUnitFilter || effectiveUnitFilter === 'ALL') return scopedSpdList;
    return scopedSpdList.filter((s) => {
      const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
      return matchesPpkUnitKerja(spdPpkUnit, effectiveUnitFilter);
    });
  }, [scopedSpdList, effectiveUnitFilter, pejabatList, userList]);

  const [currentSpdId, setCurrentSpdId] = useState<string>(
    selectedSpdId || ppkUnitFilteredSpdList[0]?.id || ''
  );

  const currentSpd =
    ppkUnitFilteredSpdList.find((s) => s.id === currentSpdId) ||
    ppkUnitFilteredSpdList[0];
  const [kodeSatker, setKodeSatker] = useState<string>(currentSpd?.kodeSatker || '416610');

  const currentYear = new Date().getFullYear();

  // Laporan Form State
  const [dasarHukum, setDasarHukum] = useState(
    currentSpd?.laporan?.dasarHukum || buildDefaultDasarHukum(currentSpd, currentYear)
  );
  const [maksudTujuan, setMaksudTujuan] = useState(
    currentSpd?.laporan?.maksudTujuan || currentSpd?.maksudTujuan || ''
  );
  const [waktuPelaksanaan, setWaktuPelaksanaan] = useState(
    currentSpd?.laporan?.waktuPelaksanaan ||
      `${formatTanggalIndo(currentSpd?.tanggalBerangkat || '')} s.d. ${formatTanggalIndo(currentSpd?.tanggalKembali || '')} (${currentSpd?.lamaHari || 1} Hari Kerja)`
  );
  const [tempatKegiatan, setTempatKegiatan] = useState(
    currentSpd?.laporan?.tempatKegiatan || currentSpd?.keKabKota || ''
  );
  const [pejabatDitemui, setPejabatDitemui] = useState(
    currentSpd?.laporan?.pejabatDitemui || 'Pihak Berwenang / Pejabat Terkait di Lokasi Tujuan'
  );
  const [hasilPelaksanaan, setHasilPelaksanaan] = useState(
    currentSpd?.laporan?.hasilPelaksanaan ||
      '1. Telah dilaksanakan koordinasi dan konsultasi teknis terkait agenda penugasan.\n2. Diperoleh bahan dan data arahan kebijakan yang akan ditindaklanjuti di lingkungan Kemenag Kab. Lebak.\n3. Berita acara dan administrasi perjalanan dinas telah ditandatangani dan dicap resmi oleh pejabat setempat.'
  );
  const [hambatanPermasalahan, setHambatanPermasalahan] = useState(
    currentSpd?.laporan?.hambatanPermasalahan ||
      'Secara umum kegiatan berjalan dengan lancar tanpa hambatan berarti.'
  );
  const [tindakLanjutSaran, setTindakLanjutSaran] = useState(
    currentSpd?.laporan?.tindakLanjutSaran ||
      'Segera melaporkan hasil pelaksanaan tugas kedinasan kepada Kepala Kantor dan Pengelola Keuangan untuk proses verifikasi LPJ.'
  );
  const [tanggalLaporan, setTanggalLaporan] = useState(
    currentSpd?.laporan?.tanggalLaporan || currentSpd?.tanggalKembali || new Date().toISOString().split('T')[0]
  );

  // Foto State
  const [fotoList, setFotoList] = useState<FotoDokumentasi[]>(
    currentSpd?.laporan?.fotoDokumentasi || []
  );
  const [inputFotoUrl, setInputFotoUrl] = useState('');
  const [inputFotoJudul, setInputFotoJudul] = useState('');
  const [inputFotoLokasi, setInputFotoLokasi] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [suratTugasNotice, setSuratTugasNotice] = useState('');
  const [isEditingLaporan, setIsEditingLaporan] = useState<boolean>(() => !currentSpd?.laporan);

  // Popup Surat Tugas (Nomor ST, Tanggal ST & Upload Dokumen ST TTE)
  const [isSuratTugasModalOpen, setIsSuratTugasModalOpen] = useState(false);
  const [stNomorInput, setStNomorInput] = useState('');
  const [stTanggalInput, setStTanggalInput] = useState('');
  const [stTteNama, setStTteNama] = useState('');
  const [stTteDataUrl, setStTteDataUrl] = useState('');
  const [stTteUploadedAt, setStTteUploadedAt] = useState('');
  const [stUploadError, setStUploadError] = useState('');
  const [showStPdfPreview, setShowStPdfPreview] = useState(false);
  const [stPdfBlobUrl, setStPdfBlobUrl] = useState<string | null>(null);
  const stPdfInputRef = useRef<HTMLInputElement>(null);

  const spdTableRef = useRef<HTMLDivElement>(null);
  const uraianSectionRef = useRef<HTMLDivElement>(null);
  const dasarHukumRef = useRef<HTMLTextAreaElement>(null);
  const suratTugasButtonRef = useRef<HTMLButtonElement>(null);
  const [showStMissingModal, setShowStMissingModal] = useState(false);

  const handleCloseStMissingModal = () => {
    setShowStMissingModal(false);
    setTimeout(() => {
      suratTugasButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      suratTugasButtonRef.current?.focus();
    }, 50);
  };

  // Sync form when current SPD changes
  const handleSelectSpd = (id: string, forceEdit?: boolean) => {
    setCurrentSpdId(id);
    const spd = scopedSpdList.find((s) => s.id === id);
    if (spd) {
      setDasarHukum(
        spd.laporan?.dasarHukum || buildDefaultDasarHukum(spd, currentYear)
      );
      setMaksudTujuan(spd.laporan?.maksudTujuan || spd.maksudTujuan);
      setWaktuPelaksanaan(
        spd.laporan?.waktuPelaksanaan ||
          `${formatTanggalIndo(spd.tanggalBerangkat)} s.d. ${formatTanggalIndo(spd.tanggalKembali)} (${spd.lamaHari} Hari Kerja)`
      );
      setTempatKegiatan(spd.laporan?.tempatKegiatan || spd.keKabKota);
      setPejabatDitemui(spd.laporan?.pejabatDitemui || 'Pihak Berwenang / Pejabat Terkait di Lokasi Tujuan');
      setHasilPelaksanaan(
        spd.laporan?.hasilPelaksanaan ||
          '1. Telah dilaksanakan koordinasi dan konsultasi teknis terkait agenda penugasan.\n2. Diperoleh bahan dan data arahan kebijakan yang akan ditindaklanjuti di lingkungan Kemenag Kab. Lebak.\n3. Berita acara dan administrasi perjalanan dinas telah ditandatangani dan dicap resmi oleh pejabat setempat.'
      );
      setHambatanPermasalahan(
        spd.laporan?.hambatanPermasalahan ||
          'Secara umum kegiatan berjalan dengan lancar tanpa kendala teknis yang signifikan.'
      );
      setTindakLanjutSaran(
        spd.laporan?.tindakLanjutSaran ||
          'Segera melaporkan hasil pelaksanaan tugas kedinasan kepada Kepala Kantor dan PPK.'
      );
      setTanggalLaporan(spd.laporan?.tanggalLaporan || spd.tanggalKembali);
      setFotoList(spd.laporan?.fotoDokumentasi || []);
      setKodeSatker(spd.kodeSatker || '416610');
      setSaveSuccess(false);
      setIsEditingLaporan(forceEdit !== undefined ? forceEdit : !spd.laporan);
    }
    setTimeout(() => {
      uraianSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      uraianSectionRef.current?.focus({ preventScroll: true });
    }, 80);
  };

  const handleEditLaporan = (id: string) => {
    handleSelectSpd(id, true);
    setTimeout(() => {
      uraianSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      uraianSectionRef.current?.focus({ preventScroll: true });
    }, 80);
  };

  const handleCancelEditLaporan = () => {
    if (currentSpd) {
      handleSelectSpd(currentSpd.id, false);
      setInputFotoUrl('');
      setInputFotoJudul('');
      setInputFotoLokasi('');
    }
    setTimeout(() => {
      spdTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      spdTableRef.current?.focus({ preventScroll: true });
    }, 60);
  };

  useEffect(() => {
    if (selectedSpdId && ppkUnitFilteredSpdList.some((s) => s.id === selectedSpdId)) {
      handleSelectSpd(selectedSpdId);
    }
  }, [selectedSpdId, ppkUnitFilteredSpdList]);

  useEffect(() => {
    if (currentSpd && currentSpd.id !== currentSpdId) {
      handleSelectSpd(currentSpd.id);
    }
  }, [currentSpd?.id]);

  useEffect(() => {
    if (currentSpd && !currentSpd.laporan?.dasarHukum) {
      setDasarHukum(buildDefaultDasarHukum(currentSpd, currentYear));
    }
  }, [
    currentSpd?.id,
    currentSpd?.nomorUndangan,
    currentSpd?.perihalUndangan,
    currentSpd?.nomorSuratTugas,
    currentSpd?.tanggalSuratTugas,
    currentSpd?.laporan?.dasarHukum,
    currentYear,
  ]);

  useEffect(() => {
    if (!isSuratTugasModalOpen || !showStPdfPreview || !stTteDataUrl.startsWith('data:application/pdf;base64,')) {
      setStPdfBlobUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    try {
      const base64 = stTteDataUrl.split(',')[1] || '';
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
  }, [isSuratTugasModalOpen, showStPdfPreview, stTteDataUrl]);

  const handleOpenSuratTugasModal = () => {
    if (!currentSpd || !isEditingLaporan) return;
    const rawNo = (currentSpd.nomorSuratTugas || '').trim();
    setStNomorInput(rawNo && rawNo !== '${nomor_naskah}' ? rawNo : '');
    setStTanggalInput(
      currentSpd.tanggalSuratTugas ||
        currentSpd.tanggalSpd ||
        new Date().toISOString().split('T')[0]
    );
    setStTteNama(currentSpd.suratTugasTteNama || '');
    setStTteDataUrl(currentSpd.suratTugasTteDataUrl || '');
    setStTteUploadedAt(currentSpd.suratTugasTteUploadedAt || '');
    setStUploadError('');
    setShowStPdfPreview(false);
    setIsSuratTugasModalOpen(true);
  };

  const handleCloseSuratTugasModal = () => {
    setIsSuratTugasModalOpen(false);
    setShowStPdfPreview(false);
    setStUploadError('');
  };

  const handleSuratTugasTteFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = file.type === 'application/pdf' || file.type === '';
    if (!isPdfExt || !isPdfMime) {
      setStUploadError(
        `File "${file.name}" ditolak. Dokumen Surat Tugas TTE wajib berupa file PDF (.pdf).`
      );
      return;
    }

    const maxBytes = 2.5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setStUploadError(
        `Ukuran file "${file.name}" melebihi batas maksimal 2,5 MB. Silakan kompres file PDF terlebih dahulu.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.includes(';base64,')) {
        setStUploadError('Gagal membaca file PDF Surat Tugas TTE.');
        return;
      }
      const base64Part = result.split(';base64,')[1] || '';
      setStTteNama(file.name);
      setStTteDataUrl(`data:application/pdf;base64,${base64Part}`);
      setStTteUploadedAt(new Date().toISOString());
      setStUploadError('');
    };
    reader.onerror = () => {
      setStUploadError('Terjadi kesalahan saat membaca file PDF.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSuratTugasModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSpd) return;
    const cleanNomorSt = stNomorInput.trim();
    if (!cleanNomorSt) {
      setStUploadError('Nomor Surat Tugas wajib diisi.');
      return;
    }
    const cleanTanggalSt = stTanggalInput.trim();
    if (!cleanTanggalSt) {
      setStUploadError('Tanggal Surat Tugas wajib diisi.');
      return;
    }

    const updatedBaseSpd: PerjalananDinas = {
      ...currentSpd,
      nomorSuratTugas: cleanNomorSt,
      tanggalSuratTugas: cleanTanggalSt,
      suratTugasTteNama: stTteNama || undefined,
      suratTugasTteDataUrl: stTteDataUrl || undefined,
      suratTugasTteUploadedAt: stTteUploadedAt || undefined,
      updatedAt: new Date().toISOString(),
    };

    const nextDasarHukum = buildDefaultDasarHukum(updatedBaseSpd, currentYear);
    const updatedSpd: PerjalananDinas = updatedBaseSpd.laporan
      ? {
          ...updatedBaseSpd,
          laporan: {
            ...updatedBaseSpd.laporan,
            dasarHukum: nextDasarHukum,
          },
        }
      : updatedBaseSpd;

    onSaveSpd?.(updatedSpd);
    setDasarHukum(nextDasarHukum);
    setIsSuratTugasModalOpen(false);
    setShowStPdfPreview(false);
    setSuratTugasNotice(
      `Data Surat Tugas No. ${cleanNomorSt} (${formatTanggalIndo(cleanTanggalSt)})${
        stTteNama ? ` & dokumen "${stTteNama}"` : ''
      } berhasil disimpan.`
    );
    setTimeout(() => setSuratTugasNotice(''), 5000);
  };

  const handleAddFoto = () => {
    if (!inputFotoUrl.trim() && !inputFotoJudul.trim()) return;
    const newFoto: FotoDokumentasi = {
      id: `ft-${Date.now()}`,
      url:
        inputFotoUrl.trim() ||
        'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=600&q=80',
      judul: inputFotoJudul.trim() || 'Dokumentasi koordinasi kedinasan di lokasi tujuan',
      tanggal: tanggalLaporan,
      lokasi: inputFotoLokasi.trim() || currentSpd?.keKabKota || 'Lokasi Kegiatan',
    };
    setFotoList([...fotoList, newFoto]);
    setSaveError('');
    setInputFotoUrl('');
    setInputFotoJudul('');
    setInputFotoLokasi('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      try {
        const compressedUrl = await compressImageFile(file, 1280, 0.72);
        const newFoto: FotoDokumentasi = {
          id: `ft-${Date.now()}`,
          url: compressedUrl,
          judul: file.name.replace(/\.[^/.]+$/, ''),
          tanggal: tanggalLaporan,
          lokasi: currentSpd?.keKabKota || 'Lokasi Tugas',
        };
        setFotoList((prev) => [...prev, newFoto]);
        setSaveError('');
      } catch {
        // Abaikan jika gagal membaca file
      }
    }
  };

  const handleDeleteFoto = (id: string) => {
    setFotoList(fotoList.filter((f) => f.id !== id));
    setSaveError('');
  };

  const isSpdApprovedByPpk = (spd: PerjalananDinas) => checkSpdApprovedByPpk(spd);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSpd || !isSpdApprovedByPpk(currentSpd) || !isEditingLaporan) return;
    if (fotoList.length === 0) {
      setSaveError('Tambahkan minimal satu foto dokumentasi sebelum menyimpan laporan.');
      return;
    }

    const noSt = (currentSpd.nomorSuratTugas || '').trim();
    const hasSt =
      noSt &&
      noSt !== '${nomor_naskah}' &&
      currentSpd.tanggalSuratTugas &&
      currentSpd.suratTugasTteDataUrl;
    if (!hasSt) {
      setShowStMissingModal(true);
      return;
    }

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

    onSaveLaporan(currentSpd.id, laporanData, kodeSatker);
    setSaveError('');
    setIsEditingLaporan(false);
    setSaveSuccess(true);
    setTimeout(() => {
      spdTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      spdTableRef.current?.focus({ preventScroll: true });
    }, 60);
    setTimeout(() => setSaveSuccess(false), 4000);
  };

  const filteredMonitoringSpd = ppkUnitFilteredSpdList.filter((s) => {
    const matchSatker = isSatkerScoped
      ? true
      : satkerFilter === 'ALL' || (s.kodeSatker || '416610') === satkerFilter;
    const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
    const q = searchTerm.trim().toLowerCase();
    const matchSearch =
      !q ||
      s.nomorSpd.toLowerCase().includes(q) ||
      s.namaPegawai.toLowerCase().includes(q) ||
      s.keKabKota.toLowerCase().includes(q) ||
      s.unitKerja.toLowerCase().includes(q) ||
      spdPpkUnit.toLowerCase().includes(q) ||
      (s.namaPpk || '').toLowerCase().includes(q);
    const approved = checkSpdApprovedByPpk(s);
    const matchStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'MENUNGGU_PPK' && !approved) ||
      (statusFilter === 'SELESAI' && approved && isLaporanLengkap(s)) ||
      (statusFilter === 'BELUM' && approved && !isLaporanLengkap(s));
    return matchSatker && matchSearch && matchStatus;
  });

  const totalItems = filteredMonitoringSpd.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRows = filteredMonitoringSpd.slice(startIndex, startIndex + pageSize);
  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalItems);

  const updateFilter = (patch: Partial<LaporanFilterState>, resetPage = true) => {
    setFilterState({
      ...filterState,
      ...patch,
      currentPage: resetPage ? 1 : patch.currentPage ?? safePage,
    });
  };

  if (!currentSpd && scopedSpdList.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm text-slate-600">
          {isPpkUnitScoped
            ? `Belum ada data perjalanan dinas dengan PPK unit kerja ${resolvedUserUnitKerja}.`
            : 'Belum ada data perjalanan dinas yang dipilih.'}
        </p>
      </div>
    );
  }

  const isCurrentSpdApproved = currentSpd ? isSpdApprovedByPpk(currentSpd) : false;

  const ppkStatusLabelMap: Record<string, string> = {
    DRAFT: 'Menunggu Persetujuan PPK',
    PERBAIKI_SPD: 'Dikembalikan oleh PPK (Perlu Revisi)',
    DIKEMBALIKAN: 'Dikembalikan Ke PPK (Perlu Revisi)',
    DITOLAK: 'Ditolak PPK',
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
            Monitoring & Pertanggungjawaban Pelaksanaan Tugas
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-2">
            Monitoring SPD, Laporan & Foto Dokumentasi
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Pemantauan kelengkapan laporan hasil perjalanan dinas, bukti foto kegiatan lapangan, dan pencetakan laporan resmi.
          </p>
        </div>

        {isCurrentSpdApproved && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => onPrintLaporan(currentSpd.id)}
              disabled={!isLaporanLengkap(currentSpd)}
              title={
                isLaporanLengkap(currentSpd)
                  ? 'Cetak laporan lengkap beserta foto'
                  : 'Cetak aktif setelah laporan dan minimal satu foto dokumentasi disimpan'
              }
              className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-colors shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan Lengkap Foto</span>
            </button>
          </div>
        )}
      </div>

      {/* Monitoring Status Table */}
      <div
        ref={spdTableRef}
        tabIndex={-1}
        className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
              Daftar Monitoring Kelengkapan Laporan & Foto SPD
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              {filteredMonitoringSpd.filter(isLaporanLengkap).length} / {filteredMonitoringSpd.length} Selesai Laporan
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari No. SPD, pelaksana, unit, atau tujuan..."
                value={searchTerm}
                onChange={(e) => updateFilter({ searchTerm: e.target.value })}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Unit Kerja PPK:</span>
                {isPpkUnitScoped ? (
                  <span
                    className="text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 font-semibold text-emerald-800"
                    title="Data difilter otomatis sesuai unit kerja PPK SPD yang dipilih"
                  >
                    {resolvedUserUnitKerja}
                  </span>
                ) : (
                  <select
                    aria-label="Filter Unit Kerja PPK Monitoring Laporan"
                    value={effectiveUnitFilter}
                    onChange={(e) => updateFilter({ unitKerjaFilter: e.target.value })}
                    className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 focus:ring-1 focus:ring-emerald-600 max-w-52"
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

              {!isSatkerScoped && (
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 font-medium">Kode Satker:</span>
                  <select
                    aria-label="Filter Kode Satker Monitoring SPD"
                    value={satkerFilter}
                    onChange={(e) => updateFilter({ satkerFilter: e.target.value })}
                    className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-slate-800 focus:ring-1 focus:ring-emerald-600"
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

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Status Laporan:</span>
                <select
                  aria-label="Filter Status Laporan SPD"
                  value={statusFilter}
                  onChange={(e) =>
                    updateFilter({
                      statusFilter: e.target.value as LaporanFilterState['statusFilter'],
                    })
                  }
                  className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="SELESAI">Selesai</option>
                  <option value="BELUM">Belum Diisi</option>
                  <option value="MENUNGGU_PPK">Menunggu PPK</option>
                </select>
              </div>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 text-[11px]">
                <th className="py-2.5 px-4 w-10">No</th>
                <th className="py-2.5 px-4">No. SPD & Satker</th>
                <th className="py-2.5 px-4">Pelaksana & Unit</th>
                <th className="py-2.5 px-4">Tujuan & Tanggal</th>
                <th className="py-2.5 px-4">Status Laporan</th>
                <th className="py-2.5 px-4">Foto</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    Tidak ada data SPD yang sesuai kriteria filter.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((s, idx) => {
                  const isSelected = s.id === currentSpdId;
                  const fotoCount = s.laporan?.fotoDokumentasi?.length || 0;
                  const rowApprovedByPpk = isSpdApprovedByPpk(s);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => handleSelectSpd(s.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {startIndex + idx + 1}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-bold text-slate-900">{s.nomorSpd}</div>
                        <span className="inline-block mt-0.5 text-[10px] font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                          Satker {s.kodeSatker || '416610'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{s.namaPegawai}</div>
                        <div className="text-[11px] text-slate-500">{s.unitKerja}</div>
                        {(() => {
                          const spdPpkUnit = resolveSpdPpkUnitKerja(s, pejabatList, userList);
                          if (
                            spdPpkUnit &&
                            spdPpkUnit.toLowerCase() !== (s.unitKerja || '').trim().toLowerCase()
                          ) {
                            return (
                              <div className="text-[10px] font-medium text-indigo-700 mt-0.5">
                                PPK: {spdPpkUnit}
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-800">{s.keKabKota}</div>
                        <div className="text-[11px] text-slate-500">{formatTanggalIndo(s.tanggalBerangkat)}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        {!rowApprovedByPpk ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              s.status === 'DITOLAK'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            <span>{ppkStatusLabelMap[s.status] || 'Belum Disetujui PPK'}</span>
                          </span>
                        ) : isLaporanLengkap(s) ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                            Selesai
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-semibold">
                            Belum Diisi
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        {rowApprovedByPpk ? `${fotoCount} Foto` : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {rowApprovedByPpk && s.laporan && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEditLaporan(s.id);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                                isSelected && isEditingLaporan
                                  ? 'bg-amber-600 text-white shadow-xs'
                                  : 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'
                              }`}
                              title="Edit Uraian Laporan & Foto Dokumentasi"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Edit Laporan</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (rowApprovedByPpk && !s.laporan) {
                                handleEditLaporan(s.id);
                              } else {
                                handleSelectSpd(s.id);
                              }
                            }}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                              isSelected
                                ? 'bg-[#006837] text-white'
                                : rowApprovedByPpk
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            {isSelected
                              ? 'Sedang Dibuka'
                              : rowApprovedByPpk
                              ? s.laporan
                                ? 'Lihat'
                                : 'Isi Laporan'
                              : 'Menunggu PPK'}
                          </button>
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
                aria-label="Jumlah baris Laporan dan Foto per halaman"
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

      {/* Select SPD Dropdown & Kode Satker */}
      {currentSpd ? (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
                Pilih Berkas SPD:
              </span>
              <select
                aria-label="Pilih Berkas SPD"
                value={currentSpdId}
                onChange={(e) => handleSelectSpd(e.target.value)}
                className="w-full sm:w-80 text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-1 focus:ring-emerald-600"
              >
                {ppkUnitFilteredSpdList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nomorSpd} - {s.namaPegawai} ({s.keKabKota})
                  </option>
                ))}
              </select>

              <span className="text-xs font-bold text-slate-700 whitespace-nowrap ml-1">
                Kode Satker:
              </span>
              <select
                aria-label="Kode Satker SPD"
                value={kodeSatker}
                onChange={(e) => setKodeSatker(e.target.value)}
                disabled={isSatkerScoped || isPegawaiOnly}
                className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-semibold text-slate-900 focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-600"
              >
                {KODE_SATKER_OPTIONS.map((ks) => (
                  <option key={ks} value={ks}>
                    {formatSatkerOption(ks)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Pelaksana:</span>
              <strong className="text-slate-900">{currentSpd.namaPegawai}</strong>
              <span className="text-slate-400 font-mono">({currentSpd.nip})</span>
            </div>
          </div>

          {saveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Laporan pelaksanaan perjalanan dinas dan foto dokumentasi berhasil disimpan!</span>
            </div>
          )}

          {saveError && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg text-rose-800 text-xs font-medium" role="alert">
              {saveError}
            </div>
          )}

          {suratTugasNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 text-xs font-medium flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{suratTugasNotice}</span>
            </div>
          )}

          {/* Form Grid (Hanya tampil jika SPD sudah disetujui oleh PPK Satker) */}
      {!isCurrentSpdApproved ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-amber-950">
            Uraian Laporan & Foto Dokumentasi Belum Tersedia
          </h3>
          <p className="text-xs text-amber-800 max-w-xl mx-auto leading-relaxed">
            SPD nomor <strong className="font-mono">{currentSpd.nomorSpd}</strong> saat ini berstatus{' '}
            <strong>{ppkStatusLabelMap[currentSpd.status] || currentSpd.status}</strong>. Formulir{' '}
            <strong>Uraian Laporan Hasil Perjalanan Dinas</strong> dan{' '}
            <strong>Foto Dokumentasi Pelaksanaan Perjalanan Dinas</strong> hanya akan ditampilkan setelah SPD diverifikasi dan disetujui oleh PPK Satker.
          </p>
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              disabled
              className="px-5 py-2.5 bg-slate-200 text-slate-400 border border-slate-300 rounded-lg text-xs font-bold cursor-not-allowed inline-flex items-center gap-2"
              title="Tombol Simpan Laporan & Foto aktif setelah SPD diverifikasi oleh PPK Satker"
            >
              <Lock className="w-4 h-4" />
              <span>Simpan Laporan & Foto</span>
            </button>
          </div>
        </div>
      ) : (
      <form onSubmit={handleSave} className="space-y-6">
        <div
          ref={uraianSectionRef}
          tabIndex={-1}
          className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
        >
          <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700" />
                <span>I. Uraian Laporan Hasil Perjalanan Dinas</span>
              </h3>
              <button
                ref={suratTugasButtonRef}
                type="button"
                disabled={!isEditingLaporan}
                onClick={handleOpenSuratTugasModal}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed ${
                  currentSpd.suratTugasTteDataUrl
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                }`}
                title={
                  !isEditingLaporan
                    ? 'Laporan telah disimpan. Klik tombol Edit Laporan pada tabel untuk mengaktifkan kembali.'
                    : 'Entri Nomor Surat Tugas, Tanggal & Upload Dokumen Surat Tugas TTE'
                }
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Surat Tugas</span>
                {currentSpd.suratTugasTteDataUrl && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${
                      isEditingLaporan ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                )}
              </button>
            </div>
            <div className="flex items-center gap-2">
              {!isEditingLaporan && (
                <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                  Tersimpan (Klik &quot;Edit Laporan&quot; pada tabel untuk mengubah)
                </span>
              )}
              <span className="text-slate-500 text-[11px]">
                Tgl Laporan: {formatTanggalIndo(tanggalLaporan)}
              </span>
            </div>
          </div>

          <fieldset disabled={!isEditingLaporan} className="space-y-4 disabled:opacity-90">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Dasar Hukum / Surat Tugas <span className="text-red-500">*</span>
              </label>
              <textarea
                ref={dasarHukumRef}
                required
                rows={4}
                value={dasarHukum}
                onChange={(e) => setDasarHukum(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Maksud & Tujuan Perjalanan Dinas <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={maksudTujuan}
                onChange={(e) => setMaksudTujuan(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Waktu Pelaksanaan</label>
              <input
                type="text"
                value={waktuPelaksanaan}
                onChange={(e) => setWaktuPelaksanaan(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tempat Kegiatan / Kota</label>
              <input
                type="text"
                value={tempatKegiatan}
                onChange={(e) => setTempatKegiatan(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pejabat / Instansi Ditemui</label>
              <input
                type="text"
                value={pejabatDitemui}
                onChange={(e) => setPejabatDitemui(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Hasil Pelaksanaan / Resume Kegiatan <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={5}
              value={hasilPelaksanaan}
              onChange={(e) => setHasilPelaksanaan(e.target.value)}
              placeholder="Tuliskan secara runtut hasil pertemuan, materi koordinasi, kesepakatan, dan keputusan yang dicapai..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 disabled:bg-slate-50 disabled:text-slate-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Hambatan / Permasalahan yang Dihadapi
              </label>
              <textarea
                rows={2}
                value={hambatanPermasalahan}
                onChange={(e) => setHambatanPermasalahan(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Tindak Lanjut & Saran
              </label>
              <textarea
                rows={2}
                value={tindakLanjutSaran}
                onChange={(e) => setTindakLanjutSaran(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
          </div>

          <div className="w-full sm:w-64 pt-2">
            <label className="block font-semibold text-slate-700 mb-1">
              Tanggal Penandatanganan Laporan
            </label>
            <input
              type="date"
              value={tanggalLaporan}
              onChange={(e) => setTanggalLaporan(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-50 disabled:text-slate-600"
            />
          </div>
          </fieldset>
        </div>

        {/* II. Dokumentasi Foto Kegiatan */}
        <fieldset disabled={!isEditingLaporan} className="space-y-6 disabled:opacity-90">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs">
          <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-emerald-700" />
                <span>II. Foto Dokumentasi Pelaksanaan Perjalanan Dinas</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Foto akan otomatis dicetak pada lembar lampiran laporan perjalanan dinas
              </p>
            </div>
            <span className="font-mono text-slate-700 font-semibold bg-slate-100 px-2 py-0.5 rounded">
              {fotoList.length} Foto Terlampir
            </span>
          </div>

          {/* Grid Preview Foto */}
          {fotoList.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl">
              <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="font-medium text-slate-600">
                Belum ada foto dokumentasi yang diunggah untuk SPD ini.
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Unggah file gambar dari komputer atau tempel URL foto kegiatan di bawah ini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {fotoList.map((foto, idx) => (
                <div
                  key={foto.id}
                  className="group relative bg-slate-50 rounded-lg border border-slate-200 overflow-hidden shadow-xs hover:border-emerald-500 transition-all"
                >
                  <div className="h-44 w-full bg-slate-200 overflow-hidden relative">
                    <img
                      src={foto.url}
                      alt={foto.judul}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {isEditingLaporan && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFoto(foto.id)}
                        className="absolute top-2 right-2 p-1.5 bg-red-600/90 hover:bg-red-700 text-white rounded-full shadow-sm"
                        title="Hapus Foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">
                      Foto #{idx + 1}
                    </span>
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="font-semibold text-slate-800 line-clamp-2" title={foto.judul}>
                      {foto.judul}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-200">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-emerald-600" />
                        {foto.lokasi}
                      </span>
                      <span>{foto.tanggal}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Form Tambah Foto */}
          <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-3">
            <span className="font-bold text-emerald-900 block text-xs">
              + Tambah Foto Dokumentasi Baru:
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-slate-700 font-medium mb-1">
                  Upload dari Perangkat
                </label>
                <label
                  className={`flex items-center justify-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-lg font-medium ${
                    isEditingLaporan
                      ? 'cursor-pointer hover:bg-slate-50 text-slate-700'
                      : 'cursor-not-allowed bg-slate-100 text-slate-400'
                  }`}
                >
                  <Upload className="w-4 h-4 text-emerald-700" />
                  <span>Pilih Gambar File</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={!isEditingLaporan}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="sm:col-span-8 space-y-2">
                <label className="block text-slate-700 font-medium">
                  Atau Masukkan URL Gambar & Deskripsi
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="URL Foto (opsional)"
                    value={inputFotoUrl}
                    onChange={(e) => setInputFotoUrl(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white disabled:bg-slate-100"
                  />
                  <input
                    type="text"
                    placeholder="Judul / Keterangan Foto *"
                    value={inputFotoJudul}
                    onChange={(e) => setInputFotoJudul(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white font-medium disabled:bg-slate-100"
                  />
                  <input
                    type="text"
                    placeholder="Lokasi Pengambilan"
                    value={inputFotoLokasi}
                    onChange={(e) => setInputFotoLokasi(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded text-xs bg-white disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!isEditingLaporan}
                onClick={handleAddFoto}
                className="bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Tambahkan Foto ke Laporan</span>
              </button>
            </div>
          </div>
        </div>
        </fieldset>

        {/* Submit Button */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => onPrintLaporan(currentSpd.id)}
            disabled={!isLaporanLengkap(currentSpd)}
            title={
              isLaporanLengkap(currentSpd)
                ? 'Lihat hasil cetak laporan'
                : 'Lihat cetak aktif setelah laporan dan minimal satu foto dokumentasi disimpan'
            }
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-800 rounded-lg font-medium flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>Lihat Cetak Laporan</span>
          </button>
          <button
            type="button"
            onClick={handleCancelEditLaporan}
            className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 rounded-lg font-medium flex items-center gap-1.5 transition-colors"
            title="Batalkan perubahan dan kembali ke Daftar Monitoring Kelengkapan Laporan & Foto"
          >
            <X className="w-4 h-4" />
            <span>Batal</span>
          </button>
          <button
            type="submit"
            disabled={!isCurrentSpdApproved || !isEditingLaporan}
            title={
              !isEditingLaporan
                ? 'Laporan telah disimpan. Klik tombol Edit Laporan pada kolom Aksi tabel SPD untuk mengaktifkan kembali.'
                : 'Simpan Laporan & Foto Dokumentasi'
            }
            className="px-6 py-2.5 bg-[#006837] hover:bg-[#00522c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-lg font-bold shadow-xs flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Simpan Laporan & Foto</span>
          </button>
        </div>
        </form>
      )}
        </>
      ) : null}

      {/* Popup Entri Nomor Surat Tugas, Tanggal & Upload Dokumen Surat Tugas TTE */}
      {isSuratTugasModalOpen && currentSpd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-3.5 bg-[#006837] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileCheck2 className="w-5 h-5 text-emerald-200 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm truncate">
                    Data Surat Tugas &amp; Dokumen TTE
                  </h3>
                  <p className="text-[11px] text-emerald-100 truncate">
                    SPD No. {currentSpd.nomorSpd} &middot; {currentSpd.namaPegawai}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseSuratTugasModal}
                className="text-emerald-100 hover:text-white shrink-0"
                aria-label="Tutup Popup Surat Tugas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSuratTugasModal} className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] leading-relaxed">
                {currentSpd.nomorUndangan?.trim() && currentSpd.perihalUndangan?.trim() ? (
                  <>
                    Data <strong>Nomor</strong> &amp; <strong>Tanggal Surat Tugas</strong> ini akan otomatis ditampilkan pada{' '}
                    <strong>Dasar Hukum / Surat Tugas</strong> poin <strong>4</strong> (setelah poin 3 data surat undangan).
                  </>
                ) : (
                  <>
                    Data <strong>Nomor</strong> &amp; <strong>Tanggal Surat Tugas</strong> ini akan otomatis ditampilkan pada isian{' '}
                    <strong>Dasar Hukum / Surat Tugas</strong>.
                  </>
                )}
              </div>

              {stUploadError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span className="font-medium">{stUploadError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nomor Surat Tugas <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={stNomorInput}
                    onChange={(e) => setStNomorInput(e.target.value)}
                    placeholder="Contoh: B-145/Kk.28.02/1/KP.01.1/12/2026"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                  {currentSpd.nomorSuratTugas === '${nomor_naskah}' && (
                    <p className="text-[10px] text-slate-500 mt-1">
                      Nomor draft sebelumnya: <code className="font-mono">{'${nomor_naskah}'}</code>
                    </p>
                  )}
                </div>

                <div className="sm:col-span-5">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Surat Tugas <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={stTanggalInput}
                    onChange={(e) => setStTanggalInput(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">
                  Upload Dokumen Surat Tugas yang Sudah di-TTE (PDF, maks 2,5 MB)
                </label>

                <input
                  ref={stPdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleSuratTugasTteFileChange}
                  className="hidden"
                  aria-label="Upload File PDF Surat Tugas TTE"
                />

                {stTteDataUrl ? (
                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/60 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {stTteNama || 'surat-tugas-tte.pdf'}
                          </div>
                          {stTteUploadedAt && (
                            <div className="text-[10px] text-slate-500">
                              Diunggah {new Date(stTteUploadedAt).toLocaleString('id-ID')}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowStPdfPreview((prev) => !prev)}
                          className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded font-semibold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{showStPdfPreview ? 'Tutup Preview' : 'Lihat PDF'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => stPdfInputRef.current?.click()}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded font-semibold inline-flex items-center gap-1"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Ganti PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStTteNama('');
                            setStTteDataUrl('');
                            setStTteUploadedAt('');
                            setShowStPdfPreview(false);
                          }}
                          className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>

                    {showStPdfPreview && stPdfBlobUrl && (
                      <div className="space-y-2 pt-1">
                        <iframe
                          src={stPdfBlobUrl}
                          title={`Preview Surat Tugas TTE ${stTteNama}`}
                          className="w-full h-64 rounded border border-slate-300 bg-white"
                        />
                        <div className="flex justify-end">
                          <a
                            href={stPdfBlobUrl}
                            download={stTteNama || 'surat-tugas-tte.pdf'}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh PDF</span>
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => stPdfInputRef.current?.click()}
                    className="w-full py-4 px-4 border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl bg-slate-50 hover:bg-emerald-50/40 transition-colors flex flex-col items-center justify-center gap-1.5 text-slate-600"
                  >
                    <Upload className="w-5 h-5 text-emerald-700" />
                    <span className="font-semibold text-slate-800">
                      Pilih File PDF Surat Tugas yang Sudah di-TTE
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Format PDF (.pdf) maksimal 2,5 MB
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleCloseSuratTugasModal}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#006837] hover:bg-[#00522c] text-white rounded-lg font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showStMissingModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-amber-600 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm">Pemberitahuan Kelengkapan Surat Tugas</h3>
              </div>
              <button
                type="button"
                onClick={handleCloseStMissingModal}
                className="text-amber-100 hover:text-white"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-800 font-medium leading-relaxed">
                Laporan tidak bisa di simpan, Nomor surat Tugas, tanggal dan Upload surat tugas TTE harus diisi terlebih dahulu !!!
              </p>
              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleCloseStMissingModal}
                  className="px-5 py-2 bg-[#006837] hover:bg-[#00522c] text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
