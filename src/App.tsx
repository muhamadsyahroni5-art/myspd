/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Pegawai,
  Pejabat,
  SatuanBiaya,
  PerjalananDinas,
  UserSession,
  LaporanPerjalanan,
  UnitKerja,
  UserAccount,
  AnggaranSatker,
} from './types';
import { DatabaseApiError, loadAppState, saveAppState } from './utils/database';
import { resolveBendaharaBySatker } from './utils/bendahara';
import {
  canSatkerAccessSpd,
  canOperatorManageUnit,
  resolveEffectiveUserSatker,
} from './utils/satkerScope';
import { isSpdVisibleForPpkOrOperatorUnit, resolveEffectiveSpdPpkSatker } from './utils/ppk';
import { Header } from './components/Header';
import { Navigation, NavTab } from './components/Navigation';
import { Dashboard } from './components/Dashboard';
import { UnitKerjaManager } from './components/UnitKerjaManager';
import { AnggaranManager } from './components/AnggaranManager';
import { PegawaiManager, PegawaiFilterState } from './components/PegawaiManager';
import { PejabatManager } from './components/PejabatManager';
import { SatuanBiayaManager } from './components/SatuanBiayaManager';
import { SPDManager, SPDFilterState } from './components/SPDManager';
import { MonitoringSPD, MonitoringFilterState } from './components/MonitoringSPD';
import { LaporanManager, LaporanFilterState } from './components/LaporanManager';
import { VerifikasiFilterState } from './components/VerifikasiBiayaManager';
import { VerifikasiPpkManager } from './components/VerifikasiPpkManager';
import { VerifikasiBendaharaManager } from './components/VerifikasiBendaharaManager';
import { PrintTemplates, PrintDocType } from './components/PrintTemplates';
import { RekapitulasiBulanan } from './components/RekapitulasiBulanan';
import { UserManager } from './components/UserManager';
import { ActiveUserMonitor } from './components/ActiveUserMonitor';
import { ProfilUser, ProfilePegawaiUpdates } from './components/ProfilUser';
import { LoginForm } from './components/LoginForm';
import { PageBackdrop } from './components/PageBackdrop';
import { PelaksanaMobilePortal } from './components/PelaksanaMobilePortal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PersistentAppState } from './utils/storage';
import {
  getServerSession,
  refreshUserPresence,
  stopUserPresence,
  UserPresenceError,
} from './utils/userPresence';

/**
 * Bentuk state yang disimpan ke MySQL. Dipakai juga untuk sidik jari data agar
 * PUT hanya dikirim ketika isinya benar-benar berubah.
 */
function buildPersistentState(
  unitKerja: UnitKerja[],
  anggaran: AnggaranSatker[],
  pegawai: Pegawai[],
  pejabat: Pejabat[],
  satuanBiaya: SatuanBiaya[],
  perjalananDinas: PerjalananDinas[],
  users: UserAccount[]
): PersistentAppState {
  return { unitKerja, anggaran, pegawai, pejabat, satuanBiaya, perjalananDinas, users };
}

const PEGAWAI_ALLOWED_TABS: NavTab[] = ['dashboard', 'spd', 'monitoring-spd', 'laporan', 'profil', 'cetak'];
const PPK_ALLOWED_TABS: NavTab[] = [
  'dashboard',
  'anggaran',
  'satuan-biaya',
  'pegawai',
  'spd',
  'verifikasi-ppk',
  'monitoring-spd',
  'laporan',
  'cetak',
  'rekapitulasi',
  'profil',
];
const BENDAHARA_ALLOWED_TABS: NavTab[] = [
  'dashboard',
  'anggaran',
  'satuan-biaya',
  'pejabat',
  'spd',
  'verifikasi-bendahara',
  'monitoring-spd',
  'laporan',
  'cetak',
  'rekapitulasi',
  'profil',
];
const OPERATOR_ALLOWED_TABS: NavTab[] = [
  'dashboard',
  'unit-kerja',
  'pejabat',
  'pegawai',
  'spd',
  'monitoring-spd',
  'laporan',
  'cetak',
  'profil',
];

