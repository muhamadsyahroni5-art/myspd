import { Pejabat, SATKER_NAMA_DEFAULT, UserAccount } from '../types';

export interface ResolvedBendahara {
  nama: string;
  nip: string;
  kodeSatker: string;
}

/**
 * Mencari Bendahara Pengeluaran yang sesuai dengan Kode Satker pelaksana SPD.
 * Prioritas:
 * 1. Data Pejabat & PPK aktif dengan jabatan "Bendahara Pengeluaran" dan kodeSatker sama
 * 2. Data User Manajemen aktif dengan role "bendahara" dan kodeSatker sama
 * 3. Data Pejabat (meski non-aktif) dengan jabatan "Bendahara Pengeluaran" dan kodeSatker sama
 * 4. Fallback ke data bendahara yang tersimpan di SPD atau default satker 416610
 */
export function resolveBendaharaBySatker(
  kodeSatker: string | undefined,
  pejabatList: Pejabat[] = [],
  userList: UserAccount[] = [],
  fallbackNama?: string,
  fallbackNip?: string
): ResolvedBendahara {
  const targetSatker = (kodeSatker || '416610').trim();

  const satkerWidePejabat = pejabatList.find(
    (p) =>
      p.jabatan === 'Bendahara Pengeluaran' &&
      (p.kodeSatker || '416610') === targetSatker &&
      p.satuanKerja === (SATKER_NAMA_DEFAULT[targetSatker] || `Satker ${targetSatker}`) &&
      p.statusAktif !== false
  );
  if (satkerWidePejabat) {
    return {
      nama: satkerWidePejabat.nama,
      nip: satkerWidePejabat.nip,
      kodeSatker: targetSatker,
    };
  }

  const activePejabat = pejabatList.find(
    (p) =>
      p.jabatan === 'Bendahara Pengeluaran' &&
      (p.kodeSatker || '416610') === targetSatker &&
      p.statusAktif !== false
  );
  if (activePejabat) {
    return {
      nama: activePejabat.nama,
      nip: activePejabat.nip,
      kodeSatker: targetSatker,
    };
  }

  const activeUser = userList.find(
    (u) =>
      u.role === 'bendahara' &&
      (u.kodeSatker || '416610') === targetSatker &&
      u.statusAktif
  );
  if (activeUser) {
    return {
      nama: activeUser.nama,
      nip: activeUser.nip,
      kodeSatker: targetSatker,
    };
  }

  const anyPejabatSatker = pejabatList.find(
    (p) =>
      p.jabatan === 'Bendahara Pengeluaran' &&
      (p.kodeSatker || '416610') === targetSatker
  );
  if (anyPejabatSatker) {
    return {
      nama: anyPejabatSatker.nama,
      nip: anyPejabatSatker.nip,
      kodeSatker: targetSatker,
    };
  }

  const anyBendaharaPejabat = pejabatList.find(
    (p) => p.jabatan === 'Bendahara Pengeluaran' && p.statusAktif !== false
  );
  if (fallbackNama && fallbackNip) {
    return {
      nama: fallbackNama,
      nip: fallbackNip,
      kodeSatker: targetSatker,
    };
  }

  if (anyBendaharaPejabat) {
    return {
      nama: anyBendaharaPejabat.nama,
      nip: anyBendaharaPejabat.nip,
      kodeSatker: anyBendaharaPejabat.kodeSatker || targetSatker,
    };
  }

  const anyBendaharaUser = userList.find((u) => u.role === 'bendahara' && u.statusAktif);
  if (anyBendaharaUser) {
    return {
      nama: anyBendaharaUser.nama,
      nip: anyBendaharaUser.nip,
      kodeSatker: anyBendaharaUser.kodeSatker || targetSatker,
    };
  }

  return {
    nama: fallbackNama || 'Hj. Siti Nurhasanah, S.E.',
    nip: fallbackNip || '19830614 200801 2 007',
    kodeSatker: targetSatker,
  };
}
