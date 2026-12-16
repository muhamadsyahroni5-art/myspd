import React, { useState, useEffect, useRef } from 'react';
import { UserSession, UserAccount, UnitKerja, Pegawai, KODE_SATKER_OPTIONS, formatSatkerOption, inferSatkerFromUnitKerja } from '../types';
import {
  User,
  ShieldCheck,
  KeyRound,
  Mail,
  Phone,
  Building2,
  CheckCircle2,
  Check,
  Lock,
  Eye,
  EyeOff,
  Camera,
  X,
} from 'lucide-react';
import { compressImageFile } from '../utils/imageCompress';

export interface ProfilePegawaiUpdates {
  tempatLahir?: string;
  tanggalLahir?: string;
  pangkatGolongan?: string;
  jabatan: string;
  unitKerja: string;
  kodeSatker: string;
  email?: string;
  telepon?: string;
  fotoProfil?: string;
}

interface ProfilUserProps {
  user: UserSession;
  userList: UserAccount[];
  pegawaiList: Pegawai[];
  unitKerjaList: UnitKerja[];
  onUpdateProfile: (
    updatedSession: UserSession,
    pegawaiUpdates: ProfilePegawaiUpdates,
    newPassword?: string
  ) => void;
  onCancel: () => void;
}

export const ProfilUser: React.FC<ProfilUserProps> = ({
  user,
  userList,
  pegawaiList,
  unitKerjaList,
  onUpdateProfile,
  onCancel,
}) => {
  const cleanUserNip = user.nip.replace(/\s+/g, '');
  const matchedAccount = userList.find(
    (u) => u.username === user.username || u.nip.replace(/\s+/g, '') === cleanUserNip
  );
  const matchedPegawai = pegawaiList.find(
    (p) =>
      p.id === user.id ||
      p.username === user.username ||
      p.nip.replace(/\s+/g, '') === cleanUserNip
  );

  const [tempatLahir, setTempatLahir] = useState(
    matchedPegawai?.tempatLahir || matchedAccount?.tempatLahir || ''
  );
  const [tanggalLahir, setTanggalLahir] = useState(
    matchedPegawai?.tanggalLahir || matchedAccount?.tanggalLahir || ''
  );
  const [pangkatGolongan, setPangkatGolongan] = useState(
    matchedPegawai?.pangkatGolongan ||
      matchedAccount?.pangkatGolongan ||
      'Penata Muda Tingkat I, III/b'
  );
  const [jabatan, setJabatan] = useState(user.jabatan || matchedPegawai?.jabatan || '');
  const isBendahara = user.role === 'bendahara';
  const canEditSatkerUnit = user.role === 'admin';
  const [unitKerja, setUnitKerja] = useState(
    isBendahara
      ? 'Seluruh Unit Kerja'
      : user.unitKerja || matchedPegawai?.unitKerja || matchedAccount?.unitKerja || 'Subbag TU'
  );
  const [kodeSatker, setKodeSatker] = useState(
    user.kodeSatker || matchedPegawai?.kodeSatker || matchedAccount?.kodeSatker || '416610'
  );
  const [email, setEmail] = useState(
    user.email || matchedPegawai?.email || matchedAccount?.email || ''
  );
  const [telepon, setTelepon] = useState(
    user.telepon || matchedPegawai?.telepon || matchedAccount?.telepon || ''
  );
  const [fotoProfil, setFotoProfil] = useState(
    matchedPegawai?.fotoProfil || matchedAccount?.fotoProfil || ''
  );
  const [photoError, setPhotoError] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const profileCardRef = useRef<HTMLDivElement>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  // Sinkronkan apabila user aktif berganti
  useEffect(() => {
    setTempatLahir(matchedPegawai?.tempatLahir || matchedAccount?.tempatLahir || '');
    setTanggalLahir(matchedPegawai?.tanggalLahir || matchedAccount?.tanggalLahir || '');
    setPangkatGolongan(
      matchedPegawai?.pangkatGolongan ||
        matchedAccount?.pangkatGolongan ||
        'Penata Muda Tingkat I, III/b'
    );
    setJabatan(user.jabatan || matchedPegawai?.jabatan || '');
    setUnitKerja(
      user.role === 'bendahara'
        ? 'Seluruh Unit Kerja'
        : user.unitKerja || matchedPegawai?.unitKerja || matchedAccount?.unitKerja || 'Subbag TU'
    );
    setKodeSatker(
      user.kodeSatker || matchedPegawai?.kodeSatker || matchedAccount?.kodeSatker || '416610'
    );
    setEmail(user.email || matchedPegawai?.email || matchedAccount?.email || '');
    setTelepon(user.telepon || matchedPegawai?.telepon || matchedAccount?.telepon || '');
    setFotoProfil(matchedPegawai?.fotoProfil || matchedAccount?.fotoProfil || '');
  }, [user.username, user.nip]);

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Pilih foto berformat JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError('Ukuran foto maksimal 8 MB.');
      return;
    }

    try {
      const compressed = await compressImageFile(file, 512, 0.75);
      if (compressed.length > 700 * 1024) {
        setPhotoError('Ukuran foto setelah diproses masih terlalu besar. Pilih foto lain.');
        return;
      }
      setFotoProfil(compressed);
      setPhotoError('');
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Foto gagal diproses.');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      alert('Konfirmasi password baru tidak cocok!');
      return;
    }

    const updatedUpdates: ProfilePegawaiUpdates = {
      tempatLahir: tempatLahir.trim() || undefined,
      tanggalLahir: tanggalLahir || undefined,
      pangkatGolongan,
      jabatan: jabatan.trim(),
      unitKerja: canEditSatkerUnit
        ? unitKerja
        : isBendahara
          ? 'Seluruh Unit Kerja'
          : user.unitKerja || unitKerja,
      kodeSatker: canEditSatkerUnit ? kodeSatker : user.kodeSatker || kodeSatker,
      email: email.trim() || undefined,
      telepon: telepon.trim() || undefined,
      fotoProfil: fotoProfil || undefined,
    };

    // Nama Pegawai, NIP, dan Username tetap terkunci (tidak dapat diubah)
    onUpdateProfile(
      {
        ...user,
        jabatan: updatedUpdates.jabatan,
        unitKerja: updatedUpdates.unitKerja,
        kodeSatker: updatedUpdates.kodeSatker,
        email: updatedUpdates.email,
        telepon: updatedUpdates.telepon,
      },
      updatedUpdates,
      newPassword.trim() || undefined
    );

    setNewPassword('');
    setConfirmPassword('');
    setSavedNotice('Data pegawai dan kata sandi profil berhasil diperbarui.');
    setTimeout(() => setSavedNotice(''), 3500);
    requestAnimationFrame(() => {
      profileCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      profileCardRef.current?.focus({ preventScroll: true });
    });
  };

  const roleLabels: Record<UserSession['role'], string> = {
    admin: 'Admin Pengelola',
    operator: 'Operator',
    ppk: 'PPK Satker',
    bendahara: 'Bendahara Pengeluaran',
    pegawai: 'Pegawai ASN',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
          Informasi & Pengaturan Akun Pegawai
        </span>
        <h2 className="text-xl font-bold text-slate-900 mt-2">
          Profil User & Data Pegawai
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Perbarui biodata kepegawaian, unit kerja, kode satker, kontak HP/WA, email, dan password. Data Nama Pegawai, NIP, dan Username bersifat permanen dan tidak dapat diedit.
        </p>
      </div>

      {savedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Identity Card */}
        <div
          ref={profileCardRef}
          tabIndex={-1}
          aria-label="Kartu data pegawai"
          className="lg:col-span-1 bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <div className="flex flex-col items-center text-center pb-4 border-b border-slate-100">
            <div className="w-20 h-20 rounded-full bg-[#006837] text-yellow-300 flex items-center justify-center border-4 border-emerald-100 shadow-sm mb-3 overflow-hidden">
              {fotoProfil ? (
                <img src={fotoProfil} alt={`Foto ${user.nama}`} className="w-full h-full object-cover" />
              ) : (
                <User className="w-10 h-10" />
              )}
            </div>
            <h3 className="font-bold text-slate-900 text-base">{user.nama}</h3>
            <p className="font-mono text-xs text-slate-500 mt-0.5">NIP. {user.nip}</p>
            <span className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              {roleLabels[user.role]}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Username Login:</span>
              <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                {user.username}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Kode Satker:</span>
              <span className="font-mono font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                {kodeSatker}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-emerald-700" /> Unit Kerja:
              </span>
              <span className="font-medium text-slate-800 text-right">
                {isBendahara ? `Seluruh Unit Kerja (Satker ${kodeSatker})` : unitKerja}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-700" /> No. HP/WA:
              </span>
              <span className="font-mono text-slate-800">{telepon || '-'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-emerald-700" /> Email:
              </span>
              <span className="text-slate-800 truncate max-w-[160px]">{email || '-'}</span>
            </div>
          </div>
        </div>

        {/* Edit Profile Form */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <h3 className="font-bold text-sm text-slate-900 border-b border-slate-200 pb-3">
              Edit Data Pegawai & Kata Sandi
            </h3>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-700">Foto Pegawai</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    JPG, PNG, atau WebP · maksimal 8 MB
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => void handlePhotoChange(event)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Pilih Foto</span>
                  </button>
                  {fotoProfil && (
                    <button
                      type="button"
                      onClick={() => {
                        setFotoProfil('');
                        setPhotoError('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
              {photoError && (
                <p className="mt-2 text-[11px] text-red-700" role="alert">
                  {photoError}
                </p>
              )}
            </div>

            {/* Data Terkunci: Nama Pegawai, NIP, Username */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>Identitas Utama (Tidak Dapat Diedit)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Nama Pegawai</label>
                  <input
                    type="text"
                    disabled
                    readOnly
                    value={user.nama}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed font-medium"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">NIP</label>
                  <input
                    type="text"
                    disabled
                    readOnly
                    value={user.nip}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-600 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Username</label>
                  <input
                    type="text"
                    disabled
                    readOnly
                    value={user.username}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            {/* Editable Biodata Pegawai */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pangkat / Golongan</label>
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
                  <option value="Penata Muda Tk. I, III/b">Penata Muda Tk. I, III/b</option>
                  <option value="Penata, III/c">Penata, III/c</option>
                  <option value="Penata Tingkat I, III/d">Penata Tingkat I, III/d</option>
                  <option value="Penata Tk. I, III/d">Penata Tk. I, III/d</option>
                  <option value="Pembina, IV/a">Pembina, IV/a</option>
                  <option value="Pembina Tingkat I, IV/b">Pembina Tingkat I, IV/b</option>
                  <option value="Pembina Utama Muda, IV/c">Pembina Utama Muda, IV/c</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                <input
                  type="text"
                  required
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kode Satker</label>
                <select
                  value={kodeSatker}
                  onChange={(e) => {
                    const nextSatker = e.target.value;
                    setKodeSatker(nextSatker);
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
                  disabled={!canEditSatkerUnit}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                >
                  {KODE_SATKER_OPTIONS.map((ks) => (
                    <option key={ks} value={ks}>
                      {formatSatkerOption(ks)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit Kerja</label>
                {isBendahara ? (
                  <input
                    type="text"
                    value={`Seluruh Unit Kerja (Satker ${kodeSatker})`}
                    disabled
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                  />
                ) : (
                  <select
                    value={unitKerja}
                    onChange={(e) => setUnitKerja(e.target.value)}
                    disabled={!canEditSatkerUnit}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                  >
                    {(user.role !== 'pegawai'
                      ? unitKerjaList.filter((u) => inferSatkerFromUnitKerja(u) === kodeSatker)
                      : unitKerjaList
                    ).map((u) => (
                      <option key={u.id} value={u.nama}>
                        {u.kode} - {u.nama}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. HP / WhatsApp</label>
                <input
                  type="tel"
                  value={telepon}
                  onChange={(e) => setTelepon(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Dinas</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3 mt-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <KeyRound className="w-4 h-4 text-emerald-700" />
                <span>Ubah Kata Sandi / Password (Opsional)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Password Baru</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="Kosongkan jika tidak mengubah"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 pr-8 border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Konfirmasi Password Baru</label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="Ulangi password baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition-colors"
              >
                <X className="w-4 h-4" />
                <span>Batal</span>
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2.5 bg-[#006837] hover:bg-[#00522c] text-white rounded-lg font-bold shadow-xs transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>Simpan Perubahan Profil</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
