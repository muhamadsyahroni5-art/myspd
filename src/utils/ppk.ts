import { Pejabat, PerjalananDinas, UnitKerja, UserAccount, inferSatkerFromUnitKerja } from '../types';
import {
  SATKER_416610_CODE,
  canSatkerAccessSpd,
  isUnitInSatker416610,
  resolveEffectiveSpdSatker,
} from './satkerScope';

export interface PpkOption {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
  satuanKerja: string;
  kodeSatker: string;
  isExplicitPpk: boolean;
}

export interface SatkerPpkPoolResult {
  pool: PpkOption[];
  explicitPpkList: PpkOption[];
  hasMultipleExplicitPpk: boolean;
  hasMultipleOptions: boolean;
}

/**
 * Mengumpulkan seluruh daftar kandidat PPK pada satu Kode Satker dari Pejabat Perbendaharaan
 * dan User Manajemen (role 'ppk'), dengan prioritas PPK definitif di urutan teratas.
 */
export function getPpkPoolBySatker(
  targetSatker: string | undefined,
  pejabatList: Pejabat[] = [],
  userList: UserAccount[] = [],
  includeId?: string
): SatkerPpkPoolResult {
  const cleanSatker = (targetSatker || '416610').trim();
  const seenKeys = new Set<string>();
  const makeKey = (nama: string, nip: string) =>
    `${(nip || '').replace(/\s+/g, '')}__${(nama || '').trim().toLowerCase()}`;

  const pool: PpkOption[] = [];

  // 1. Ambil pejabat aktif di Satker yang sama (kecuali Bendahara Pengeluaran)
  const inSatkerPejabat = pejabatList.filter(
    (pj) =>
      (pj.kodeSatker || '416610').trim() === cleanSatker &&
      (pj.statusAktif !== false || pj.id === includeId) &&
      (pj.jabatan !== 'Bendahara Pengeluaran' || pj.id === includeId)
  );

  for (const pj of inSatkerPejabat) {
    const isExplicit = pj.jabatan === 'PPK';
    const key = makeKey(pj.nama, pj.nip);
    seenKeys.add(key);
    pool.push({
      id: pj.id,
      nama: pj.nama,
      nip: pj.nip,
      jabatan: pj.jabatan,
      satuanKerja: pj.satuanKerja,
      kodeSatker: cleanSatker,
      isExplicitPpk: isExplicit,
    });
  }

  // 2. Tambahkan user manajemen aktif dengan role 'ppk' di Satker yang sama jika belum terdaftar di pejabatList
  const inSatkerPpkUsers = userList.filter(
    (u) =>
      u.role === 'ppk' &&
      (u.kodeSatker || '416610').trim() === cleanSatker &&
      (u.statusAktif || `user-${u.id}` === includeId)
  );

  for (const u of inSatkerPpkUsers) {
    const key = makeKey(u.nama, u.nip);
    if (seenKeys.has(key)) {
      // Tandai entry existing sebagai explicit PPK bila sebelumnya tercatat sebagai Kepala Seksi / Kasubbag TU
      const existing = pool.find((p) => makeKey(p.nama, p.nip) === key);
      if (existing) existing.isExplicitPpk = true;
      continue;
    }
    seenKeys.add(key);
    pool.push({
      id: `user-${u.id}`,
      nama: u.nama,
      nip: u.nip,
      jabatan: u.jabatan || 'PPK',
      satuanKerja: u.unitKerja || '-',
      kodeSatker: cleanSatker,
      isExplicitPpk: true,
    });
  }

  pool.sort((a, b) => {
    if (a.isExplicitPpk !== b.isExplicitPpk) return a.isExplicitPpk ? -1 : 1;
    return a.nama.localeCompare(b.nama, 'id');
  });

  const explicitPpkList = pool.filter((p) => p.isExplicitPpk);

  return {
    pool,
    explicitPpkList,
    hasMultipleExplicitPpk: explicitPpkList.length > 1,
    hasMultipleOptions: pool.length > 1,
  };
}

export function normalizePpkUnitLabel(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/bimbingan masyarakat/g, 'bimas')
    .replace(/pend\./g, 'pendidikan')
    .replace(/pontren/g, 'pondok pesantren')
    .replace(/tata usaha/g, 'tu')
    .replace(/\s+/g, ' ');
}

export function matchesPpkUnitKerja(unitA?: string, unitB?: string): boolean {
  if (isUnitInSatker416610(unitA) && isUnitInSatker416610(unitB)) {
    return true;
  }
  const na = normalizePpkUnitLabel(unitA);
  const nb = normalizePpkUnitLabel(unitB);
  if (!na || !nb || na === '-' || nb === '-') return false;
  if (na === nb) return true;
  return na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na));
}

