import React, { useEffect, useRef, useState } from 'react';
import { UserSession } from '../types';
import {
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  UserPlus,
  KeyRound,
  Eye,
  EyeOff,
  Clock,
  X,
  Check,
  LogIn,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { PageBackdrop } from './PageBackdrop';
import { PWAInstallButton } from './PWAInstallButton';
import {
  getPublicUnitOptions,
  PublicUnitOption,
  registerPegawai,
  startUserPresence,
  UserPresenceError,
} from '../utils/userPresence';

interface LoginFormProps {
  onLogin: (session: UserSession) => void;
  onOpenMobilePelaksana?: () => void;
  idleTimeoutNotice?: string;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  onLogin,
  onOpenMobilePelaksana,
  idleTimeoutNotice,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login states
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingNotice, setPendingNotice] = useState('');
  const [registerSuccessMsg, setRegisterSuccessMsg] = useState('');

  // Registration form states
  const [regNama, setRegNama] = useState('');
  const [regNip, setRegNip] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regTempatLahir, setRegTempatLahir] = useState('');
  const [regTanggalLahir, setRegTanggalLahir] = useState('1990-01-01');
  const [regPangkatGolongan, setRegPangkatGolongan] = useState('Penata Muda Tingkat I, III/b');
  const [regJabatan, setRegJabatan] = useState('');
  const [regUnitKerja, setRegUnitKerja] = useState('');
  const [regTelepon, setRegTelepon] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regError, setRegError] = useState('');
  const [registering, setRegistering] = useState(false);
  const [units, setUnits] = useState<PublicUnitOption[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const unitsRequestedRef = useRef(false);

  const autoUsername = regNip.replace(/\s+/g, '').trim();

  useEffect(() => {
    if (mode !== 'register' || unitsRequestedRef.current) return;
    unitsRequestedRef.current = true;
    let active = true;
    setUnitsLoading(true);
    getPublicUnitOptions()
      .then((list) => {
        if (!active) return;
        setUnits(list);
        setRegUnitKerja((previous) => previous || list[0]?.nama || '');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setRegError(
          error instanceof Error ? error.message : 'Gagal memuat daftar unit kerja dari server.'
        );
      })
      .finally(() => {
        if (active) setUnitsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const resetRegisterForm = () => {
    setRegNama('');
    setRegNip('');
    setRegPassword('');
    setShowRegPassword(false);
    setRegTempatLahir('');
    setRegTanggalLahir('1990-01-01');
    setRegPangkatGolongan('Penata Muda Tingkat I, III/b');
    setRegJabatan('');
    setRegUnitKerja(units[0]?.nama || '');
    setRegTelepon('');
    setRegEmail('');
    setRegError('');
  };

  const handleOpenRegister = () => {
    setErrorMsg('');
    setPendingNotice('');
    setRegisterSuccessMsg('');
    if (units.length === 0) {
      unitsRequestedRef.current = false;
    }
    resetRegisterForm();
    setMode('register');
  };

  const handleCancelRegister = () => {
    resetRegisterForm();
    setMode('login');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setPendingNotice('');
    setRegisterSuccessMsg('');
    const uname = username.trim();
    const pwd = password.trim();

    if (!uname || !pwd) {
      setErrorMsg('Username/NIP dan Password wajib diisi.');
      return;
    }

    try {
      // Validasi password (bcrypt) dan pembuatan sesi dilakukan di server.
      const profile = await startUserPresence(uname, pwd);
      onLogin(profile);
    } catch (loginError) {
      if (loginError instanceof UserPresenceError && loginError.status === 403) {
        setPendingNotice(loginError.message);
        return;
      }
      setErrorMsg(
        loginError instanceof Error
          ? loginError.message
          : 'Login gagal. Periksa koneksi ke server database.'
      );
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    if (!regNama.trim() || !regNip.trim() || !regPassword.trim() || !regJabatan.trim()) {
      setRegError('Nama Pegawai, NIP, Password, dan Jabatan wajib diisi.');
      return;
    }
    if (!regUnitKerja) {
      setRegError('Unit Kerja wajib dipilih.');
      return;
    }
    if (autoUsername.length < 8) {
      setRegError('NIP minimal 8 digit angka agar dapat membentuk username yang valid.');
      return;
    }

    const selectedUnit = units.find((unit) => unit.nama === regUnitKerja);

    setRegistering(true);
    try {
      // Registrasi diproses server; akun otomatis berstatus "Menunggu Aktivasi".
      const registeredUsername = await registerPegawai({
        nama: regNama.trim(),
        nip: regNip.trim(),
        password: regPassword.trim(),
        jabatan: regJabatan.trim(),
        unitKerja: regUnitKerja,
        kodeSatker: selectedUnit?.kodeSatker,
        tempatLahir: regTempatLahir.trim() || undefined,
        tanggalLahir: regTanggalLahir || undefined,
        pangkatGolongan: regPangkatGolongan,
        telepon: regTelepon.trim() || undefined,
        email: regEmail.trim() || undefined,
      });
      setUsername(registeredUsername);
      setPassword('');
      resetRegisterForm();
      setMode('login');
      setRegisterSuccessMsg(
        `Registrasi pegawai "${regNama.trim()}" berhasil disimpan dengan Username: ${registeredUsername}. Status akun saat ini "Menunggu Aktivasi" — user pegawai menunggu proses aktivasi dan verifikasi dari Admin Pengelola sebelum dapat digunakan untuk login.`
      );
    } catch (error) {
      setRegError(
        error instanceof Error ? error.message : 'Registrasi gagal diproses oleh server.'
      );
    } finally {
      setRegistering(false);
    }
  };


  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <PageBackdrop variant="auth" />

      <div className="relative z-10 mx-auto w-full max-w-4xl space-y-6">
        {/* Top Identity Header */}
        <div className="bento-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50/90 border border-emerald-200/80 flex items-center justify-center p-2 shrink-0">
              <img
                src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                alt="Logo Kemenag"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                My SPD Kementerian Agama Kab. Lebak
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Manajemen Perjalanan Dinas
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006837] shrink-0">
            <ShieldCheck className="w-4 h-4" />
            <span>Portal Layanan ASN</span>
          </div>
        </div>

        {/* Main Bento Grid Auth Layout */}
        <div className="grid grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Primary Auth Bento Card */}
          <div
            className={`${
              mode === 'register' ? 'col-span-12' : 'col-span-12 lg:col-span-7'
            } bento-card overflow-hidden`}
          >
            {/* Mode Switch Tabs */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setRegError('');
                }}
                className={`py-3.5 px-4 flex items-center justify-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'border-[#006837] bg-white text-[#006837]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk Sistem</span>
              </button>
              <button
                type="button"
                onClick={handleOpenRegister}
                className={`py-3.5 px-4 flex items-center justify-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'border-[#006837] bg-white text-[#006837]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Registrasi Pegawai</span>
              </button>
            </div>

            {mode === 'login' ? (
              <div className="p-6 sm:p-8">
                <div className="mb-5">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Masuk ke Ruang Kerja SPD
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gunakan username atau NIP 18 digit tanpa spasi.
                  </p>
                </div>

                {idleTimeoutNotice && (
                  <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5 shadow-xs">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-semibold text-amber-950">
                        Sesi Berakhir Otomatis (15 Menit Tidak Aktif)
                      </div>
                      <p className="leading-relaxed text-amber-800">{idleTimeoutNotice}</p>
                    </div>
                  </div>
                )}

                {registerSuccessMsg && (
                  <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-semibold text-amber-950">
                        Pendaftaran Berhasil — Menunggu Aktivasi Admin
                      </div>
                      <p className="leading-relaxed">{registerSuccessMsg}</p>
                    </div>
                  </div>
                )}

                {pendingNotice && (
                  <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{pendingNotice}</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form className="space-y-4 text-xs" onSubmit={handleLoginSubmit}>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Username / NIP Pegawai
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full flex justify-center items-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-[#006837] hover:bg-[#00522c] focus:outline-none transition-colors"
                  >
                    <span>Masuk ke Sistem SPD</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={handleOpenRegister}
                    className="text-xs font-semibold text-[#006837] hover:text-[#00522c] hover:underline inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Belum punya akun pegawai? Daftar sekarang</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 sm:p-8">
                <div className="mb-5">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Formulir Registrasi Akun Pegawai ASN
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Lengkapi biodata pegawai di bawah ini untuk mengajukan akun login My SPD.
                  </p>
                </div>

                <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block">Informasi Aktivasi Akun Pegawai</span>
                    <span>
                      User pegawai yang baru mendaftar akan berstatus <strong>Menunggu Aktivasi</strong> dan menunggu proses verifikasi dari <strong>Admin Pengelola</strong> sebelum dapat digunakan untuk login.
                    </span>
                  </div>
                </div>

                {regError && (
                  <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nama Pegawai &amp; Gelar <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: Ahmad Fauzi, S.Pd.I"
                        value={regNama}
                        onChange={(e) => setRegNama(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        NIP (18 Digit) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="19900512 201903 1 004"
                        value={regNip}
                        onChange={(e) => setRegNip(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block font-semibold text-emerald-900 mb-1 flex items-center gap-1">
                        <KeyRound className="w-3.5 h-3.5 text-[#006837]" />
                        <span>Username (Otomatis dari NIP)</span>
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={autoUsername}
                        placeholder="Terbentuk otomatis dari NIP"
                        className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl bg-emerald-50/50 font-mono font-semibold text-emerald-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-emerald-900 mb-1">
                        Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={4}
                          placeholder="Buat kata sandi login"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          className="w-full px-3.5 py-2 pr-9 border border-slate-200 rounded-xl bg-slate-50 font-mono focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Tempat Lahir <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Rangkasbitung / Lebak"
                        value={regTempatLahir}
                        onChange={(e) => setRegTempatLahir(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Tanggal Lahir <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={regTanggalLahir}
                        onChange={(e) => setRegTanggalLahir(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Pangkat / Golongan <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={regPangkatGolongan}
                        onChange={(e) => setRegPangkatGolongan(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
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
                        Jabatan <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: Analis Kepegawaian / Staf"
                        value={regJabatan}
                        onChange={(e) => setRegJabatan(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Unit Kerja <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={regUnitKerja}
                        onChange={(e) => setRegUnitKerja(e.target.value)}
                        disabled={unitsLoading || units.length === 0}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
                      >
                        {unitsLoading && <option value="">Memuat unit kerja...</option>}
                        {!unitsLoading && units.length === 0 && (
                          <option value="">Unit kerja belum tersedia</option>
                        )}
                        {units.map((u) => (
                          <option key={`${u.kodeSatker}-${u.nama}`} value={u.nama}>
                            {u.nama} ({u.kodeSatker})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Status Akun Pegawai
                      </label>
                      <div className="w-full px-3.5 py-2 border border-amber-200 bg-amber-50 text-amber-800 rounded-xl font-semibold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>Menunggu Aktivasi</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        No. HP / WhatsApp <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="0812xxxxxxxx"
                        value={regTelepon}
                        onChange={(e) => setRegTelepon(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Email <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="nama@kemenag.go.id"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={handleCancelRegister}
                      className="flex items-center gap-1.5 px-4 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold transition-colors"
                    >
                      <X className="w-4 h-4" />
                      <span>Batal</span>
                    </button>
                    <button
                      type="submit"
                      disabled={registering || unitsLoading}
                      className="flex items-center gap-1.5 px-5 py-2 bg-[#006837] hover:bg-[#00522c] text-white rounded-xl font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <Check className="w-4 h-4" />
                      <span>{registering ? 'Menyimpan...' : 'Simpan Pendaftaran'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Side Column Information & Android App (visible on Login mode) */}
          {mode === 'login' && (
            <div className="col-span-12 lg:col-span-5 space-y-4">
              <div className="bento-card p-6 space-y-4 bg-gradient-to-br from-emerald-950 via-[#006837] to-[#096077] text-white">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 border border-white/25 text-[10px] font-bold tracking-wider uppercase text-emerald-100">
                    Kemenag Kab. Lebak
                  </span>
                  <h3 className="font-display text-base font-bold text-white mt-2">
                    Layanan Terpadu SIM SPD
                  </h3>
                  <p className="text-xs text-white/80 mt-1 leading-relaxed">
                    Sistem informasi resmi pengelolaan surat tugas, verifikasi pembebanan anggaran, dan pertanggungjawaban perjalanan dinas.
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 text-xs">
                  <div className="flex items-center gap-2.5 text-white/90">
                    <div className="w-6 h-6 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                    </div>
                    <span>Verifikasi &amp; Validasi PPK Lintas Satker</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-white/90">
                    <div className="w-6 h-6 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    </div>
                    <span>Persetujuan Bendahara &amp; Realisasi DIPA</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-white/90">
                    <div className="w-6 h-6 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-300" />
                    </div>
                    <span>Digitalisasi Laporan &amp; Dokumen Surat Tugas TTE</span>
                  </div>
                </div>
              </div>

              <div className="bento-card p-5 text-xs text-slate-600 space-y-3">
                <div>
                  <div className="font-display font-bold text-slate-900 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-[#0d7a92]" />
                    <span>Aplikasi Android Pelaksana SPD</span>
                  </div>
                  <p className="leading-relaxed text-slate-500 mt-1">
                    Mode khusus HP Android untuk login pelaksana SPD dan pengisian laporan perjalanan dinas beserta foto kamera lapangan.
                  </p>
                </div>

                <div className="space-y-2">
                  <PWAInstallButton variant="card" label="Pasang Aplikasi Android" />
                  {onOpenMobilePelaksana && (
                    <button
                      type="button"
                      onClick={onOpenMobilePelaksana}
                      className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#006837]" />
                      <span>Buka Mode HP Pelaksana SPD</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
