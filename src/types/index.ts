/**
 * Tipe Data untuk SIM-SPD Kementerian Agama Kabupaten Lebak
 * Berdasarkan PMK No. 119 Tahun 2023 (Perubahan atas PMK No. 113/PMK.05/2012)
 */

export type JabatanPejabat = 
  | 'KPA'
  | 'Kepala Kantor'
  | 'Kasubbag TU'
  | 'Kepala Seksi'
  | 'PPK'
  | 'Bendahara Pengeluaran';

export type TingkatBiaya = 'A' | 'B' | 'C';

export type StatusSPD =
  | 'DRAFT'
  | 'PERBAIKI_SPD'
  | 'DIKEMBALIKAN'
  | 'DITOLAK'
  | 'DISETUJUI'
  | 'BERJALAN'
  | 'SELESAI_LPJ'
  | 'MENUNGGU_BENDAHARA'
  | 'DISETUJUI_BENDAHARA'
  | 'TERBAYAR';

export type JenisPenginapan = 'RIIL_HOTEL' | 'LUMPSUM_30_PERSEN' | 'TIDAK_MENGINAP';

export type StatusPegawai = 'Aktif' | 'Menunggu Aktivasi' | 'Non-Aktif' | 'Cuti' | 'Mutasi';

export type StatusVerifikasiBiaya = 'MENUNGGU_VERIFIKASI' | 'TERVALIDASI' | 'PERLU_REVISI';

export const KODE_SATKER_OPTIONS = ['416610', '416611', '416612'] as const;
export type KodeSatker = (typeof KODE_SATKER_OPTIONS)[number];

export const TAHUN_ANGGARAN_OPTIONS = ['2026', '2027', '2028'] as const;

export const SATKER_NAMA_DEFAULT: Record<string, string> = {
  '416610': 'Kemenag Kab. Lebak - Setjen',
  '416611': 'Kemenag Kab. Lebak - Bimas Islam',
  '416612': 'Kemenag Kab. Lebak - Pendis',
};

export const formatSatkerOption = (kodeSatker: string): string => {
  const cleanKode = (kodeSatker || '').trim();
  const nama = SATKER_NAMA_DEFAULT[cleanKode];
  return nama ? `${cleanKode} (${nama})` : cleanKode;
};

export interface UnitKerja {
  id: string;
  kode: string; // e.g. Kk.28.02.01
  nama: string; // e.g. Subbag TU
  kodeSatker?: string; // e.g. 416610, 416611, 416612
  kepalaUnit?: string;
  nipKepala?: string;
  jabatanKepala?: string;
  statusAktif: boolean;
}

export const inferSatkerFromUnitKerja = (
  unit?: Pick<UnitKerja, 'kode' | 'nama' | 'kodeSatker'>
): string => {
  if (unit?.kodeSatker) return unit.kodeSatker.trim();
  const kode = (unit?.kode || '').trim().toLowerCase();
  if (/^kk\.28\.02(?:\.00|\.01)?$/i.test(kode)) {
    return '416610';
  }
  const text = `${unit?.kode || ''} ${unit?.nama || ''}`.toLowerCase();
  if (
    text.includes('bimas') ||
    text.includes('bimbingan masyarakat') ||
    text.includes('zakat') ||
    text.includes('wakaf') ||
    text.includes('kk.28.02.06') ||
    text.includes('kk.28.02.07')
  ) {
    return '416611';
  }
  if (
    text.includes('madrasah') ||
    text.includes('diniyah') ||
    text.includes('pontren') ||
    text.includes('pesantren') ||
    text.includes('agama islam') ||
    text.includes('pendis') ||
    text.includes('pai') ||
    text.includes('kk.28.02.02') ||
    text.includes('kk.28.02.03') ||
    text.includes('kk.28.02.04')
  ) {
    return '416612';
  }
  return '416610';
};