/**
 * Mengumpulkan daftar PPK khusus sesuai data User Manajemen (role 'ppk') & Pejabat PPK
 * berdasarkan Kode Satker dan Unit Kerja pelaksana/user.
 */
export function getPpkOptionsByRoleAndUnit(
  targetSatker: string | undefined,
  targetUnitKerja: string | undefined,
  pejabatList: Pejabat[] = [],
  userList: UserAccount[] = [],
  includeId?: string
): SatkerPpkPoolResult {
  const cleanSatker = (targetSatker || '416610').trim();
  const cleanUnit = (targetUnitKerja || '').trim();
  const makeKey = (nama: string, nip: string) =>
    `${(nip || '').replace(/\s+/g, '')}__${(nama || '').trim().toLowerCase()}`;

  const explicitSeen = new Set<string>();
  const explicitAll: PpkOption[] = [];

  // 1. Prioritas utama: User Manajemen dengan role 'ppk' (aktif)
  const activePpkUsers = userList.filter(
    (u) => u.role === 'ppk' && (u.statusAktif || `user-${u.id}` === includeId)
  );
  for (const u of activePpkUsers) {
    const uSatker = (u.kodeSatker || '416610').trim();
    const key = makeKey(u.nama, u.nip);
    if (explicitSeen.has(key)) continue;
    explicitSeen.add(key);
    explicitAll.push({
      id: `user-${u.id}`,
      nama: u.nama,
      nip: u.nip,
      jabatan: u.jabatan || 'PPK',
      satuanKerja: u.unitKerja || '-',
      kodeSatker: uSatker,
      isExplicitPpk: true,
    });
  }

  // 2. Lengkapi dari Pejabat Perbendaharaan berjabatan 'PPK' (aktif) yang belum tercakup user role 'ppk'
  const activeExplicitPejabat = pejabatList.filter(
    (pj) => pj.jabatan === 'PPK' && (pj.statusAktif !== false || pj.id === includeId)
  );
  for (const pj of activeExplicitPejabat) {
    const pSatker = (pj.kodeSatker || '416610').trim();
    const key = makeKey(pj.nama, pj.nip);
    const sameNipUser = explicitAll.find(
      (x) =>
        x.kodeSatker === pSatker &&
        ((pj.nip && x.nip.replace(/\s+/g, '') === pj.nip.replace(/\s+/g, '')) ||
          x.nama.trim().toLowerCase() === pj.nama.trim().toLowerCase())
    );
    if (sameNipUser || explicitSeen.has(key)) continue;
    explicitSeen.add(key);
    explicitAll.push({
      id: pj.id,
      nama: pj.nama,
      nip: pj.nip,
      jabatan: pj.jabatan,
      satuanKerja: pj.satuanKerja,
      kodeSatker: pSatker,
      isExplicitPpk: true,
    });
  }

  let selectedPool: PpkOption[] = [];

  if (cleanUnit) {
    // a. Cocokkan PPK berdasarkan Kode Satker + Unit Kerja
    const sameSatkerAndUnit = explicitAll.filter(
      (p) => p.kodeSatker === cleanSatker && matchesPpkUnitKerja(p.satuanKerja, cleanUnit)
    );
    if (sameSatkerAndUnit.length > 0) {
      selectedPool = sameSatkerAndUnit;
    } else {
      // b. Cocokkan user role 'ppk' / pejabat PPK berdasarkan Unit Kerja (antisipasi user dengan satker default berbeda)
      const byUnitOnly = explicitAll.filter((p) => matchesPpkUnitKerja(p.satuanKerja, cleanUnit));
      if (byUnitOnly.length > 0) {
        selectedPool = byUnitOnly;
      }
    }
  }

  // c. Jika unit kerja belum punya user role 'ppk' spesifik, ambil PPK eksplisit di Satker yang sama
  if (selectedPool.length === 0) {
    const inSatkerExplicit = explicitAll.filter((p) => p.kodeSatker === cleanSatker);
    if (inSatkerExplicit.length > 0) {
      selectedPool = inSatkerExplicit;
    }
  }

  // d. Fallback bila Satker belum memiliki role 'ppk' / jabatan 'PPK' sama sekali
  if (selectedPool.length === 0) {
    const fallbackRes = getPpkPoolBySatker(cleanSatker, pejabatList, userList, includeId);
    const unitPejabatFallback = cleanUnit
      ? fallbackRes.pool.filter((p) => matchesPpkUnitKerja(p.satuanKerja, cleanUnit))
      : [];
    selectedPool = unitPejabatFallback.length > 0 ? unitPejabatFallback : fallbackRes.pool;
  }

  selectedPool.sort((a, b) => {
    if (a.isExplicitPpk !== b.isExplicitPpk) return a.isExplicitPpk ? -1 : 1;
    return a.nama.localeCompare(b.nama, 'id');
  });

  const explicitPpkList = selectedPool.filter((p) => p.isExplicitPpk);

  return {
    pool: selectedPool,
    explicitPpkList,
    hasMultipleExplicitPpk: explicitPpkList.length > 1,
    hasMultipleOptions: selectedPool.length > 1,
  };
}

