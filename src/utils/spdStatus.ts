import { PerjalananDinas } from '../types';
import { formatTanggalIndo } from './terbilang';

/**
 * Mengembalikan true hanya jika permohonan SPD telah diverifikasi dan disetujui oleh PPK Satker
 * (bukan berstatus DRAFT, DIKEMBALIKAN, atau DITOLAK).
 */
export function isSpdApprovedByPpk(spd: PerjalananDinas): boolean {
  return (
    spd.status !== 'DRAFT' &&
    spd.status !== 'PERBAIKI_SPD' &&
    spd.status !== 'DIKEMBALIKAN' &&
    spd.status !== 'DITOLAK'
  );
}

/**
 * Mengembalikan total biaya perjalanan dinas hanya jika SPD sudah disetujui PPK Satker.
 */
export function getVerifiedTotalBiaya(spd: PerjalananDinas): number {
  if (!isSpdApprovedByPpk(spd)) return 0;
  return spd.keuangan?.totalBiaya || 0;
}

export function isLaporanLengkap(spd: PerjalananDinas): boolean {
  return (
    spd.laporan?.statusLaporan === 'SELESAI' &&
    (spd.laporan.fotoDokumentasi?.length || 0) > 0
  );
}

/**
 * Menyusun nilai default Dasar Hukum / Surat Tugas pada Laporan Perjalanan Dinas.
 * Jika nomor undangan dan perihal undangan tidak kosong, poin 3 menampilkan undangan
 * dan poin 4 menampilkan nomor serta tanggal surat tugas.
 */
export function buildDefaultDasarHukum(
  spd?: Pick<
    PerjalananDinas,
    'nomorUndangan' | 'perihalUndangan' | 'nomorSuratTugas' | 'tanggalSuratTugas'
  > | null,
  year = new Date().getFullYear()
): string {
  const cleanNoUndangan = (spd?.nomorUndangan || '').trim();
  const cleanPerihalUndangan = (spd?.perihalUndangan || '').trim();
  const cleanNomorSt =
    (spd?.nomorSuratTugas || '').trim() || `B-104/Kk.28.02/1/KP.01.1/02/${year}`;
  const tanggalStText = spd?.tanggalSuratTugas
    ? ` Tanggal ${formatTanggalIndo(spd.tanggalSuratTugas)}`
    : '';

  const lines = [
    `1. DIPA Kantor Kementerian Agama Kab. Lebak TA ${year}`,
    `2. PMK No. 119 Tahun 2023 tentang Tata Cara Pelaksanaan Perjalanan Dinas`,
  ];

  if (cleanNoUndangan && cleanPerihalUndangan) {
    lines.push(
      `3. Surat Undangan No. ${cleanNoUndangan}, Perihal: ${cleanPerihalUndangan}`
    );
    lines.push(`4. Surat Tugas No. ${cleanNomorSt}${tanggalStText}`);
  } else {
    lines.push(`3. Surat Tugas No. ${cleanNomorSt}${tanggalStText}`);
  }

  return lines.join('\n');
}
