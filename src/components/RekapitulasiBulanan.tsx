import React, { useEffect, useMemo, useState } from 'react';
import {
  PerjalananDinas,
  Pegawai,
  Pejabat,
  UserSession,
  UserAccount,
  UnitKerja,
  KODE_SATKER_OPTIONS,
  TAHUN_ANGGARAN_OPTIONS,
  formatSatkerOption,
  inferSatkerFromUnitKerja,
} from '../types';
import { formatRupiah, formatTanggalIndo } from '../utils/terbilang';
import { isSpdApprovedByPpk, getVerifiedTotalBiaya } from '../utils/spdStatus';
import { resolveBendaharaBySatker } from '../utils/bendahara';
import {
  canSatkerAccessSpd,
  isUnitInSatker416610,
  resolveEffectiveSpdSatker,
  resolveEffectiveUserSatker,
  SATKER_416610_CODE,
} from '../utils/satkerScope';
import {
  Printer,
  Download,
  Filter,
  UserCheck,
  RotateCcw,
} from 'lucide-react';

interface RekapitulasiBulananProps {
  spdList: PerjalananDinas[];
  pegawaiList: Pegawai[];
  pejabatList: Pejabat[];
  userList?: UserAccount[];
  unitKerjaList?: UnitKerja[];
  currentUser?: UserSession;
}

interface PenandatanganOption {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
  unitKerja: string;
  kodeSatker: string;
  isKpaRole: boolean;
  isPpkRole: boolean;
}

const normalizeText = (val?: string) => (val || '').trim().toLowerCase();
const normalizeNip = (val?: string) => (val || '').replace(/\s+/g, '').trim();

