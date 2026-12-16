import React, { useState, useMemo } from 'react';
import {
  Pejabat,
  JabatanPejabat,
  KODE_SATKER_OPTIONS,
  formatSatkerOption,
  inferSatkerFromUnitKerja,
  SATKER_NAMA_DEFAULT,
  UnitKerja,
  UserSession,
} from '../types';
import {
  Award,
  PlusCircle,
  Edit2,
  Trash2,
  X,
  Check,
  Search,
  AlertTriangle,
  CheckCircle2,
  Building2,
} from 'lucide-react';

interface PejabatManagerProps {
  pejabatList: Pejabat[];
  unitKerjaList: UnitKerja[];
  currentUser?: UserSession;
  onSavePejabat: (pejabat: Pejabat) => void;
  onDeletePejabat: (id: string) => void;
}

const getUnitKerjaOptions = (unitKerjaList: UnitKerja[], kodeSatker: string) =>
  unitKerjaList
    .filter((unit) => inferSatkerFromUnitKerja(unit) === kodeSatker)
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

const getJabatanSortRank = (jabatan: string): number => {
  const j = jabatan.trim().toLowerCase();
  if (j === 'kpa' || j === 'kepala kantor' || j.includes('merangkap kpa')) return 1;
  if (j === 'ppk' || j.startsWith('ppk ')) return 2;
  if (j === 'bendahara pengeluaran' || j.includes('bendahara')) return 3;
  if (j === 'kasubbag tu') return 4;
  if (j.includes('kepala seksi')) return 5;
  return 99;
};

