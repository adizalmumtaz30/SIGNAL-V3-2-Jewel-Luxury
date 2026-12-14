import type { AppState } from '../domain/types';

export type WorkspaceSliceName = 'attendance' | 'persuratan';

export interface RemoteWorkspaceResult {
  configured: boolean;
  exists: boolean;
  state: AppState | null;
  updatedAt: string | null;
  sliceUpdatedAt?: Partial<Record<WorkspaceSliceName, string | null>>;
  error?: string;
}

export interface RemoteSaveOptions {
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
  syncSlices?: boolean;
}

export interface RemoteSaveResult {
  ok: boolean;
  configured: boolean;
  updatedAt?: string;
  sliceUpdatedAt?: Partial<Record<WorkspaceSliceName, string | null>>;
  conflict?: boolean;
  serverUpdatedAt?: string | null;
  error?: string;
}

export function extractWorkspaceSlice(
  state: AppState,
  slice: WorkspaceSliceName,
): Record<string, unknown> {
  if (slice === 'attendance') {
    return {
      attendance: state.attendance ?? [],
      holidays: state.holidays ?? [],
    };
  }
  return {
    documents: state.documents ?? [],
    documentVersions: state.documentVersions ?? [],
    documentAttachments: state.documentAttachments ?? [],
    intakeDrafts: state.intakeDrafts ?? [],
    customTemplates: state.customTemplates ?? [],
    templatePreferences: state.templatePreferences ?? {},
  };
}

export function diffWorkspaceDomains(
  prev: AppState | null,
  next: AppState,
): { coreChanged: boolean; attendanceChanged: boolean; persuratanChanged: boolean } {
  if (!prev) {
    return { coreChanged: true, attendanceChanged: true, persuratanChanged: true };
  }
  const attendanceChanged =
    prev.attendance !== next.attendance ||
    prev.holidays !== next.holidays;

  const persuratanChanged =
    prev.documents !== next.documents ||
    prev.documentVersions !== next.documentVersions ||
    prev.documentAttachments !== next.documentAttachments ||
    prev.intakeDrafts !== next.intakeDrafts ||
    prev.customTemplates !== next.customTemplates ||
    prev.templatePreferences !== next.templatePreferences;

  const coreChanged =
    prev.schemaVersion !== next.schemaVersion ||
    prev.dataMode !== next.dataMode ||
    prev.settings !== next.settings ||
    prev.classes !== next.classes ||
    prev.teachers !== next.teachers ||
    prev.subjects !== next.subjects ||
    prev.requirements !== next.requirements ||
    prev.slots !== next.slots ||
    prev.draft !== next.draft ||
    prev.activeSchedule !== next.activeSchedule ||
    prev.candidates !== next.candidates ||
    prev.history !== next.history ||
    prev.teacherAssignments !== next.teacherAssignments ||
    prev.lastBackupAt !== next.lastBackupAt;

  return { coreChanged, attendanceChanged, persuratanChanged };
}

export function isTestRuntime(): boolean {
  if (typeof window === 'undefined') return true;
  const metaEnv = (import.meta as { env?: { MODE?: string } }).env;
  if (metaEnv?.MODE === 'test') return true;
  const procEnv = (globalThis as { process?: { env?: { VITEST?: string } } }).process?.env;
  if (procEnv?.VITEST) return true;
  return !window.location?.origin || window.location.origin === 'null';
}

const NEON_WRITE_TIMEOUT_MS = 15_000;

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
      sliceUpdatedAt: data.sliceUpdatedAt,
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
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), NEON_WRITE_TIMEOUT_MS)
      : null;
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
        syncSlices: Boolean(options?.syncSlices),
      }),
      signal: controller?.signal,
    });
    const data = (await response.json().catch(() => ({}))) as Partial<RemoteSaveResult>;
    return {
      ok: response.ok && Boolean(data.ok),
      configured: Boolean(data.configured),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
      sliceUpdatedAt: data.sliceUpdatedAt,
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
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      configured: false,
      error: isAbort
        ? 'Waktu simpan ke database Neon PostgreSQL habis. Periksa koneksi lalu coba lagi.'
        : err instanceof Error
          ? err.message
          : 'Koneksi ke server database Neon PostgreSQL terputus.',
    };
  } finally {
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
    }
  }
}

export async function pushWorkspaceSliceToNeon(
  slice: WorkspaceSliceName,
  payload: Record<string, unknown>,
  options?: Omit<RemoteSaveOptions, 'syncSlices'>,
): Promise<RemoteSaveResult | null> {
  if (!canUseBackendSync()) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), NEON_WRITE_TIMEOUT_MS)
      : null;
  try {
    const response = await fetch(`/api/workspace/slice/${slice}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        payload,
        expectedUpdatedAt: options?.expectedUpdatedAt ?? null,
        forceOverwrite: Boolean(options?.forceOverwrite),
      }),
      signal: controller?.signal,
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
          ? `Gagal menyimpan slice '${slice}' ke database Neon PostgreSQL (HTTP ${response.status}).`
          : undefined,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      configured: false,
      error: isAbort
        ? `Waktu simpan slice '${slice}' ke Neon PostgreSQL habis. Periksa koneksi lalu coba lagi.`
        : err instanceof Error
          ? err.message
          : 'Koneksi ke server database Neon PostgreSQL terputus.',
    };
  } finally {
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
    }
  }
}
