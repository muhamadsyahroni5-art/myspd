import React, { useEffect, useState } from 'react';
import { Activity, Clock3, RefreshCw, Users } from 'lucide-react';
import { ActiveUserSession, getActiveUserSessions } from '../utils/userPresence';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

const formatDateTime = (value: string) => {
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};

const roleLabel: Record<string, string> = {
  admin: 'Admin Pengelola',
  operator: 'Operator',
  ppk: 'PPK',
  bendahara: 'Bendahara',
  pegawai: 'Pegawai ASN',
};

export const ActiveUserMonitor: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [activeUsers, setActiveUsers] = useState<ActiveUserSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!isOnline) {
      setError('Koneksi jaringan tidak tersedia. Daftar user aktif memerlukan koneksi ke server.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    let active = true;
    let inFlight = false;

    const loadActiveUsers = async () => {
      if (inFlight) return;
      inFlight = true;
      setRefreshing(true);

      try {
        const users = await getActiveUserSessions();
        if (!active) return;
        setActiveUsers(users);
        setLastUpdated(new Date().toISOString());
        setError('');
      } catch (loadError) {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Gagal memuat daftar user aktif.'
        );
      } finally {
        inFlight = false;
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void loadActiveUsers();
    const timer = window.setInterval(() => void loadActiveUsers(), 30_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isOnline, refreshKey]);

  return (
    <div className="space-y-5">
      <div className="bento-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-emerald-700">
            <Activity className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wide">Setting &amp; Manajemen</span>
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 mt-1">
            Monitoring User Aktif
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Daftar sesi yang mengakses aplikasi dalam 90 detik terakhir. Diperbarui otomatis setiap 30 detik.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((key) => key + 1)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Perbarui
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bento-card p-4 flex items-center gap-3">
          <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Sesi Aktif</div>
            <div className="text-2xl font-bold text-slate-900">{activeUsers.length}</div>
          </div>
        </div>
        <div className="bento-card p-4 flex items-center gap-3">
          <div className="rounded-xl bg-sky-50 p-2.5 text-sky-700">
            <Clock3 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Pembaruan Terakhir</div>
            <div className="text-sm font-semibold text-slate-900">
              {lastUpdated ? formatDateTime(lastUpdated) : 'Belum ada data'}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </div>
      )}

      <div className="bento-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">Sesi yang Sedang Aktif</h3>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            {activeUsers.length} sesi
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">Memuat daftar user aktif...</div>
        ) : activeUsers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada user aktif yang tercatat.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nama / Username</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Satker / Unit Kerja</th>
                  <th className="px-4 py-3 font-semibold">Login Sejak</th>
                  <th className="px-4 py-3 font-semibold">Aktivitas Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeUsers.map((session) => (
                  <tr key={session.id} className="text-slate-700">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{session.nama}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">{session.username}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-teal-50 px-2 py-1 font-semibold text-teal-800">
                        {roleLabel[session.role] || session.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div>{session.kodeSatker || '-'}</div>
                      <div className="mt-0.5 text-slate-500">{session.unitKerja || '-'}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(session.loginAt)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        {formatDateTime(session.lastSeenAt)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
