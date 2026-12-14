import type {
  CardKind,
  CardProjectRecord,
  CardTemplateRecord,
  InstitutionProfile,
  PhotoCrop,
  RosterParseResultItem,
  StudentRecord,
  StudentStatus,
} from '../domain/cards/types';

// Strict Neon-only storage for Student Master, Institution Profiles, Card Templates & Card Projects.
// Never stores student data in localStorage, sessionStorage, or IndexedDB.

const NEON_API_TIMEOUT_MS = 20_000;

async function requestJson<T extends { error?: string }>(
  url: string,
  init: RequestInit | undefined,
  fallbackError: (status: number) => string,
  timeoutMs = NEON_API_TIMEOUT_MS
): Promise<{ res: Response; data: T }> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Koneksi ke server Neon melebihi batas waktu. Periksa jaringan lalu coba lagi.', {
        cause: err,
      });
    }
    throw new Error('Gagal terhubung ke server Neon PostgreSQL.', { cause: err });
  } finally {
    globalThis.clearTimeout(timer);
  }

  let data: T | null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new Error(data?.error || fallbackError(res.status));
  }
  if (!data || typeof data !== 'object') {
    throw new Error(fallbackError(res.status));
  }
  return { res, data };
}

export async function fetchStudentsFromNeon(): Promise<{
  configured: boolean;
  students: StudentRecord[];
  error?: string;
}> {
  const { data } = await requestJson<{
    configured?: boolean;
    students?: StudentRecord[];
    error?: string;
  }>('/api/students', undefined, (s) => `Gagal memuat data siswa (${s}).`);
  return {
    configured: Boolean(data.configured),
    students: Array.isArray(data.students) ? data.students : [],
    error: data.error,
  };
}

export async function saveStudentToNeon(
  student: Partial<StudentRecord> & { fullName: string }
): Promise<StudentRecord> {
  const { res, data } = await requestJson<{ student?: StudentRecord; error?: string }>(
    '/api/students',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student }),
    },
    (s) => `Gagal menyimpan siswa ke Neon (${s}).`
  );
  if (!data.student) {
    throw new Error(data.error || `Gagal menyimpan siswa ke Neon (${res.status}).`);
  }
  return data.student;
}

export async function updateStudentPhotoCropInNeon(
  studentId: string,
  photoCrop: PhotoCrop
): Promise<StudentRecord> {
  const { res, data } = await requestJson<{ student?: StudentRecord; error?: string }>(
    `/api/students/${encodeURIComponent(studentId)}/photo-crop`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoCrop }),
    },
    (s) => `Gagal menyimpan fokus foto ke Neon (${s}).`
  );
  if (!data.student) {
    throw new Error(data.error || `Gagal menyimpan fokus foto ke Neon (${res.status}).`);
  }
  return data.student;
}

export async function bulkImportStudentsToNeon(
  students: Array<Omit<StudentRecord, 'id'> & { id?: string }>
): Promise<{ count: number; students: StudentRecord[] }> {
  const { data } = await requestJson<{
    count?: number;
    students?: StudentRecord[];
    error?: string;
  }>(
    '/api/students/bulk',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ students }),
    },
    (s) => `Gagal mengimpor siswa ke Neon (${s}).`,
    45_000
  );
  return {
    count: data.count ?? (data.students?.length ?? 0),
    students: Array.isArray(data.students) ? data.students : [],
  };
}

export async function bulkUploadStudentPhotosToNeon(
  updates: Array<{ id: string; photoDataUrl: string }>
): Promise<number> {
  const { data } = await requestJson<{ updated?: number; error?: string }>(
    '/api/students/photos/bulk',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates }),
    },
    (s) => `Gagal mengunggah foto siswa (${s}).`,
    45_000
  );
  return data.updated ?? 0;
}

export async function updateStudentsStatusInNeon(
  ids: string[],
  status: StudentStatus
): Promise<number> {
  const { data } = await requestJson<{ updated?: number; error?: string }>(
    '/api/students/status',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, status }),
    },
    (s) => `Gagal memperbarui status siswa (${s}).`
  );
  return data.updated ?? 0;
}

export async function deleteStudentsFromNeon(ids: string[]): Promise<number> {
  const { data } = await requestJson<{ deleted?: number; error?: string }>(
    '/api/students',
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    },
    (s) => `Gagal menghapus data siswa (${s}).`
  );
  return data.deleted ?? 0;
}

