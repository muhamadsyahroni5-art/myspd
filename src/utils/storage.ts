import {
  AnggaranSatker,
  Pegawai,
  Pejabat,
  PerjalananDinas,
  SatuanBiaya,
  UnitKerja,
  UserAccount,
} from '../types';

/**
 * Bentuk state aplikasi yang disimpan sepenuhnya di tabel relasional MySQL.
 * Tidak ada data aplikasi yang ditulis ke localStorage.
 */
export interface PersistentAppState {
  unitKerja: UnitKerja[];
  anggaran: AnggaranSatker[];
  pegawai: Pegawai[];
  pejabat: Pejabat[];
  satuanBiaya: SatuanBiaya[];
  perjalananDinas: PerjalananDinas[];
  users: UserAccount[];
}