export const RekapitulasiBulanan: React.FC<RekapitulasiBulananProps> = ({
  spdList,
  pejabatList,
  userList = [],
  unitKerjaList = [],
  currentUser,
}) => {
  const isSatkerScoped =
    currentUser?.role === 'bendahara' ||
    currentUser?.role === 'ppk' ||
    currentUser?.role === 'operator';
  const userSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);

  const now = new Date();
  const defaultBulan = String(now.getMonth() + 1).padStart(2, '0');
  const defaultTahun = String(now.getFullYear());

  const [selectedBulan, setSelectedBulan] = useState<string>(defaultBulan);
  const [selectedTahun, setSelectedTahun] = useState<string>(defaultTahun);
  const [selectedAkun, setSelectedAkun] = useState<string>('ALL');
  const [selectedSatker, setSelectedSatker] = useState<string>(
    isSatkerScoped ? userSatker : 'ALL'
  );
  const [selectedUnitKerja, setSelectedUnitKerja] = useState<string>('ALL');
  const [signatoryType, setSignatoryType] = useState<'KPA' | 'PPK'>('KPA');
  const [selectedKpaId, setSelectedKpaId] = useState<string>('');
  const [selectedPpkId, setSelectedPpkId] = useState<string>('');

  const tahunOptions = useMemo(() => {
    const set = new Set<string>(['2025', ...TAHUN_ANGGARAN_OPTIONS, defaultTahun]);
    return Array.from(set).sort();
  }, [defaultTahun]);

  const bulanNames: Record<string, string> = {
    '01': 'Januari',
    '02': 'Februari',
    '03': 'Maret',
    '04': 'April',
    '05': 'Mei',
    '06': 'Juni',
    '07': 'Juli',
    '08': 'Agustus',
    '09': 'September',
    '10': 'Oktober',
    '11': 'November',
    '12': 'Desember',
    ALL: 'Semua Bulan (Tahunan)',
  };

  // Daftar Unit Kerja (hanya bersumber dari master data Unit Kerja)
  const unitKerjaOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: { nama: string; kodeSatker: string }[] = [];

    unitKerjaList
      .filter((uk) => uk.statusAktif !== false)
      .forEach((uk) => {
        const nama = (uk.nama || '').trim();
        if (!nama) return;
        const key = normalizeText(nama);
        if (seen.has(key)) return;
        const satker = isUnitInSatker416610(uk.kode, unitKerjaList)
          ? SATKER_416610_CODE
          : (uk.kodeSatker || '').trim() ||
            inferSatkerFromUnitKerja({ kode: uk.kode, nama, kodeSatker: uk.kodeSatker });
        if (isSatkerScoped && satker !== userSatker) return;
        if (!isSatkerScoped && selectedSatker !== 'ALL' && satker !== selectedSatker) return;
        seen.add(key);
        options.push({ nama, kodeSatker: satker });
      });

    return options.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [unitKerjaList, isSatkerScoped, userSatker, selectedSatker]);

  // Reset Unit Kerja jika Satker berubah dan unit tidak termasuk di Satker tersebut
  useEffect(() => {
    if (
      selectedUnitKerja !== 'ALL' &&
      !unitKerjaOptions.some((uk) => normalizeText(uk.nama) === normalizeText(selectedUnitKerja))
    ) {
      setSelectedUnitKerja('ALL');
    }
  }, [unitKerjaOptions, selectedUnitKerja]);

  // Filter Data Rekapitulasi
  const filteredData = useMemo(() => {
    return spdList.filter((item) => {
      if (!item.tanggalBerangkat) return false;
      const [thn, bln] = item.tanggalBerangkat.split('-');
      const itemSatker = resolveEffectiveSpdSatker(item, unitKerjaList);
      const matchYear = selectedTahun === 'ALL' || thn === selectedTahun;
      const matchMonth = selectedBulan === 'ALL' || bln === selectedBulan;
      const matchAkun = selectedAkun === 'ALL' || item.kodeAkun === selectedAkun;
      const matchSatker = isSatkerScoped
        ? canSatkerAccessSpd(item, userSatker, unitKerjaList)
        : selectedSatker === 'ALL' || itemSatker === selectedSatker;
      const matchUnitKerja =
        selectedUnitKerja === 'ALL' ||
        normalizeText(item.unitKerja) === normalizeText(selectedUnitKerja);
      return matchYear && matchMonth && matchAkun && matchSatker && matchUnitKerja;
    });
  }, [
    spdList,
    selectedTahun,
    selectedBulan,
    selectedAkun,
    selectedSatker,
    selectedUnitKerja,
    isSatkerScoped,
    userSatker,
  ]);

  // Kode Satker aktif berdasarkan Unit Kerja terpilih, Filter Satker, user login, atau data terfilter
  const activeSatkerForRekap = useMemo(() => {
    if (selectedUnitKerja !== 'ALL') {
      const matchedUk = unitKerjaOptions.find(
        (uk) => normalizeText(uk.nama) === normalizeText(selectedUnitKerja)
      );
      if (matchedUk?.kodeSatker) return matchedUk.kodeSatker;
    }
    if (isSatkerScoped) return userSatker;
    if (selectedSatker !== 'ALL') return selectedSatker;
    return (filteredData[0]?.kodeSatker || '416610').trim();
  }, [
    selectedUnitKerja,
    unitKerjaOptions,
    isSatkerScoped,
    userSatker,
    selectedSatker,
    filteredData,
  ]);

  // Kumpulan seluruh kandidat Pejabat Penandatangan (KPA & PPK dari Pejabat + User role PPK + Kepala Unit)
  const allSignatoryPool = useMemo<PenandatanganOption[]>(() => {
    const pool: PenandatanganOption[] = [];
    const seen = new Map<string, PenandatanganOption>();

    const makeKey = (nama: string, nip: string) =>
      `${normalizeNip(nip)}__${normalizeText(nama)}`;

    pejabatList
      .filter((pj) => pj.statusAktif !== false && pj.jabatan !== 'Bendahara Pengeluaran')
      .forEach((pj) => {
        const jabatanNorm = normalizeText(pj.jabatan);
        const isKpaRole =
          pj.jabatan === 'KPA' ||
          pj.jabatan === 'Kepala Kantor' ||
          jabatanNorm.includes('kpa') ||
          jabatanNorm.includes('kepala kantor');
        const isPpkRole = pj.jabatan === 'PPK' || jabatanNorm.includes('ppk');
        const satker =
          (pj.kodeSatker || '').trim() ||
          inferSatkerFromUnitKerja({ kode: '', nama: pj.satuanKerja, kodeSatker: pj.kodeSatker });
        const item: PenandatanganOption = {
          id: pj.id,
          nama: pj.nama,
          nip: pj.nip,
          jabatan: pj.jabatan,
          unitKerja: pj.satuanKerja,
          kodeSatker: satker,
          isKpaRole,
          isPpkRole,
        };
        seen.set(makeKey(pj.nama, pj.nip), item);
        pool.push(item);
      });

    userList
      .filter((u) => u.statusAktif && u.role === 'ppk')
      .forEach((u) => {
        const key = makeKey(u.nama, u.nip);
        const existing = seen.get(key);
        if (existing) {
          existing.isPpkRole = true;
          if (!existing.unitKerja && u.unitKerja) existing.unitKerja = u.unitKerja;
          return;
        }
        const satker =
          (u.kodeSatker || '').trim() ||
          inferSatkerFromUnitKerja({ kode: '', nama: u.unitKerja, kodeSatker: u.kodeSatker });
        const item: PenandatanganOption = {
          id: `user-${u.id}`,
          nama: u.nama,
          nip: u.nip,
          jabatan: u.jabatan || 'PPK',
          unitKerja: u.unitKerja || '-',
          kodeSatker: satker,
          isKpaRole: normalizeText(u.jabatan).includes('kpa'),
          isPpkRole: true,
        };
        seen.set(key, item);
        pool.push(item);
      });

    unitKerjaList
      .filter((uk) => uk.statusAktif !== false && uk.kepalaUnit)
      .forEach((uk) => {
        const key = makeKey(uk.kepalaUnit || '', uk.nipKepala || '');
        if (seen.has(key)) return;
        const satker =
          (uk.kodeSatker || '').trim() ||
          inferSatkerFromUnitKerja({ kode: uk.kode, nama: uk.nama, kodeSatker: uk.kodeSatker });
        const item: PenandatanganOption = {
          id: `uk-${uk.id}`,
          nama: uk.kepalaUnit || '',
          nip: uk.nipKepala || '-',
          jabatan: uk.jabatanKepala || `Kepala ${uk.nama}`,
          unitKerja: uk.nama,
          kodeSatker: satker,
          isKpaRole: false,
          isPpkRole: false,
        };
        seen.set(key, item);
        pool.push(item);
      });

    return pool;
  }, [pejabatList, userList, unitKerjaList]);

  const matchesUnit = (opt: PenandatanganOption) => {
    if (selectedUnitKerja === 'ALL') return false;
    const unitTarget = normalizeText(selectedUnitKerja);
    const optUnit = normalizeText(opt.unitKerja);
    return optUnit === unitTarget || optUnit.includes(unitTarget) || unitTarget.includes(optUnit);
  };

  // Kandidat KPA (sesuai Satker aktif / KPA Kemenag Kab. Lebak)
  const kpaOptions = useMemo(() => {
    const kpaInSatker = allSignatoryPool.filter(
      (opt) => opt.isKpaRole && opt.kodeSatker === activeSatkerForRekap
    );
    const kpaOther = allSignatoryPool.filter(
      (opt) => opt.isKpaRole && opt.kodeSatker !== activeSatkerForRekap
    );
    const unitHeadsInSatker = allSignatoryPool.filter(
      (opt) => !opt.isKpaRole && opt.kodeSatker === activeSatkerForRekap
    );

    const sortList = (arr: PenandatanganOption[]) =>
      [...arr].sort((a, b) => {
        const aUnit = matchesUnit(a) ? 0 : 1;
        const bUnit = matchesUnit(b) ? 0 : 1;
        if (aUnit !== bUnit) return aUnit - bUnit;
        return a.nama.localeCompare(b.nama, 'id');
      });

    const primary = sortList([...kpaInSatker, ...kpaOther]);
    const secondary = sortList(unitHeadsInSatker);
    return { primary, secondary, all: [...primary, ...secondary] };
  }, [allSignatoryPool, activeSatkerForRekap, selectedUnitKerja]);

  // Kandidat PPK STRICT sesuai Satker aktif (memprioritaskan PPK & Unit Kerja terpilih di Satker tsb)
  const ppkSatkerOptions = useMemo(() => {
    const inSatker = allSignatoryPool.filter(
      (opt) => opt.kodeSatker === activeSatkerForRekap
    );
    const nonKpaInSatker = inSatker.filter((opt) => !opt.isKpaRole || opt.isPpkRole);
    const baseList = nonKpaInSatker.length > 0 ? nonKpaInSatker : inSatker;

    return [...baseList].sort((a, b) => {
      const aUnit = matchesUnit(a) ? 0 : 1;
      const bUnit = matchesUnit(b) ? 0 : 1;
      if (aUnit !== bUnit) return aUnit - bUnit;
      if (a.isPpkRole !== b.isPpkRole) return a.isPpkRole ? -1 : 1;
      return a.nama.localeCompare(b.nama, 'id');
    });
  }, [allSignatoryPool, activeSatkerForRekap, selectedUnitKerja]);

  // Sinkronkan pilihan KPA & PPK default ketika Satker / Unit Kerja / daftar Pejabat berubah
  useEffect(() => {
    const defaultKpa = kpaOptions.primary[0] || kpaOptions.all[0];
    if (defaultKpa) {
      setSelectedKpaId((prev) =>
        prev && kpaOptions.all.some((k) => k.id === prev) ? prev : defaultKpa.id
      );
    }
  }, [kpaOptions]);

  useEffect(() => {
    const defaultPpk =
      ppkSatkerOptions.find((p) => matchesUnit(p) && p.isPpkRole) ||
      ppkSatkerOptions.find((p) => matchesUnit(p)) ||
      ppkSatkerOptions.find((p) => p.isPpkRole) ||
      ppkSatkerOptions[0];
    if (defaultPpk) {
      setSelectedPpkId((prev) => {
        if (
          selectedUnitKerja === 'ALL' &&
          prev &&
          ppkSatkerOptions.some((p) => p.id === prev)
        ) {
          return prev;
        }
        return defaultPpk.id;
      });
    } else {
      setSelectedPpkId('');
    }
  }, [ppkSatkerOptions, selectedUnitKerja, activeSatkerForRekap]);

  const selectedKpa =
    kpaOptions.all.find((k) => k.id === selectedKpaId) ||
    kpaOptions.primary[0] ||
    kpaOptions.all[0];
  const selectedPpk =
    ppkSatkerOptions.find((p) => p.id === selectedPpkId) || ppkSatkerOptions[0];
  const activeSigner = signatoryType === 'PPK' ? selectedPpk : selectedKpa;
  const bendahara = resolveBendaharaBySatker(activeSatkerForRekap, pejabatList, userList);

  // Agregasi Statistik
  const totalPerjalanan = filteredData.length;
  const totalOrangHari = filteredData.reduce((acc, curr) => {
    const pengikutCount = curr.pengikut?.length || 0;
    return acc + curr.lamaHari * (1 + pengikutCount);
  }, 0);

  const totalAkun524111 = filteredData
    .filter((s) => s.kodeAkun === '524111')
    .reduce((acc, curr) => acc + getVerifiedTotalBiaya(curr), 0);

  const totalAkun524113 = filteredData
    .filter((s) => s.kodeAkun === '524113')
    .reduce((acc, curr) => acc + getVerifiedTotalBiaya(curr), 0);

  const grandTotalRealisasi = filteredData.reduce(
    (acc, curr) => acc + getVerifiedTotalBiaya(curr),
    0
  );

  const tanggalTandaTangan = useMemo(() => {
    if (selectedBulan !== 'ALL' && selectedTahun !== 'ALL') {
      const yearNum = Number(selectedTahun);
      const monthNum = Number(selectedBulan);
      if (yearNum > 0 && monthNum >= 1 && monthNum <= 12) {
        const lastDay = new Date(yearNum, monthNum, 0).getDate();
        const isoDate = `${selectedTahun}-${selectedBulan}-${String(lastDay).padStart(2, '0')}`;
        return formatTanggalIndo(isoDate);
      }
    }
    return formatTanggalIndo(new Date().toISOString().split('T')[0]);
  }, [selectedBulan, selectedTahun]);

  const handleResetFilters = () => {
    const resetDate = new Date();
    setSelectedBulan(String(resetDate.getMonth() + 1).padStart(2, '0'));
    setSelectedTahun(String(resetDate.getFullYear()));
    setSelectedAkun('ALL');
    setSelectedSatker(isSatkerScoped ? userSatker : 'ALL');
    setSelectedUnitKerja('ALL');
    setSignatoryType('KPA');
  };

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'No',
      'No SPD',
      'Tanggal',
      'Nama Pegawai',
      'NIP',
      'Golongan',
      'Unit Kerja',
      'Asal',
      'Tujuan',
      'Lama (Hari)',
      'Akun',
      'PPK Satker',
      'Total Biaya (Rp)',
      'Status',
    ];

    const rows = filteredData.map((s, idx) => [
      idx + 1,
      `"${s.nomorSpd}"`,
      s.tanggalBerangkat,
      `"${s.namaPegawai}"`,
      `"${s.nip}"`,
      `"${s.pangkatGolongan}"`,
      `"${s.unitKerja}"`,
      `"${s.dariKabKota}"`,
      `"${s.keKabKota}"`,
      s.lamaHari,
      s.kodeAkun,
      `"${s.namaPpk}"`,
      isSpdApprovedByPpk(s) ? s.keuangan?.totalBiaya || 0 : '"Belum diverifikasi PPK"',
      s.status,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    const unitSlug =
      selectedUnitKerja !== 'ALL'
        ? `_${selectedUnitKerja.replace(/[^a-zA-Z0-9]+/g, '_')}`
        : '';
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Rekap_SPD_Kemenag_Lebak_${selectedBulan}_${selectedTahun}${unitSlug}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Header & Controls */}
      <div className="bento-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 leading-tight">
            Rekapitulasi Perjalanan Dinas
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            Rekap perjalanan, orang-hari (OH), realisasi akun, filter unit kerja &amp; penandatangan dokumen (KPA/PPK).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Ekspor CSV / Excel</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 bg-[#006837] hover:bg-[#00522c] text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Rekap Resmi</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bento-card p-3 space-y-3 no-print">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 shrink-0 whitespace-nowrap">
            <Filter className="w-4 h-4 text-emerald-700" />
            <span>Filter:</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
            <div className="flex items-center gap-1.5 text-xs shrink-0">
              <span className="text-slate-500">Bulan:</span>
              <select
                aria-label="Pilih Bulan Rekapitulasi"
                value={selectedBulan}
                onChange={(e) => setSelectedBulan(e.target.value)}
                className="w-24 bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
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

            <div className="flex items-center gap-1.5 text-xs shrink-0">
              <span className="text-slate-500">Tahun:</span>
              <select
                aria-label="Pilih Tahun Rekapitulasi"
                value={selectedTahun}
                onChange={(e) => setSelectedTahun(e.target.value)}
                className="w-16 bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
              >
                <option value="ALL">Semua</option>
                {tahunOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs shrink-0">
              <span className="text-slate-500">Mata Anggaran:</span>
              <select
                aria-label="Pilih Mata Anggaran"
                value={selectedAkun}
                onChange={(e) => setSelectedAkun(e.target.value)}
                className="w-32 bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800 font-mono"
              >
                <option value="ALL">Semua Akun</option>
                <option value="524111">524111 (Biasa / Luar Kota)</option>
                <option value="524113">524113 (Dalam Kota)</option>
                <option value="524114">524114 (Paket Meeting Dalam Kota)</option>
                <option value="524119">524119 (Paket Meeting Luar Kota)</option>
              </select>
            </div>

            {!isSatkerScoped && (
              <div className="flex items-center gap-1.5 text-xs shrink-0">
                <span className="text-slate-500">Satker:</span>
                <select
                  aria-label="Pilih Satker Rekapitulasi"
                  value={selectedSatker}
                  onChange={(e) => setSelectedSatker(e.target.value)}
                  className="w-32 bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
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

            <div className="flex items-center gap-1.5 text-xs shrink-0">
              <span className="text-slate-500">Unit Kerja:</span>
              <select
                aria-label="Pilih Unit Kerja Rekapitulasi"
                value={selectedUnitKerja}
                onChange={(e) => setSelectedUnitKerja(e.target.value)}
                className="w-32 bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
              >
                <option value="ALL">Semua Unit Kerja</option>
                {unitKerjaOptions.map((uk) => (
                  <option key={uk.nama} value={uk.nama}>
                    {uk.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Filter Pejabat Penandatangan Dokumen (Pilihan KPA atau PPK sesuai Satker — hanya salah satu) */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs w-full sm:w-auto min-w-0">
              <UserCheck className="w-4 h-4 text-emerald-700" />
              <span className="text-slate-500">Penandatangan:</span>
              <select
                aria-label="Pilih Jenis Pejabat Penandatangan (KPA atau PPK)"
                value={signatoryType}
                onChange={(e) => setSignatoryType(e.target.value as 'KPA' | 'PPK')}
                className="w-full sm:w-52 max-w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
              >
                <option value="KPA">KPA (Kuasa Pengguna Anggaran)</option>
                <option value="PPK">PPK (Pejabat Pembuat Komitmen)</option>
              </select>
            </div>

            {signatoryType === 'KPA' ? (
              <div className="flex flex-wrap items-center gap-1.5 text-xs w-full sm:w-auto min-w-0">
                <span className="text-slate-500">Pilih KPA:</span>
                <select
                  aria-label="Pilih Pejabat Penandatangan KPA"
                  value={selectedKpa?.id || ''}
                  onChange={(e) => setSelectedKpaId(e.target.value)}
                  className="w-full sm:w-[280px] max-w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
                >
                  {kpaOptions.primary.length > 0 && (
                    <optgroup label="KPA / Kepala Kantor">
                      {kpaOptions.primary.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.nama} — {opt.jabatan} ({opt.kodeSatker})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {kpaOptions.secondary.length > 0 && (
                    <optgroup label={`Pejabat / Kepala Unit Satker ${activeSatkerForRekap}`}>
                      {kpaOptions.secondary.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.nama} — {opt.jabatan} ({opt.unitKerja})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 text-xs w-full sm:w-auto min-w-0">
                <span className="text-slate-500">
                  Pilih PPK (Satker {activeSatkerForRekap}):
                </span>
                <select
                  aria-label="Pilih Pejabat Penandatangan PPK Sesuai Satker"
                  value={selectedPpk?.id || ''}
                  onChange={(e) => setSelectedPpkId(e.target.value)}
                  className="w-full sm:w-[300px] max-w-full bg-slate-50 border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800"
                >
                  {ppkSatkerOptions.length === 0 ? (
                    <option value="">
                      Belum ada data PPK pada Satker {activeSatkerForRekap}
                    </option>
                  ) : (
                    ppkSatkerOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.nama} — {opt.jabatan} ({opt.unitKerja} · {opt.kodeSatker})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors shrink-0"
              title="Reset filter periode, unit kerja, dan penandatangan"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-gradient-to-br from-sky-50 via-white to-blue-100/80 p-4 rounded-xl border border-sky-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Jumlah Perjalanan</span>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {totalPerjalanan} Berkas
          </div>
          <span className="text-[11px] text-slate-400">
            Periode {bulanNames[selectedBulan]}
            {selectedUnitKerja !== 'ALL' ? ` · ${selectedUnitKerja}` : ''}
          </span>
        </div>

        <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-100/80 p-4 rounded-xl border border-emerald-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Orang-Hari (OH)</span>
          <div className="text-2xl font-bold font-mono text-emerald-700 mt-2">
            {totalOrangHari} OH
          </div>
          <span className="text-[11px] text-slate-400">Termasuk pengikut pelaksana</span>
        </div>

        <div className="bg-gradient-to-br from-amber-50 via-white to-orange-100/80 p-4 rounded-xl border border-amber-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Akun 524111 (Luar Kota)</span>
          <div className="text-lg font-bold font-mono text-slate-900 mt-2 truncate">
            {formatRupiah(totalAkun524111)}
          </div>
          <span className="text-[11px] text-slate-400">
            524113: {formatRupiah(totalAkun524113)}
          </span>
        </div>

        <div className="bg-gradient-to-br from-violet-50 via-white to-fuchsia-100/80 p-4 rounded-xl border border-violet-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Total Realisasi SPD</span>
          <div className="text-lg font-bold font-mono text-yellow-700 mt-2 truncate">
            {formatRupiah(grandTotalRealisasi)}
          </div>
          <span className="text-[11px] text-slate-400">PMK 119/2023 · Satker {activeSatkerForRekap}</span>
        </div>
      </div>

      {/* Printable Paper Rekapitulasi */}
      <div className="bg-white p-8 md:p-10 rounded-xl border border-slate-300 shadow-md font-dinas print-container">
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
              <p className="text-[9.5pt]">
                Jl. Siliwangi No. 2 Rangkasbitung 42314 | Telp: (0252) 201319 | Email: sekjen_416610@kemenag.go.id
              </p>
            </div>
          </div>
        </div>

        <div className="text-center my-4">
          <h3 className="font-bold text-[13pt] underline uppercase">
            REKAPITULASI PELAKSANAAN PERJALANAN DINAS ASN
          </h3>
          <p className="text-[10.5pt] font-semibold mt-1">
            BULAN: {bulanNames[selectedBulan].toUpperCase()} {selectedTahun !== 'ALL' ? selectedTahun : ''}
          </p>
          {selectedUnitKerja !== 'ALL' ? (
            <p className="text-[10pt] font-semibold mt-0.5 uppercase">
              UNIT KERJA: {selectedUnitKerja} (SATKER {activeSatkerForRekap})
            </p>
          ) : (selectedSatker !== 'ALL' || isSatkerScoped) && (
            <p className="text-[10pt] font-semibold mt-0.5 uppercase">
              SATKER: {formatSatkerOption(activeSatkerForRekap)}
            </p>
          )}
        </div>

        <table className="w-full border-collapse border border-black text-[9.5pt] my-4">
          <thead>
            <tr className="bg-slate-100 border-b border-black text-center font-bold">
              <th className="p-1.5 border-r border-black w-8">No</th>
              <th className="p-1.5 border-r border-black">Nomor SPD / Tanggal</th>
              <th className="p-1.5 border-r border-black">Pelaksana & NIP</th>
              <th className="p-1.5 border-r border-black">Maksud Tujuan</th>
              <th className="p-1.5 border-r border-black">Rute Perjalanan</th>
              <th className="p-1.5 border-r border-black w-14">Lama (Hari)</th>
              <th className="p-1.5 border-r border-black w-16">Akun</th>
              <th className="p-1.5 border-r border-black w-28">Jumlah Biaya</th>
              <th className="p-1.5 w-20">Status</th>
            </tr>
          </thead>
          <tbody>
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-6 text-center text-slate-500">
                  Tidak ada data perjalanan dinas pada periode terpilih.
                </td>
              </tr>
            ) : (
              filteredData.map((spd, index) => (
                <tr key={spd.id} className="border-b border-black hover:bg-slate-50">
                  <td className="p-1.5 text-center border-r border-black font-mono">{index + 1}</td>
                  <td className="p-1.5 border-r border-black">
                    <strong>{spd.nomorSpd}</strong>
                    <br />
                    <span className="text-[8.5pt] text-slate-600">{formatTanggalIndo(spd.tanggalSpd)}</span>
                  </td>
                  <td className="p-1.5 border-r border-black">
                    <strong>{spd.namaPegawai}</strong>
                    <br />
                    <span className="font-mono text-[8.5pt]">NIP. {spd.nip}</span>
                    {selectedUnitKerja === 'ALL' && spd.unitKerja && (
                      <>
                        <br />
                        <span className="text-[8pt] text-slate-600">{spd.unitKerja}</span>
                      </>
                    )}
                  </td>
                  <td className="p-1.5 border-r border-black text-[9pt] max-w-xs">{spd.maksudTujuan}</td>
                  <td className="p-1.5 border-r border-black text-center text-[9pt]">
                    {spd.dariKabKota} &rarr; {spd.keKabKota}
                  </td>
                  <td className="p-1.5 border-r border-black text-center font-mono font-semibold">
                    {spd.lamaHari} hr
                  </td>
                  <td className="p-1.5 border-r border-black text-center font-mono">{spd.kodeAkun}</td>
                  <td className="p-1.5 border-r border-black text-right font-mono font-bold">
                    {isSpdApprovedByPpk(spd) ? (
                      formatRupiah(spd.keuangan?.totalBiaya || 0)
                    ) : (
                      <span className="text-[8pt] font-sans font-semibold text-amber-700">
                        Belum diverifikasi PPK
                      </span>
                    )}
                  </td>
                  <td className="p-1.5 text-center text-[9pt] font-medium">
                    {spd.status === 'TERBAYAR'
                      ? 'Telah Dibayar'
                      : spd.status === 'DISETUJUI_BENDAHARA'
                      ? 'Disetujui Bendahara'
                      : spd.status === 'MENUNGGU_BENDAHARA'
                      ? 'Menunggu Verifikasi Bendahara'
                      : spd.status === 'SELESAI_LPJ'
                      ? 'Laporan Selesai'
                      : spd.status === 'DISETUJUI'
                      ? 'Disetujui PPK'
                      : spd.status === 'PERBAIKI_SPD'
                      ? 'Dikembalikan oleh PPK'
                      : spd.status === 'DIKEMBALIKAN'
                      ? 'Dikembalikan Ke PPK'
                      : spd.status === 'DITOLAK'
                      ? 'Ditolak'
                      : spd.status}
                  </td>
                </tr>
              ))
            )}
            <tr className="bg-slate-100 font-bold border-t-2 border-black">
              <td colSpan={5} className="p-2 text-right border-r border-black">
                TOTAL KESELURUHAN REALISASI BULAN INI :
              </td>
              <td className="p-2 text-center border-r border-black font-mono">
                {totalOrangHari} OH
              </td>
              <td className="p-2 border-r border-black"></td>
              <td className="p-2 text-right font-mono text-emerald-900 border-r border-black text-[10.5pt]">
                {formatRupiah(grandTotalRealisasi)}
              </td>
              <td className="p-2 text-center text-[8.5pt]">Terverifikasi</td>
            </tr>
          </tbody>
        </table>

        {/* Tanda Tangan Pengesahan Rekap: Salah satu (KPA atau PPK) + Bendahara Pengeluaran */}
        <div className="grid grid-cols-2 gap-6 text-[10.5pt] mt-10">
          <div className="flex flex-col justify-between min-h-[148px]">
            <div>
              {signatoryType === 'PPK' ? (
                <>
                  Mengetahui / Menyetujui,
                  <br />
                  <strong>Pejabat Pembuat Komitmen (PPK)</strong>
                  {activeSigner?.unitKerja && (
                    <span className="block text-[8.5pt] text-slate-700">
                      {activeSigner.unitKerja} (Satker {activeSatkerForRekap})
                    </span>
                  )}
                </>
              ) : (
                <>
                  Mengetahui,
                  <br />
                  <strong>Kuasa Pengguna Anggaran (KPA)</strong>
                  {activeSigner?.unitKerja &&
                    !normalizeText(activeSigner.unitKerja).includes('kantor kementerian agama') && (
                      <span className="block text-[8.5pt] text-slate-700">
                        {activeSigner.unitKerja} (Satker {activeSatkerForRekap})
                      </span>
                    )}
                </>
              )}
            </div>
            <div className="pt-16">
              <strong>
                <u>{activeSigner?.nama || '-'}</u>
              </strong>
              <br />
              NIP. {activeSigner?.nip || '-'}
            </div>
          </div>

          <div className="text-right flex flex-col justify-between min-h-[148px]">
            <div>
              Rangkasbitung, {tanggalTandaTangan}
              <br />
              <strong>Bendahara Pengeluaran</strong>
              <span className="block text-[8.5pt] text-slate-700">
                Satker {activeSatkerForRekap}
              </span>
            </div>
            <div className="pt-16">
              <strong>
                <u>{bendahara.nama}</u>
              </strong>
              <br />
              NIP. {bendahara.nip}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