export async function fetchInstitutionProfileFromNeon(): Promise<{
  configured: boolean;
  profile: InstitutionProfile | null;
}> {
  const { data } = await requestJson<{
    configured?: boolean;
    profile?: InstitutionProfile | null;
    error?: string;
  }>('/api/institution-profile', undefined, (s) => `Gagal memuat profil lembaga (${s}).`);
  return {
    configured: Boolean(data.configured),
    profile: data.profile ?? null,
  };
}

export async function saveInstitutionProfileToNeon(
  profile: Omit<InstitutionProfile, 'updatedAt'>
): Promise<InstitutionProfile> {
  const { res, data } = await requestJson<{ profile?: InstitutionProfile; error?: string }>(
    '/api/institution-profile',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile }),
    },
    (s) => `Gagal menyimpan profil lembaga (${s}).`
  );
  if (!data.profile) {
    throw new Error(data.error || `Gagal menyimpan profil lembaga (${res.status}).`);
  }
  return data.profile;
}

export async function fetchCardTemplatesFromNeon(): Promise<{
  configured: boolean;
  templates: CardTemplateRecord[];
}> {
  const { data } = await requestJson<{
    configured?: boolean;
    templates?: CardTemplateRecord[];
    error?: string;
  }>('/api/card-templates', undefined, (s) => `Gagal memuat template kustom (${s}).`);
  return {
    configured: Boolean(data.configured),
    templates: Array.isArray(data.templates) ? data.templates : [],
  };
}

export async function saveCardTemplateToNeon(
  template: Omit<CardTemplateRecord, 'createdAt' | 'updatedAt'>
): Promise<CardTemplateRecord> {
  const { res, data } = await requestJson<{ template?: CardTemplateRecord; error?: string }>(
    '/api/card-templates',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template }),
    },
    (s) => `Gagal menyimpan template kustom (${s}).`
  );
  if (!data.template) {
    throw new Error(data.error || `Gagal menyimpan template kustom (${res.status}).`);
  }
  return data.template;
}

export async function deleteCardTemplateFromNeon(id: string): Promise<boolean> {
  const { data } = await requestJson<{ deleted?: boolean; error?: string }>(
    `/api/card-templates/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    (s) => `Gagal menghapus template kustom (${s}).`
  );
  return Boolean(data.deleted);
}

export async function fetchCardProjectsFromNeon(): Promise<{
  configured: boolean;
  projects: CardProjectRecord[];
}> {
  const { data } = await requestJson<{
    configured?: boolean;
    projects?: CardProjectRecord[];
    error?: string;
  }>('/api/card-projects', undefined, (s) => `Gagal memuat proyek kartu (${s}).`);
  return {
    configured: Boolean(data.configured),
    projects: Array.isArray(data.projects) ? data.projects : [],
  };
}

export async function saveCardProjectToNeon(
  project: Omit<CardProjectRecord, 'createdAt' | 'updatedAt'>
): Promise<CardProjectRecord> {
  const { res, data } = await requestJson<{ project?: CardProjectRecord; error?: string }>(
    '/api/card-projects',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project }),
    },
    (s) => `Gagal menyimpan proyek kartu (${s}).`
  );
  if (!data.project) {
    throw new Error(data.error || `Gagal menyimpan proyek kartu (${res.status}).`);
  }
  return data.project;
}

export async function deleteCardProjectFromNeon(id: string): Promise<boolean> {
  const { data } = await requestJson<{ deleted?: boolean; error?: string }>(
    `/api/card-projects/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    (s) => `Gagal menghapus proyek kartu (${s}).`
  );
  return Boolean(data.deleted);
}

export async function aiParseRosterText(
  rawText: string,
  mode: 'students' | 'committee' | 'participant',
  defaultClassName = ''
): Promise<{ items: RosterParseResultItem[]; cached?: boolean }> {
  const { data } = await requestJson<{
    items?: RosterParseResultItem[];
    cached?: boolean;
    error?: string;
  }>(
    '/api/ai/parse-roster',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText, mode, defaultClassName }),
    },
    (s) => `AI Smart Impor gagal (${s}).`,
    35_000
  );
  return {
    items: Array.isArray(data.items) ? data.items : [],
    cached: data.cached,
  };
}

export async function aiGenerateCardRules(
  cardKind: CardKind,
  eventTitle: string,
  schoolName: string
): Promise<{ rules: string[]; cached?: boolean }> {
  const { data } = await requestJson<{
    rules?: string[];
    cached?: boolean;
    error?: string;
  }>(
    '/api/ai/card-rules',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardKind, eventTitle, schoolName }),
    },
    (s) => `AI penyusun tata tertib gagal (${s}).`,
    35_000
  );
  return {
    rules: Array.isArray(data.rules) ? data.rules : [],
    cached: data.cached,
  };
}
