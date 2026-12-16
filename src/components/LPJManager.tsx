import React, { useState } from 'react';
import { PerjalananDinas, ItemBiayaRiil, JenisPenginapan } from '../types';
import { formatRupiah, terbilang, formatTanggalIndo } from '../utils/terbilang';
import { 
  Receipt, 
  Coins, 
  Plus, 
  Trash2, 
  Printer, 
  Check, 
  FileSpreadsheet, 
  ShieldCheck, 
  Info,
  CheckCircle2
} from 'lucide-react';

interface LPJManagerProps {
  spdList: PerjalananDinas[];
  selectedSpdId?: string;
  onSaveLpj: (spdId: string, lpjData: any) => void;
  onPrintDocument: (docType: 'kwitansi' | 'riil' | 'nominatif', spdId: string) => void;
}

export const LPJManager: React.FC<LPJManagerProps> = ({
  spdList,
  selectedSpdId,
  onSaveLpj,
  onPrintDocument,
}) => {
  const [currentSpdId, setCurrentSpdId] = useState<string>(
    selectedSpdId || spdList[0]?.id || ''
  );

  const currentSpd = spdList.find((s) => s.id === currentSpdId) || spdList[0];

  // LPJ State
  const [nomorKwitansi, setNomorKwitansi] = useState(
    currentSpd?.keuangan?.nomorKwitansi || `KW-${Math.floor(100 + Math.random() * 900)}/SPD/PHU/2025`
  );
  const [tanggalKwitansi, setTanggalKwitansi] = useState(
    currentSpd?.keuangan?.tanggalKwitansi || currentSpd?.tanggalKembali || new Date().toISOString().split('T')[0]
  );
  const [uangHarianPerHari, setUangHarianPerHari] = useState<number>(
    currentSpd?.keuangan?.uangHarianPerHari || 370000
  );
  const [biayaTransport, setBiayaTransport] = useState<number>(
    currentSpd?.keuangan?.biayaTransport || 150000
  );
  const [jenisPenginapan, setJenisPenginapan] = useState<JenisPenginapan>(
    currentSpd?.keuangan?.jenisPenginapan || (currentSpd?.lamaHari && currentSpd.lamaHari > 1 ? 'LUMPSUM_30_PERSEN' : 'TIDAK_MENGINAP')
  );
  const [biayaPenginapan, setBiayaPenginapan] = useState<number>(
    currentSpd?.keuangan?.biayaPenginapan || 0
  );
  const [biayaLainLain, setBiayaLainLain] = useState<number>(
    currentSpd?.keuangan?.biayaLainLain || 0
  );
  const [catatanKeuangan, setCatatanKeuangan] = useState(
    currentSpd?.keuangan?.catatanKeuangan || 'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.'
  );

  // Daftar Pengeluaran Riil
  const [daftarRiil, setDaftarRiil] = useState<ItemBiayaRiil[]>(
    currentSpd?.keuangan?.daftarRiil || [
      {
        id: 'riil-1',
        no: 1,
        uraian: 'Transportasi Lokal Angkutan Kota / Ojek Terminal Mandala PP',
        jumlah: 50000,
        keterangan: 'Tidak diperoleh bukti kuitansi resmi (PMK 119/2023)',
      },
    ]
  );
  const [newRiilUraian, setNewRiilUraian] = useState('');
  const [newRiilJumlah, setNewRiilJumlah] = useState<number>(0);
  const [newRiilKeterangan, setNewRiilKeterangan] = useState('Tidak diperoleh bukti kuitansi');

  const [saveSuccess, setSaveSuccess] = useState(false);

  // Auto-calculated fields
  const lamaHari = currentSpd?.lamaHari || 1;
  const totalUangHarian = uangHarianPerHari * lamaHari;
  const totalRiil = daftarRiil.reduce((acc, curr) => acc + (curr.jumlah || 0), 0);
  const totalBiaya = totalUangHarian + biayaTransport + biayaPenginapan + biayaLainLain;
  const terbilangRupiah = terbilang(totalBiaya);

  const handleSelectSpd = (id: string) => {
    setCurrentSpdId(id);
    const spd = spdList.find((s) => s.id === id);
    if (spd) {
      setNomorKwitansi(
        spd.keuangan?.nomorKwitansi || `KW-${Math.floor(100 + Math.random() * 900)}/SPD/PHU/2025`
      );
      setTanggalKwitansi(spd.keuangan?.tanggalKwitansi || spd.tanggalKembali);
      setUangHarianPerHari(spd.keuangan?.uangHarianPerHari || 370000);
      setBiayaTransport(spd.keuangan?.biayaTransport || 150000);
      setJenisPenginapan(spd.keuangan?.jenisPenginapan || (spd.lamaHari > 1 ? 'LUMPSUM_30_PERSEN' : 'TIDAK_MENGINAP'));
      setBiayaPenginapan(spd.keuangan?.biayaPenginapan || 0);
      setBiayaLainLain(spd.keuangan?.biayaLainLain || 0);
      setCatatanKeuangan(spd.keuangan?.catatanKeuangan || 'Uang harian dibayar lumpsum sesuai PMK No. 119 Tahun 2023.');
      setDaftarRiil(spd.keuangan?.daftarRiil || []);
      setSaveSuccess(false);
    }
  };

  const handleAddRiil = () => {
    if (!newRiilUraian.trim() || newRiilJumlah <= 0) return;
    const item: ItemBiayaRiil = {
      id: `riil-${Date.now()}`,
      no: daftarRiil.length + 1,
      uraian: newRiilUraian.trim(),
      jumlah: newRiilJumlah,
      keterangan: newRiilKeterangan.trim(),
    };
    setDaftarRiil([...daftarRiil, item]);
    setNewRiilUraian('');
    setNewRiilJumlah(0);
  };

  const handleRemoveRiil = (id: string) => {
    const updated = daftarRiil.filter((r) => r.id !== id).map((r, i) => ({ ...r, no: i + 1 }));
    setDaftarRiil(updated);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSpd) return;

    const lpjPayload = {
      nomorKwitansi,
      tanggalKwitansi,
      uangHarianPerHari,
      totalUangHarian,
      biayaTransport,
      jenisPenginapan,
      biayaPenginapan,
      biayaLainLain,
      totalBiaya,
      terbilang: terbilangRupiah,
      daftarRiil,
      totalRiil,
      catatanKeuangan,
    };

    onSaveLpj(currentSpd.id, lpjPayload);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  if (!currentSpd) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <Receipt className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm text-slate-600">Pilih atau buat dokumen SPD terlebih dahulu.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
            Pertanggungjawaban Keuangan Negara (LPJ)
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-2">
            Pertanggungjawaban Keuangan SPD (PMK No. 119/2023)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Penghitungan kuitansi uang harian lumpsum, transportasi riil, daftar pengeluaran riil, dan daftar nominatif ASN.
          </p>
        </div>

        {/* Action Cetak Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onPrintDocument('kwitansi', currentSpd.id)}
            className="flex items-center gap-1.5 bg-[#006837] hover:bg-[#00522c] text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Kwitansi / Pembayaran</span>
          </button>
          <button
            onClick={() => onPrintDocument('riil', currentSpd.id)}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Daftar Pengeluaran Riil</span>
          </button>
          <button
            onClick={() => onPrintDocument('nominatif', currentSpd.id)}
            className="flex items-center gap-1.5 bg-yellow-600 hover:bg-yellow-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Daftar Nominatif ASN</span>
          </button>
        </div>
      </div>

      {/* Select SPD */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
            Pilih Berkas SPD:
          </span>
          <select
            aria-label="Pilih Berkas SPD"
            value={currentSpdId}
            onChange={(e) => handleSelectSpd(e.target.value)}
            className="w-full sm:w-96 text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-1 focus:ring-emerald-600"
          >
            {spdList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nomorSpd} - {s.namaPegawai} ({s.keKabKota})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span>
            PPK: <strong className="text-slate-800">{currentSpd.namaPpk}</strong>
          </span>
          <span>·</span>
          <span>
            Akun: <strong className="font-mono text-slate-800">{currentSpd.kodeAkun}</strong>
          </span>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Kuitansi pembayaran dan rincian pertanggungjawaban keuangan berhasil disimpan!</span>
        </div>
      )}

      {/* Form LPJ & Kwitansi */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Bagian Kiri: Komponen Biaya */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs">
            <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-700" />
                <span>1. Rincian Pembayaran Biaya Perjalanan Dinas</span>
              </h3>
              <span className="text-slate-500 font-mono text-[11px]">
                {lamaHari} Hari Kerja ({formatTanggalIndo(currentSpd.tanggalBerangkat)})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor Bukti Kuitansi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nomorKwitansi}
                  onChange={(e) => setNomorKwitansi(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Pembayaran / Kuitansi
                </label>
                <input
                  type="date"
                  value={tanggalKwitansi}
                  onChange={(e) => setTanggalKwitansi(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="p-3 bg-emerald-50/50 rounded-lg border border-emerald-200 space-y-3">
              <span className="font-bold text-emerald-900 block text-xs">
                A. Uang Harian (Lumpsum SBM PMK 119/2023)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tarif Harian (Rp/hari)
                  </label>
                  <input
                    type="number"
                    value={uangHarianPerHari}
                    onChange={(e) => setUangHarianPerHari(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lama Hari</label>
                  <input
                    type="text"
                    disabled
                    value={`${lamaHari} Hari`}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subtotal Uang Harian
                  </label>
                  <div className="px-3 py-2 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-emerald-800">
                    {formatRupiah(totalUangHarian)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  B. Biaya Transportasi Darat PP (Rp)
                </label>
                <input
                  type="number"
                  value={biayaTransport}
                  onChange={(e) => setBiayaTransport(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Tiket / BBM / Tol / Bukti Riil Perjalanan
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  C. Ketentuan Fasilitas Penginapan
                </label>
                <select
                  value={jenisPenginapan}
                  onChange={(e) => {
                    const type = e.target.value as JenisPenginapan;
                    setJenisPenginapan(type);
                    if (type === 'TIDAK_MENGINAP') setBiayaPenginapan(0);
                    else if (type === 'LUMPSUM_30_PERSEN') setBiayaPenginapan(171000 * Math.max(1, lamaHari - 1));
                    else setBiayaPenginapan(570000 * Math.max(1, lamaHari - 1));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="TIDAK_MENGINAP">Tidak Menginap (PP / 1 Hari)</option>
                  <option value="LUMPSUM_30_PERSEN">30% Lumpsum (PMK 119/2023 Pasal 14 - Tanpa Bukti Hotel)</option>
                  <option value="RIIL_HOTEL">Riil Hotel Bintang (Bukti Tagihan Kuitansi)</option>
                </select>
              </div>
            </div>

            {jenisPenginapan !== 'TIDAK_MENGINAP' && (
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                <label className="block font-semibold text-amber-900 mb-1">
                  Nominal Biaya Penginapan (Rp)
                </label>
                <input
                  type="number"
                  value={biayaPenginapan}
                  onChange={(e) => setBiayaPenginapan(Number(e.target.value))}
                  className="w-full sm:w-64 px-3 py-2 border border-amber-300 rounded-lg font-mono bg-white"
                />
                <span className="text-[11px] text-amber-700 mt-1 block">
                  {jenisPenginapan === 'LUMPSUM_30_PERSEN'
                    ? 'Sesuai Pasal 14 PMK 119/2023: Tanpa bukti menginap di hotel diberikan 30% dari tarif penginapan kota setempat.'
                    : 'Sesuai bukti tagihan/folio hotel resmi.'}
                </span>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Catatan Keuangan</label>
              <input
                type="text"
                value={catatanKeuangan}
                onChange={(e) => setCatatanKeuangan(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Bagian Kanan: Box Ringkasan Total & Terbilang */}
          <div className="lg:col-span-1 bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              Ringkasan Kuitansi Pembayaran
            </span>

            <div className="p-4 bg-slate-900 text-white rounded-xl space-y-3">
              <span className="text-xs text-slate-400 block">Total Pembayaran Hak ASN:</span>
              <div className="text-2xl font-bold font-mono text-yellow-400">
                {formatRupiah(totalBiaya)}
              </div>
              <div className="text-xs text-slate-300 italic pt-2 border-t border-slate-800">
                "{terbilangRupiah}"
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <div className="flex justify-between">
                <span>Total Uang Harian ({lamaHari} hr):</span>
                <span className="font-mono">{formatRupiah(totalUangHarian)}</span>
              </div>
              <div className="flex justify-between">
                <span>Biaya Transportasi PP:</span>
                <span className="font-mono">{formatRupiah(biayaTransport)}</span>
              </div>
              <div className="flex justify-between">
                <span>Biaya Penginapan:</span>
                <span className="font-mono">{formatRupiah(biayaPenginapan)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
                <span>Total Bersih Diterima:</span>
                <span className="font-mono text-emerald-700">{formatRupiah(totalBiaya)}</span>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-[#006837] hover:bg-[#00522c] text-white py-2.5 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Simpan Perubahan LPJ</span>
            </button>
          </div>
        </div>

        {/* 2. Daftar Pengeluaran Riil (Lampiran PMK 119/2023) */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs">
          <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>2. Daftar Pengeluaran Riil (Biaya yang Tidak Diperoleh Kuitansi Resmi)</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sesuai Lampiran PMK No. 119 Tahun 2023: Untuk biaya transportasi lokal, ojek pedesaan, perahu/sewa yang tidak ada faktur resmi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onPrintDocument('riil', currentSpd.id)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold border border-slate-300 flex items-center gap-1 shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Daftar Riil</span>
            </button>
          </div>

          {/* Table Riil */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 text-[11px]">
                  <th className="py-2.5 px-3 border-r border-slate-200 w-12 text-center">No</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">Uraian Pengeluaran</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-40">Jumlah (Rp)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">Keterangan</th>
                  <th className="py-2.5 px-3 w-16 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {daftarRiil.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-400">
                      Tidak ada pos pengeluaran riil khusus.
                    </td>
                  </tr>
                ) : (
                  daftarRiil.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="py-2 px-3 border-r border-slate-200 text-center font-mono">
                        {item.no}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-900">
                        {item.uraian}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-slate-800">
                        {formatRupiah(item.jumlah)}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-slate-600">
                        {item.keterangan}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveRiil(item.id)}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold border-t border-slate-200 text-slate-900">
                  <td colSpan={2} className="py-2.5 px-3 text-right border-r border-slate-200">
                    Jumlah Total Pengeluaran Riil:
                  </td>
                  <td className="py-2.5 px-3 font-mono text-emerald-800 border-r border-slate-200">
                    {formatRupiah(totalRiil)}
                  </td>
                  <td colSpan={2} className="py-2.5 px-3 text-[11px] text-slate-500 italic">
                    Dipertanggungjawabkan dengan Surat Pernyataan Riil
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Form Add Riil Item */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
            <input
              type="text"
              placeholder="Uraian pengeluaran (mis. Ojek ke lokasi binaan di Cilograng / Tol)"
              value={newRiilUraian}
              onChange={(e) => setNewRiilUraian(e.target.value)}
              className="sm:col-span-6 px-3 py-1.5 border border-slate-300 rounded text-xs"
            />
            <input
              type="number"
              placeholder="Nominal (Rp)"
              value={newRiilJumlah || ''}
              onChange={(e) => setNewRiilJumlah(Number(e.target.value))}
              className="sm:col-span-3 px-3 py-1.5 border border-slate-300 rounded text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Keterangan"
              value={newRiilKeterangan}
              onChange={(e) => setNewRiilKeterangan(e.target.value)}
              className="sm:col-span-2 px-3 py-1.5 border border-slate-300 rounded text-xs"
            />
            <button
              type="button"
              onClick={handleAddRiil}
              className="sm:col-span-1 bg-[#006837] hover:bg-[#00522c] text-white rounded px-2 py-1.5 text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
