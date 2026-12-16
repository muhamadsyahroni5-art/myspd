import React, { useState } from 'react';
import { UnitKerja, KODE_SATKER_OPTIONS, formatSatkerOption, inferSatkerFromUnitKerja } from '../types';
import {
  Building2,
  PlusCircle,
  Edit2,
  Trash2,
  X,
  Check,
  Search,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

interface UnitKerjaManagerProps {
  unitKerjaList: UnitKerja[];
  onSaveUnitKerja: (item: UnitKerja) => void;
  onDeleteUnitKerja: (id: string) => void;
}

export const UnitKerjaManager: React.FC<UnitKerjaManagerProps> = ({
  unitKerjaList,
  onSaveUnitKerja,
  onDeleteUnitKerja,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<UnitKerja | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitKerja | null>(null);
  const [formError, setFormError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [kode, setKode] = useState('');
  const [nama, setNama] = useState('');
  const [kodeSatker, setKodeSatker] = useState('416610');
  const [kepalaUnit, setKepalaUnit] = useState('');
  const [nipKepala, setNipKepala] = useState('');
  const [jabatanKepala, setJabatanKepala] = useState('');
  const [statusAktif, setStatusAktif] = useState(true);

  const openAddModal = () => {
    setEditingItem(null);
    setFormError('');
    setKode('Kk.28.02.');
    setNama('');
    setKodeSatker('416610');
    setKepalaUnit('');
    setNipKepala('');
    setJabatanKepala('');
    setStatusAktif(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: UnitKerja) => {
    setEditingItem(item);
    setFormError('');
    setKode(item.kode);
    setNama(item.nama);
    setKodeSatker(inferSatkerFromUnitKerja(item));
    setKepalaUnit(item.kepalaUnit || '');
    setNipKepala(item.nipKepala || '');
    setJabatanKepala(item.jabatanKepala || '');
    setStatusAktif(item.statusAktif);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!kode.trim() || !nama.trim()) {
      setFormError('Kode Unit Kerja dan Nama Unit Kerja wajib diisi!');
      return;
    }

    const newItem: UnitKerja = {
      id: editingItem ? editingItem.id : `uk-${Date.now()}`,
      kode: kode.trim(),
      nama: nama.trim(),
      kodeSatker: kodeSatker.trim() || '416610',
      kepalaUnit: kepalaUnit.trim() || undefined,
      nipKepala: nipKepala.trim() || undefined,
      jabatanKepala: jabatanKepala.trim() || undefined,
      statusAktif,
    };

    onSaveUnitKerja(newItem);
    setIsModalOpen(false);
    setActionNotice(
      editingItem
        ? `Data unit kerja "${newItem.nama}" berhasil diperbarui.`
        : `Data unit kerja "${newItem.nama}" berhasil ditambahkan.`
    );
    setTimeout(() => setActionNotice(''), 4000);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const deletedNama = deleteTarget.nama;
    onDeleteUnitKerja(deleteTarget.id);
    setDeleteTarget(null);
    setActionNotice(`Data unit kerja "${deletedNama}" berhasil dihapus.`);
    setTimeout(() => setActionNotice(''), 4000);
  };

  const filtered = unitKerjaList
    .filter((u) => {
      const q = searchTerm.toLowerCase();
      return (
        u.kode.toLowerCase().includes(q) ||
        u.nama.toLowerCase().includes(q) ||
        (u.kepalaUnit || '').toLowerCase().includes(q) ||
        (u.nipKepala || '').toLowerCase().includes(q) ||
        (u.jabatanKepala || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Data Unit Kerja Kemenag Kabupaten Lebak
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Total Unit Kerja: <strong className="font-mono text-slate-800">{unitKerjaList.length}</strong> Satuan Kerja
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="relative w-full sm:w-72 lg:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari kode unit, nama seksi, kepala unit, NIP, atau jabatan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
            />
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 bg-[#006837] hover:bg-[#00522c] text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Tambah Unit Kerja</span>
          </button>
        </div>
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

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-12">No</th>
                <th className="py-3 px-4 w-36">Kode Unit Kerja</th>
                <th className="py-3 px-4">Nama Unit Kerja / Seksi</th>
                <th className="py-3 px-4">Kepala Seksi / Penanggung Jawab</th>
                <th className="py-3 px-4 w-44">NIP</th>
                <th className="py-3 px-4">Jabatan</th>
                <th className="py-3 px-4 w-24">Status</th>
                <th className="py-3 px-4 text-right w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Tidak ditemukan data unit kerja yang sesuai pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                        {item.kode}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>{item.nama}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {formatSatkerOption(inferSatkerFromUnitKerja(item))}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {item.kepalaUnit || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {item.nipKepala || '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {item.jabatanKepala || '-'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          item.statusAktif
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.statusAktif ? 'Aktif' : 'Non-Aktif'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-md transition-colors"
                        title="Edit Unit Kerja"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                        title="Hapus Unit Kerja"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add / Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <h3 className="font-bold text-base">
                {editingItem ? 'Edit Data Unit Kerja' : 'Tambah Unit Kerja Baru'}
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
                  Kode Unit Kerja <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Kk.28.02.01"
                  value={kode}
                  onChange={(e) => setKode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Satuan Kerja (Satker) <span className="text-red-500">*</span>
                </label>
                <select
                  aria-label="Satuan Kerja Unit"
                  value={kodeSatker}
                  onChange={(e) => setKodeSatker(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-semibold bg-white"
                >
                  {KODE_SATKER_OPTIONS.map((ks) => (
                    <option key={ks} value={ks}>
                      {formatSatkerOption(ks)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Unit Kerja / Seksi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Subbag TU"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kepala Seksi / Penanggung Jawab
                </label>
                <input
                  type="text"
                  placeholder="Nama pejabat pimpinan unit"
                  value={kepalaUnit}
                  onChange={(e) => setKepalaUnit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  NIP Kepala Unit / Penanggung Jawab
                </label>
                <input
                  type="text"
                  placeholder="Contoh: 19780512 200501 1 004"
                  value={nipKepala}
                  onChange={(e) => setNipKepala(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jabatan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Kasubbag Tata Usaha / Kepala Seksi"
                  value={jabatanKepala}
                  onChange={(e) => setJabatanKepala(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="unitAktif"
                  checked={statusAktif}
                  onChange={(e) => setStatusAktif(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <label htmlFor="unitAktif" className="text-slate-700 font-medium">
                  Unit Kerja Aktif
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
                  <span>Simpan Unit Kerja</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Konfirmasi Hapus Unit Kerja */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-red-600 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm">Konfirmasi Hapus Unit Kerja</h3>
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
                Apakah Anda yakin ingin menghapus unit kerja{' '}
                <strong className="text-slate-900">
                  {deleteTarget.kode} - {deleteTarget.nama}
                </strong>
                ? Tindakan ini tidak dapat dibatalkan.
              </p>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900">{deleteTarget.nama}</div>
                <div className="text-slate-600">
                  Kepala Unit: <span className="text-slate-800">{deleteTarget.kepalaUnit || '-'}</span>
                </div>
                <div className="text-slate-600">
                  NIP: <span className="font-mono text-slate-800">{deleteTarget.nipKepala || '-'}</span>
                </div>
                <div className="text-slate-600">
                  Jabatan: <span className="text-slate-800">{deleteTarget.jabatanKepala || '-'}</span>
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
                  <span>Ya, Hapus Unit Kerja</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