export interface AnggaranSatker {
  id: string;
  tahunAnggaran: string;
  kodeSatker: string;
  namaSatker: string;
  unitKerja: string;
  namaKegiatan: string;
  pagu524111: number; // Belanja Perjalanan Dinas Biasa
  pagu524113: number; // Belanja Perjalanan Dinas Dalam Kota
  pagu524114: number; // Belanja Perjalanan Dinas Paket Meeting Dalam Kota
  pagu524119: number; // Belanja Perjalanan Dinas Paket Meeting Luar Kota
  realisasiManual: number; // Realisasi penyesuaian / awal manual (di luar transaksi SPD)
  keterangan?: string;
  updatedAt?: string;
}

export interface Pegawai {
  id: string;
  nama: string;
  nip: string;
  username: string; // Dibuat otomatis dari NIP (tanpa spasi)
  password: string;
  tempatLahir: string;
  tanggalLahir: string;
  pangkatGolongan: string; // misal: Penata Muda Tk. I, III/b
  jabatan: string;
  unitKerja: string;
  kodeSatker?: string;
  status: StatusPegawai;
  email?: string;
  telepon?: string; // No. HP/WA
  fotoProfil?: string;
}

export interface Pejabat {
  id: string;
  nama: string;
  nip: string;
  pangkatGolongan: string;
  jabatan: JabatanPejabat;
  satuanKerja: string;
  kodeSatker?: string;
  statusAktif: boolean;
}

export interface SatuanBiaya {
  id: string;
  kategori: 'Dalam Kota' | 'Luar Kota Banten' | 'Luar Kota DKI Jakarta' | 'Luar Kota Jawa Barat' | 'Luar Kota Lainnya';
  kotaTujuan: string;
  jarakKm?: number;
  biayaTransport: number; // Transport PP standar
  uangHarian: number; // Lumpsum SBM per hari
  uangHarianLumpsum: number; // Lumpsum penuh
  penginapanStandar: number; // At cost batas atas
  penginapanLumpsum30: number; // 30% lumpsum tanpa bukti riil penginapan (PMK 119/2023)
  keterangan: string;
}

export interface PengikutSPD {
  id: string;
  nama: string;
  nip?: string;
  tanggalLahir: string;
  pangkatGolongan?: string;
  keterangan: string;
}

export interface ItemBiayaRiil {
  id: string;
  no: number;
  uraian: string;
  jumlah: number;
  keterangan: string;
}

export interface FotoDokumentasi {
  id: string;
  url: string;
  judul: string;
  tanggal: string;
  lokasi: string;
}

export interface LaporanPerjalanan {
  dasarHukum: string;
  maksudTujuan: string;
  waktuPelaksanaan: string;
  tempatKegiatan: string;
  pejabatDitemui: string;
  hasilPelaksanaan: string;
  hambatanPermasalahan: string;
  tindakLanjutSaran: string;
  tanggalLaporan: string;
  statusLaporan?: 'DRAFT' | 'SELESAI';
  fotoDokumentasi: FotoDokumentasi[];
}

export interface RincianBiayaPersonil {
  id: string;
  peran: 'PELAKSANA' | 'PENGIKUT';
  nama: string;
  nip?: string;
  pangkatGolongan?: string;
  jabatanAtauKeterangan?: string;
  uangHarianPerHari: number;
  lamaHari: number;
  totalUangHarian: number;
  biayaTransport: number;
  jenisPenginapan: JenisPenginapan;
  biayaPenginapan: number;
  biayaLainLain: number;
  totalBiaya: number;
  akunUangHarian?: string;
  akunTransport?: string;
  akunPenginapan?: string;
}

