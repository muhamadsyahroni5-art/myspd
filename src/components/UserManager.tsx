import React, { useState, useMemo } from 'react';
import { UserAccount, UnitKerja, Pegawai, KODE_SATKER_OPTIONS, formatSatkerOption, inferSatkerFromUnitKerja } from '../types';
import {
  UserPlus,
  Search,
  Edit2,
  Trash2,
  X,
  Check,
  Shield,
  Eye,
  EyeOff,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Building2,
} from 'lucide-react';

interface UserManagerProps {
  userList: UserAccount[];
  unitKerjaList: UnitKerja[];
  pegawaiList: Pegawai[];
  onSaveUser: (user: UserAccount) => void;
  onDeleteUser: (id: string) => void;
}

export const UserManager: React.FC<UserManagerProps> = ({
  userList,
  unitKerjaList,
  pegawaiList,
  onSaveUser,
  onDeleteUser,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [satkerFilter, setSatkerFilter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [formError, setFormError] = useState('');

  // Form states
  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('123456');
  const [role, setRole] = useState<UserAccount['role']>('pegawai');
  const [jabatan, setJabatan] = useState('');
  const [unitKerja, setUnitKerja] = useState(unitKerjaList[0]?.nama || 'Subbag TU');
  const [kodeSatker, setKodeSatker] = useState<string>('416610');
  const [email, setEmail] = useState('');
  const [telepon, setTelepon] = useState('');
  const [statusAktif, setStatusAktif] = useState(true);

  const openAddModal = () => {
    setEditingUser(null);
    setFormError('');
    setNama('');
    setNip('');
    setUsername('');
    setPassword('123456');
    setRole('pegawai');
    setJabatan('');
    setUnitKerja(
      unitKerjaList.find((u) => inferSatkerFromUnitKerja(u) === '416610')?.nama ||
        unitKerjaList[0]?.nama ||
        'Subbag TU'
    );
    setKodeSatker('416610');
    setEmail('');
    setTelepon('');
    setStatusAktif(true);
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const openEditModal = (item: UserAccount) => {
    setEditingUser(item);
    setFormError('');
    setNama(item.nama);
    setNip(item.nip);
    setUsername(item.username);
    setPassword(item.password);
    setRole(item.role);
    setJabatan(item.jabatan);
    setUnitKerja(item.role === 'bendahara' ? 'Seluruh Unit Kerja' : item.unitKerja);
    setKodeSatker(item.kodeSatker || '416610');
    setEmail(item.email || '');
    setTelepon(item.telepon || '');
    setStatusAktif(item.statusAktif);
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const handleSelectPegawaiPreset = (pegawaiId: string) => {
    const peg = pegawaiList.find((p) => p.id === pegawaiId);
    if (peg) {
      setNama(peg.nama);
      setNip(peg.nip);
      setUsername(peg.username || peg.nip.replace(/\s+/g, ''));
      setPassword(peg.password || '123456');
      setJabatan(peg.jabatan);
      setUnitKerja(role === 'bendahara' ? 'Seluruh Unit Kerja' : peg.unitKerja);
      setKodeSatker(peg.kodeSatker || '416610');
      setEmail(peg.email || '');
      setTelepon(peg.telepon || '');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!username.trim() || !nama.trim() || !password.trim()) {
      setFormError('Nama, Username, dan Password wajib diisi!');
      return;
    }

    const newUser: UserAccount = {
      id: editingUser ? editingUser.id : `usr-${Date.now()}`,
      username: username.trim(),
      password: password.trim(),
      nama: nama.trim(),
      nip: nip.trim(),
      role,
      jabatan: jabatan.trim() || 'Pengguna My SPD',
      unitKerja: role === 'bendahara' ? 'Seluruh Unit Kerja' : unitKerja,
      kodeSatker,
      email: email.trim() || undefined,
      telepon: telepon.trim() || undefined,
      statusAktif,
      createdAt: editingUser ? editingUser.createdAt : new Date().toISOString(),
    };

    onSaveUser(newUser);
    setIsModalOpen(false);
    setActionError('');
    setActionNotice(
      editingUser
        ? `Data akun user "${newUser.username}" berhasil diperbarui.`
        : `Akun user baru "${newUser.username}" berhasil ditambahkan.`
    );
    setTimeout(() => setActionNotice(''), 4000);
  };

  const handleRequestDelete = (item: UserAccount) => {
    setActionError('');
    if (userList.length <= 1) {
      setActionError('Minimal harus terdapat 1 akun user aktif di dalam sistem!');
      setTimeout(() => setActionError(''), 4000);
      return;
    }
    setDeleteTarget(item);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const deletedName = deleteTarget.username;
    onDeleteUser(deleteTarget.id);
    setDeleteTarget(null);
    setActionError('');
    setActionNotice(`Akun user "${deletedName}" berhasil dihapus.`);
    setTimeout(() => setActionNotice(''), 4000);
  };

  const filtered = userList.filter((u) => {
    const q = searchTerm.toLowerCase();
    const matchSearch =
      u.nama.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.nip.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      (u.kodeSatker || '').toLowerCase().includes(q);
    const matchSatker = satkerFilter === 'ALL' || (u.kodeSatker || '416610') === satkerFilter;
    return matchSearch && matchSatker;
  });

  // Urutan role: admin pengelola (1), ppk satker (2), bendahara pengeluaran (3), pegawai (4), operator (5)
  const getRoleSortOrder = (roleName: string) => {
    const r = (roleName || '').toLowerCase();
    if (r === 'superadmin' || r === 'admin') return 1;
    if (r === 'ppk') return 2;
    if (r === 'bendahara') return 3;
    if (r === 'pegawai') return 4;
    if (r === 'operator') return 5;
    return 10;
  };

  // Urutan Satker: 416610 paling atas, diikuti 416611 dan 416612
  const getSatkerSortOrder = (satkerCode: string) => {
    const s = (satkerCode || '').trim();
    if (s === '416610') return 1;
    if (s === '416611') return 2;
    if (s === '416612') return 3;
    return 10;
  };

  // Grouping users by satker and unit kerja
  const groupedUsers = useMemo(() => {
    const groups: Record<string, { kodeSatker: string; unitName: string; users: UserAccount[] }> = {};
    for (const user of filtered) {
      const satker = (user.kodeSatker || '416610').trim();
      const unitName = (user.unitKerja || 'Unit Lainnya').trim();
      const groupKey = `${satker}___${unitName}`;
      if (!groups[groupKey]) {
        groups[groupKey] = {
          kodeSatker: satker,
          unitName,
          users: [],
        };
      }
      groups[groupKey].users.push(user);
    }

    // Urutkan user dalam setiap group berdasarkan role (admin -> ppk -> bendahara -> pegawai -> operator) lalu nama
    for (const key of Object.keys(groups)) {
      groups[key].users.sort((a, b) => {
        const orderA = getRoleSortOrder(a.role);
        const orderB = getRoleSortOrder(b.role);
        if (orderA !== orderB) return orderA - orderB;
        return a.nama.localeCompare(b.nama, 'id');
      });
    }

    // Urutkan group keys: Satker (416610 -> 416611 -> 416612), lalu Unit Kerja ("Seluruh" di depan, lalu alfabetis)
    const sortedKeys = Object.keys(groups).sort((keyA, keyB) => {
      const groupA = groups[keyA];
      const groupB = groups[keyB];

      const satkerOrderA = getSatkerSortOrder(groupA.kodeSatker);
      const satkerOrderB = getSatkerSortOrder(groupB.kodeSatker);
      if (satkerOrderA !== satkerOrderB) return satkerOrderA - satkerOrderB;

      const aUnit = groupA.unitName.toLowerCase();
      const bUnit = groupB.unitName.toLowerCase();
      if (aUnit.includes('seluruh') || aUnit.includes('semua')) return -1;
      if (bUnit.includes('seluruh') || bUnit.includes('semua')) return 1;
      return groupA.unitName.localeCompare(groupB.unitName, 'id');
    });

    return sortedKeys.map((key) => groups[key]);
  }, [filtered]);

  const roleLabels: Record<UserAccount['role'], string> = {
    admin: 'Admin Pengelola',
    operator: 'Operator',
    ppk: 'PPK Satker',
    bendahara: 'Bendahara Pengeluaran',
    pegawai: 'Pegawai ASN',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
            Setting & Manajemen Akses
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-2">
            Manajemen User Aplikasi My SPD
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Tambah, edit, dan hapus akun pengguna, penetapan hak akses, serta pengelompokan berdasarkan unit kerja dan urutan role.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-colors shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah User Baru</span>
        </button>
      </div>

      {actionNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3.5 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {actionNotice}
          </span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3.5 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="text-red-600 hover:text-red-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama, username, NIP, atau role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <select
            aria-label="Filter Kode Satker User"
            value={satkerFilter}
            onChange={(e) => setSatkerFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-600"
          >
            <option value="ALL">Semua Satker</option>
            {KODE_SATKER_OPTIONS.map((ks) => (
              <option key={ks} value={ks}>
                {formatSatkerOption(ks)}
              </option>
            ))}
          </select>
          <div className="text-xs text-slate-500 whitespace-nowrap">
            Total Akun Aktif: <strong className="font-mono text-slate-800">{filtered.filter((u) => u.statusAktif).length}</strong> / {filtered.length} User
          </div>
        </div>
      </div>

      {/* Table Grouped by Unit Kerja */}
      <div className="space-y-4">
        {groupedUsers.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-xs">
            Tidak ada data user yang sesuai pencarian.
          </div>
        ) : (
          groupedUsers.map((group, groupIdx) => (
            <div key={groupIdx} className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[10px] bg-emerald-700 text-white px-2 py-0.5 rounded font-bold">
                    Satker {group.kodeSatker}
                  </span>
                  <div className="flex items-center gap-1.5 text-slate-900">
                    <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="font-bold text-xs">
                      Unit Kerja: {group.unitName}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">
                  {group.users.length} User
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 font-semibold text-slate-500 uppercase tracking-wider text-[10px] bg-slate-50/50">
                      <th className="py-2.5 px-4 w-12">No</th>
                      <th className="py-2.5 px-4">Nama & NIP</th>
                      <th className="py-2.5 px-4">Username Login</th>
                      <th className="py-2.5 px-4">Role / Hak Akses</th>
                      <th className="py-2.5 px-4">Satker</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.users.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{item.nama}</div>
                          <div className="font-mono text-[11px] text-slate-500">NIP. {item.nip || '-'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                            {item.username}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                            <Shield className="w-3 h-3" />
                            {roleLabels[item.role] || item.role}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block text-[10px] font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                            Satker {item.kodeSatker || '416610'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              item.statusAktif
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {item.statusAktif ? 'Aktif' : 'Non-Aktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-md transition-colors"
                            title="Edit User"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(item)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Hapus User"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Add / Edit User */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <h3 className="font-bold text-base">
                {editingUser ? 'Edit Akun User' : 'Tambah Akun User Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              {!editingUser && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <label className="block font-semibold text-emerald-900 mb-1">
                    Ambil Data dari Master Pegawai (Opsional):
                  </label>
                  <select
                    onChange={(e) => handleSelectPegawaiPreset(e.target.value)}
                    defaultValue=""
                    className="w-full px-3 py-1.5 border border-emerald-300 rounded bg-white text-xs"
                  >
                    <option value="">-- Pilih Pegawai untuk Isi Otomatis --</option>
                    {pegawaiList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} ({p.nip})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => {
                      setNip(e.target.value);
                      if (!editingUser && !username) {
                        setUsername(e.target.value.replace(/\s+/g, ''));
                      }
                    }}
                    placeholder="19860906 201411 2 002"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Username <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="NIP tanpa spasi / username"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-emerald-600"
                    />
                    {nip && (
                      <button
                        type="button"
                        onClick={() => setUsername(nip.replace(/\s+/g, ''))}
                        title="Gunakan NIP sebagai Username"
                        className="px-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-slate-700"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono pr-8 focus:ring-1 focus:ring-emerald-600"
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

              <div className={`grid grid-cols-1 ${role === 'bendahara' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Role / Hak Akses <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserAccount['role'];
                      setRole(nextRole);
                      if (nextRole === 'bendahara') {
                        setUnitKerja('Seluruh Unit Kerja');
                      } else {
                        const validUnits = unitKerjaList.filter(
                          (u) => inferSatkerFromUnitKerja(u) === kodeSatker
                        );
                        if (
                          unitKerja === 'Seluruh Unit Kerja' ||
                          (validUnits.length > 0 && !validUnits.some((u) => u.nama === unitKerja))
                        ) {
                          setUnitKerja(validUnits[0]?.nama || unitKerjaList[0]?.nama || 'Subbag TU');
                        }
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="admin">Admin Pengelola</option>
                    <option value="operator">Operator</option>
                    <option value="ppk">PPK Satker</option>
                    <option value="bendahara">Bendahara Pengeluaran</option>
                    <option value="pegawai">Pegawai ASN</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Satker <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={kodeSatker}
                    onChange={(e) => {
                      const nextSatker = e.target.value;
                      setKodeSatker(nextSatker);
                      if (role === 'bendahara') {
                        setUnitKerja('Seluruh Unit Kerja');
                        return;
                      }
                      const validUnits = unitKerjaList.filter(
                        (u) => inferSatkerFromUnitKerja(u) === nextSatker
                      );
                      if (
                        validUnits.length > 0 &&
                        !validUnits.some((u) => u.nama === unitKerja)
                      ) {
                        setUnitKerja(validUnits[0].nama);
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold focus:ring-1 focus:ring-emerald-600"
                  >
                    {KODE_SATKER_OPTIONS.map((ks) => (
                      <option key={ks} value={ks}>
                        {formatSatkerOption(ks)}
                      </option>
                    ))}
                  </select>
                </div>
                {role !== 'bendahara' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Unit Kerja</label>
                    <select
                      value={unitKerja}
                      onChange={(e) => setUnitKerja(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                    >
                      {unitKerjaList
                        .filter((u) => inferSatkerFromUnitKerja(u) === kodeSatker)
                        .map((u) => (
                          <option key={u.id} value={u.nama}>
                            {u.kode} - {u.nama}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              {role === 'bendahara' && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900 space-y-1">
                  <div className="font-semibold">
                    Akses Penuh Unit Kerja pada Satker {kodeSatker}
                  </div>
                  <p className="text-emerald-800 leading-relaxed">
                    Role Bendahara Pengeluaran otomatis dapat mengakses seluruh unit kerja yang berada pada Kode Satker {kodeSatker}
                    {(() => {
                      const satkerUnits = unitKerjaList
                        .filter((u) => inferSatkerFromUnitKerja(u) === kodeSatker)
                        .map((u) => u.nama);
                      return satkerUnits.length > 0 ? `: ${satkerUnits.join(', ')}.` : '.';
                    })()}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. HP/WA</label>
                  <input
                    type="tel"
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="userAktif"
                  checked={statusAktif}
                  onChange={(e) => setStatusAktif(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <label htmlFor="userAktif" className="text-slate-700 font-medium">
                  Akun User Aktif Dapat Login
                </label>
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
                  <span>Simpan User</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Konfirmasi Delete Data User */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-red-600 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm">Konfirmasi Hapus Data User</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="text-red-100 hover:text-white"
                aria-label="Tutup Konfirmasi Hapus"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Apakah Anda yakin ingin menghapus akun user berikut dari sistem? Tindakan ini tidak dapat dibatalkan.
              </p>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                <div className="font-bold text-slate-900 text-sm">{deleteTarget.nama}</div>
                <div className="text-slate-600">
                  Username:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {deleteTarget.username}
                  </span>
                </div>
                <div className="text-slate-600">
                  NIP:{' '}
                  <span className="font-mono text-slate-800">{deleteTarget.nip || '-'}</span>
                </div>
                <div className="text-slate-600">
                  Role / Hak Akses:{' '}
                  <span className="font-semibold text-emerald-800">
                    {roleLabels[deleteTarget.role]}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Ya, Hapus User</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
