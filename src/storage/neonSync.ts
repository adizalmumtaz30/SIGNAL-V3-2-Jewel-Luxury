import type { AppState } from '../domain/types';

export interface RemoteWorkspaceResult {
  configured: boolean;
  exists: boolean;
  state: AppState | null;
  updatedAt: string | null;
  error?: string;
}

export interface RemoteSaveOptions {
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
}

export interface RemoteSaveResult {
  ok: boolean;
  configured: boolean;
  updatedAt?: string;
  conflict?: boolean;
  serverUpdatedAt?: string | null;
  error?: string;
}

export function isTestRuntime(): boolean {
  if (typeof window === 'undefined') return true;
  const metaEnv = (import.meta as { env?: { MODE?: string } }).env;
  if (metaEnv?.MODE === 'test') return true;
  const procEnv = (globalThis as { process?: { env?: { VITEST?: string } } }).process?.env;
  if (procEnv?.VITEST) return true;
  return !window.location?.origin || window.location.origin === 'null';
}

function canUseBackendSync(): boolean {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  if (isTestRuntime()) return false;
  return Boolean(window.location?.origin && window.location.origin !== 'null');
}

export async function fetchWorkspaceFromNeon(): Promise<RemoteWorkspaceResult | null> {
  if (!canUseBackendSync()) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), 8000)
      : null;
  try {
    const response = await fetch('/api/workspace', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    const data = (await response.json().catch(() => ({}))) as Partial<RemoteWorkspaceResult>;
    if (!response.ok) {
      return {
        configured: Boolean(data.configured),
        exists: false,
        state: null,
        updatedAt: null,
        error:
          typeof data.error === 'string' && data.error.trim()
            ? data.error
            : `Gagal memuat data dari Neon PostgreSQL (HTTP ${response.status}).`,
      };
    }
    return {
      configured: Boolean(data.configured),
      exists: Boolean(data.exists),
      state: (data.state as AppState | null) ?? null,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      error: typeof data.error === 'string' ? data.error : undefined,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      configured: false,
      exists: false,
      state: null,
      updatedAt: null,
      error: isAbort
        ? 'Waktu muat koneksi Neon PostgreSQL habis. Menampilkan dataset sementara di memori.'
        : err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke endpoint database Neon PostgreSQL.',
    };
  } finally {
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
    }
  }
}

export async function pushWorkspaceToNeon(
  state: AppState,
  options?: RemoteSaveOptions,
): Promise<RemoteSaveResult | null> {
  if (!canUseBackendSync()) return null;
  try {
    const response = await fetch('/api/workspace', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        state,
        expectedUpdatedAt: options?.expectedUpdatedAt ?? null,
        forceOverwrite: Boolean(options?.forceOverwrite),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as Partial<RemoteSaveResult>;
    return {
      ok: response.ok && Boolean(data.ok),
      configured: Boolean(data.configured),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
      conflict: response.status === 409 || Boolean(data.conflict),
      serverUpdatedAt: typeof data.serverUpdatedAt === 'string' ? data.serverUpdatedAt : null,
      error:
        typeof data.error === 'string' && data.error.trim()
          ? data.error
          : !response.ok
          ? `Gagal menyimpan ke database Neon PostgreSQL (HTTP ${response.status}).`
          : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      configured: false,
      error:
        err instanceof Error
          ? err.message
          : 'Koneksi ke server database Neon PostgreSQL terputus.',
    };
  }
}
