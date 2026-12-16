import { PerjalananDinas, UnitKerja, UserSession, inferSatkerFromUnitKerja } from '../types';

export const SATKER_416610_CODE = '416610';

const SATKER_416610_UNIT_CODE_REGEX = /^kk\.28\.02(?:\.00|\.01)?$/i;
const SATKER_416610_SPD_NUMBER_REGEX = /(?:^|\/)kk\.28\.02(?:\.00|\.01)?(?:\/|$)/i;

export function normalizeScopeUnitLabel(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/bimbingan masyarakat/g, 'bimas')
    .replace(/pend\./g, 'pendidikan')
    .replace(/pontren/g, 'pondok pesantren')
    .replace(/tata usaha/g, 'tu')
    .replace(/\s+/g, ' ');
}

export function isSatker416610UnitCode(kode?: string): boolean {
  return SATKER_416610_UNIT_CODE_REGEX.test((kode || '').trim());
}

export function isSatker416610SpdNumber(nomorSpd?: string): boolean {
  return SATKER_416610_SPD_NUMBER_REGEX.test((nomorSpd || '').trim());
}

export function isUnitInSatker416610(
  unitNameOrCode?: string,
  unitKerjaList: UnitKerja[] = []
): boolean {
  const raw = (unitNameOrCode || '').trim();
  if (!raw || raw === '-') return false;
  if (isSatker416610UnitCode(raw)) return true;

  const norm = normalizeScopeUnitLabel(raw);

  // Cocokkan dengan master unitKerjaList (berdasarkan kode atau nama unit)
  const matchedUnit = unitKerjaList.find(
    (u) =>
      u.kode.trim().toLowerCase() === raw.toLowerCase() ||
      normalizeScopeUnitLabel(u.nama) === norm
  );
  if (matchedUnit) {
    return (
      isSatker416610UnitCode(matchedUnit.kode) ||
      (matchedUnit.kodeSatker || '').trim() === SATKER_416610_CODE
    );
  }

  // Fallback pencocokan label standar unit kerja Satker 416610 (Kk.28.02 & Kk.28.02.01)
  return (
    norm === 'subbag tu' ||
    norm === 'subbagian tu' ||
    norm === 'kantor kementerian agama kab. lebak' ||
    norm === 'kankemenag kab. lebak' ||
    norm === 'kantor kemenag kab. lebak' ||
    norm === 'setjen' ||
    norm.includes('kantor kementerian agama kab. lebak') ||
    norm.includes('kankemenag kab. lebak') ||
    /(?:^|\s)kk\.28\.02(?:\.00|\.01)?(?:\s|$)/i.test(raw)
  );
}

export function resolveEffectiveUserSatker(
  user?: Pick<UserSession, 'kodeSatker' | 'unitKerja'>,
  unitKerjaList: UnitKerja[] = []
): string {
  const explicitSatker = (user?.kodeSatker || '').trim();
  if (explicitSatker) return explicitSatker;
  if (user?.unitKerja && isUnitInSatker416610(user.unitKerja, unitKerjaList)) {
    return SATKER_416610_CODE;
  }
  const matched = unitKerjaList.find(
    (u) => normalizeScopeUnitLabel(u.nama) === normalizeScopeUnitLabel(user?.unitKerja)
  );
  if (matched) return inferSatkerFromUnitKerja(matched);
  return SATKER_416610_CODE;
}

export function resolveEffectiveSpdSatker(
  spd?: Pick<PerjalananDinas, 'kodeSatker' | 'unitKerja' | 'nomorSpd'>,
  unitKerjaList: UnitKerja[] = []
): string {
  if (!spd) return SATKER_416610_CODE;
  if (
    isUnitInSatker416610(spd.unitKerja, unitKerjaList) ||
    isSatker416610SpdNumber(spd.nomorSpd)
  ) {
    return SATKER_416610_CODE;
  }
  const explicitSatker = (spd.kodeSatker || '').trim();
  if (explicitSatker) return explicitSatker;
  const matchedUnit = unitKerjaList.find(
    (u) =>
      u.kode.trim().toLowerCase() === (spd.unitKerja || '').trim().toLowerCase() ||
      normalizeScopeUnitLabel(u.nama) === normalizeScopeUnitLabel(spd.unitKerja)
  );
  if (matchedUnit) return inferSatkerFromUnitKerja(matchedUnit);
  return SATKER_416610_CODE;
}

export function canSatkerAccessSpd(
  spd: Pick<PerjalananDinas, 'kodeSatker' | 'unitKerja' | 'nomorSpd'>,
  targetSatker?: string,
  unitKerjaList: UnitKerja[] = []
): boolean {
  const cleanTarget = (targetSatker || SATKER_416610_CODE).trim();
  const explicitSatker = (spd.kodeSatker || '').trim();

  if (cleanTarget === SATKER_416610_CODE) {
    return (
      explicitSatker === SATKER_416610_CODE ||
      explicitSatker === '' ||
      isUnitInSatker416610(spd.unitKerja, unitKerjaList) ||
      isSatker416610SpdNumber(spd.nomorSpd)
    );
  }

  return (
    (explicitSatker || SATKER_416610_CODE) === cleanTarget ||
    resolveEffectiveSpdSatker(spd, unitKerjaList) === cleanTarget
  );
}

export function matchesUnitText(unitA?: string, unitB?: string): boolean {
  const na = normalizeScopeUnitLabel(unitA);
  const nb = normalizeScopeUnitLabel(unitB);
  if (!na || !nb || na === '-' || nb === '-' || na === 'all' || nb === 'all') {
    return false;
  }
  if (na === nb) return true;
  return na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na));
}

export function canOperatorManageUnit(
  operatorUnit?: string,
  operatorSatker?: string,
  targetUnit?: string,
  unitKerjaList: UnitKerja[] = []
): boolean {
  const cleanSatker = (operatorSatker || SATKER_416610_CODE).trim();
  if (cleanSatker === SATKER_416610_CODE && isUnitInSatker416610(targetUnit, unitKerjaList)) {
    return true;
  }
  const opNorm = normalizeScopeUnitLabel(operatorUnit);
  if (!opNorm || opNorm === '-') return true;
  return matchesUnitText(operatorUnit, targetUnit);
}

export function isUnitAllowedForSatkerPpk(
  targetUnit?: string,
  userSatker?: string,
  userUnit?: string,
  unitKerjaList: UnitKerja[] = []
): boolean {
  const cleanSatker = (userSatker || SATKER_416610_CODE).trim();
  if (cleanSatker === SATKER_416610_CODE) {
    return isUnitInSatker416610(targetUnit, unitKerjaList);
  }
  return matchesUnitText(targetUnit, userUnit);
}
