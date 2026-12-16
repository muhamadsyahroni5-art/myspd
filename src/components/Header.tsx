import React from 'react';
import { UserSession } from '../types';
import { NavTab } from './Navigation';
import { User, LogOut, ShieldCheck, Menu } from 'lucide-react';

interface HeaderProps {
  user: UserSession;
  currentTab: NavTab;
  onLogout: () => void;
  onSwitchRole: (role: UserSession['role']) => void;
  onOpenMobileMenu: () => void;
  onOpenProfile: () => void;
}

const TAB_TITLES: Record<NavTab, { group: string; title: string }> = {
  dashboard: { group: 'Beranda', title: 'Dashboard SPD Pegawai' },
  'unit-kerja': { group: 'Master Data', title: 'Data Unit Kerja' },
  anggaran: { group: 'Master Data', title: 'Data Anggaran Satker' },
  'satuan-biaya': { group: 'Master Data', title: 'Satuan Biaya Perjalanan' },
  pejabat: { group: 'Master Data', title: 'Pejabat Perbendaharaan' },
  pegawai: { group: 'Master Data', title: 'Data Pegawai ASN' },
  spd: { group: 'Transaksi', title: 'Perjalanan Dinas (SPD)' },
  'verifikasi-ppk': { group: 'Keuangan & LPJ', title: 'Verifikasi & Validasi PPK' },
  'verifikasi-bendahara': { group: 'Keuangan & LPJ', title: 'Verifikasi & Validasi Bendahara' },
  'monitoring-spd': { group: 'Monitoring SPD, Laporan & Foto', title: 'Monitoring SPD' },
  laporan: { group: 'Monitoring SPD, Laporan & Foto', title: 'Laporan & Foto Dokumentasi' },
  cetak: { group: 'Pelaporan', title: 'Cetak Dokumen' },
  rekapitulasi: { group: 'Pelaporan', title: 'Rekapitulasi Bulanan' },
  'user-monitoring': { group: 'Setting & Manajemen', title: 'Monitoring User Aktif' },
  'manajemen-user': { group: 'Setting & Manajemen', title: 'Manajemen User' },
  profil: { group: 'Akun', title: 'Profil User' },
};

export const Header: React.FC<HeaderProps> = ({
  user,
  currentTab,
  onLogout,
  onSwitchRole,
  onOpenMobileMenu,
  onOpenProfile,
}) => {
  const breadcrumb = TAB_TITLES[currentTab];

  return (
    <header className="relative h-20 sm:h-24 lg:h-[108px] sticky top-0 z-20 overflow-hidden border-b border-emerald-950/20 shadow-xs no-print bg-[#0b5d54]">
      {/* Panoramic Background Image */}
      <img
        src="/assets/aistudio/header_SPD_907a17ef.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-left select-none pointer-events-none"
      />

      {/* Subtle Scrim for Aesthetic Depth & Contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-emerald-950/10 via-transparent to-emerald-950/55 pointer-events-none"
      />

      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[42%] bg-[linear-gradient(90deg,#138b98_0%,#138b98_72%,transparent_100%)] pointer-events-none"
      />

      {/* Foreground Header Controls */}
      <div className="relative z-10 h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle (leaves left banner text clear on desktop) */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-950/80 text-white border border-white/25 backdrop-blur-md shadow-sm transition-colors"
            aria-label="Buka Menu Samping"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Right: Frosted Glass Bento Control Bar */}
        <div className="flex items-center gap-2.5 sm:gap-3 bg-slate-950/55 backdrop-blur-md border border-white/20 rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2 shadow-lg text-white max-w-full">
          {/* Active Page Breadcrumb */}
          <div className="hidden sm:flex flex-col min-w-0 max-w-[145px] xl:max-w-[215px]">
            <span className="text-[10px] font-medium text-emerald-200/90 truncate">
              {breadcrumb.group}
            </span>
            <h1 className="font-display font-bold text-xs sm:text-sm text-white truncate tracking-tight">
              {breadcrumb.title}
            </h1>
          </div>

          <div className="hidden sm:block h-8 w-px bg-white/20 shrink-0" aria-hidden="true" />

          {/* User Info & Role Switcher */}
          <div className="hidden md:flex flex-col text-right shrink-0 max-w-[210px] xl:max-w-none">
            <div className="flex items-center justify-end gap-1.5 min-w-0">
              <span className="font-semibold text-xs text-white truncate" title={user.nama}>
                {user.nama}
              </span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            </div>
            <div className="text-[11px] text-slate-200/90 flex items-center justify-end gap-2 mt-0.5">
              <span className="font-mono tabular-nums">NIP. {user.nip}</span>
            </div>
          </div>

          <div className="hidden sm:flex items-center shrink-0">
            {user.role === 'pegawai' ? (
              <span className="text-[11px] font-medium text-emerald-300 whitespace-nowrap">Pegawai ASN</span>
            ) : user.role === 'operator' ? (
              <span className="text-[11px] font-medium text-sky-200 whitespace-nowrap">
                Operator &middot; {user.kodeSatker || '416610'}
              </span>
            ) : user.role === 'ppk' ? (
              <span className="text-[11px] font-medium text-indigo-200 whitespace-nowrap">
                PPK Satker &middot; {user.kodeSatker || '416610'}
              </span>
            ) : user.role === 'bendahara' ? (
              <span className="text-[11px] font-medium text-amber-200 whitespace-nowrap">
                Bendahara &middot; {user.kodeSatker || '416610'}
              </span>
            ) : (
              <select
                aria-label="Pilih Role Pengguna"
                value={user.role}
                onChange={(e) => onSwitchRole(e.target.value as UserSession['role'])}
                className="bg-white/15 hover:bg-white/25 text-white text-[11px] font-medium rounded-lg px-2 py-1 border border-white/25 focus:outline-none focus:ring-1 focus:ring-emerald-300 cursor-pointer"
              >
                <option value="admin" className="text-slate-900 bg-white">
                  Admin Pengelola
                </option>
                <option value="operator" className="text-slate-900 bg-white">
                  Operator
                </option>
                <option value="ppk" className="text-slate-900 bg-white">
                  PPK Satker
                </option>
                <option value="bendahara" className="text-slate-900 bg-white">
                  Bendahara
                </option>
                <option value="pegawai" className="text-slate-900 bg-white">
                  Pegawai ASN
                </option>
              </select>
            )}
          </div>

          <button
            onClick={onOpenProfile}
            title="Lihat Profil User"
            className="w-9 h-9 rounded-xl bg-emerald-500/85 hover:bg-emerald-500 text-white border border-white/25 flex items-center justify-center font-bold transition-colors shrink-0"
          >
            <User className="w-4 h-4" />
          </button>

          <button
            onClick={onLogout}
            title="Keluar dari Aplikasi"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-red-500/85 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>
    </header>
  );
};
