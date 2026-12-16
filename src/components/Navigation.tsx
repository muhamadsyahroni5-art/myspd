import React, { useState } from 'react';
import {
  LayoutDashboard,
  Database,
  Building2,
  Coins,
  Award,
  Users,
  FileSpreadsheet,
  ShieldCheck,
  FileText,
  Printer,
  BarChart3,
  Settings,
  UserCog,
  UserCircle,
  ChevronDown,
  ChevronRight,
  X,
  Activity,
  Wallet,
  PanelLeftClose,
  PanelLeftOpen,
  Smartphone,
} from 'lucide-react';
import { UserSession } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type NavTab =
  | 'dashboard'
  | 'unit-kerja'
  | 'anggaran'
  | 'satuan-biaya'
  | 'pejabat'
  | 'pegawai'
  | 'spd'
  | 'verifikasi-ppk'
  | 'verifikasi-bendahara'
  | 'monitoring-spd'
  | 'laporan'
  | 'cetak'
  | 'rekapitulasi'
  | 'user-monitoring'
  | 'manajemen-user'
  | 'profil';

interface NavigationProps {
  currentTab: NavTab;
  userRole: UserSession['role'];
  onTabChange: (tab: NavTab) => void;
  badgeCounts: {
    spdTotal: number;
    menungguVerifikasiPpk: number;
    menungguVerifikasiBendahara: number;
    pegawaiTotal: number;
    pendingPegawai?: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenMobileMode?: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  userRole,
  onTabChange,
  badgeCounts,
  mobileOpen,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
  onOpenMobileMode,
}) => {
  const [masterOpen, setMasterOpen] = useState(true);
  const [monitoringOpen, setMonitoringOpen] = useState(true);
  const [settingOpen, setSettingOpen] = useState(true);
  const isPegawaiOnly = userRole === 'pegawai';
  const isPpk = userRole === 'ppk';
  const isBendahara = userRole === 'bendahara';
  const isOperator = userRole === 'operator';

  const masterTabs: NavTab[] = ['unit-kerja', 'anggaran', 'satuan-biaya', 'pejabat', 'pegawai'];
  const monitoringTabs: NavTab[] = ['monitoring-spd', 'laporan'];
  const settingTabs: NavTab[] = ['user-monitoring', 'manajemen-user'];

  const handleSelect = (tab: NavTab) => {
    onTabChange(tab);
    onCloseMobile();
  };

  const renderSidebarContent = (isCompact: boolean) => {
    const navClass = (isActive: boolean) =>
      `w-full flex items-center ${
        isCompact ? 'justify-center px-2 py-2.5' : 'justify-between gap-2.5 px-3 py-2.5'
      } text-xs font-medium rounded-xl transition-all text-left relative ${
        isActive
          ? 'bg-gradient-to-r from-[#0d7c92] to-[#006837] text-white shadow-xs'
          : 'text-slate-600 hover:bg-teal-50/70 hover:text-slate-900'
      }`;

    const subNavClass = (isActive: boolean) =>
      `w-full flex items-center ${
        isCompact ? 'justify-center px-2 py-2' : 'justify-between gap-2 pl-8 pr-3 py-2'
      } text-xs font-medium rounded-xl transition-colors text-left ${
        isActive
          ? 'bg-teal-50/90 text-[#0c6e7f] font-semibold'
          : 'text-slate-600 hover:bg-teal-50/60 hover:text-slate-900'
      }`;

    return (
      <div className="flex flex-col h-full bg-gradient-to-b from-[#eff9f8]/92 via-white/88 to-[#f4fbf8]/92 backdrop-blur-xl border-r border-teal-900/10 shadow-xs">
        {/* Sidebar Brand Header Harmonized with Panoramic Header */}
        <div
          className={`h-20 sm:h-24 lg:h-[108px] ${
            isCompact ? 'px-2 flex-col justify-center gap-2' : 'px-4 justify-between'
          } flex items-center bg-gradient-to-br from-[#096077] via-[#0d7a92] to-[#13929b] border-b border-teal-950/20 text-white shrink-0`}
        >
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'gap-3 min-w-0'}`}>
            <div
              className={`bg-white/95 border border-white/60 ${
                isCompact ? 'p-1.5 rounded-xl w-9 h-9' : 'p-2 rounded-2xl w-11 h-11'
              } flex items-center justify-center shadow-xs shrink-0`}
            >
              <img
                src="/assets/aistudio/media_1792507912355_fb074e24_71599073.png"
                alt="Logo Kementerian Agama RI"
                className={isCompact ? 'w-5 h-5 object-contain' : 'w-7 h-7 object-contain'}
              />
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <div className="font-display text-lg font-bold tracking-tight text-white truncate leading-tight">
                  My SPD
                </div>
                <div className="text-[11px] text-teal-100/95 truncate mt-0.5">
                  Kemenag Kab. Lebak
                </div>
              </div>
            )}
          </div>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:inline-flex items-center justify-center p-1.5 text-teal-100 hover:text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-lg transition-colors shrink-0"
              title={isCompact ? 'Maximize Panel Menu Kiri' : 'Minimize Panel Menu Kiri'}
              aria-label={isCompact ? 'Maximize Panel Menu Kiri' : 'Minimize Panel Menu Kiri'}
            >
              {isCompact ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-teal-100 hover:text-white hover:bg-white/15 rounded-lg"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Menu List */}
        <div className={`flex-1 overflow-y-auto ${isCompact ? 'px-2 py-3' : 'px-3 py-4'} space-y-1.5`}>
          {/* 1. Dashboard SPD Pegawai */}
          <button
            onClick={() => handleSelect('dashboard')}
            className={navClass(currentTab === 'dashboard')}
            title="Dashboard SPD Pegawai"
          >
            <span className="flex items-center gap-2.5 truncate">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              {!isCompact && <span className="truncate">Dashboard SPD Pegawai</span>}
            </span>
          </button>

          <button
            onClick={() => handleSelect('profil')}
            className={navClass(currentTab === 'profil')}
            title="Profil User"
          >
            <span className="flex items-center gap-2.5 truncate">
              <UserCircle className="w-4 h-4 shrink-0" />
              {!isCompact && <span className="truncate">Profil User</span>}
            </span>
          </button>

          <div className="my-2 border-t-2 border-slate-300" aria-hidden="true" />

          {/* 2. Master Data */}
          {!isPegawaiOnly && (
            <div className={isCompact ? 'pt-1.5 space-y-1' : 'pt-1'}>
              {!isCompact && (
                <button
                  onClick={() => setMasterOpen(!masterOpen)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    masterTabs.includes(currentTab)
                      ? 'text-[#006837] bg-emerald-50/60'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Database className="w-4 h-4 shrink-0" />
                    <span>Master Data</span>
                  </span>
                  {masterOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
              )}

              {(isCompact || masterOpen) && (
                <div className={isCompact ? 'space-y-1' : 'mt-1 space-y-1'}>
                  {!isPpk && !isBendahara && (
                    <button
                      onClick={() => handleSelect('unit-kerja')}
                      className={subNavClass(currentTab === 'unit-kerja')}
                      title="Data Unit Kerja"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Building2 className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                        {!isCompact && <span className="truncate">Data Unit Kerja</span>}
                      </span>
                    </button>
                  )}

                  {!isOperator && (
                    <button
                      onClick={() => handleSelect('anggaran')}
                      className={subNavClass(currentTab === 'anggaran')}
                      title="Data Anggaran Satker"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Wallet className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                        {!isCompact && <span className="truncate">Data Anggaran Satker</span>}
                      </span>
                    </button>
                  )}

                  {!isOperator && (
                    <button
                      onClick={() => handleSelect('satuan-biaya')}
                      className={subNavClass(currentTab === 'satuan-biaya')}
                      title="Satuan Biaya Perjalanan"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Coins className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                        {!isCompact && <span className="truncate">Satuan Biaya Perjalanan</span>}
                      </span>
                    </button>
                  )}

                  {!isPpk && (
                    <button
                      onClick={() => handleSelect('pejabat')}
                      className={subNavClass(currentTab === 'pejabat')}
                      title="Pejabat Perbendaharaan"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Award className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                        {!isCompact && <span className="truncate">Pejabat Perbendaharaan</span>}
                      </span>
                    </button>
                  )}

                  {!isBendahara && (
                    <button
                      onClick={() => handleSelect('pegawai')}
                      className={subNavClass(currentTab === 'pegawai')}
                      title={`Data Pegawai (${badgeCounts.pegawaiTotal})`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Users className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                        {!isCompact && <span className="truncate">Data Pegawai</span>}
                      </span>
                      {!isCompact && (
                        <span className="flex items-center gap-1">
                          {(badgeCounts.pendingPegawai ?? 0) > 0 && (
                            <span
                              className="text-[10px] font-mono bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded"
                              title="Pegawai baru menunggu aktivasi (Admin / Operator Unit Kerja)"
                            >
                              {badgeCounts.pendingPegawai} baru
                            </span>
                          )}
                          <span className="text-[10px] font-mono bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                            {badgeCounts.pegawaiTotal}
                          </span>
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. Perjalanan Dinas (SPD) */}
          <button
            onClick={() => handleSelect('spd')}
            className={navClass(currentTab === 'spd')}
            title={`Perjalanan Dinas (SPD) — ${badgeCounts.spdTotal}`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              {!isCompact && <span className="truncate">Perjalanan Dinas (SPD)</span>}
            </span>
            {!isCompact && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                  currentTab === 'spd'
                    ? 'bg-yellow-400 text-slate-900 font-bold'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {badgeCounts.spdTotal}
              </span>
            )}
          </button>

          {/* 4. Verifikasi & Validasi Terpisah per Kewenangan (PPK & Bendahara) */}
          {!isPegawaiOnly && !isOperator && !isBendahara && (
            <button
              onClick={() => handleSelect('verifikasi-ppk')}
              className={navClass(currentTab === 'verifikasi-ppk')}
              title={`Verifikasi & Validasi PPK${badgeCounts.menungguVerifikasiPpk > 0 ? ` (${badgeCounts.menungguVerifikasiPpk})` : ''}`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                {!isCompact && <span className="truncate">Verifikasi & Validasi PPK</span>}
              </span>
              {!isCompact && badgeCounts.menungguVerifikasiPpk > 0 && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    currentTab === 'verifikasi-ppk'
                      ? 'bg-yellow-400 text-slate-900 font-bold'
                      : 'bg-amber-100 text-amber-800 font-bold'
                  }`}
                >
                  {badgeCounts.menungguVerifikasiPpk}
                </span>
              )}
            </button>
          )}

          {!isPegawaiOnly && !isOperator && !isPpk && (
            <button
              onClick={() => handleSelect('verifikasi-bendahara')}
              className={navClass(currentTab === 'verifikasi-bendahara')}
              title={`Verifikasi & Validasi Bendahara${badgeCounts.menungguVerifikasiBendahara > 0 ? ` (${badgeCounts.menungguVerifikasiBendahara})` : ''}`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Wallet className="w-4 h-4 shrink-0" />
                {!isCompact && <span className="truncate">Verifikasi & Validasi Bendahara</span>}
              </span>
              {!isCompact && badgeCounts.menungguVerifikasiBendahara > 0 && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    currentTab === 'verifikasi-bendahara'
                      ? 'bg-yellow-400 text-slate-900 font-bold'
                      : 'bg-sky-100 text-sky-800 font-bold'
                  }`}
                >
                  {badgeCounts.menungguVerifikasiBendahara}
                </span>
              )}
            </button>
          )}

          {/* 5. Monitoring SPD, Laporan & Foto */}
          <div className={isCompact ? 'pt-1.5 border-t border-slate-200/70 space-y-1' : 'pt-1'}>
            {!isCompact && (
              <button
                onClick={() => setMonitoringOpen(!monitoringOpen)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  monitoringTabs.includes(currentTab)
                    ? 'text-[#006837] bg-emerald-50/60'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">Monitoring SPD, Laporan & Foto</span>
                </span>
                {monitoringOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>
            )}

            {(isCompact || monitoringOpen) && (
              <div className={isCompact ? 'space-y-1' : 'mt-1 space-y-1'}>
                <button
                  onClick={() => handleSelect('monitoring-spd')}
                  className={subNavClass(currentTab === 'monitoring-spd')}
                  title="Monitoring SPD"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Activity className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                    {!isCompact && <span className="truncate">Monitoring SPD</span>}
                  </span>
                </button>
                <button
                  onClick={() => handleSelect('laporan')}
                  className={subNavClass(currentTab === 'laporan')}
                  title="Laporan & Foto"
                >
                  <span className="flex items-center gap-2 truncate">
                    <FileText className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                    {!isCompact && <span className="truncate">Laporan & Foto</span>}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* 6. Cetak Dokumen */}
          {!isPegawaiOnly && !isOperator && (
            <button
              onClick={() => handleSelect('cetak')}
              className={navClass(currentTab === 'cetak')}
              title="Cetak Dokumen"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Printer className="w-4 h-4 shrink-0" />
                {!isCompact && <span className="truncate">Cetak Dokumen</span>}
              </span>
            </button>
          )}

          {/* 7. Rekapitulasi Bulanan */}
          {!isPegawaiOnly && !isOperator && (
            <button
              onClick={() => handleSelect('rekapitulasi')}
              className={navClass(currentTab === 'rekapitulasi')}
              title="Rekapitulasi Bulanan"
            >
              <span className="flex items-center gap-2.5 truncate">
                <BarChart3 className="w-4 h-4 shrink-0" />
                {!isCompact && <span className="truncate">Rekapitulasi Bulanan</span>}
              </span>
            </button>
          )}

          {!isPegawaiOnly && !isOperator && (
            <div className="my-2 border-t-2 border-slate-300" aria-hidden="true" />
          )}

          {/* 8. Setting & Manajemen (Group) */}
          {!isPegawaiOnly && !isPpk && !isBendahara && !isOperator && (
            <div className="pt-1">
              {!isCompact && (
                <button
                  onClick={() => setSettingOpen(!settingOpen)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    settingTabs.includes(currentTab)
                      ? 'text-[#006837] bg-emerald-50/60'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>Setting & Manajemen</span>
                  </span>
                  {settingOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
              )}

              {(isCompact || settingOpen) && (
                <div className={isCompact ? 'space-y-1' : 'mt-1 space-y-1'}>
                  <button
                    onClick={() => handleSelect('user-monitoring')}
                    className={subNavClass(currentTab === 'user-monitoring')}
                    title="Monitoring User Aktif"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Activity className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                      {!isCompact && <span className="truncate">Monitoring User Aktif</span>}
                    </span>
                  </button>
                  <button
                    onClick={() => handleSelect('manajemen-user')}
                    className={subNavClass(currentTab === 'manajemen-user')}
                    title="Manajemen User"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <UserCog className={isCompact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                      {!isCompact && <span className="truncate">Manajemen User</span>}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mode HP Pelaksana */}
          {onOpenMobileMode && (
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenMobileMode();
              }}
              className={`w-full flex items-center ${
                isCompact ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
              } text-xs font-semibold text-emerald-800 bg-emerald-50/90 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-colors mt-2`}
              title="Buka Mode HP Pelaksana SPD"
            >
              <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
              {!isCompact && <span className="truncate">Mode HP Pelaksana</span>}
            </button>
          )}

          <div className={isCompact ? 'flex justify-center mt-1' : 'mt-1'}>
            <PWAInstallButton
              variant={isCompact ? 'header' : 'card'}
              label={isCompact ? '' : 'Install App'}
            />
          </div>
        </div>

        {/* Footer Note inside Sidebar */}
        <div
          className={`${
            isCompact ? 'px-2 py-2.5 text-center' : 'px-4 py-3'
          } border-t border-slate-200/80 text-[11px] text-slate-500`}
        >
          {isCompact ? (
            <div
              className="font-mono font-bold text-[10px] text-[#006837]"
              title="Kantor Kemenag Kab. Lebak"
            >
              SPD
            </div>
          ) : (
            <>
              <div className="font-semibold text-slate-700">Kantor Kemenag Kab. Lebak</div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside
        className={`hidden lg:block ${
          collapsed ? 'w-[76px]' : 'w-68'
        } shrink-0 sticky top-0 h-screen z-30 no-print transition-all duration-200`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};
