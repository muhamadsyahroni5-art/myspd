/**
 * Utility untuk konversi angka ke ucapan terbilang bahasa Indonesia
 * Digunakan untuk Kuitansi & Dokumen Keuangan Negara (PMK 119/2023)
 */

export function terbilang(n: number): string {
  if (isNaN(n) || n === null || n === undefined) return 'Nol Rupiah';
  
  const bilangan = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];

  function konversi(angka: number): string {
    let temp = '';
    angka = Math.floor(angka);

    if (angka < 12) {
      temp = ' ' + bilangan[angka];
    } else if (angka < 20) {
      temp = konversi(angka - 10) + ' Belas';
    } else if (angka < 100) {
      temp = konversi(Math.floor(angka / 10)) + ' Puluh' + konversi(angka % 10);
    } else if (angka < 200) {
      temp = ' Seratus' + konversi(angka - 100);
    } else if (angka < 1000) {
      temp = konversi(Math.floor(angka / 100)) + ' Ratus' + konversi(angka % 100);
    } else if (angka < 2000) {
      temp = ' Seribu' + konversi(angka - 1000);
    } else if (angka < 1000000) {
      temp = konversi(Math.floor(angka / 1000)) + ' Ribu' + konversi(angka % 1000);
    } else if (angka < 1000000000) {
      temp = konversi(Math.floor(angka / 1000000)) + ' Juta' + konversi(angka % 1000000);
    } else if (angka < 1000000000000) {
      temp = konversi(Math.floor(angka / 1000000000)) + ' Miliar' + konversi(angka % 1000000000);
    } else if (angka < 1000000000000000) {
      temp = konversi(Math.floor(angka / 1000000000000)) + ' Triliun' + konversi(angka % 1000000000000);
    }

    return temp;
  }

  const hasil = konversi(Math.abs(n)).trim();
  if (!hasil) return 'Nol Rupiah';
  return (n < 0 ? 'Minus ' : '') + hasil + ' Rupiah';
}

export function formatRupiah(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatTanggalIndo(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const bulan = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    return `${date.getDate()} ${bulan[date.getMonth()]} ${date.getFullYear()}`;
  } catch {
    return dateStr;
  }
}
