import { UserSession } from '../types';

export interface ActiveUserSession {
  id: string;
  username: string;
  nama: string;
  role: string;
  kodeSatker: string;
  unitKerja: string;
  loginAt: string;
  lastSeenAt: string;
}

export class UserPresenceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'UserPresenceError';
    this.status = status;
  }
}

const PRESENCE_API_URL = 'php-mysql/app_state.php?resource=presence';
const STATE_API_URL = 'php-mysql/app_state.php';

async function requestJson<T>(
  url: string,
  method: 'GET' | 'POST',
  payload?: Record<string, unknown>
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
    cache: 'no-store',
    credentials: 'same-origin',
  });

  let result: { error?: string } & Record<string, unknown>;
  try {
    result = await response.json();
  } catch {
    throw new UserPresenceError(
      `Respons server tidak valid (HTTP ${response.status}).`,
      response.status
    );
  }

  if (!response.ok) {
    throw new UserPresenceError(
      typeof result.error === 'string'
        ? result.error
        : `Permintaan ke server gagal (HTTP ${response.status}).`,
      response.status
    );
  }

  return result as T;
}

async function requestPresence<T>(
  method: 'GET' | 'POST',
  action: string,
  payload?: Record<string, string>
): Promise<T> {
  const url = `${PRESENCE_API_URL}&action=${encodeURIComponent(action)}`;
  return requestJson<T>(url, method, payload);
}

function isUserSession(value: unknown): value is UserSession {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Record<string, unknown>;
  return (
    typeof profile.username === 'string' &&
    typeof profile.nama === 'string' &&
    typeof profile.nip === 'string' &&
    typeof profile.role === 'string' &&
    typeof profile.jabatan === 'string'
  );
}

/**
 * Login divalidasi di server (bcrypt + PHP session). Profil yang dikembalikan
 * server dipakai langsung sebagai sesi React — tidak ada password di browser.
 */
export async function startUserPresence(username: string, password: string): Promise<UserSession> {
  const result = await requestPresence<{ ok: boolean; user?: unknown }>('POST', 'login', {
    username,
    password,
  });
  if (!isUserSession(result.user)) {
    throw new UserPresenceError('Server tidak mengirim profil pengguna yang valid.', 500);
  }
  return result.user;
}

/**
 * Pulihkan sesi login dari PHP session di server saat halaman dimuat ulang.
 */
export async function getServerSession(): Promise<UserSession | null> {
  const result = await requestPresence<{ user: unknown }>('GET', 'session');
  if (result.user === null || result.user === undefined) {
    return null;
  }
  if (!isUserSession(result.user)) {
    throw new UserPresenceError('Format profil sesi dari server tidak valid.', 500);
  }
  return result.user;
}

export async function refreshUserPresence(): Promise<void> {
  await requestPresence<{ ok: boolean }>('POST', 'heartbeat');
}

export async function stopUserPresence(): Promise<void> {
  await requestPresence<{ ok: boolean }>('POST', 'logout');
}

export async function getActiveUserSessions(): Promise<ActiveUserSession[]> {
  const result = await requestPresence<{ users: ActiveUserSession[] }>('GET', 'list');
  if (!Array.isArray(result.users)) {
    throw new UserPresenceError('Format daftar user aktif dari server tidak valid.', 500);
  }
  return result.users;
}

export interface PublicUnitOption {
  nama: string;
  kodeSatker: string;
}

/**
 * Unit kerja minimal untuk form registrasi publik (tanpa data sensitif).
 */
export async function getPublicUnitOptions(): Promise<PublicUnitOption[]> {
  const result = await requestJson<{ units: PublicUnitOption[] }>(
    `${STATE_API_URL}?resource=units`,
    'GET'
  );
  if (!Array.isArray(result.units)) {
    throw new UserPresenceError('Format daftar unit kerja dari server tidak valid.', 500);
  }
  return result.units;
}

export interface PegawaiRegistrationInput {
  nama: string;
  nip: string;
  password: string;
  jabatan: string;
  unitKerja: string;
  kodeSatker?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  pangkatGolongan?: string;
  email?: string;
  telepon?: string;
}

/**
 * Registrasi pegawai baru di server. Akun selalu berstatus "Menunggu Aktivasi".
 */
export async function registerPegawai(input: PegawaiRegistrationInput): Promise<string> {
  const result = await requestJson<{ ok: boolean; username?: string }>(
    `${STATE_API_URL}?resource=register`,
    'POST',
    { ...input }
  );
  if (typeof result.username !== 'string' || result.username === '') {
    throw new UserPresenceError('Server tidak mengonfirmasi username hasil registrasi.', 500);
  }
  return result.username;
}