export const PejabatManager: React.FC<PejabatManagerProps> = ({
  pejabatList,
  unitKerjaList,
  currentUser,
  onSavePejabat,
  onDeletePejabat,
}) => {
  const isOperator = currentUser?.role === 'operator';
  const activeSatker = currentUser?.kodeSatker || '416610';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPejabat, setEditingPejabat] = useState<Pejabat | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Pejabat | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [satkerFilter, setSatkerFilter] = useState<string>('ALL');
  const [actionNotice, setActionNotice] = useState('');
  const [formError, setFormError] = useState('');

  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [pangkatGolongan, setPangkatGolongan] = useState('Pembina, IV/a');
  const [jabatan, setJabatan] = useState<JabatanPejabat>('PPK');
  const [satuanKerja, setSatuanKerja] = useState('');
  const [kodeSatker, setKodeSatker] = useState<string>(isOperator ? activeSatker : '416610');
  const [statusAktif, setStatusAktif] = useState(true);
  const formSatker = isOperator ? activeSatker : kodeSatker;
  const unitKerjaOptions = useMemo(
    () => getUnitKerjaOptions(unitKerjaList, formSatker),
    [unitKerjaList, formSatker]
  );

  const openAddModal = () => {
    const initialSatker = isOperator ? activeSatker : '416610';
    setEditingPejabat(null);
    setFormError('');
    setNama('');
    setNip('');
    setPangkatGolongan('Pembina, IV/a');
    setJabatan('PPK');
    setKodeSatker(initialSatker);
    setSatuanKerja(getUnitKerjaOptions(unitKerjaList, initialSatker)[0]?.nama || '');
    setStatusAktif(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: Pejabat) => {
    if (isOperator && (item.kodeSatker || '416610') !== activeSatker) {
      setActionNotice(
        `Akses ditolak: Pejabat "${item.nama}" terdaftar pada Satker ${
          item.kodeSatker || '416610'
        }, sedangkan Operator Satker hanya dapat mengelola Satker ${activeSatker}.`
      );
      setTimeout(() => setActionNotice(''), 4000);
      return;
    }
    setEditingPejabat(item);
    setFormError('');
    setNama(item.nama);
    setNip(item.nip);
    setPangkatGolongan(item.pangkatGolongan);
    setJabatan(item.jabatan);
    setSatuanKerja(item.satuanKerja);
    setKodeSatker(isOperator ? activeSatker : item.kodeSatker || '416610');
    setStatusAktif(item.statusAktif);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (
      !nama.trim() ||
      !nip.trim() ||
      (jabatan !== 'Bendahara Pengeluaran' && !satuanKerja.trim())
    ) {
      setFormError('Nama Pejabat, NIP, dan Satuan Kerja wajib diisi untuk jabatan selain Bendahara Pengeluaran!');
      return;
    }

    const effectiveSatker = isOperator ? activeSatker : kodeSatker;
    const effectiveSatuanKerja =
      jabatan === 'Bendahara Pengeluaran'
        ? SATKER_NAMA_DEFAULT[effectiveSatker] || `Satker ${effectiveSatker}`
        : satuanKerja.trim();

    const newPejabat: Pejabat = {
      id: editingPejabat ? editingPejabat.id : `pjb-${Date.now()}`,
      nama: nama.trim(),
      nip: nip.trim(),
      pangkatGolongan,
      jabatan,
      satuanKerja: effectiveSatuanKerja,
      kodeSatker: effectiveSatker,
      statusAktif,
    };

    onSavePejabat(newPejabat);
    setIsModalOpen(false);
    setActionNotice(
      editingPejabat
        ? `Data pejabat perbendaharaan "${newPejabat.nama}" berhasil diperbarui.`
        : `Data pejabat perbendaharaan "${newPejabat.nama}" berhasil ditambahkan.`
    );
    setTimeout(() => setActionNotice(''), 4000);
  };

  const handleRequestDelete = (item: Pejabat) => {
    if (isOperator && (item.kodeSatker || '416610') !== activeSatker) {
      setActionNotice(
        `Akses ditolak: Anda hanya dapat menghapus data Pejabat Perbendaharaan pada Satker ${activeSatker}.`
      );
      setTimeout(() => setActionNotice(''), 4000);
      return;
    }
    setDeleteTarget(item);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const deletedNama = deleteTarget.nama;
    const deletedId = deleteTarget.id;
    onDeletePejabat(deletedId);
    setDeleteTarget(null);
    setActionNotice(`Data pejabat perbendaharaan "${deletedNama}" berhasil dihapus.`);
    setTimeout(() => setActionNotice(''), 4000);
  };

  const filteredPejabat = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return pejabatList.filter((item) => {
      const itemSatker = item.kodeSatker || '416610';
      if (isOperator && itemSatker !== activeSatker) return false;
      const matchSearch =
        !q ||
        item.nama.toLowerCase().includes(q) ||
        item.nip.toLowerCase().includes(q) ||
        item.jabatan.toLowerCase().includes(q) ||
        item.satuanKerja.toLowerCase().includes(q) ||
        itemSatker.toLowerCase().includes(q);
      const matchSatker =
        isOperator || satkerFilter === 'ALL' || itemSatker === satkerFilter;
      return matchSearch && matchSatker;
    });
  }, [pejabatList, searchTerm, satkerFilter, isOperator, activeSatker]);

  const groupedBySatker = useMemo(() => {
    const map = new Map<string, Pejabat[]>();
    for (const item of filteredPejabat) {
      const satker = item.kodeSatker || '416610';
      const bucket = map.get(satker) || [];
      bucket.push(item);
      map.set(satker, bucket);
    }

    return Array.from(map.entries())
      .sort(([satkerA], [satkerB]) => satkerA.localeCompare(satkerB))
      .map(([satker, items]) => ({
        kodeSatker: satker,
        items: [...items].sort((a, b) => {
          const rankDiff = getJabatanSortRank(a.jabatan) - getJabatanSortRank(b.jabatan);
          if (rankDiff !== 0) return rankDiff;
          return a.nama.localeCompare(b.nama, 'id');
        }),
      }));
  }, [filteredPejabat]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Pejabat Perbendaharaan Kemenag Kab. Lebak
          </h2>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-colors shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Tambah Pejabat Perbendaharaan</span>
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
            aria-label="Tutup Notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Kode Satker Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama pejabat, NIP, jabatan, atau satker..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-700">Kode Satker:</span>
            {isOperator ? (
              <span className="text-xs bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-1.5 font-mono font-semibold text-indigo-800">
                Satker {activeSatker}
              </span>
            ) : (
              <select
                aria-label="Filter Kode Satker Pejabat Perbendaharaan"
                value={satkerFilter}
                onChange={(e) => setSatkerFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-mono font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              >
                <option value="ALL">Semua Satker</option>
                {KODE_SATKER_OPTIONS.map((ks) => (
                  <option key={ks} value={ks}>
                    {formatSatkerOption(ks)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="text-xs text-slate-500 whitespace-nowrap">
            Menampilkan <strong className="font-mono text-slate-800">{filteredPejabat.length}</strong> Pejabat Perbendaharaan
          </div>
        </div>
      </div>

      {/* Tabel Data Lengkap Pejabat Perbendaharaan (Grouped by Kode Satker) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-12">No</th>
                <th className="py-3 px-4">Nama Pejabat & NIP</th>
                <th className="py-3 px-4">Pangkat / Golongan</th>
                <th className="py-3 px-4">Jabatan Perbendaharaan</th>
                <th className="py-3 px-4">Satuan Kerja & Kode Satker</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groupedBySatker.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Tidak ditemukan data pejabat perbendaharaan yang sesuai kriteria.
                  </td>
                </tr>
              ) : (
                groupedBySatker.map((group) => (
                  <React.Fragment key={group.kodeSatker}>
                    <tr className="bg-emerald-50/80 border-y border-emerald-200/80">
                      <td colSpan={7} className="py-2.5 px-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-emerald-950">
                            <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>Kelompok Satuan Kerja — Kode Satker</span>
                            <span className="font-mono bg-white border border-emerald-300 text-emerald-800 px-2 py-0.5 rounded text-[11px]">
                              {group.kodeSatker}
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-emerald-800">
                            {group.items.length} Pejabat (Urutan: KPA &rarr; PPK &rarr; Bendahara Pengeluaran)
                          </span>
                        </div>
                      </td>
                    </tr>
                    {group.items.map((item, idx) => (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-50/70 transition-colors ${
                          !item.statusAktif ? 'opacity-65 bg-slate-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{item.nama}</div>
                          <div className="font-mono text-[11px] text-slate-500">NIP. {item.nip}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">
                          {item.pangkatGolongan}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[11px]">
                            <Award className="w-3 h-3 shrink-0" />
                            <span>{item.jabatan}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                            <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{item.satuanKerja}</span>
                          </div>
                          <span className="inline-block mt-1 font-mono font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded text-[10px]">
                            Satker {item.kodeSatker || '416610'}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              item.statusAktif
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.statusAktif ? 'Aktif Menjabat' : 'Non-Aktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 border border-slate-200 rounded-md text-[11px] font-medium transition-colors"
                            title="Edit Pejabat Perbendaharaan"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-red-600 hover:text-white hover:bg-red-600 border border-red-200 rounded-md text-[11px] font-medium transition-colors"
                            title="Hapus Pejabat Perbendaharaan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add / Edit Pejabat Perbendaharaan */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <h3 className="font-bold text-base">
                {editingPejabat
                  ? 'Edit Data Pejabat Perbendaharaan'
                  : 'Tambah Pejabat Perbendaharaan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Lengkap & Gelar <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Fadli Kurnia Dwi Cahyono, S.Kom"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NIP Pejabat <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="19810714 201101 1 006"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pangkat & Golongan
                  </label>
                  <select
                    value={pangkatGolongan}
                    onChange={(e) => setPangkatGolongan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  >
                    <option value="Penata Muda Tingkat I, III/b">Penata Muda Tingkat I, III/b</option>
                    <option value="Penata, III/c">Penata, III/c</option>
                    <option value="Penata Tingkat I, III/d">Penata Tingkat I, III/d</option>
                    <option value="Pembina, IV/a">Pembina, IV/a</option>
                    <option value="Pembina Tingkat I, IV/b">Pembina Tingkat I, IV/b</option>
                    <option value="Pembina Utama Muda, IV/c">Pembina Utama Muda, IV/c</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jabatan Perbendaharaan / Penandatangan <span className="text-red-500">*</span>
                </label>
                <select
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value as JabatanPejabat)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-medium"
                >
                  <option value="KPA">KPA</option>
                  <option value="Kepala Kantor">Kepala Kantor</option>
                  <option value="PPK">PPK</option>
                  <option value="Bendahara Pengeluaran">Bendahara Pengeluaran</option>
                  <option value="Kasubbag TU">Kasubbag TU</option>
                  <option value="Kepala Seksi">Kepala Seksi</option>
                </select>
              </div>

              <div
                className={`grid grid-cols-1 gap-3 ${
                  jabatan === 'Bendahara Pengeluaran' ? '' : 'sm:grid-cols-3'
                }`}
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Satker <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={isOperator ? activeSatker : kodeSatker}
                    onChange={(e) => {
                      const nextSatker = e.target.value;
                      setKodeSatker(nextSatker);
                      setSatuanKerja(getUnitKerjaOptions(unitKerjaList, nextSatker)[0]?.nama || '');
                    }}
                    disabled={isOperator}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none font-mono font-semibold disabled:bg-slate-100 disabled:text-slate-700"
                  >
                    {KODE_SATKER_OPTIONS.map((ks) => (
                      <option key={ks} value={ks}>
                        {formatSatkerOption(ks)}
                      </option>
                    ))}
                  </select>
                </div>
                {jabatan !== 'Bendahara Pengeluaran' && (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Satuan Kerja / Unit Jabatan <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      value={satuanKerja}
                      onChange={(e) => setSatuanKerja(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                    >
                      <option value="">Pilih Satuan Kerja / Unit</option>
                      {satuanKerja &&
                        !unitKerjaOptions.some((unit) => unit.nama === satuanKerja) && (
                          <option value={satuanKerja}>{satuanKerja}</option>
                        )}
                      {unitKerjaOptions.map((unit) => (
                        <option key={unit.id} value={unit.nama}>
                          {unit.kode} - {unit.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {jabatan === 'Bendahara Pengeluaran' && (
                  <p className="text-[11px] text-slate-500">
                    Bendahara ini berlaku untuk seluruh unit kerja pada Satker {formSatker}.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="statusAktif"
                  checked={statusAktif}
                  onChange={(e) => setStatusAktif(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <label htmlFor="statusAktif" className="text-slate-700 font-medium">
                  Pejabat Aktif Menandatangani Berkas SPD & LPJ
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
                  <span>Simpan Pejabat</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Konfirmasi Delete Data Pejabat Perbendaharaan */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-red-600 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm">Konfirmasi Hapus Data Pejabat Perbendaharaan</h3>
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
                Apakah Anda yakin ingin menghapus pejabat perbendaharaan{' '}
                <strong className="text-slate-900">{deleteTarget.nama}</strong> dari sistem? Tindakan ini tidak dapat dibatalkan.
              </p>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                <div className="font-bold text-slate-900 text-sm">{deleteTarget.nama}</div>
                <div className="text-slate-600">
                  NIP:{' '}
                  <span className="font-mono text-slate-800">{deleteTarget.nip || '-'}</span>
                </div>
                <div className="text-slate-600">
                  Jabatan:{' '}
                  <span className="font-semibold text-emerald-800">{deleteTarget.jabatan}</span>
                </div>
                <div className="text-slate-600">
                  Satuan Kerja:{' '}
                  <span className="text-slate-800">{deleteTarget.satuanKerja}</span>{' '}
                  <span className="font-mono text-[11px] bg-slate-200/70 px-1.5 py-0.5 rounded text-slate-700">
                    Satker {deleteTarget.kodeSatker || '416610'}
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
                  <span>Ya, Hapus Pejabat</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
