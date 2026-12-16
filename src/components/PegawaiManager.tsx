import React, { useState } from 'react';
import { Pegawai, UnitKerja, StatusPegawai, UserSession, inferSatkerFromUnitKerja } from '../types';
import { canOperatorManageUnit, resolveEffectiveUserSatker } from '../utils/satkerScope';
import {
  UserPlus,
  Search,
  Edit2,
  Trash2,
  X,
  Check,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  UserCheck,
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export interface PegawaiFilterState {
  searchTerm: string;
  statusFilter: 'ALL' | StatusPegawai;
  unitKerjaFilter?: string;
  pageSize: 10 | 25 | 50;
  currentPage: number;
}

interface PegawaiManagerProps {
  pegawaiList: Pegawai[];
  unitKerjaList: UnitKerja[];
  currentUserRole: UserSession['role'];
  currentUser?: UserSession;
  filterState?: PegawaiFilterState;
  onFilterChange?: (next: PegawaiFilterState) => void;
  onSavePegawai: (pegawai: Pegawai) => void;
  onDeletePegawai: (id: string) => void;
  onVerifyPegawai: (pegawai: Pegawai) => void;
}

export const PegawaiManager: React.FC<PegawaiManagerProps> = ({
  pegawaiList,
  unitKerjaList,
  currentUserRole,
  currentUser,
  filterState: externalFilterState,
  onFilterChange,
  onSavePegawai,
  onDeletePegawai,
  onVerifyPegawai,
}) => {
  const [internalFilterState, setInternalFilterState] = useState<PegawaiFilterState>({
    searchTerm: '',
    statusFilter: 'ALL',
    unitKerjaFilter: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });
  const filterState = externalFilterState ?? internalFilterState;
  const { searchTerm, statusFilter, pageSize, currentPage } = filterState;
  const unitKerjaFilter = filterState.unitKerjaFilter || 'ALL';
  const setFilterState = onFilterChange ?? setInternalFilterState;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPegawai, setEditingPegawai] = useState<Pegawai | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [verifiedNotice, setVerifiedNotice] = useState('');

  // Form State
  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [password, setPassword] = useState('123456');
  const [tempatLahir, setTempatLahir] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [pangkatGolongan, setPangkatGolongan] = useState('Penata Muda Tingkat I, III/b');
  const [jabatan, setJabatan] = useState('');
  const [unitKerja, setUnitKerja] = useState(unitKerjaList[0]?.nama || 'Subbag TU');
  const [status, setStatus] = useState<StatusPegawai>('Aktif');
  const [email, setEmail] = useState('');
  const [telepon, setTelepon] = useState('');

  // Username dibuat otomatis menggunakan NIP (menghapus spasi)
  const autoUsername = nip.replace(/\s+/g, '').trim();

  const isAdmin = currentUserRole === 'admin';
  const isOperator = currentUserRole === 'operator';
  const operatorSatker = resolveEffectiveUserSatker(currentUser, unitKerjaList);

  const matchesUserUnit = (targetUnitRaw?: string) =>
    canOperatorManageUnit(
      currentUser?.unitKerja,
      operatorSatker,
      targetUnitRaw,
      unitKerjaList
    );

  const canActivateItem = (p: Pegawai) => {
    if (isAdmin) return true;
    if (isOperator) return matchesUserUnit(p.unitKerja);
    return false;
  };

  const pendingCount = pegawaiList.filter(
    (p) => p.status === 'Menunggu Aktivasi' && canActivateItem(p)
  ).length;

  const canChangeStatusInModal =
    isAdmin ||
    (isOperator &&
      (editingPegawai
        ? matchesUserUnit(editingPegawai.unitKerja) && matchesUserUnit(unitKerja)
        : matchesUserUnit(unitKerja)));

  const openAddModal = () => {
    setEditingPegawai(null);
    setNama('');
    setNip('');
    setPassword('123456');
    setTempatLahir('Lebak');
    setTanggalLahir('1990-01-01');
    setPangkatGolongan('Penata Muda Tingkat I, III/b');
    setJabatan('');
    const matchedUnit =
      isOperator && currentUser?.unitKerja
        ? unitKerjaList.find((u) => matchesUserUnit(u.nama))?.nama || currentUser.unitKerja
        : unitKerjaList[0]?.nama || 'Subbag TU';
    setUnitKerja(matchedUnit);
    setStatus('Aktif');
    setEmail('');
    setTelepon('');
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const openEditModal = (item: Pegawai) => {
    setEditingPegawai(item);
    setNama(item.nama);
    setNip(item.nip);
    setPassword(item.password || '123456');
    setTempatLahir(item.tempatLahir);
    setTanggalLahir(item.tanggalLahir);
    setPangkatGolongan(item.pangkatGolongan);
    setJabatan(item.jabatan);
    setUnitKerja(item.unitKerja);
    setStatus(item.status || 'Aktif');
    setEmail(item.email || '');
    setTelepon(item.telepon || '');
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim() || !nip.trim()) {
      alert('Nama Pegawai dan NIP wajib diisi!');
      return;
    }

    const finalStatus: StatusPegawai = canChangeStatusInModal
      ? status
      : editingPegawai?.status || 'Aktif';

    const newPegawai: Pegawai = {
      id: editingPegawai ? editingPegawai.id : `peg-${Date.now()}`,
      nama: nama.trim(),
      nip: nip.trim(),
      username: autoUsername,
      password: password.trim() || '123456',
      tempatLahir: tempatLahir.trim(),
      tanggalLahir,
      pangkatGolongan,
      jabatan: jabatan.trim(),
      unitKerja: unitKerja.trim(),
      status: finalStatus,
      email: email.trim() || undefined,
      telepon: telepon.trim() || undefined,
    };

    onSavePegawai(newPegawai);
    setIsModalOpen(false);

    if (editingPegawai && editingPegawai.status !== finalStatus) {
      const actorLabel = isAdmin
        ? 'Admin Pengelola'
        : `Operator Unit Kerja (${currentUser?.unitKerja || newPegawai.unitKerja})`;
      setVerifiedNotice(
        `Status pegawai "${newPegawai.nama}" berhasil diperbarui oleh ${actorLabel} menjadi "${finalStatus}".`
      );
      setTimeout(() => setVerifiedNotice(''), 5000);
    }
  };

  const handleVerifyClick = (item: Pegawai) => {
    onVerifyPegawai(item);
    const verifierRole = isAdmin
      ? 'Admin Pengelola'
      : `Operator Unit Kerja (${currentUser?.unitKerja || item.unitKerja})`;
    setVerifiedNotice(
      `Pegawai "${item.nama}" (Username: ${item.username || item.nip.replace(/\s+/g, '')}) telah diverifikasi & diaktivasi oleh ${verifierRole} dan status akun berubah menjadi Aktif.`
    );
    setTimeout(() => setVerifiedNotice(''), 5000);
  };

  const unitOrderMap = new Map<string, number>();
  const unitMetaMap = new Map<string, UnitKerja>();
  unitKerjaList.forEach((u, idx) => {
    const key = u.nama.trim().toLowerCase();
    unitOrderMap.set(key, idx);
    unitMetaMap.set(key, u);
  });

  const filtered = pegawaiList
    .filter((p) => {
      const q = searchTerm.toLowerCase();
      const matchSearch =
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        (p.username || '').toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        p.unitKerja.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'ALL' || (p.status || 'Aktif') === statusFilter;
      const matchUnitKerja =
        unitKerjaFilter === 'ALL' ||
        (p.unitKerja || '').trim().toLowerCase() === unitKerjaFilter.trim().toLowerCase();
      return matchSearch && matchStatus && matchUnitKerja;
    })
    .sort((a, b) => {
      const unitA = (a.unitKerja || 'Lainnya').trim();
      const unitB = (b.unitKerja || 'Lainnya').trim();
      const orderA = unitOrderMap.get(unitA.toLowerCase()) ?? 9999;
      const orderB = unitOrderMap.get(unitB.toLowerCase()) ?? 9999;
      if (orderA !== orderB) return orderA - orderB;
      const unitCmp = unitA.localeCompare(unitB, 'id');
      if (unitCmp !== 0) return unitCmp;
      return a.nama.localeCompare(b.nama, 'id');
    });

  const unitCountMap = new Map<string, number>();
  filtered.forEach((p) => {
    const key = (p.unitKerja || 'Lainnya').trim().toLowerCase();
    unitCountMap.set(key, (unitCountMap.get(key) || 0) + 1);
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRows = filtered.slice(startIndex, startIndex + pageSize);
  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalItems);

  const updateFilter = (patch: Partial<PegawaiFilterState>, resetPage = true) => {
    setFilterState({
      ...filterState,
      ...patch,
      currentPage: resetPage ? 1 : patch.currentPage ?? safePage,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Data Pegawai Kantor Kemenag Kab. Lebak
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Identitas pegawai lengkap dengan pembuatan username otomatis dari NIP, password login, TTL, pangkat/golongan, jabatan, unit kerja, status, No. HP/WA, dan email.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-colors shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah Pegawai</span>
        </button>
      </div>

      {/* Pending Verification Banner for Admin Pengelola & Operator Unit Kerja */}
      {pendingCount > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">
                {pendingCount} Pendaftar Pegawai Baru Menunggu Aktivasi
                {isOperator && currentUser?.unitKerja ? ` — Unit Kerja ${currentUser.unitKerja}` : ''}
              </span>
              <p className="text-amber-800 mt-0.5">
                {isAdmin
                  ? 'Silakan periksa data pendaftar lalu klik tombol "Aktivasi" agar status pegawai menjadi Aktif dan akun dapat digunakan untuk login.'
                  : isOperator
                  ? `Sebagai Operator Unit Kerja ${currentUser?.unitKerja || ''}, Anda dapat memeriksa data pendaftar dari unit kerja Anda lalu klik tombol "Aktivasi" agar akun dapat login.`
                  : 'Aktivasi akun pegawai baru dapat dilakukan oleh Admin Pengelola atau Operator Unit Kerja masing-masing.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateFilter({
                statusFilter:
                  statusFilter === 'Menunggu Aktivasi' ? 'ALL' : 'Menunggu Aktivasi',
              })
            }
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition-colors"
          >
            {statusFilter === 'Menunggu Aktivasi'
              ? 'Tampilkan Semua Pegawai'
              : `Filter Menunggu Aktivasi (${pendingCount})`}
          </button>
        </div>
      )}

      {verifiedNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3.5 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="font-medium">{verifiedNotice}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama pegawai, NIP, username, jabatan, unit kerja..."
            value={searchTerm}
            onChange={(e) => updateFilter({ searchTerm: e.target.value })}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <select
            aria-label="Filter Unit Kerja Pegawai"
            value={unitKerjaFilter}
            onChange={(e) => updateFilter({ unitKerjaFilter: e.target.value })}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-600 max-w-[230px]"
          >
            <option value="ALL">Semua Unit Kerja ({unitCountMap.size} Unit)</option>
            {unitKerjaList.map((u) => (
              <option key={u.id} value={u.nama}>
                {u.kode} - {u.nama}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Pegawai"
            value={statusFilter}
            onChange={(e) =>
              updateFilter({ statusFilter: e.target.value as 'ALL' | StatusPegawai })
            }
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-600"
          >
            <option value="ALL">Semua Status</option>
            <option value="Menunggu Aktivasi">Menunggu Aktivasi</option>
            <option value="Aktif">Aktif</option>
            <option value="Non-Aktif">Non-Aktif</option>
            <option value="Cuti">Cuti</option>
            <option value="Mutasi">Mutasi</option>
          </select>

          <div className="text-xs text-slate-500 whitespace-nowrap">
            Total: <strong className="font-mono text-slate-800">{filtered.length}</strong> ASN
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">No</th>
                <th className="py-3 px-4">Nama Pegawai & NIP</th>
                <th className="py-3 px-4">Username (Auto NIP)</th>
                <th className="py-3 px-4">TTL & Pangkat/Gol</th>
                <th className="py-3 px-4">Jabatan & Unit Kerja</th>
                <th className="py-3 px-4">Kontak (HP/WA & Email)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Tidak ditemukan data pegawai yang sesuai pencarian.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((item, index) => {
                  const currentUnitName = (item.unitKerja || 'Lainnya').trim();
                  const prevUnitName =
                    index > 0 ? (paginatedRows[index - 1].unitKerja || 'Lainnya').trim() : '';
                  const isNewUnitGroup = index === 0 || currentUnitName.toLowerCase() !== prevUnitName.toLowerCase();
                  const unitMeta = unitMetaMap.get(currentUnitName.toLowerCase());
                  const unitCount = unitCountMap.get(currentUnitName.toLowerCase()) || 1;
                  const unitSatker = unitMeta ? inferSatkerFromUnitKerja(unitMeta) : item.kodeSatker;

                  return (
                    <React.Fragment key={item.id}>
                      {isNewUnitGroup && (
                        <tr className="bg-emerald-50/80 border-y border-emerald-200">
                          <td colSpan={8} className="py-2 px-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
                                <span className="font-bold text-emerald-950 text-xs">
                                  {unitMeta ? `${unitMeta.kode} · ${unitMeta.nama}` : currentUnitName}
                                </span>
                                {unitSatker && (
                                  <span className="text-[10px] font-mono bg-white text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                                    Satker {unitSatker}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-semibold bg-emerald-700 text-white px-2.5 py-0.5 rounded-full">
                                {unitCount} Pegawai ASN
                              </span>
                            </div>
                          </td>
                        </tr>
                      )}
                      <tr
                        className={`hover:bg-slate-50/70 transition-colors ${
                          item.status === 'Menunggu Aktivasi' ? 'bg-amber-50/30' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-slate-400">{startIndex + index + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{item.nama}</div>
                          <div className="font-mono text-slate-500 text-[11px]">NIP. {item.nip}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-[11px] bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-semibold">
                            {item.username || item.nip.replace(/\s+/g, '')}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-700">
                            {item.tempatLahir}, <span className="font-mono text-[11px]">{item.tanggalLahir}</span>
                          </div>
                          <div className="text-[11px] font-medium text-emerald-800 mt-0.5">
                            {item.pangkatGolongan}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 font-medium">{item.jabatan}</div>
                          <div className="flex items-center gap-1.5 text-slate-500 text-[11px] mt-0.5">
                            <Building2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>{item.unitKerja}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600">
                          <div className="font-mono">{item.telepon || '-'}</div>
                          <div className="text-slate-500 truncate max-w-[150px]">{item.email || '-'}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                              (item.status || 'Aktif') === 'Aktif'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.status === 'Menunggu Aktivasi'
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : item.status === 'Cuti'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.status || 'Aktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          {canActivateItem(item) && item.status !== 'Aktif' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyClick(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#006837] hover:bg-[#00522c] text-white rounded text-[11px] font-semibold shadow-xs transition-colors"
                              title={
                                isAdmin
                                  ? 'Aktivasi Akun Pegawai oleh Admin Pengelola'
                                  : `Aktivasi Akun Pegawai oleh Operator ${currentUser?.unitKerja || 'Unit Kerja'}`
                              }
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Aktivasi</span>
                            </button>
                          )}
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-md transition-colors"
                            title="Edit Pegawai"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Yakin ingin menghapus data pegawai "${item.nama}"?`)) {
                                onDeletePegawai(item.id);
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Hapus Pegawai"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    </React.Fragment>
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
                aria-label="Jumlah baris Data Pegawai per halaman"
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

      {/* Modal Add / Edit Pegawai */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-xl w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <h3 className="font-bold text-base">
                {editingPegawai ? 'Edit Data Pegawai ASN' : 'Entri Data Pegawai Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Pegawai & Gelar <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Ian Sevtiany, S.Kom."
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NIP (18 Digit) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="19860906 201411 2 002"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Akun Otomatis dari NIP & Password */}
              <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-900 mb-1 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Username (Otomatis dari NIP)</span>
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={autoUsername}
                    placeholder="Terisi otomatis dari NIP"
                    className="w-full px-3 py-2 border border-emerald-200 rounded-lg bg-white/80 font-mono text-emerald-900 font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-900 mb-1">
                    Password Login <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password akun pegawai"
                      className="w-full px-3 py-2 pr-8 border border-emerald-300 rounded-lg bg-white font-mono focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                  <input
                    type="text"
                    placeholder="Lebak / Rangkasbitung"
                    value={tempatLahir}
                    onChange={(e) => setTempatLahir(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={tanggalLahir}
                    onChange={(e) => setTanggalLahir(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pangkat / Golongan <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={pangkatGolongan}
                    onChange={(e) => setPangkatGolongan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  >
                    <option value="Juru Muda, I/a">Juru Muda, I/a</option>
                    <option value="Pengatur Muda, II/a">Pengatur Muda, II/a</option>
                    <option value="Pengatur, II/c">Pengatur, II/c</option>
                    <option value="Penata Muda, III/a">Penata Muda, III/a</option>
                    <option value="Penata Muda Tingkat I, III/b">Penata Muda Tingkat I, III/b</option>
                    <option value="Penata, III/c">Penata, III/c</option>
                    <option value="Penata Tingkat I, III/d">Penata Tingkat I, III/d</option>
                    <option value="Pembina, IV/a">Pembina, IV/a</option>
                    <option value="Pembina Tingkat I, IV/b">Pembina Tingkat I, IV/b</option>
                    <option value="Pembina Utama Muda, IV/c">Pembina Utama Muda, IV/c</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jabatan Kedinasan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Pengelola Keuangan / PK APBN"
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Kerja <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={unitKerja}
                    onChange={(e) => setUnitKerja(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  >
                    {unitKerjaList.map((u) => (
                      <option key={u.id} value={u.nama}>
                        {u.kode} - {u.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Pegawai <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StatusPegawai)}
                    disabled={!canChangeStatusInModal}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-medium disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Menunggu Aktivasi">Menunggu Aktivasi</option>
                    <option value="Non-Aktif">Non-Aktif</option>
                    <option value="Cuti">Cuti</option>
                    <option value="Mutasi">Mutasi</option>
                  </select>
                  {isOperator && (
                    <p
                      className={`mt-1 text-[10px] leading-tight ${
                        canChangeStatusInModal ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {canChangeStatusInModal
                        ? `Anda dapat mengubah status / aktivasi pegawai untuk unit kerja ${currentUser?.unitKerja || unitKerja}.`
                        : `Status hanya dapat diubah untuk pegawai pada unit kerja Anda (${currentUser?.unitKerja || '-'}).`}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    No. HP / WhatsApp
                  </label>
                  <input
                    type="tel"
                    placeholder="0812xxxxxxxx"
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email Dinas / Pribadi
                  </label>
                  <input
                    type="email"
                    placeholder="nama@kemenag.go.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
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
                  <span>Simpan Data</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
