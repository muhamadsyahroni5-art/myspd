import React, { useState } from 'react';
import { SatuanBiaya } from '../types';
import { formatRupiah } from '../utils/terbilang';
import { Coins, PlusCircle, Edit2, Trash2, X, Check, Calculator, Info, ChevronDown, ChevronUp } from 'lucide-react';

interface SatuanBiayaManagerProps {
  satuanBiayaList: SatuanBiaya[];
  onSaveSatuanBiaya: (item: SatuanBiaya) => void;
  onDeleteSatuanBiaya: (id: string) => void;
}

export const SatuanBiayaManager: React.FC<SatuanBiayaManagerProps> = ({
  satuanBiayaList,
  onSaveSatuanBiaya,
  onDeleteSatuanBiaya,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SatuanBiaya | null>(null);
  const [showPaymentNotice, setShowPaymentNotice] = useState(true);

  // Form State
  const [kategori, setKategori] = useState<SatuanBiaya['kategori']>('Luar Kota Banten');
  const [kotaTujuan, setKotaTujuan] = useState('');
  const [biayaTransport, setBiayaTransport] = useState(200000);
  const [uangHarian, setUangHarian] = useState(370000);
  const [uangHarianLumpsum, setUangHarianLumpsum] = useState(370000);
  const [penginapanStandar, setPenginapanStandar] = useState(570000);
  const [penginapanLumpsum30, setPenginapanLumpsum30] = useState(171000);
  const [keterangan, setKeterangan] = useState('');

  // Simulator State
  const [simKotaId, setSimKotaId] = useState(satuanBiayaList[0]?.id || '');
  const [simHari, setSimHari] = useState(2);
  const [simInapType, setSimInapType] = useState<'RIIL' | 'LUMPSUM_30' | 'NONE'>('LUMPSUM_30');

  const openAddModal = () => {
    setEditingItem(null);
    setKategori('Luar Kota Banten');
    setKotaTujuan('');
    setBiayaTransport(200000);
    setUangHarian(370000);
    setUangHarianLumpsum(370000);
    setPenginapanStandar(570000);
    setPenginapanLumpsum30(171000);
    setKeterangan('Sesuai SBM Kementerian Keuangan & PMK No. 119 Tahun 2023');
    setIsModalOpen(true);
  };

  const openEditModal = (item: SatuanBiaya) => {
    setEditingItem(item);
    setKategori(item.kategori);
    setKotaTujuan(item.kotaTujuan);
    setBiayaTransport(item.biayaTransport);
    setUangHarian(item.uangHarian);
    setUangHarianLumpsum(item.uangHarianLumpsum);
    setPenginapanStandar(item.penginapanStandar);
    setPenginapanLumpsum30(item.penginapanLumpsum30);
    setKeterangan(item.keterangan);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kotaTujuan.trim()) {
      alert('Kota / Wilayah Tujuan wajib diisi!');
      return;
    }

    const newItem: SatuanBiaya = {
      id: editingItem ? editingItem.id : `sb-${Date.now()}`,
      kategori,
      kotaTujuan: kotaTujuan.trim(),
      biayaTransport: Number(biayaTransport) || 0,
      uangHarian: Number(uangHarian) || 0,
      uangHarianLumpsum: Number(uangHarianLumpsum) || Number(uangHarian) || 0,
      penginapanStandar: Number(penginapanStandar) || 0,
      penginapanLumpsum30: Number(penginapanLumpsum30) || Math.round(Number(penginapanStandar) * 0.3),
      keterangan: keterangan.trim(),
    };

    onSaveSatuanBiaya(newItem);
    setIsModalOpen(false);
  };

  // Kalkulasi Simulator
  const selectedTarif = satuanBiayaList.find((s) => s.id === simKotaId) || satuanBiayaList[0];
  const simTotalHarian = (selectedTarif?.uangHarianLumpsum || 0) * simHari;
  const simTransport = selectedTarif?.biayaTransport || 0;
  const malamInap = Math.max(0, simHari - 1);
  const simInap =
    simInapType === 'RIIL'
      ? (selectedTarif?.penginapanStandar || 0) * malamInap
      : simInapType === 'LUMPSUM_30'
      ? (selectedTarif?.penginapanLumpsum30 || 0) * malamInap
      : 0;
  const simTotal = simTotalHarian + simTransport + simInap;

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="bento-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#006837] shrink-0" />
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 leading-tight">
              Satuan Biaya Perjalanan Dinas
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Tarif uang harian lumpsum, transportasi darat/umum, serta batas penginapan &amp; fasilitas 30% tanpa bukti riil.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-1.5 bg-[#006837] hover:bg-[#00522c] text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors shrink-0"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Tambah Satuan Biaya</span>
        </button>
      </div>

      {/* Pemberitahuan Tata Cara Pembayaran PMK 119/2023 (Collapsible) */}
      <div className="bg-emerald-900 text-white rounded-xl px-4 py-3 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 bg-emerald-800 rounded-lg text-yellow-300 shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-xs sm:text-sm text-yellow-300 leading-snug">
              Pembaruan Tata Cara Pembayaran Berdasarkan PMK No. 119 Tahun 2023
            </h4>
          </div>
          <button
            type="button"
            onClick={() => setShowPaymentNotice((prev) => !prev)}
            aria-expanded={showPaymentNotice}
            title={showPaymentNotice ? 'Sembunyikan pemberitahuan' : 'Tampilkan pemberitahuan'}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 text-emerald-50 border border-emerald-700/80 text-[11px] font-semibold transition-colors shrink-0 cursor-pointer"
          >
            {showPaymentNotice ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Show</span>
              </>
            )}
          </button>
        </div>

        {showPaymentNotice && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2.5 mt-2.5 border-t border-emerald-800/80 text-xs text-emerald-100">
            <div className="bg-emerald-800/60 p-2.5 rounded-lg border border-emerald-700">
              <span className="font-bold text-white block mb-0.5">1. Uang Harian Lumpsum</span>
              Dibayarkan penuh tanpa bukti pengeluaran, mencakup uang makan, uang saku, dan transpor lokal di tempat tujuan.
            </div>
            <div className="bg-emerald-800/60 p-2.5 rounded-lg border border-emerald-700">
              <span className="font-bold text-white block mb-0.5">2. Penginapan 30% (Pasal 14)</span>
              Jika tidak menggunakan hotel/tidak menyerahkan bukti riil, diberikan biaya penginapan secara lumpsum sebesar 30% dari tarif SBM.
            </div>
            <div className="bg-emerald-800/60 p-2.5 rounded-lg border border-emerald-700">
              <span className="font-bold text-white block mb-0.5">3. Pertanggungjawaban Riil</span>
              Transportasi yang tidak dapat diperoleh kuitansi resmi (mis. ojek lokal/pedesaan) dipertanggungjawabkan melalui Daftar Pengeluaran Riil.
            </div>
          </div>
        )}
      </div>

      {/* SBM Table & Live Estimator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Table Satuan Biaya */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              Daftar Satuan Biaya Tujuan Dinas
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              {satuanBiayaList.length} Destinasi Terdaftar
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase text-[11px]">
                  <th className="py-3 px-4">Kategori & Tujuan</th>
                  <th className="py-3 px-4">Transport PP</th>
                  <th className="py-3 px-4">Uang Harian (Lumpsum)</th>
                  <th className="py-3 px-4">Penginapan 30% PMK 119</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {satuanBiayaList.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{item.kotaTujuan}</div>
                      <span className="inline-block mt-0.5 text-[10px] font-medium text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                        {item.kategori}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-800">
                      {formatRupiah(item.biayaTransport)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                      {formatRupiah(item.uangHarianLumpsum)}
                      <span className="text-[10px] text-slate-400 font-normal block">/hari/orang</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono font-medium text-amber-700">
                        {formatRupiah(item.penginapanLumpsum30)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Hotel: {formatRupiah(item.penginapanStandar)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => openEditModal(item)}
                        className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-md transition-colors"
                        title="Edit Satuan Biaya"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Hapus tarif tujuan "${item.kotaTujuan}"?`)) {
                            onDeleteSatuanBiaya(item.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                        title="Hapus"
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

        {/* Live Estimator Card */}
        <div className="lg:col-span-1 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <Calculator className="w-4 h-4 text-emerald-700" />
            <span>Simulasi Hitung Biaya SPD (PMK 119)</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pilih Destinasi</label>
              <select
                aria-label="Pilih Destinasi Simulasi"
                value={simKotaId}
                onChange={(e) => setSimKotaId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 text-xs"
              >
                {satuanBiayaList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.kotaTujuan} ({s.kategori})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Lama Perjalanan (Hari Kerja)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={simHari}
                onChange={(e) => setSimHari(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Fasilitas Penginapan</label>
              <select
                aria-label="Fasilitas Penginapan"
                value={simInapType}
                onChange={(e) => setSimInapType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 text-xs"
              >
                <option value="NONE">Tidak Menginap (PP / 1 Hari)</option>
                <option value="LUMPSUM_30">Lumpsum 30% (Tanpa Bukti Hotel / Wisma Dinas)</option>
                <option value="RIIL">Riil Hotel Bintang (Kuitansi Penuh)</option>
              </select>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 bg-slate-50 p-3 rounded-lg text-xs space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Uang Harian ({simHari} Hari):</span>
              <span className="font-mono">{formatRupiah(simTotalHarian)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Biaya Transport Darat PP:</span>
              <span className="font-mono">{formatRupiah(simTransport)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Biaya Penginapan ({malamInap} Malam):</span>
              <span className="font-mono">{formatRupiah(simInap)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 text-sm">
              <span>Total Estimasi SPD:</span>
              <span className="font-mono text-emerald-700">{formatRupiah(simTotal)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Add / Edit Satuan Biaya */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#006837] text-white">
              <h3 className="font-bold text-base">
                {editingItem ? 'Edit Satuan Biaya' : 'Tambah Satuan Biaya Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kategori Wilayah <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  >
                    <option value="Dalam Kota">Dalam Kota Lebak (&gt; 8 Jam)</option>
                    <option value="Luar Kota Banten">Luar Kota Banten (Serang/Pandeglang/Cilegon/Tgr)</option>
                    <option value="Luar Kota DKI Jakarta">Luar Kota DKI Jakarta</option>
                    <option value="Luar Kota Jawa Barat">Luar Kota Jawa Barat (Bandung/Bogor)</option>
                    <option value="Luar Kota Lainnya">Luar Kota Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kota / Destinasi Tujuan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Kota Serang / Kanwil Kemenag Banten"
                    value={kotaTujuan}
                    onChange={(e) => setKotaTujuan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Biaya Transport PP (Rp) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    value={biayaTransport}
                    onChange={(e) => setBiayaTransport(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Uang Harian Lumpsum / Hari (Rp) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    value={uangHarianLumpsum}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setUangHarianLumpsum(val);
                      setUangHarian(val);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Penginapan Standar / Hotel (Rp)
                  </label>
                  <input
                    type="number"
                    value={penginapanStandar}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPenginapanStandar(val);
                      setPenginapanLumpsum30(Math.round(val * 0.3));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Penginapan 30% Lumpsum (PMK 119)
                  </label>
                  <input
                    type="number"
                    value={penginapanLumpsum30}
                    onChange={(e) => setPenginapanLumpsum30(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 font-mono bg-amber-50"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    Otomatis 30% dari penginapan standar
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Keterangan Regulasi</label>
                <textarea
                  rows={2}
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Misal: Standar Biaya Masukan PMK 119/2023 untuk Wilayah Provinsi Banten"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600"
                />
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
                  <span>Simpan Tarif</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