export interface PertanggungjawabanKeuangan {
  nomorKwitansi: string;
  tanggalKwitansi: string;
  uangHarianPerHari: number;
  totalUangHarian: number;
  biayaTransport: number;
  jenisPenginapan: JenisPenginapan;
  biayaPenginapan: number;
  biayaLainLain: number;
  totalBiaya: number;
  terbilang: string;
  daftarRiil: ItemBiayaRiil[];
  totalRiil: number;
  catatanKeuangan: string;
  pembebananPerAkun?: Partial<Record<'524111' | '524113' | '524114' | '524119', number>>;
  akunUangHarian?: string;
  akunTransport?: string;
  akunPenginapan?: string;
  rincianPerPersonil?: RincianBiayaPersonil[];
  statusVerifikasi?: StatusVerifikasiBiaya;
  diverifikasiOleh?: string;
  tanggalVerifikasi?: string;
  catatanVerifikasi?: string;
  ppkValidasiPembayaran?: boolean;
  ppkValidasiOleh?: string;
  ppkValidasiTanggal?: string;
  bendaharaVerified?: boolean;
  bendaharaVerifiedOleh?: string;
  bendaharaVerifiedTanggal?: string;
  tanggalPembayaran?: string;
}

export interface PerjalananDinas {
  id: string;
  nomorSpd: string;
  nomorSuratTugas: string;
  lembarKe: string;
  kodeNo: string;
  tanggalSpd: string;
  
  // Pegawai Utama
  pegawaiId: string;
  namaPegawai: string;
  nip: string;
  pangkatGolongan: string;
  jabatan: string;
  unitKerja: string;
  
  // Klasifikasi PMK 119/2023
  tingkatBiaya: TingkatBiaya;
  kelasPerjalanan: string;
  
  // Perjalanan
  maksudTujuan: string;
  alatAngkutan: string;
  dariKabKota: string;
  keKabKota: string;
  tanggalBerangkat: string;
  tanggalKembali: string;
  lamaHari: number;
  
  // Anggaran
  kodeSatker?: string;
  instansiPembeban: string;
  kodeAkun: string;
  akunUangHarian?: string;
  akunTransport?: string;
  akunPenginapan?: string;
  pembebananPerAkun?: Partial<Record<'524111' | '524113' | '524114' | '524119', number>>;
  namaKegiatan?: string;
  sumberAnggaran: string;
  
  // Pejabat Terkait
  ppkId: string;
  namaPpk: string;
  nipPpk: string;
  jabatanPpk: string;
  
  kpaNama: string;
  kpaNip: string;
  bendaharaNama: string;
  bendaharaNip: string;

  // Penandatangan SPD Lembar 2 (Kolom I)
  penandatanganLembar2Id?: string;
  penandatanganLembar2Nama?: string;
  penandatanganLembar2Nip?: string;
  penandatanganLembar2Jabatan?: string;
  isAnKepalaKantor?: boolean;
  
  // Pengikut
  pengikut: PengikutSPD[];
  
  // Keterangan & Status
  keteranganLain: string;
  status: StatusSPD;
  
  // Lampiran Surat Undangan (PDF)
  suratUndanganNama?: string;
  suratUndanganDataUrl?: string;
  suratUndanganUploadedAt?: string;
  nomorUndangan?: string;
  perihalUndangan?: string;

  // Dokumen Surat Tugas TTE
  tanggalSuratTugas?: string;
  suratTugasTteNama?: string;
  suratTugasTteDataUrl?: string;
  suratTugasTteUploadedAt?: string;

  // LPJ & Laporan
  laporan?: LaporanPerjalanan;
  keuangan?: PertanggungjawabanKeuangan;
  
  createdAt: string;
  updatedAt: string;
}

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  nama: string;
  nip: string;
  role: 'admin' | 'operator' | 'ppk' | 'bendahara' | 'pegawai';
  jabatan: string;
  unitKerja: string;
  kodeSatker?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  pangkatGolongan?: string;
  email?: string;
  telepon?: string;
  fotoProfil?: string;
  statusAktif: boolean;
  createdAt: string;
}

export interface UserSession {
  id?: string;
  username: string;
  nama: string;
  nip: string;
  role: 'admin' | 'operator' | 'ppk' | 'bendahara' | 'pegawai';
  jabatan: string;
  unitKerja?: string;
  kodeSatker?: string;
  email?: string;
  telepon?: string;
}
