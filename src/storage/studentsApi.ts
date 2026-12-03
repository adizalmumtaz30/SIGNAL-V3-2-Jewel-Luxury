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

export async function fetchStudentsFromNeon(): Promise<{
  configured: boolean;
  students: StudentRecord[];
  error?: string;
}> {
  const res = await fetch('/api/students');
  const data = (await res.json()) as {
    configured?: boolean;
    students?: StudentRecord[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Gagal memuat data siswa (${res.status}).`);
  }
  return {
    configured: Boolean(data.configured),
    students: Array.isArray(data.students) ? data.students : [],
    error: data.error,
  };
}

export async function saveStudentToNeon(
  student: Partial<StudentRecord> & { fullName: string }
): Promise<StudentRecord> {
  const res = await fetch('/api/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ student }),
  });
  const data = (await res.json()) as { student?: StudentRecord; error?: string };
  if (!res.ok || !data.student) {
    throw new Error(data.error || `Gagal menyimpan siswa ke Neon (${res.status}).`);
  }
  return data.student;
}

export async function updateStudentPhotoCropInNeon(
  studentId: string,
  photoCrop: PhotoCrop
): Promise<StudentRecord> {
  const res = await fetch(`/api/students/${encodeURIComponent(studentId)}/photo-crop`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photoCrop }),
  });
  const data = (await res.json()) as { student?: StudentRecord; error?: string };
  if (!res.ok || !data.student) {
    throw new Error(data.error || `Gagal menyimpan fokus foto ke Neon (${res.status}).`);
  }
  return data.student;
}

export async function bulkImportStudentsToNeon(
  students: Array<Omit<StudentRecord, 'id'> & { id?: string }>
): Promise<{ count: number; students: StudentRecord[] }> {
  const res = await fetch('/api/students/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ students }),
  });
  const data = (await res.json()) as {
    count?: number;
    students?: StudentRecord[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Gagal mengimpor siswa ke Neon (${res.status}).`);
  }
  return {
    count: data.count ?? (data.students?.length ?? 0),
    students: Array.isArray(data.students) ? data.students : [],
  };
}

export async function bulkUploadStudentPhotosToNeon(
  updates: Array<{ id: string; photoDataUrl: string }>
): Promise<number> {
  const res = await fetch('/api/students/photos/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ updates }),
  });
  const data = (await res.json()) as { updated?: number; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Gagal mengunggah foto siswa (${res.status}).`);
  }
  return data.updated ?? 0;
}

export async function updateStudentsStatusInNeon(
  ids: string[],
  status: StudentStatus
): Promise<number> {
  const res = await fetch('/api/students/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, status }),
  });
  const data = (await res.json()) as { updated?: number; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Gagal memperbarui status siswa (${res.status}).`);
  }
  return data.updated ?? 0;
}

export async function deleteStudentsFromNeon(ids: string[]): Promise<number> {
  const res = await fetch('/api/students', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  const data = (await res.json()) as { deleted?: number; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Gagal menghapus data siswa (${res.status}).`);
  }
  return data.deleted ?? 0;
}

export async function fetchInstitutionProfileFromNeon(): Promise<{
  configured: boolean;
  profile: InstitutionProfile | null;
}> {
  const res = await fetch('/api/institution-profile');
  const data = (await res.json()) as {
    configured?: boolean;
    profile?: InstitutionProfile | null;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Gagal memuat profil lembaga (${res.status}).`);
  }
  return {
    configured: Boolean(data.configured),
    profile: data.profile ?? null,
  };
}

export async function saveInstitutionProfileToNeon(
  profile: Omit<InstitutionProfile, 'updatedAt'>
): Promise<InstitutionProfile> {
  const res = await fetch('/api/institution-profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile }),
  });
  const data = (await res.json()) as { profile?: InstitutionProfile; error?: string };
  if (!res.ok || !data.profile) {
    throw new Error(data.error || `Gagal menyimpan profil lembaga (${res.status}).`);
  }
  return data.profile;
}

export async function fetchCardTemplatesFromNeon(): Promise<{
  configured: boolean;
  templates: CardTemplateRecord[];
}> {
  const res = await fetch('/api/card-templates');
  const data = (await res.json()) as {
    configured?: boolean;
    templates?: CardTemplateRecord[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Gagal memuat template kustom (${res.status}).`);
  }
  return {
    configured: Boolean(data.configured),
    templates: Array.isArray(data.templates) ? data.templates : [],
  };
}

export async function saveCardTemplateToNeon(
  template: Omit<CardTemplateRecord, 'createdAt' | 'updatedAt'>
): Promise<CardTemplateRecord> {
  const res = await fetch('/api/card-templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ template }),
  });
  const data = (await res.json()) as { template?: CardTemplateRecord; error?: string };
  if (!res.ok || !data.template) {
    throw new Error(data.error || `Gagal menyimpan template kustom (${res.status}).`);
  }
  return data.template;
}

export async function deleteCardTemplateFromNeon(id: string): Promise<boolean> {
  const res = await fetch(`/api/card-templates/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = (await res.json()) as { deleted?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Gagal menghapus template kustom (${res.status}).`);
  }
  return Boolean(data.deleted);
}

export async function fetchCardProjectsFromNeon(): Promise<{
  configured: boolean;
  projects: CardProjectRecord[];
}> {
  const res = await fetch('/api/card-projects');
  const data = (await res.json()) as {
    configured?: boolean;
    projects?: CardProjectRecord[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Gagal memuat proyek kartu (${res.status}).`);
  }
  return {
    configured: Boolean(data.configured),
    projects: Array.isArray(data.projects) ? data.projects : [],
  };
}

export async function saveCardProjectToNeon(
  project: Omit<CardProjectRecord, 'createdAt' | 'updatedAt'>
): Promise<CardProjectRecord> {
  const res = await fetch('/api/card-projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project }),
  });
  const data = (await res.json()) as { project?: CardProjectRecord; error?: string };
  if (!res.ok || !data.project) {
    throw new Error(data.error || `Gagal menyimpan proyek kartu (${res.status}).`);
  }
  return data.project;
}

export async function deleteCardProjectFromNeon(id: string): Promise<boolean> {
  const res = await fetch(`/api/card-projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = (await res.json()) as { deleted?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Gagal menghapus proyek kartu (${res.status}).`);
  }
  return Boolean(data.deleted);
}

export async function aiParseRosterText(
  rawText: string,
  mode: 'students' | 'committee' | 'participant',
  defaultClassName = ''
): Promise<{ items: RosterParseResultItem[]; cached?: boolean }> {
  const res = await fetch('/api/ai/parse-roster', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText, mode, defaultClassName }),
  });
  const data = (await res.json()) as {
    items?: RosterParseResultItem[];
    cached?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `AI Smart Impor gagal (${res.status}).`);
  }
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
  const res = await fetch('/api/ai/card-rules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cardKind, eventTitle, schoolName }),
  });
  const data = (await res.json()) as {
    rules?: string[];
    cached?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `AI penyusun tata tertib gagal (${res.status}).`);
  }
  return {
    rules: Array.isArray(data.rules) ? data.rules : [],
    cached: data.cached,
  };
}