export default function App() {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<UserSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string>('');
  const lastActivityRef = useRef<number>(Date.now());
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('myspd_sidebar_collapsed') === 'true';
  });
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('myspd_sidebar_collapsed', String(sidebarCollapsed));
    }
  }, [sidebarCollapsed]);
  const [isPelaksanaMobileMode, setIsPelaksanaMobileMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'pelaksana';
  });

  const [unitKerjaList, setUnitKerjaList] = useState<UnitKerja[]>([]);
  const [anggaranList, setAnggaranList] = useState<AnggaranSatker[]>([]);
  const [pegawaiList, setPegawaiList] = useState<Pegawai[]>([]);
  const [pejabatList, setPejabatList] = useState<Pejabat[]>([]);
  const [satuanBiayaList, setSatuanBiayaList] = useState<SatuanBiaya[]>([]);
  const [spdList, setSpdList] = useState<PerjalananDinas[]>([]);
  const [userList, setUserList] = useState<UserAccount[]>([]);
  const [databaseStatus, setDatabaseStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [databaseError, setDatabaseError] = useState('');
  const [databaseSaveError, setDatabaseSaveError] = useState('');
  const [databaseLoadAttempt, setDatabaseLoadAttempt] = useState(0);
  const [databaseSaveAttempt, setDatabaseSaveAttempt] = useState(0);
  const lastSavedStateRef = useRef<string>('');

  const clearLoadedData = () => {
    setUnitKerjaList([]);
    setAnggaranList([]);
    setPegawaiList([]);
    setPejabatList([]);
    setSatuanBiayaList([]);
    setSpdList([]);
    setUserList([]);
    lastSavedStateRef.current = '';
    setDatabaseError('');
    setDatabaseSaveError('');
    setDatabaseStatus('idle');
  };

  const [selectedSpdId, setSelectedSpdId] = useState<string>('');
  const [initialPrintDoc, setInitialPrintDoc] = useState<PrintDocType>('lembar1');

  const [monitoringFilterState, setMonitoringFilterState] = useState<MonitoringFilterState>({
    searchTerm: '',
    verifikasiFilter: 'ALL',
    kecamatanFilter: 'ALL',
    pageSize: 5,
    currentPage: 1,
  });

  const [spdFilterState, setSpdFilterState] = useState<SPDFilterState>({
    searchTerm: '',
    statusFilter: 'ALL',
    unitKerjaFilter: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });

  const [pegawaiFilterState, setPegawaiFilterState] = useState<PegawaiFilterState>({
    searchTerm: '',
    statusFilter: 'ALL',
    unitKerjaFilter: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });

  const [verifikasiPpkFilterState, setVerifikasiPpkFilterState] = useState<VerifikasiFilterState>({
    searchTerm: '',
    filterStatus: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });

  const [verifikasiBendaharaFilterState, setVerifikasiBendaharaFilterState] =
    useState<VerifikasiFilterState>({
      searchTerm: '',
      filterStatus: 'ALL',
      pageSize: 10,
      currentPage: 1,
    });

  const [laporanFilterState, setLaporanFilterState] = useState<LaporanFilterState>({
    searchTerm: '',
    satkerFilter: 'ALL',
    statusFilter: 'ALL',
    pageSize: 10,
    currentPage: 1,
  });

  useEffect(() => {
    let active = true;

    getServerSession()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch((error: unknown) => {
        // Sesi server tidak tersedia: tampilkan halaman login, bukan auto-login.
        console.error('Gagal memulihkan sesi login dari server:', error);
      })
      .finally(() => {
        if (active) setSessionChecked(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    let active = true;
    setDatabaseStatus('loading');
    setDatabaseError('');

    loadAppState()
      .then((state) => {
        if (!active) return;
        setUnitKerjaList(state.unitKerja);
        setAnggaranList(state.anggaran);
        setPegawaiList(state.pegawai);
        setPejabatList(state.pejabat);
        setSatuanBiayaList(state.satuanBiaya);
        setSpdList(state.perjalananDinas);
        setUserList(state.users);
        lastSavedStateRef.current = JSON.stringify(
          buildPersistentState(
            state.unitKerja,
            state.anggaran,
            state.pegawai,
            state.pejabat,
            state.satuanBiaya,
            state.perjalananDinas,
            state.users
          )
        );
        setDatabaseStatus('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DatabaseApiError && error.status === 401) {
          setUser(null);
          setSessionExpiredNotice('Sesi login berakhir. Silakan masuk kembali.');
          clearLoadedData();
          return;
        }
        setDatabaseError(
          error instanceof Error ? error.message : 'Terjadi kesalahan saat menghubungkan database.'
        );
        setDatabaseStatus('error');
      });

    return () => {
      active = false;
    };
  }, [user?.id, databaseLoadAttempt]);

  useEffect(() => {
    if (!user || databaseStatus !== 'ready') return;

    const state = buildPersistentState(
      unitKerjaList,
      anggaranList,
      pegawaiList,
      pejabatList,
      satuanBiayaList,
      spdList,
      userList
    );

    // Lewati PUT saat data belum berubah (mis. tepat setelah GET selesai).
    const fingerprint = JSON.stringify(state);
    if (fingerprint === lastSavedStateRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      saveAppState(state)
        .then(() => {
          lastSavedStateRef.current = fingerprint;
          setDatabaseSaveError('');
        })
        .catch((error: unknown) => {
          if (error instanceof DatabaseApiError && error.status === 401) {
            setUser(null);
            setSessionExpiredNotice(
              'Sesi login berakhir sebelum perubahan tersimpan. Silakan masuk kembali.'
            );
            clearLoadedData();
            return;
          }
          setDatabaseSaveError(
            error instanceof Error ? error.message : 'Gagal menyimpan perubahan ke database MySQL.'
          );
        });
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    databaseStatus,
    databaseSaveAttempt,
    unitKerjaList,
    anggaranList,
    pegawaiList,
    pejabatList,
    satuanBiayaList,
    spdList,
    userList,
  ]);

  useEffect(() => {
    if (databaseStatus !== 'ready' || !user || !isOnline) return;

    let active = true;
    const sendHeartbeat = async () => {
      try {
        await refreshUserPresence();
      } catch (error) {
        if (!active) return;
        if (error instanceof UserPresenceError && error.status === 401) {
          setUser(null);
          setSessionExpiredNotice(
            'Sesi login perlu diperbarui agar aktivitas dapat dimonitor. Silakan masuk kembali.'
          );
          clearLoadedData();
          return;
        }
        console.error('Gagal memperbarui sesi user aktif:', error);
      }
    };

    void sendHeartbeat();
    const heartbeatInterval = window.setInterval(() => void sendHeartbeat(), 30_000);

    return () => {
      active = false;
      window.clearInterval(heartbeatInterval);
    };
  }, [databaseStatus, isOnline, user?.id]);

  // Auto-logout setelah 15 menit tanpa aktivitas pengguna
  useEffect(() => {
    if (!user) return;

    const IDLE_LIMIT_MS = 15 * 60 * 1000; // 15 menit
    lastActivityRef.current = Date.now();

    const updateActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => {
      window.addEventListener(evt, updateActivity, { passive: true });
    });

    const checkInterval = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_LIMIT_MS) {
        void stopUserPresence().catch((error: unknown) => {
          console.error('Gagal mengakhiri sesi user aktif:', error);
        });
        setUser(null);
        setSessionExpiredNotice(
          'Sesi Anda telah berakhir otomatis karena tidak ada aktivitas selama 15 menit demi keamanan data. Silakan masuk kembali.'
        );
      }
    }, 10000);

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, updateActivity);
      });
      clearInterval(checkInterval);
    };
  }, [user]);

  useEffect(() => {
    if (user?.role === 'pegawai' && !PEGAWAI_ALLOWED_TABS.includes(currentTab)) {
      setCurrentTab('dashboard');
    } else if (user?.role === 'ppk' && !PPK_ALLOWED_TABS.includes(currentTab)) {
      setCurrentTab('dashboard');
    } else if (user?.role === 'bendahara' && !BENDAHARA_ALLOWED_TABS.includes(currentTab)) {
      setCurrentTab('dashboard');
    } else if (user?.role === 'operator' && !OPERATOR_ALLOWED_TABS.includes(currentTab)) {
      setCurrentTab('spd');
    }
  }, [user?.role, currentTab]);

  // Handlers Unit Kerja
  const handleSaveUnitKerja = (item: UnitKerja) => {
    setUnitKerjaList((prev) => {
      const idx = prev.findIndex((u) => u.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
  };

  const handleDeleteUnitKerja = (id: string) => {
    setUnitKerjaList((prev) => prev.filter((u) => u.id !== id));
  };

  // Handlers Anggaran Satker
  const handleSaveAnggaran = (item: AnggaranSatker) => {
    setAnggaranList((prev) => {
      const idx = prev.findIndex((a) => a.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
  };

  const handleDeleteAnggaran = (id: string) => {
    setAnggaranList((prev) => prev.filter((a) => a.id !== id));
  };

  // Handlers Pegawai
  const handleSavePegawai = (item: Pegawai) => {
    setPegawaiList((prev) => {
      const idx = prev.findIndex((p) => p.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
    const cleanNip = item.nip.replace(/\s+/g, '').trim();
    const cleanUsername = (item.username || cleanNip).trim();
    const isActive = (item.status || 'Aktif') === 'Aktif';
    setUserList((prev) =>
      prev.map((u) =>
        u.username === cleanUsername ||
        u.nip.replace(/\s+/g, '').trim() === cleanNip
          ? {
              ...u,
              statusAktif: isActive,
              jabatan: item.jabatan || u.jabatan,
              unitKerja: item.unitKerja || u.unitKerja,
              email: item.email ?? u.email,
              telepon: item.telepon ?? u.telepon,
            }
          : u
      )
    );
  };

  const handleDeletePegawai = (id: string) => {
    setPegawaiList((prev) => prev.filter((p) => p.id !== id));
  };

  const handleVerifyPegawai = (pegawaiItem: Pegawai) => {
    const cleanUsername = (pegawaiItem.username || pegawaiItem.nip.replace(/\s+/g, '')).trim();
    setPegawaiList((prev) =>
      prev.map((p) =>
        p.id === pegawaiItem.id
          ? {
              ...p,
              username: cleanUsername,
              status: 'Aktif',
            }
          : p
      )
    );
    setUserList((prev) =>
      prev.map((u) =>
        u.username === cleanUsername || u.nip.replace(/\s+/g, '') === cleanUsername
          ? { ...u, statusAktif: true }
          : u
      )
    );
  };

  // Handlers Pejabat
  const handleSavePejabat = (item: Pejabat) => {
    setPejabatList((prev) => {
      const idx = prev.findIndex((p) => p.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
    setSpdList((prev) =>
      prev.map((spd) => {
        const matchPpk = spd.ppkId === item.id;
        const matchLembar2 = spd.penandatanganLembar2Id === item.id;
        const matchBendaharaSatker =
          item.jabatan === 'Bendahara Pengeluaran' &&
          (spd.kodeSatker || '416610') === (item.kodeSatker || '416610');
        if (!matchPpk && !matchLembar2 && !matchBendaharaSatker) return spd;
        return {
          ...spd,
          ...(matchPpk
            ? {
                namaPpk: item.nama,
                nipPpk: item.nip,
                jabatanPpk: `${item.jabatan} (${item.satuanKerja})`,
              }
            : {}),
          ...(matchLembar2
            ? {
                penandatanganLembar2Nama: item.nama,
                penandatanganLembar2Nip: item.nip,
                penandatanganLembar2Jabatan: item.jabatan,
                isAnKepalaKantor:
                  item.jabatan !== 'Kepala Kantor' &&
                  item.jabatan !== 'KPA' &&
                  (item.jabatan as string) !== 'Kepala Kantor merangkap KPA',
              }
            : {}),
          ...(matchBendaharaSatker
            ? {
                bendaharaNama: item.nama,
                bendaharaNip: item.nip,
              }
            : {}),
        };
      })
    );
  };

  const handleDeletePejabat = (id: string) => {
    setPejabatList((prev) => prev.filter((p) => p.id !== id));
  };

  // Handlers Satuan Biaya
  const handleSaveSatuanBiaya = (item: SatuanBiaya) => {
    setSatuanBiayaList((prev) => {
      const idx = prev.findIndex((s) => s.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
  };

  const handleDeleteSatuanBiaya = (id: string) => {
    setSatuanBiayaList((prev) => prev.filter((s) => s.id !== id));
  };

  // Handlers SPD
  const handleSaveSpd = (item: PerjalananDinas) => {
    setSpdList((prev) => {
      const idx = prev.findIndex((s) => s.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
  };

  const handleDeleteSpd = (id: string) => {
    setSpdList((prev) => prev.filter((s) => s.id !== id));
  };

  // Handlers Laporan & Verifikasi Biaya SPD
  const handleSaveLaporan = (
    spdId: string,
    laporan: LaporanPerjalanan,
    kodeSatker?: string
  ) => {
    setSpdList((prev) =>
      prev.map((item) => {
        if (item.id === spdId) {
          const keepSatker =
            user?.role === 'operator' ||
            user?.role === 'ppk' ||
            user?.role === 'bendahara' ||
            user?.role === 'pegawai';
          const preserveWorkflowStatus =
            item.status === 'TERBAYAR' ||
            item.status === 'DISETUJUI_BENDAHARA' ||
            item.status === 'MENUNGGU_BENDAHARA';
          return {
            ...item,
            laporan: {
              ...laporan,
              statusLaporan: 'SELESAI',
            },
            kodeSatker: keepSatker ? item.kodeSatker : kodeSatker || item.kodeSatker,
            status: preserveWorkflowStatus ? item.status : 'SELESAI_LPJ',
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      })
    );
  };

  const handleMarkSpdPaid = (spdId: string) => {
    const today = new Date().toISOString().split('T')[0];
    setSpdList((prev) =>
      prev.map((item) => {
        if (item.id !== spdId) return item;
        const bendaharaSatker = resolveBendaharaBySatker(
          item.kodeSatker,
          pejabatList,
          userList,
          item.bendaharaNama,
          item.bendaharaNip
        );
        return {
          ...item,
          bendaharaNama: bendaharaSatker.nama,
          bendaharaNip: bendaharaSatker.nip,
          status: 'TERBAYAR',
          keuangan: item.keuangan
            ? {
                ...item.keuangan,
                statusVerifikasi: 'TERVALIDASI',
                bendaharaVerified: true,
                tanggalPembayaran: item.keuangan.tanggalPembayaran || today,
              }
            : undefined,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const handleSaveLpjAndVerifikasi = (
    spdId: string,
    lpjData: any,
    newSpdStatus: PerjalananDinas['status'],
    ppkOverride?: { ppkId: string; namaPpk: string; nipPpk: string; jabatanPpk: string },
    spdOverrides?: Partial<PerjalananDinas>
  ) => {
    setSpdList((prev) =>
      prev.map((item) => {
        if (item.id === spdId) {
          const bendaharaSatker = resolveBendaharaBySatker(
            spdOverrides?.kodeSatker || item.kodeSatker,
            pejabatList,
            userList,
            item.bendaharaNama,
            item.bendaharaNip
          );
          return {
            ...item,
            keuangan: lpjData,
            ...(ppkOverride ? ppkOverride : {}),
            ...(spdOverrides ? spdOverrides : {}),
            bendaharaNama: bendaharaSatker.nama,
            bendaharaNip: bendaharaSatker.nip,
            status: newSpdStatus,
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      })
    );
  };

  // Handlers Manajemen User & Profil User
  const handleSaveUser = (account: UserAccount) => {
    setUserList((prev) => {
      const idx = prev.findIndex((u) => u.id === account.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = account;
        return next;
      }
      return [account, ...prev];
    });
  };

  const handleDeleteUser = (id: string) => {
    setUserList((prev) => prev.filter((u) => u.id !== id));
  };

  const handleUpdateProfile = (
    updatedSession: UserSession,
    pegawaiUpdates: ProfilePegawaiUpdates,
    newPassword?: string
  ) => {
    if (!user) return;
    const canEditSatkerUnit = user.role === 'admin';
    const profileUnitKerja = canEditSatkerUnit
      ? pegawaiUpdates.unitKerja || user.unitKerja
      : user.role === 'bendahara'
        ? 'Seluruh Unit Kerja'
        : user.unitKerja;
    const profileKodeSatker = canEditSatkerUnit
      ? pegawaiUpdates.kodeSatker || user.kodeSatker
      : user.kodeSatker;
    // Nama Pegawai, NIP, dan Username dikunci agar tidak bisa diubah
    const lockedSession: UserSession = {
      ...updatedSession,
      id: user.id,
      nama: user.nama,
      nip: user.nip,
      username: user.username,
      role: user.role,
      unitKerja: profileUnitKerja,
      kodeSatker: profileKodeSatker,
    };
    const cleanNip = user.nip.replace(/\s+/g, '');

    setUser(lockedSession);
    setUserList((prev) =>
      prev.map((u) => {
        if (
          u.id === user.id ||
          u.username === user.username ||
          u.nip.replace(/\s+/g, '') === cleanNip
        ) {
          return {
            ...u,
            jabatan: pegawaiUpdates.jabatan,
            unitKerja: canEditSatkerUnit
              ? pegawaiUpdates.unitKerja || u.unitKerja
              : user.role === 'bendahara'
                ? 'Seluruh Unit Kerja'
                : u.unitKerja,
            kodeSatker: canEditSatkerUnit ? pegawaiUpdates.kodeSatker || u.kodeSatker : u.kodeSatker,
            tempatLahir: pegawaiUpdates.tempatLahir ?? u.tempatLahir,
            tanggalLahir: pegawaiUpdates.tanggalLahir ?? u.tanggalLahir,
            pangkatGolongan: pegawaiUpdates.pangkatGolongan || u.pangkatGolongan,
            email: pegawaiUpdates.email,
            telepon: pegawaiUpdates.telepon,
            fotoProfil: pegawaiUpdates.fotoProfil,
            password: newPassword || u.password,
          };
        }
        return u;
      })
    );
    setPegawaiList((prev) =>
      prev.map((p) => {
        if (
          p.id === user.id ||
          p.username === user.username ||
          p.nip.replace(/\s+/g, '') === cleanNip
        ) {
          return {
            ...p,
            tempatLahir: pegawaiUpdates.tempatLahir ?? p.tempatLahir,
            tanggalLahir: pegawaiUpdates.tanggalLahir ?? p.tanggalLahir,
            pangkatGolongan: pegawaiUpdates.pangkatGolongan || p.pangkatGolongan,
            jabatan: pegawaiUpdates.jabatan,
            unitKerja: canEditSatkerUnit
              ? pegawaiUpdates.unitKerja || p.unitKerja
              : user.role === 'bendahara'
                ? 'Seluruh Unit Kerja'
                : p.unitKerja,
            kodeSatker: canEditSatkerUnit ? pegawaiUpdates.kodeSatker || p.kodeSatker : p.kodeSatker,
            email: pegawaiUpdates.email,
            telepon: pegawaiUpdates.telepon,
            fotoProfil: pegawaiUpdates.fotoProfil,
            password: newPassword || p.password,
          };
        }
        return p;
      })
    );
  };

  const handleTabSelect = (tab: NavTab) => {
    if (user?.role === 'pegawai' && !PEGAWAI_ALLOWED_TABS.includes(tab)) {
      setCurrentTab('dashboard');
      return;
    }
    if (user?.role === 'ppk' && !PPK_ALLOWED_TABS.includes(tab)) {
      setCurrentTab('dashboard');
      return;
    }
    if (user?.role === 'bendahara' && !BENDAHARA_ALLOWED_TABS.includes(tab)) {
      setCurrentTab('dashboard');
      return;
    }
    if (user?.role === 'operator' && !OPERATOR_ALLOWED_TABS.includes(tab)) {
      setCurrentTab('spd');
      return;
    }
    setCurrentTab(tab);
  };

  // Navigation with target IDs
  const handleNavigate = (tab: NavTab, targetSpdId?: string) => {
    if (targetSpdId) {
      setSelectedSpdId(targetSpdId);
    }
    handleTabSelect(tab);
  };

  const handlePrintDocument = (docType: PrintDocType, targetSpdId: string) => {
    setSelectedSpdId(targetSpdId);
    setInitialPrintDoc(docType);
    setCurrentTab('cetak');
  };

  const handleLogout = () => {
    void stopUserPresence().catch((error: unknown) => {
      console.error('Gagal mengakhiri sesi user aktif:', error);
    });
    setUser(null);
    setSessionExpiredNotice('');
    clearLoadedData();
  };

  if (!sessionChecked) {
    return (
      <main className="min-h-screen relative flex items-center justify-center p-6 text-slate-900">
        <PageBackdrop variant="workspace" />
        <section className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <h1 className="text-xl font-bold text-slate-800">Database MySQL</h1>
          <p className="mt-3 text-sm text-slate-600">Memeriksa sesi login...</p>
        </section>
      </main>
    );
  }

  if (user && databaseStatus !== 'ready') {
    return (
      <main className="min-h-screen relative flex items-center justify-center p-6 text-slate-900">
        <PageBackdrop variant="workspace" />
        <section className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <h1 className="text-xl font-bold text-slate-800">Database MySQL</h1>
          {databaseStatus === 'loading' ? (
            <p className="mt-3 text-sm text-slate-600">Memuat data dari database MySQL...</p>
          ) : (
            <>
              <p className="mt-3 text-sm text-red-700">{databaseError}</p>
              <p className="mt-2 text-sm text-slate-600">
                Pastikan MySQL dan server PHP aktif serta database sudah di-import, lalu coba lagi.
              </p>
              <button
                type="button"
                onClick={() => setDatabaseLoadAttempt((attempt) => attempt + 1)}
                className="mt-5 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Coba hubungkan kembali
              </button>
            </>
          )}
        </section>
      </main>
    );
  }

  if (isPelaksanaMobileMode) {
    return (
      <>
        <PelaksanaMobilePortal
          user={user}
          spdList={spdList}
          onLogin={(s) => {
            setSessionExpiredNotice('');
            setUser(s);
            setCurrentTab(s.role === 'operator' ? 'spd' : 'dashboard');
          }}
          onLogout={handleLogout}
          onSaveLaporan={handleSaveLaporan}
          onExitMobileMode={() => {
            setIsPelaksanaMobileMode(false);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('mode');
              window.history.replaceState({}, '', url.toString());
            }
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  // If not logged in, show login form
  if (!user) {
    return (
      <>
        <LoginForm
          idleTimeoutNotice={sessionExpiredNotice}
          onLogin={(s) => {
            setSessionExpiredNotice('');
            setUser(s);
            setCurrentTab(s.role === 'operator' ? 'spd' : 'dashboard');
          }}
          onOpenMobilePelaksana={() => {
            setIsPelaksanaMobileMode(true);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.set('mode', 'pelaksana');
              window.history.replaceState({}, '', url.toString());
            }
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  // Filter data SPD sesuai hak akses role (Pegawai ASN: per user; Operator, PPK Satker & Bendahara: per kodeSatker)
  const cleanUserNip = user.nip.replace(/\s+/g, '');
  const cleanUserNama = user.nama.trim().toLowerCase();
  const userSatker = resolveEffectiveUserSatker(user, unitKerjaList);
  const visibleSpdList =
    user.role === 'pegawai'
      ? spdList.filter((spd) => {
          const matchPrimaryNip =
            Boolean(cleanUserNip) && spd.nip.replace(/\s+/g, '') === cleanUserNip;
          const matchPrimaryId = spd.pegawaiId === user.id;
          const matchPrimaryName =
            Boolean(cleanUserNama) &&
            spd.namaPegawai.trim().toLowerCase() === cleanUserNama;
          const matchFollower = (spd.pengikut || []).some(
            (pg) =>
              (Boolean(cleanUserNip) &&
                Boolean(pg.nip) &&
                pg.nip!.replace(/\s+/g, '') === cleanUserNip) ||
              (Boolean(cleanUserNama) &&
                pg.nama.trim().toLowerCase() === cleanUserNama)
          );
          return matchPrimaryNip || matchPrimaryId || matchPrimaryName || matchFollower;
        })
      : user.role === 'ppk'
      ? spdList.filter((spd) =>
          isSpdVisibleForPpkOrOperatorUnit(
            spd,
            user,
            user.unitKerja,
            pejabatList,
            userList,
            unitKerjaList,
            userSatker
          )
        )
      : user.role === 'operator'
      ? spdList.filter(
          (spd) =>
            canSatkerAccessSpd(spd, userSatker, unitKerjaList) ||
            isSpdVisibleForPpkOrOperatorUnit(
              spd,
              user,
              user.unitKerja,
              pejabatList,
              userList,
              unitKerjaList,
              userSatker
            )
        )
      : user.role === 'bendahara'
      ? spdList.filter(
          (spd) =>
            resolveEffectiveSpdPpkSatker(spd, pejabatList, userList, unitKerjaList) === userSatker
        )
      : spdList;

  const visiblePejabatList =
    user.role === 'operator'
      ? pejabatList.filter((pj) => (pj.kodeSatker || '416610') === userSatker)
      : pejabatList;

  // Badge counts terpisah per kewenangan (PPK vs Bendahara)
  const menungguVerifikasiPpkCount = visibleSpdList.filter(
    (s) =>
      (user.role !== 'ppk' ||
        isSpdVisibleForPpkOrOperatorUnit(
          s,
          user,
          user.unitKerja,
          pejabatList,
          userList,
          unitKerjaList,
          userSatker
        )) &&
      !s.keuangan?.ppkValidasiPembayaran &&
      (s.status === 'DRAFT' ||
        s.status === 'PERBAIKI_SPD' ||
        s.status === 'DIKEMBALIKAN' ||
        s.status === 'DISETUJUI' ||
        s.status === 'BERJALAN' ||
        s.status === 'SELESAI_LPJ')
  ).length;
  const menungguVerifikasiBendaharaCount = visibleSpdList.filter(
    (s) =>
      (s.keuangan?.ppkValidasiPembayaran === true || s.status === 'MENUNGGU_BENDAHARA') &&
      s.status !== 'DISETUJUI_BENDAHARA' &&
      s.status !== 'TERBAYAR' &&
      s.status !== 'DIKEMBALIKAN' &&
      s.status !== 'DITOLAK'
  ).length;
  const pendingPegawaiCount = pegawaiList.filter((p) => {
    if (p.status !== 'Menunggu Aktivasi') return false;
    if (user.role === 'admin') return true;
    if (user.role === 'operator') {
      return canOperatorManageUnit(user.unitKerja, userSatker, p.unitKerja, unitKerjaList);
    }
    return false;
  }).length;

  return (
    <div className="min-h-screen relative flex text-slate-900">
      <PageBackdrop variant="workspace" />

      {/* Left Sidebar Navigation */}
      <Navigation
        currentTab={currentTab}
        userRole={user.role}
        onTabChange={handleTabSelect}
        badgeCounts={{
          spdTotal: visibleSpdList.length,
          menungguVerifikasiPpk: menungguVerifikasiPpkCount,
          menungguVerifikasiBendahara: menungguVerifikasiBendaharaCount,
          pegawaiTotal: pegawaiList.length,
          pendingPegawai: pendingPegawaiCount,
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onOpenMobileMode={() => {
          setIsPelaksanaMobileMode(true);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('mode', 'pelaksana');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />

      {/* Right Shell: Top Header + Main Content + Footer */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <Header
          user={user}
          currentTab={currentTab}
          onLogout={handleLogout}
          onSwitchRole={(role) => setUser({ ...user, role })}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenProfile={() => handleTabSelect('profil')}
        />

        {/* Main Viewport Content */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {databaseSaveError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              <span>Gagal menyimpan perubahan ke MySQL: {databaseSaveError}</span>
              <button
                type="button"
                onClick={() => {
                  lastSavedStateRef.current = '';
                  setDatabaseSaveAttempt((attempt) => attempt + 1);
                }}
                className="ml-3 font-semibold underline"
              >
                Coba lagi
              </button>
            </div>
          )}
          {currentTab === 'dashboard' && (
            <Dashboard
              spdList={visibleSpdList}
              pegawaiList={pegawaiList}
              unitKerjaList={unitKerjaList}
              anggaranList={anggaranList}
              currentUser={user}
              onNavigate={handleNavigate}
              onCreateSpd={() => handleTabSelect('spd')}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
            />
          )}

          {user.role !== 'pegawai' &&
            user.role !== 'ppk' &&
            user.role !== 'bendahara' &&
            currentTab === 'unit-kerja' && (
              <UnitKerjaManager
                unitKerjaList={unitKerjaList}
                onSaveUnitKerja={handleSaveUnitKerja}
                onDeleteUnitKerja={handleDeleteUnitKerja}
              />
            )}

          {user.role !== 'pegawai' && currentTab === 'anggaran' && (
            <AnggaranManager
              anggaranList={anggaranList}
              unitKerjaList={unitKerjaList}
              spdList={spdList}
              pejabatList={pejabatList}
              userList={userList}
              currentUser={user}
              onSaveAnggaran={handleSaveAnggaran}
              onDeleteAnggaran={handleDeleteAnggaran}
            />
          )}

          {user.role !== 'pegawai' && user.role !== 'operator' && currentTab === 'satuan-biaya' && (
            <SatuanBiayaManager
              satuanBiayaList={satuanBiayaList}
              onSaveSatuanBiaya={handleSaveSatuanBiaya}
              onDeleteSatuanBiaya={handleDeleteSatuanBiaya}
            />
          )}

          {user.role !== 'pegawai' && user.role !== 'ppk' && currentTab === 'pejabat' && (
            <PejabatManager
              pejabatList={visiblePejabatList}
              unitKerjaList={unitKerjaList}
              currentUser={user}
              onSavePejabat={handleSavePejabat}
              onDeletePejabat={handleDeletePejabat}
            />
          )}

          {user.role !== 'pegawai' &&
            user.role !== 'bendahara' &&
            currentTab === 'pegawai' && (
              <PegawaiManager
                pegawaiList={pegawaiList}
                unitKerjaList={unitKerjaList}
                currentUserRole={user.role}
                currentUser={user}
                filterState={pegawaiFilterState}
                onFilterChange={setPegawaiFilterState}
                onSavePegawai={handleSavePegawai}
                onDeletePegawai={handleDeletePegawai}
                onVerifyPegawai={handleVerifyPegawai}
              />
            )}

          {currentTab === 'spd' && (
            <SPDManager
              spdList={visibleSpdList}
              allSpdList={spdList}
              pegawaiList={pegawaiList}
              pejabatList={pejabatList}
              satuanBiayaList={satuanBiayaList}
              unitKerjaList={unitKerjaList}
              anggaranList={anggaranList}
              userList={userList}
              currentUser={user}
              filterState={spdFilterState}
              onFilterChange={setSpdFilterState}
              onSaveSpd={handleSaveSpd}
              onDeleteSpd={handleDeleteSpd}
            />
          )}

          {(user.role === 'admin' || user.role === 'ppk') && currentTab === 'verifikasi-ppk' && (
            <VerifikasiPpkManager
              spdList={visibleSpdList}
              allSpdList={spdList}
              selectedSpdId={selectedSpdId}
              currentUser={user}
              pejabatList={pejabatList}
              userList={userList}
              satuanBiayaList={satuanBiayaList}
              anggaranList={anggaranList}
              unitKerjaList={unitKerjaList}
              filterState={verifikasiPpkFilterState}
              onFilterChange={setVerifikasiPpkFilterState}
              onSaveLpjAndVerifikasi={handleSaveLpjAndVerifikasi}
              onSaveSpd={handleSaveSpd}
              onPrintDocument={(type, id) => handlePrintDocument(type, id)}
            />
          )}

          {(user.role === 'admin' || user.role === 'bendahara') &&
            currentTab === 'verifikasi-bendahara' && (
              <VerifikasiBendaharaManager
                spdList={visibleSpdList}
                allSpdList={spdList}
                selectedSpdId={selectedSpdId}
                currentUser={user}
                pejabatList={pejabatList}
                userList={userList}
                satuanBiayaList={satuanBiayaList}
                anggaranList={anggaranList}
                unitKerjaList={unitKerjaList}
                filterState={verifikasiBendaharaFilterState}
                onFilterChange={setVerifikasiBendaharaFilterState}
                onSaveLpjAndVerifikasi={handleSaveLpjAndVerifikasi}
                onSaveSpd={handleSaveSpd}
                onPrintDocument={(type, id) => handlePrintDocument(type, id)}
              />
            )}

          {currentTab === 'monitoring-spd' && (
            <MonitoringSPD
              spdList={visibleSpdList}
              unitKerjaList={unitKerjaList}
              pejabatList={pejabatList}
              userList={userList}
              currentUser={user}
              filterState={monitoringFilterState}
              onFilterChange={setMonitoringFilterState}
              onPrintSpd={(id) => handlePrintDocument('lembar1', id)}
              onPrintDoc={(docType, id) => handlePrintDocument(docType, id)}
              onOpenLaporan={(id) => handleNavigate('laporan', id)}
              onOpenVerifikasi={
                user.role !== 'operator' && user.role !== 'pegawai'
                  ? (id) => {
                      if (user.role === 'bendahara') {
                        handleNavigate('verifikasi-bendahara', id);
                      } else if (user.role === 'ppk') {
                        handleNavigate('verifikasi-ppk', id);
                      } else {
                        const target = spdList.find((s) => s.id === id);
                        const sentToBendahara =
                          Boolean(target?.keuangan?.ppkValidasiPembayaran) ||
                          target?.status === 'MENUNGGU_BENDAHARA' ||
                          target?.status === 'DISETUJUI_BENDAHARA' ||
                          target?.status === 'TERBAYAR';
                        handleNavigate(
                          sentToBendahara ? 'verifikasi-bendahara' : 'verifikasi-ppk',
                          id
                        );
                      }
                    }
                  : undefined
              }
            />
          )}

          {currentTab === 'laporan' && (
            <LaporanManager
              spdList={visibleSpdList}
              pejabatList={pejabatList}
              userList={userList}
              unitKerjaList={unitKerjaList}
              selectedSpdId={selectedSpdId}
              currentUser={user}
              filterState={laporanFilterState}
              onFilterChange={setLaporanFilterState}
              onSaveLaporan={handleSaveLaporan}
              onSaveSpd={handleSaveSpd}
              onPrintLaporan={(id) => handlePrintDocument('laporan-foto', id)}
            />
          )}

          {currentTab === 'cetak' && (
            <PrintTemplates
              spdList={visibleSpdList}
              pejabatList={pejabatList}
              userList={userList}
              unitKerjaList={unitKerjaList}
              currentUser={user}
              selectedSpdId={selectedSpdId}
              initialDocType={initialPrintDoc}
              onMarkAsPaid={handleMarkSpdPaid}
              onBack={() => handleTabSelect('monitoring-spd')}
            />
          )}

          {user.role !== 'pegawai' && user.role !== 'operator' && currentTab === 'rekapitulasi' && (
            <RekapitulasiBulanan
              spdList={visibleSpdList}
              pegawaiList={pegawaiList}
              pejabatList={pejabatList}
              userList={userList}
              unitKerjaList={unitKerjaList}
              currentUser={user}
            />
          )}

          {user.role === 'admin' && currentTab === 'manajemen-user' && (
            <UserManager
              userList={userList}
              unitKerjaList={unitKerjaList}
              pegawaiList={pegawaiList}
              onSaveUser={handleSaveUser}
              onDeleteUser={handleDeleteUser}
            />
          )}

          {user.role === 'admin' && currentTab === 'user-monitoring' && <ActiveUserMonitor />}

          {currentTab === 'profil' && (
            <ProfilUser
              user={user}
              userList={userList}
              pegawaiList={pegawaiList}
              unitKerjaList={unitKerjaList}
              onUpdateProfile={handleUpdateProfile}
              onCancel={() => handleTabSelect('dashboard')}
            />
          )}
        </main>

        {/* Minimal SaaS Footer (Always Visible) */}
        <footer className="sticky bottom-0 z-20 bg-white/95 backdrop-blur-md border-t border-teal-900/10 mt-auto py-3 no-print">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                alt="Logo Kemenag"
                className="w-7 h-7 object-contain shrink-0"
              />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-slate-800">
                  Kantor Kementerian Agama Kabupaten Lebak
                </span>
                <span aria-hidden="true" className="text-slate-300">Â·</span>
                <span>Jl. Siliwangi No. 2 Rangkasbitung, Banten 42314</span>
                <span aria-hidden="true" className="text-slate-300">Â·</span>
                <span>Created by: Tim Pengelola IT Kemenag Lebak</span>
              </div>
            </div>

          </div>
        </footer>
      </div>
      <OfflineIndicator />
    </div>
  );
}