/**
 * Menentukan unit kerja dari PPK SPD yang dipilih berdasarkan referensi user PPK,
 * master pejabat perbendaharaan, keterangan jabatan PPK, atau fallback unit kerja SPD.
 */
export function resolveSpdPpkUnitKerja(
  spd: {
    ppkId?: string;
    nipPpk?: string;
    namaPpk?: string;
    jabatanPpk?: string;
    unitKerja?: string;
  },
  pejabatList: Pejabat[] = [],
  userList: UserAccount[] = []
): string {
  const cleanNip = (spd.nipPpk || '').replace(/\s+/g, '');
  const cleanNama = (spd.namaPpk || '').trim().toLowerCase();
  const cleanPpkId = (spd.ppkId || '').trim();

  const matchedUser = userList.find(
    (u) =>
      u.role === 'ppk' &&
      (cleanPpkId === `user-${u.id}` ||
        cleanPpkId === u.id ||
        (cleanNip !== '' && cleanNip !== '-' && (u.nip || '').replace(/\s+/g, '') === cleanNip) ||
        (cleanNama !== '' && cleanNama !== '-' && u.nama.trim().toLowerCase() === cleanNama))
  );
  const userUnit = (matchedUser?.unitKerja || '').trim();
  if (
    userUnit &&
    userUnit !== '-' &&
    userUnit.toLowerCase() !== 'seluruh unit kerja' &&
    userUnit.toLowerCase() !== 'semua unit kerja'
  ) {
    return userUnit;
  }

  const matchedPejabat = pejabatList.find(
    (pj) =>
      (cleanPpkId !== '' && pj.id === cleanPpkId) ||
      (cleanNip !== '' && cleanNip !== '-' && (pj.nip || '').replace(/\s+/g, '') === cleanNip) ||
      (cleanNama !== '' && cleanNama !== '-' && pj.nama.trim().toLowerCase() === cleanNama)
  );
  const stripSatkerSuffix = (val: string) =>
    val.replace(/\s*\(\d{6}\)\s*$/, '').trim();

  const pjUnit = stripSatkerSuffix((matchedPejabat?.satuanKerja || '').trim());
  if (pjUnit && pjUnit !== '-') {
    return pjUnit;
  }

  const jabatanMatch = (spd.jabatanPpk || '').match(/\(([^()]+)\)\s*$/);
  const parsedUnit = stripSatkerSuffix((jabatanMatch?.[1] || '').trim());
  if (parsedUnit && parsedUnit !== '-' && !/^\d{6}$/.test(parsedUnit)) {
    return parsedUnit;
  }

  return (spd.unitKerja || '').trim();
}

export function isValidSingleUnitKerja(unit?: string): boolean {
  const clean = (unit || '').trim();
  if (!clean || clean === '-') return false;
  const low = clean.toLowerCase();
  return (
    low !== 'all' &&
    low !== 'seluruh unit kerja' &&
    low !== 'semua unit kerja'
  );
}

/**
 * Menentukan Kode Satker pembebanan anggaran SPD berdasarkan PPK pada SPD
 * (user PPK, master pejabat PPK, unit kerja PPK SPD), dengan fallback ke Satker SPD.
 */
