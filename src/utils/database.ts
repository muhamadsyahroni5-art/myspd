import { PersistentAppState } from './storage';

const API_URL = 'php-mysql/app_state.php';

interface ApiResponse {
  data: PersistentAppState | null;
}

export class DatabaseApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DatabaseApiError';
    this.status = status;
  }
}

function isAppState(value: unknown): value is PersistentAppState {
  if (!value || typeof value !== 'object') return false;

  const state = value as Record<string, unknown>;
  return [
    'unitKerja',
    'anggaran',
    'pegawai',
    'pejabat',
    'satuanBiaya',
    'perjalananDinas',
    'users',
  ].every((key) => Array.isArray(state[key]));
}

async function request(
  method: 'GET' | 'POST' | 'PUT',
  payload?: PersistentAppState
): Promise<ApiResponse> {
  const response = await fetch(API_URL, {
    method,
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify({ data: payload }) : undefined,
    cache: 'no-store',
    credentials: 'same-origin',
  });

  let result: ApiResponse & { error?: string };
  try {
    result = await response.json();
  } catch {
    throw new DatabaseApiError(
      `Respons server database tidak valid (HTTP ${response.status}).`,
      response.status
    );
  }

  if (!response.ok) {
    throw new DatabaseApiError(
      result.error || `Permintaan database gagal (HTTP ${response.status}).`,
      response.status
    );
  }
  if (result.data !== null && !isAppState(result.data)) {
    throw new DatabaseApiError('Struktur data yang diterima dari database tidak sesuai.', 500);
  }

  return result;
}

/**
 * Muat seluruh state aplikasi dari tabel relasional MySQL.
 * Wajib dipanggil setelah login karena endpoint data dilindungi sesi server.
 */
export async function loadAppState(): Promise<PersistentAppState> {
  const response = await request('GET');
  if (!response.data) {
    throw new DatabaseApiError(
      'Database belum berisi data. Import database_sim_spd_kemenag_lebak.sql terlebih dahulu.',
      404
    );
  }
  return response.data;
}

let pendingWrite: Promise<void> = Promise.resolve();

export function saveAppState(state: PersistentAppState): Promise<void> {
  const write = pendingWrite.then(async () => {
    const result = await request('PUT', state);
    if (!result.data) throw new Error('Server tidak mengonfirmasi penyimpanan database.');
  });

  pendingWrite = write.then(
    () => undefined,
    () => undefined
  );
  return write;
}