export function resolveEffectiveSpdPpkSatker(
  spd:
    | Pick<
        PerjalananDinas,
        'ppkId' | 'nipPpk' | 'namaPpk' | 'jabatanPpk' | 'unitKerja' | 'kodeSatker' | 'nomorSpd'
      >
    | undefined,
  pejabatList: Pejabat[] = [],
  userList: UserAccount[] = [],
  unitKerjaList: UnitKerja[] = []
): string {
  if (!spd) return SATKER_416610_CODE;

  const cleanNip = (spd.nipPpk || '').replace(/\s+/g, '');
  const cleanNama = (spd.namaPpk || '').trim().toLowerCase();
  const cleanPpkId = (spd.ppkId || '').trim();

  const matchedUser = userList.find(
    (u) =>
      u.role === 'ppk' &&
      ((cleanPpkId !== '' && (cleanPpkId === `user-${u.id}` || cleanPpkId === u.id)) ||
        (cleanNip !== '' && cleanNip !== '-' && (u.nip || '').replace(/\s+/g, '') === cleanNip) ||
        (cleanNama !== '' && cleanNama !== '-' && u.nama.trim().toLowerCase() === cleanNama))
  );
  const matchedPejabat = pejabatList.find(
    (pj) =>
      (cleanPpkId !== '' && pj.id === cleanPpkId) ||
      (cleanNip !== '' && cleanNip !== '-' && (pj.nip || '').replace(/\s+/g, '') === cleanNip) ||
      (cleanNama !== '' && cleanNama !== '-' && pj.nama.trim().toLowerCase() === cleanNama)
  );

  const hasExplicitPpkIdentity = Boolean(
    matchedUser ||
      matchedPejabat ||
      (cleanNip !== '' && cleanNip !== '-') ||
      (cleanNama !== '' && cleanNama !== '-')
  );

  if (hasExplicitPpkIdentity) {
    const ppkUnit = resolveSpdPpkUnitKerja(spd, pejabatList, userList);
    if (isValidSingleUnitKerja(ppkUnit)) {
      if (isUnitInSatker416610(ppkUnit, unitKerjaList)) {
        return SATKER_416610_CODE;
      }
      const userSatker = (matchedUser?.kodeSatker || '').trim();
      if (userSatker) return userSatker;
      const pjSatker = (matchedPejabat?.kodeSatker || '').trim();
      if (pjSatker) return pjSatker;

      const matchedUnit = unitKerjaList.find(
        (u) =>
          u.kode.trim().toLowerCase() === ppkUnit.toLowerCase() ||
          normalizePpkUnitLabel(u.nama) === normalizePpkUnitLabel(ppkUnit)
      );
      if (matchedUnit) {
        return inferSatkerFromUnitKerja(matchedUnit);
      }
    }

    const userSatker = (matchedUser?.kodeSatker || '').trim();
    if (userSatker) return userSatker;
    const pjSatker = (matchedPejabat?.kodeSatker || '').trim();
    if (pjSatker) return pjSatker;
  }

  return resolveEffectiveSpdSatker(spd, unitKerjaList);
}

/**
 * Memeriksa apakah SPD dapat diakses/ditampilkan untuk role PPK atau Operator
 * berdasarkan PPK pada SPD dan unit kerja dari PPK SPD yang dipilih.
 */
export function isSpdVisibleForPpkOrOperatorUnit(
  spd: Pick<
    PerjalananDinas,
    'ppkId' | 'nipPpk' | 'namaPpk' | 'jabatanPpk' | 'unitKerja' | 'kodeSatker' | 'nomorSpd'
  >,
  user: {
    id?: string;
    nip?: string;
    nama?: string;
    role?: string;
  },
  resolvedUserUnit: string | undefined,
  pejabatList: Pejabat[] = [],
  userList: UserAccount[] = [],
  unitKerjaList: UnitKerja[] = [],
  activeSatker: string = SATKER_416610_CODE
): boolean {
  const spdPpkUnit = resolveSpdPpkUnitKerja(spd, pejabatList, userList);
  const spdPpkSatker = resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList);
  const cleanActiveSatker = (activeSatker || SATKER_416610_CODE).trim();

  if (user.role === 'ppk') {
    const cleanUserNip = (user.nip || '').replace(/\s+/g, '');
    const cleanUserNama = (user.nama || '').trim().toLowerCase();
    const isAssignedToCurrentPpk =
      (Boolean(user.id) &&
        (spd.ppkId === user.id || spd.ppkId === `user-${user.id}`)) ||
      (Boolean(cleanUserNip) &&
        Boolean(spd.nipPpk) &&
        spd.nipPpk !== '-' &&
        spd.nipPpk.replace(/\s+/g, '') === cleanUserNip) ||
      (Boolean(cleanUserNama) &&
        Boolean(spd.namaPpk) &&
        spd.namaPpk !== '-' &&
        spd.namaPpk.trim().toLowerCase() === cleanUserNama);
    if (isAssignedToCurrentPpk) return true;
  }

  if (cleanActiveSatker === SATKER_416610_CODE) {
    if (spdPpkSatker !== SATKER_416610_CODE) {
      return false;
    }
    if (
      isValidSingleUnitKerja(spdPpkUnit) &&
      !isUnitInSatker416610(spdPpkUnit, unitKerjaList) &&
      !canSatkerAccessSpd(spd, cleanActiveSatker, unitKerjaList)
    ) {
      return false;
    }
    return true;
  }

  if (
    spdPpkSatker !== cleanActiveSatker &&
    !canSatkerAccessSpd(spd, cleanActiveSatker, unitKerjaList)
  ) {
    return false;
  }

  const cleanUserUnit = (resolvedUserUnit || '').trim();
  if (!isValidSingleUnitKerja(cleanUserUnit)) {
    return true;
  }

  return matchesPpkUnitKerja(spdPpkUnit, cleanUserUnit);
}
