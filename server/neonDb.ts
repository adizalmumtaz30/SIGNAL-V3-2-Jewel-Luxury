import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

const WORKSPACE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const DEFAULT_WORKSPACE_ID = 'main';

export const WORKSPACE_SLICES = ['attendance', 'persuratan'] as const;
export type WorkspaceSliceName = (typeof WORKSPACE_SLICES)[number];

export interface NeonWorkspaceRecord {
  configured: boolean;
  exists: boolean;
  state: Record<string, unknown> | null;
  updatedAt: string | null;
  sliceUpdatedAt?: Partial<Record<WorkspaceSliceName, string | null>>;
}

export interface NeonWorkspaceSliceRecord {
  configured: boolean;
  exists: boolean;
  slice: WorkspaceSliceName;
  payload: Record<string, unknown> | null;
  updatedAt: string | null;
}

export interface NeonConnectionStatus {
  configured: boolean;
  connected: boolean;
  updatedAt: string | null;
  error?: string;
}

let cachedUrl: string | null = null;
let cachedSql: NeonQueryFunction<false, false> | null = null;
let schemaReadyPromise: Promise<void> | null = null;
let schemaReadyForUrl: string | null = null;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim() || '';
  if (!raw) return '';
  if (!raw.startsWith('postgres://') && !raw.startsWith('postgresql://')) {
    return '';
  }
  return raw;
}

export function isNeonConfigured(): boolean {
  return getDatabaseUrl().length > 0;
}

function getSqlClient(): NeonQueryFunction<false, false> | null {
  const url = getDatabaseUrl();
  if (!url) {
    cachedUrl = null;
    cachedSql = null;
    return null;
  }
  if (!cachedSql || cachedUrl !== url) {
    cachedUrl = url;
    cachedSql = neon(url);
    schemaReadyPromise = null;
    schemaReadyForUrl = null;
  }
  return cachedSql;
}

async function ensureSchema(sql: NeonQueryFunction<false, false>, url: string): Promise<void> {
  if (schemaReadyPromise && schemaReadyForUrl === url) {
    return schemaReadyPromise;
  }
  schemaReadyForUrl = url;
  schemaReadyPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS sakala_workspaces (
        id TEXT PRIMARY KEY,
        school_name TEXT NOT NULL DEFAULT '',
        data_mode TEXT NOT NULL DEFAULT 'demo',
        schema_version INTEGER NOT NULL DEFAULT 2,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS sakala_students (
        id TEXT PRIMARY KEY,
        nis TEXT NOT NULL DEFAULT '',
        nisn TEXT NOT NULL DEFAULT '',
        full_name TEXT NOT NULL,
        class_id TEXT NOT NULL DEFAULT '',
        class_name TEXT NOT NULL DEFAULT '',
        gender TEXT NOT NULL DEFAULT 'L',
        birth_place TEXT NOT NULL DEFAULT '',
        birth_date TEXT NOT NULL DEFAULT '',
        guardian_name TEXT NOT NULL DEFAULT '',
        guardian_phone TEXT NOT NULL DEFAULT '',
        address_short TEXT NOT NULL DEFAULT '',
        photo_data_url TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        academic_year TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      ALTER TABLE sakala_students
      ADD COLUMN IF NOT EXISTS photo_crop JSONB NOT NULL DEFAULT '{"zoom": 1, "posX": 50, "posY": 20}'::jsonb
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS institution_profiles (
        id TEXT PRIMARY KEY,
        institution_name TEXT NOT NULL DEFAULT '',
        sub_header TEXT NOT NULL DEFAULT '',
        accent_color TEXT NOT NULL DEFAULT '#064E3B',
        leader_name TEXT NOT NULL DEFAULT '',
        leader_nip TEXT NOT NULL DEFAULT '',
        logo_url TEXT NOT NULL DEFAULT '',
        signature_url TEXT NOT NULL DEFAULT '',
        stamp_url TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS card_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        style_tag TEXT NOT NULL DEFAULT '',
        role_category TEXT NOT NULL DEFAULT 'pelajar',
        orientation TEXT NOT NULL DEFAULT 'portrait',
        front_background_url TEXT NOT NULL DEFAULT '',
        back_background_url TEXT NOT NULL DEFAULT '',
        front_elements JSONB NOT NULL DEFAULT '[]'::jsonb,
        back_elements JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS sakala_card_projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        card_kind TEXT NOT NULL DEFAULT 'student',
        template_id TEXT NOT NULL DEFAULT 'guilloche-security',
        orientation TEXT NOT NULL DEFAULT 'portrait',
        payload JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS sakala_workspace_slices (
        workspace_id TEXT NOT NULL,
        slice TEXT NOT NULL,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (workspace_id, slice)
      )
    `;
  })().catch((err) => {
    schemaReadyPromise = null;
    schemaReadyForUrl = null;
    throw err;
  });

  return schemaReadyPromise;
}

export function normalizeWorkspaceId(rawId?: unknown): string {
  if (rawId === undefined || rawId === null || rawId === '') {
    return DEFAULT_WORKSPACE_ID;
  }
  if (typeof rawId !== 'string' || !WORKSPACE_ID_PATTERN.test(rawId)) {
    throw new Error('ID ruang kerja tidak valid.');
  }
  return rawId;
}

export function validateWorkspacePayload(candidate: unknown): Record<string, unknown> {
  if (!isPlainObject(candidate)) {
    throw new Error('Payload ruang kerja harus berupa objek JSON yang valid.');
  }
  if (!isPlainObject(candidate.settings)) {
    throw new Error('Bagian pengaturan (settings) pada ruang kerja tidak valid.');
  }
  if (typeof candidate.settings.schoolName !== 'string' || !Array.isArray(candidate.settings.activeDays)) {
    throw new Error('Identitas madrasah atau hari aktif pada pengaturan tidak lengkap.');
  }

  const requiredArrays = ['classes', 'teachers', 'subjects', 'requirements', 'slots', 'candidates', 'history'] as const;
  for (const field of requiredArrays) {
    if (!Array.isArray(candidate[field])) {
      throw new Error(`Struktur data '${field}' harus berupa array.`);
    }
  }

  if (candidate.draft !== null && candidate.draft !== undefined && !Array.isArray(candidate.draft)) {
    throw new Error('Format draft jadwal tidak valid.');
  }
  if (candidate.activeSchedule !== null && candidate.activeSchedule !== undefined && !Array.isArray(candidate.activeSchedule)) {
    throw new Error('Format jadwal aktif tidak valid.');
  }

  return candidate;
}

function toIsoStringOrNull(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

export async function checkNeonConnection(): Promise<NeonConnectionStatus> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return { configured: false, connected: false, updatedAt: null };
  }

  try {
    await ensureSchema(sql, url);
    const rows = await sql`
      SELECT updated_at
      FROM sakala_workspaces
      WHERE id = ${DEFAULT_WORKSPACE_ID}
      LIMIT 1
    `;
    const updatedAt = rows.length > 0 ? toIsoStringOrNull(rows[0]?.updated_at) : null;
    return {
      configured: true,
      connected: true,
      updatedAt,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      updatedAt: null,
      error: 'Koneksi ke database Neon gagal. Periksa DATABASE_URL pada environment server.',
    };
  }
}

export function normalizeWorkspaceSliceName(rawSlice: unknown): WorkspaceSliceName {
  if (rawSlice === 'attendance' || rawSlice === 'persuratan') {
    return rawSlice;
  }
  throw new Error('Nama slice workspace tidak valid.');
}

export function extractSlicePayloadFromState(
  state: Record<string, unknown>,
  slice: WorkspaceSliceName,
): Record<string, unknown> {
  if (slice === 'attendance') {
    return {
      attendance: Array.isArray(state.attendance) ? state.attendance : [],
      holidays: Array.isArray(state.holidays) ? state.holidays : [],
    };
  }
  return {
    documents: Array.isArray(state.documents) ? state.documents : [],
    documentVersions: Array.isArray(state.documentVersions) ? state.documentVersions : [],
    documentAttachments: Array.isArray(state.documentAttachments) ? state.documentAttachments : [],
    intakeDrafts: Array.isArray(state.intakeDrafts) ? state.intakeDrafts : [],
    customTemplates: Array.isArray(state.customTemplates) ? state.customTemplates : [],
    templatePreferences: isPlainObject(state.templatePreferences) ? state.templatePreferences : {},
  };
}

export function validateWorkspaceSlicePayload(
  slice: WorkspaceSliceName,
  candidate: unknown,
): Record<string, unknown> {
  if (!isPlainObject(candidate)) {
    throw new Error(`Payload slice '${slice}' harus berupa objek JSON yang valid.`);
  }
  if (slice === 'attendance') {
    if (!Array.isArray(candidate.attendance)) {
      throw new Error("Struktur data 'attendance' harus berupa array.");
    }
    if (candidate.holidays !== undefined && !Array.isArray(candidate.holidays)) {
      throw new Error("Struktur data 'holidays' harus berupa array.");
    }
    return extractSlicePayloadFromState(candidate, 'attendance');
  }

  if (!Array.isArray(candidate.documents)) {
    throw new Error("Struktur data 'documents' harus berupa array.");
  }
  if (candidate.documentVersions !== undefined && !Array.isArray(candidate.documentVersions)) {
    throw new Error("Struktur data 'documentVersions' harus berupa array.");
  }
  if (candidate.documentAttachments !== undefined && !Array.isArray(candidate.documentAttachments)) {
    throw new Error("Struktur data 'documentAttachments' harus berupa array.");
  }
  if (candidate.intakeDrafts !== undefined && !Array.isArray(candidate.intakeDrafts)) {
    throw new Error("Struktur data 'intakeDrafts' harus berupa array.");
  }
  if (candidate.customTemplates !== undefined && !Array.isArray(candidate.customTemplates)) {
    throw new Error("Struktur data 'customTemplates' harus berupa array.");
  }
  if (
    candidate.templatePreferences !== undefined &&
    candidate.templatePreferences !== null &&
    !isPlainObject(candidate.templatePreferences)
  ) {
    throw new Error("Struktur data 'templatePreferences' harus berupa objek JSON yang valid.");
  }
  return extractSlicePayloadFromState(candidate, 'persuratan');
}

export async function loadWorkspaceFromNeon(rawWorkspaceId?: unknown): Promise<NeonWorkspaceRecord> {
  const workspaceId = normalizeWorkspaceId(rawWorkspaceId);
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return {
      configured: false,
      exists: false,
      state: null,
      updatedAt: null,
    };
  }

  await ensureSchema(sql, url);
  const rows = await sql`
    SELECT payload, updated_at
    FROM sakala_workspaces
    WHERE id = ${workspaceId}
    LIMIT 1
  `;

  if (rows.length === 0) {
    return {
      configured: true,
      exists: false,
      state: null,
      updatedAt: null,
    };
  }

  const row = rows[0];
  const payload = typeof row?.payload === 'string' ? JSON.parse(row.payload) : row?.payload;
  const validated = validateWorkspacePayload(payload);

  const sliceRows = await sql`
    SELECT slice, payload, updated_at
    FROM sakala_workspace_slices
    WHERE workspace_id = ${workspaceId}
  `;

  const sliceUpdatedAt: Partial<Record<WorkspaceSliceName, string | null>> = {};
  for (const sliceRow of sliceRows) {
    const rawName = sliceRow?.slice;
    if (rawName !== 'attendance' && rawName !== 'persuratan') continue;
    const sliceName: WorkspaceSliceName = rawName;
    const rawSlicePayload =
      typeof sliceRow.payload === 'string' ? JSON.parse(sliceRow.payload) : sliceRow.payload;
    try {
      const normalizedSlice = validateWorkspaceSlicePayload(sliceName, rawSlicePayload);
      Object.assign(validated, normalizedSlice);
      sliceUpdatedAt[sliceName] = toIsoStringOrNull(sliceRow.updated_at);
    } catch {
      // Ignore malformed slice row and keep base workspace payload
    }
  }

  return {
    configured: true,
    exists: true,
    state: validated,
    updatedAt: toIsoStringOrNull(row?.updated_at),
    sliceUpdatedAt,
  };
}

export class NeonConflictError extends Error {
  serverUpdatedAt: string | null;

  constructor(message: string, serverUpdatedAt: string | null = null) {
    super(message);
    this.name = 'NeonConflictError';
    this.serverUpdatedAt = serverUpdatedAt;
  }
}

export interface SaveWorkspaceOptions {
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
  syncSlices?: boolean;
}

export function isRevisionConflict(
  serverUpdatedAt: string | null,
  expectedUpdatedAt: string | null,
): boolean {
  if (!expectedUpdatedAt || !serverUpdatedAt) return false;
  const serverMs = Date.parse(serverUpdatedAt);
  const expectedMs = Date.parse(expectedUpdatedAt);
  if (Number.isNaN(serverMs) || Number.isNaN(expectedMs)) return false;
  return serverMs !== expectedMs;
}

async function syncAllSlicesForWorkspace(
  sql: NeonQueryFunction<false, false>,
  workspaceId: string,
  state: Record<string, unknown>,
): Promise<Partial<Record<WorkspaceSliceName, string | null>>> {
  const sliceUpdatedAt: Partial<Record<WorkspaceSliceName, string | null>> = {};
  for (const slice of WORKSPACE_SLICES) {
    const slicePayload = extractSlicePayloadFromState(state, slice);
    const serialized = JSON.stringify(slicePayload);
    const rows = await sql`
      INSERT INTO sakala_workspace_slices (workspace_id, slice, payload, updated_at)
      VALUES (${workspaceId}, ${slice}, ${serialized}::jsonb, clock_timestamp())
      ON CONFLICT (workspace_id, slice) DO UPDATE SET
        payload = EXCLUDED.payload,
        updated_at = clock_timestamp()
      RETURNING updated_at
    `;
    sliceUpdatedAt[slice] = toIsoStringOrNull(rows[0]?.updated_at);
  }
  return sliceUpdatedAt;
}

export async function loadWorkspaceSliceFromNeon(
  rawSlice: unknown,
  rawWorkspaceId?: unknown,
): Promise<NeonWorkspaceSliceRecord> {
  const slice = normalizeWorkspaceSliceName(rawSlice);
  const workspaceId = normalizeWorkspaceId(rawWorkspaceId);
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return {
      configured: false,
      exists: false,
      slice,
      payload: null,
      updatedAt: null,
    };
  }

  await ensureSchema(sql, url);
  const rows = await sql`
    SELECT payload, updated_at
    FROM sakala_workspace_slices
    WHERE workspace_id = ${workspaceId} AND slice = ${slice}
    LIMIT 1
  `;

  if (rows.length > 0) {
    const rawPayload = typeof rows[0]?.payload === 'string' ? JSON.parse(rows[0].payload) : rows[0]?.payload;
    return {
      configured: true,
      exists: true,
      slice,
      payload: validateWorkspaceSlicePayload(slice, rawPayload),
      updatedAt: toIsoStringOrNull(rows[0]?.updated_at),
    };
  }

  const wsRows = await sql`
    SELECT payload, updated_at
    FROM sakala_workspaces
    WHERE id = ${workspaceId}
    LIMIT 1
  `;
  if (wsRows.length === 0) {
    return {
      configured: true,
      exists: false,
      slice,
      payload: null,
      updatedAt: null,
    };
  }
  const wsPayload = typeof wsRows[0]?.payload === 'string' ? JSON.parse(wsRows[0].payload) : wsRows[0]?.payload;
  const validatedWs = validateWorkspacePayload(wsPayload);
  return {
    configured: true,
    exists: true,
    slice,
    payload: extractSlicePayloadFromState(validatedWs, slice),
    updatedAt: null,
  };
}

export async function saveWorkspaceSliceToNeon(
  rawSlice: unknown,
  rawPayload: unknown,
  rawWorkspaceId?: unknown,
  options?: Omit<SaveWorkspaceOptions, 'syncSlices'>,
): Promise<{ slice: WorkspaceSliceName; updatedAt: string }> {
  const slice = normalizeWorkspaceSliceName(rawSlice);
  const workspaceId = normalizeWorkspaceId(rawWorkspaceId);
  const validatedSlice = validateWorkspaceSlicePayload(slice, rawPayload);
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server.');
  }

  let expectedIso: string | null = null;
  if (
    options?.expectedUpdatedAt !== undefined &&
    options.expectedUpdatedAt !== null &&
    String(options.expectedUpdatedAt).trim() !== ''
  ) {
    const parsedExpected = new Date(String(options.expectedUpdatedAt).trim());
    if (Number.isNaN(parsedExpected.getTime())) {
      throw new Error('Format expectedUpdatedAt tidak valid.');
    }
    expectedIso = parsedExpected.toISOString();
  }

  await ensureSchema(sql, url);
  const serializedPayload = JSON.stringify(validatedSlice);

  if (expectedIso && !options?.forceOverwrite) {
    const updatedRows = await sql`
      UPDATE sakala_workspace_slices
      SET
        payload = ${serializedPayload}::jsonb,
        updated_at = clock_timestamp()
      WHERE workspace_id = ${workspaceId}
        AND slice = ${slice}
        AND date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', ${expectedIso}::timestamptz)
      RETURNING updated_at
    `;
    if (updatedRows.length > 0) {
      const updatedAt = toIsoStringOrNull(updatedRows[0]?.updated_at) ?? new Date().toISOString();
      return { slice, updatedAt };
    }

    const existingRows = await sql`
      SELECT updated_at
      FROM sakala_workspace_slices
      WHERE workspace_id = ${workspaceId} AND slice = ${slice}
      LIMIT 1
    `;
    if (existingRows.length > 0) {
      const serverUpdatedAt = toIsoStringOrNull(existingRows[0]?.updated_at);
      throw new NeonConflictError(
        `Data domain '${slice}' di Neon PostgreSQL telah diubah oleh sesi atau tab lain. Muat ulang data terbaru atau pilih timpa.`,
        serverUpdatedAt,
      );
    }

    const insertedRows = await sql`
      INSERT INTO sakala_workspace_slices (workspace_id, slice, payload, updated_at)
      VALUES (${workspaceId}, ${slice}, ${serializedPayload}::jsonb, clock_timestamp())
      ON CONFLICT (workspace_id, slice) DO NOTHING
      RETURNING updated_at
    `;
    if (insertedRows.length > 0) {
      const updatedAt = toIsoStringOrNull(insertedRows[0]?.updated_at) ?? new Date().toISOString();
      return { slice, updatedAt };
    }

    const raceRows = await sql`
      SELECT updated_at
      FROM sakala_workspace_slices
      WHERE workspace_id = ${workspaceId} AND slice = ${slice}
      LIMIT 1
    `;
    const raceUpdatedAt = toIsoStringOrNull(raceRows[0]?.updated_at);
    throw new NeonConflictError(
      `Data domain '${slice}' di Neon PostgreSQL telah diubah oleh sesi atau tab lain. Muat ulang data terbaru atau pilih timpa.`,
      raceUpdatedAt,
    );
  }

  const rows = await sql`
    INSERT INTO sakala_workspace_slices (workspace_id, slice, payload, updated_at)
    VALUES (${workspaceId}, ${slice}, ${serializedPayload}::jsonb, clock_timestamp())
    ON CONFLICT (workspace_id, slice) DO UPDATE SET
      payload = EXCLUDED.payload,
      updated_at = clock_timestamp()
    RETURNING updated_at
  `;
  const updatedAt = toIsoStringOrNull(rows[0]?.updated_at) ?? new Date().toISOString();
  return { slice, updatedAt };
}

export async function saveWorkspaceToNeon(
  rawState: unknown,
  rawWorkspaceId?: unknown,
  options?: SaveWorkspaceOptions,
): Promise<{ updatedAt: string; sliceUpdatedAt?: Partial<Record<WorkspaceSliceName, string | null>> }> {
  const workspaceId = normalizeWorkspaceId(rawWorkspaceId);
  const validatedState = validateWorkspacePayload(rawState);
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server.');
  }

  let expectedIso: string | null = null;
  if (
    options?.expectedUpdatedAt !== undefined &&
    options.expectedUpdatedAt !== null &&
    String(options.expectedUpdatedAt).trim() !== ''
  ) {
    const parsedExpected = new Date(String(options.expectedUpdatedAt).trim());
    if (Number.isNaN(parsedExpected.getTime())) {
      throw new Error('Format expectedUpdatedAt tidak valid.');
    }
    expectedIso = parsedExpected.toISOString();
  }

  await ensureSchema(sql, url);

  const settings = validatedState.settings as Record<string, unknown>;
  const schoolName = typeof settings.schoolName === 'string' ? settings.schoolName.slice(0, 240) : '';
  const dataMode = validatedState.dataMode === 'custom' ? 'custom' : 'demo';
  const schemaVersion =
    typeof validatedState.schemaVersion === 'number' && Number.isFinite(validatedState.schemaVersion)
      ? Math.trunc(validatedState.schemaVersion)
      : 2;

  const serializedPayload = JSON.stringify(validatedState);

  if (expectedIso && !options?.forceOverwrite) {
    const updatedRows = await sql`
      UPDATE sakala_workspaces
      SET
        school_name = ${schoolName},
        data_mode = ${dataMode},
        schema_version = ${schemaVersion},
        payload = ${serializedPayload}::jsonb,
        updated_at = clock_timestamp()
      WHERE id = ${workspaceId}
        AND date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', ${expectedIso}::timestamptz)
      RETURNING updated_at
    `;
    if (updatedRows.length > 0) {
      const updatedAt = toIsoStringOrNull(updatedRows[0]?.updated_at) ?? new Date().toISOString();
      const sliceUpdatedAt = options?.syncSlices
        ? await syncAllSlicesForWorkspace(sql, workspaceId, validatedState)
        : undefined;
      return { updatedAt, sliceUpdatedAt };
    }

    const existingRows = await sql`
      SELECT updated_at
      FROM sakala_workspaces
      WHERE id = ${workspaceId}
      LIMIT 1
    `;
    if (existingRows.length > 0) {
      const serverUpdatedAt = toIsoStringOrNull(existingRows[0]?.updated_at);
      throw new NeonConflictError(
        'Data workspace di Neon PostgreSQL telah diubah oleh sesi atau tab lain. Muat ulang data terbaru atau pilih timpa.',
        serverUpdatedAt,
      );
    }

    const insertedRows = await sql`
      INSERT INTO sakala_workspaces (id, school_name, data_mode, schema_version, payload, updated_at)
      VALUES (${workspaceId}, ${schoolName}, ${dataMode}, ${schemaVersion}, ${serializedPayload}::jsonb, clock_timestamp())
      ON CONFLICT (id) DO NOTHING
      RETURNING updated_at
    `;
    if (insertedRows.length > 0) {
      const updatedAt = toIsoStringOrNull(insertedRows[0]?.updated_at) ?? new Date().toISOString();
      const sliceUpdatedAt = await syncAllSlicesForWorkspace(sql, workspaceId, validatedState);
      return { updatedAt, sliceUpdatedAt };
    }

    const raceRows = await sql`
      SELECT updated_at
      FROM sakala_workspaces
      WHERE id = ${workspaceId}
      LIMIT 1
    `;
    const raceUpdatedAt = toIsoStringOrNull(raceRows[0]?.updated_at);
    throw new NeonConflictError(
      'Data workspace di Neon PostgreSQL telah diubah oleh sesi atau tab lain. Muat ulang data terbaru atau pilih timpa.',
      raceUpdatedAt,
    );
  }

  const rows = await sql`
    INSERT INTO sakala_workspaces (id, school_name, data_mode, schema_version, payload, updated_at)
    VALUES (${workspaceId}, ${schoolName}, ${dataMode}, ${schemaVersion}, ${serializedPayload}::jsonb, clock_timestamp())
    ON CONFLICT (id) DO UPDATE SET
      school_name = EXCLUDED.school_name,
      data_mode = EXCLUDED.data_mode,
      schema_version = EXCLUDED.schema_version,
      payload = EXCLUDED.payload,
      updated_at = clock_timestamp()
    RETURNING updated_at
  `;

  const updatedAt = toIsoStringOrNull(rows[0]?.updated_at) ?? new Date().toISOString();
  const sliceUpdatedAt = options?.syncSlices
    ? await syncAllSlicesForWorkspace(sql, workspaceId, validatedState)
    : undefined;
  return { updatedAt, sliceUpdatedAt };
}

export interface NeonPhotoCrop {
  zoom: number;
  posX: number;
  posY: number;
}

export interface NeonStudentRow {
  id: string;
  nis: string;
  nisn: string;
  fullName: string;
  classId: string;
  className: string;
  gender: 'L' | 'P';
  birthPlace: string;
  birthDate: string;
  guardianName: string;
  guardianPhone: string;
  addressShort: string;
  photoDataUrl: string;
  photoCrop: NeonPhotoCrop;
  status: 'active' | 'graduated' | 'transferred';
  academicYear: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface NeonInstitutionProfileRow {
  id: string;
  institutionName: string;
  subHeader: string;
  accentColor: string;
  leaderName: string;
  leaderNip: string;
  logoUrl: string;
  signatureUrl: string;
  stampUrl: string;
  updatedAt: string | null;
}

export interface NeonCardTemplateRow {
  id: string;
  name: string;
  styleTag: string;
  roleCategory: 'pelajar' | 'guru' | 'panitia';
  orientation: 'portrait' | 'landscape';
  frontBackgroundUrl: string;
  backBackgroundUrl: string;
  frontElements: unknown[];
  backElements: unknown[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface NeonCardProjectRow {
  id: string;
  title: string;
  cardKind: string;
  templateId: string;
  orientation: 'landscape' | 'portrait';
  payload: Record<string, unknown>;
  createdAt: string | null;
  updatedAt: string | null;
}

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_ENTITY_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const SAFE_HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function normalizePhotoCrop(raw: unknown): NeonPhotoCrop {
  if (!isPlainObject(raw)) {
    return { zoom: 1, posX: 50, posY: 20 };
  }
  const zoomRaw = Number(raw.zoom);
  const posXRaw = Number(raw.posX);
  const posYRaw = Number(raw.posY);
  return {
    zoom: Number.isFinite(zoomRaw) ? Math.min(3, Math.max(1, Math.round(zoomRaw * 100) / 100)) : 1,
    posX: Number.isFinite(posXRaw) ? Math.min(100, Math.max(0, Math.round(posXRaw * 10) / 10)) : 50,
    posY: Number.isFinite(posYRaw) ? Math.min(100, Math.max(0, Math.round(posYRaw * 10) / 10)) : 20,
  };
}

export function sanitizeImageDataUrlWithLimit(raw: unknown, maxChars: number, label = 'gambar'): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > maxChars) {
    throw new Error(`Ukuran ${label} terlalu besar. Kompres berkas ke WebP terlebih dahulu.`);
  }
  if (!SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
    throw new Error(`Format ${label} harus berupa gambar PNG, JPG, atau WebP yang valid.`);
  }
  return trimmed;
}

export function sanitizePhotoDataUrl(raw: unknown): string {
  return sanitizeImageDataUrlWithLimit(raw, 420_000, 'foto');
}

function cleanShortText(raw: unknown, maxLen = 160): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export function normalizeStudentInput(raw: unknown): Omit<NeonStudentRow, 'createdAt' | 'updatedAt'> {
  if (!isPlainObject(raw)) {
    throw new Error('Data siswa harus berupa objek yang valid.');
  }
  const fullName = cleanShortText(raw.fullName, 140);
  if (!fullName) {
    throw new Error('Nama lengkap siswa wajib diisi.');
  }
  const rawId = typeof raw.id === 'string' && SAFE_ENTITY_ID_RE.test(raw.id.trim())
    ? raw.id.trim()
    : `stu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const gender = raw.gender === 'P' || String(raw.gender).toUpperCase().startsWith('P') || String(raw.gender).toLowerCase().includes('wanita') || String(raw.gender).toLowerCase().includes('perempuan')
    ? 'P'
    : 'L';
  const rawStatus = typeof raw.status === 'string' ? raw.status.trim() : 'active';
  const status: 'active' | 'graduated' | 'transferred' =
    rawStatus === 'graduated' || rawStatus === 'transferred' ? rawStatus : 'active';

  return {
    id: rawId,
    nis: cleanShortText(raw.nis, 40),
    nisn: cleanShortText(raw.nisn, 40),
    fullName,
    classId: cleanShortText(raw.classId, 80),
    className: cleanShortText(raw.className, 40),
    gender,
    birthPlace: cleanShortText(raw.birthPlace, 80),
    birthDate: cleanShortText(raw.birthDate, 40),
    guardianName: cleanShortText(raw.guardianName, 120),
    guardianPhone: cleanShortText(raw.guardianPhone, 40),
    addressShort: cleanShortText(raw.addressShort, 200),
    photoDataUrl: sanitizePhotoDataUrl(raw.photoDataUrl),
    photoCrop: normalizePhotoCrop(raw.photoCrop),
    status,
    academicYear: cleanShortText(raw.academicYear, 32),
  };
}

function mapStudentDbRow(row: Record<string, unknown>): NeonStudentRow {
  const rawCrop = typeof row.photo_crop === 'string' ? (() => {
    try {
      return JSON.parse(row.photo_crop);
    } catch {
      return null;
    }
  })() : row.photo_crop;
  return {
    id: String(row.id ?? ''),
    nis: String(row.nis ?? ''),
    nisn: String(row.nisn ?? ''),
    fullName: String(row.full_name ?? ''),
    classId: String(row.class_id ?? ''),
    className: String(row.class_name ?? ''),
    gender: row.gender === 'P' ? 'P' : 'L',
    birthPlace: String(row.birth_place ?? ''),
    birthDate: String(row.birth_date ?? ''),
    guardianName: String(row.guardian_name ?? ''),
    guardianPhone: String(row.guardian_phone ?? ''),
    addressShort: String(row.address_short ?? ''),
    photoDataUrl: String(row.photo_data_url ?? ''),
    photoCrop: normalizePhotoCrop(rawCrop),
    status:
      row.status === 'graduated' || row.status === 'transferred' ? row.status : 'active',
    academicYear: String(row.academic_year ?? ''),
    createdAt: toIsoStringOrNull(row.created_at),
    updatedAt: toIsoStringOrNull(row.updated_at),
  };
}

export async function listStudentsFromNeon(): Promise<{
  configured: boolean;
  students: NeonStudentRow[];
}> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return { configured: false, students: [] };
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    SELECT id, nis, nisn, full_name, class_id, class_name, gender,
           birth_place, birth_date, guardian_name, guardian_phone,
           address_short, photo_data_url, photo_crop, status, academic_year,
           created_at, updated_at
    FROM sakala_students
    ORDER BY class_name ASC, full_name ASC
  `;
  return {
    configured: true,
    students: rows.map((r) => mapStudentDbRow(r as Record<string, unknown>)),
  };
}

export async function upsertStudentInNeon(rawStudent: unknown): Promise<NeonStudentRow> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  const s = normalizeStudentInput(rawStudent);
  const cropJson = JSON.stringify(s.photoCrop);
  await ensureSchema(sql, url);
  const rows = await sql`
    INSERT INTO sakala_students (
      id, nis, nisn, full_name, class_id, class_name, gender,
      birth_place, birth_date, guardian_name, guardian_phone,
      address_short, photo_data_url, photo_crop, status, academic_year,
      created_at, updated_at
    )
    VALUES (
      ${s.id}, ${s.nis}, ${s.nisn}, ${s.fullName}, ${s.classId}, ${s.className}, ${s.gender},
      ${s.birthPlace}, ${s.birthDate}, ${s.guardianName}, ${s.guardianPhone},
      ${s.addressShort}, ${s.photoDataUrl}, ${cropJson}::jsonb, ${s.status}, ${s.academicYear},
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      nis = EXCLUDED.nis,
      nisn = EXCLUDED.nisn,
      full_name = EXCLUDED.full_name,
      class_id = EXCLUDED.class_id,
      class_name = EXCLUDED.class_name,
      gender = EXCLUDED.gender,
      birth_place = EXCLUDED.birth_place,
      birth_date = EXCLUDED.birth_date,
      guardian_name = EXCLUDED.guardian_name,
      guardian_phone = EXCLUDED.guardian_phone,
      address_short = EXCLUDED.address_short,
      photo_data_url = CASE
        WHEN EXCLUDED.photo_data_url <> '' THEN EXCLUDED.photo_data_url
        ELSE sakala_students.photo_data_url
      END,
      photo_crop = EXCLUDED.photo_crop,
      status = EXCLUDED.status,
      academic_year = EXCLUDED.academic_year,
      updated_at = NOW()
    RETURNING *
  `;
  return mapStudentDbRow(rows[0] as Record<string, unknown>);
}

export async function updateStudentPhotoCropInNeon(
  rawId: unknown,
  rawCrop: unknown
): Promise<NeonStudentRow | null> {
  if (typeof rawId !== 'string' || !SAFE_ENTITY_ID_RE.test(rawId.trim())) {
    throw new Error('ID siswa tidak valid.');
  }
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  const crop = normalizePhotoCrop(rawCrop);
  const cropJson = JSON.stringify(crop);
  await ensureSchema(sql, url);
  const rows = await sql`
    UPDATE sakala_students
    SET photo_crop = ${cropJson}::jsonb, updated_at = NOW()
    WHERE id = ${rawId.trim()}
    RETURNING *
  `;
  if (rows.length === 0) return null;
  return mapStudentDbRow(rows[0] as Record<string, unknown>);
}

export const NEON_SLOW_QUERY_THRESHOLD_MS = 800;

export interface NeonBulkQueryMetrics {
  operation: 'students_bulk_upsert' | 'students_photos_bulk_update';
  batchCount: number;
  inputCount: number;
  uniqueCount: number;
  processedCount: number;
  durationMs: number;
  slowQuery: boolean;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function finalizeBulkMetrics(
  operation: NeonBulkQueryMetrics['operation'],
  startedAt: number,
  batchCount: number,
  inputCount: number,
  uniqueCount: number,
  processedCount: number
): NeonBulkQueryMetrics {
  const durationMs = Math.max(0, Math.round((nowMs() - startedAt) * 100) / 100);
  const slowQuery = durationMs >= NEON_SLOW_QUERY_THRESHOLD_MS;
  if (slowQuery) {
    console.warn(
      `[Neon Bulk Slow Query] ${operation}: ${durationMs}ms (${batchCount} batches, ${processedCount}/${uniqueCount} rows)`
    );
  }
  return {
    operation,
    batchCount,
    inputCount,
    uniqueCount,
    processedCount,
    durationMs,
    slowQuery,
  };
}

export async function bulkUpsertStudentsWithMetricsInNeon(
  rawList: unknown
): Promise<{ students: NeonStudentRow[]; metrics: NeonBulkQueryMetrics }> {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('Daftar siswa untuk diimpor tidak boleh kosong.');
  }
  if (rawList.length > 600) {
    throw new Error('Maksimal 600 siswa dalam satu kali impor.');
  }
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  const startedAt = nowMs();
  await ensureSchema(sql, url);
  const normalized = rawList.map((item) => normalizeStudentInput(item));
  // Deduplicate by id (last wins) so ON CONFLICT DO UPDATE never hits the same key twice in one UNNEST batch
  const dedupedMap = new Map<string, ReturnType<typeof normalizeStudentInput>>();
  for (const s of normalized) {
    dedupedMap.set(s.id, s);
  }
  const uniqueRows = Array.from(dedupedMap.values());
  const saved: NeonStudentRow[] = [];
  const BATCH_SIZE = 100;
  let batchCount = 0;

  for (let i = 0; i < uniqueRows.length; i += BATCH_SIZE) {
    batchCount += 1;
    const chunk = uniqueRows.slice(i, i + BATCH_SIZE);
    const ids = chunk.map((s) => s.id);
    const nisList = chunk.map((s) => s.nis);
    const nisnList = chunk.map((s) => s.nisn);
    const fullNames = chunk.map((s) => s.fullName);
    const classIds = chunk.map((s) => s.classId);
    const classNames = chunk.map((s) => s.className);
    const genders = chunk.map((s) => s.gender);
    const birthPlaces = chunk.map((s) => s.birthPlace);
    const birthDates = chunk.map((s) => s.birthDate);
    const guardianNames = chunk.map((s) => s.guardianName);
    const guardianPhones = chunk.map((s) => s.guardianPhone);
    const addressShorts = chunk.map((s) => s.addressShort);
    const photoDataUrls = chunk.map((s) => s.photoDataUrl);
    const photoCrops = chunk.map((s) => JSON.stringify(s.photoCrop));
    const statuses = chunk.map((s) => s.status);
    const academicYears = chunk.map((s) => s.academicYear);

    const rows = await sql`
      INSERT INTO sakala_students (
        id, nis, nisn, full_name, class_id, class_name, gender,
        birth_place, birth_date, guardian_name, guardian_phone,
        address_short, photo_data_url, photo_crop, status, academic_year,
        created_at, updated_at
      )
      SELECT
        u.id, u.nis, u.nisn, u.full_name, u.class_id, u.class_name, u.gender,
        u.birth_place, u.birth_date, u.guardian_name, u.guardian_phone,
        u.address_short, u.photo_data_url, u.photo_crop::jsonb, u.status, u.academic_year,
        NOW(), NOW()
      FROM UNNEST(
        ${ids}::text[],
        ${nisList}::text[],
        ${nisnList}::text[],
        ${fullNames}::text[],
        ${classIds}::text[],
        ${classNames}::text[],
        ${genders}::text[],
        ${birthPlaces}::text[],
        ${birthDates}::text[],
        ${guardianNames}::text[],
        ${guardianPhones}::text[],
        ${addressShorts}::text[],
        ${photoDataUrls}::text[],
        ${photoCrops}::text[],
        ${statuses}::text[],
        ${academicYears}::text[]
      ) AS u(
        id, nis, nisn, full_name, class_id, class_name, gender,
        birth_place, birth_date, guardian_name, guardian_phone,
        address_short, photo_data_url, photo_crop, status, academic_year
      )
      ON CONFLICT (id) DO UPDATE SET
        nis = EXCLUDED.nis,
        nisn = EXCLUDED.nisn,
        full_name = EXCLUDED.full_name,
        class_id = EXCLUDED.class_id,
        class_name = EXCLUDED.class_name,
        gender = EXCLUDED.gender,
        birth_place = EXCLUDED.birth_place,
        birth_date = EXCLUDED.birth_date,
        guardian_name = EXCLUDED.guardian_name,
        guardian_phone = EXCLUDED.guardian_phone,
        address_short = EXCLUDED.address_short,
        photo_data_url = CASE
          WHEN EXCLUDED.photo_data_url <> '' THEN EXCLUDED.photo_data_url
          ELSE sakala_students.photo_data_url
        END,
        photo_crop = COALESCE(sakala_students.photo_crop, EXCLUDED.photo_crop),
        status = EXCLUDED.status,
        academic_year = EXCLUDED.academic_year,
        updated_at = NOW()
      RETURNING *
    `;
    for (const r of rows) {
      saved.push(mapStudentDbRow(r as Record<string, unknown>));
    }
  }
  const metrics = finalizeBulkMetrics(
    'students_bulk_upsert',
    startedAt,
    batchCount,
    rawList.length,
    uniqueRows.length,
    saved.length
  );
  return { students: saved, metrics };
}

export async function bulkUpsertStudentsInNeon(rawList: unknown): Promise<NeonStudentRow[]> {
  const { students } = await bulkUpsertStudentsWithMetricsInNeon(rawList);
  return students;
}

export async function bulkUpdateStudentPhotosWithMetricsInNeon(
  rawUpdates: unknown
): Promise<{ updated: number; metrics: NeonBulkQueryMetrics }> {
  if (!Array.isArray(rawUpdates) || rawUpdates.length === 0) {
    throw new Error('Daftar foto unggahan tidak boleh kosong.');
  }
  if (rawUpdates.length > 150) {
    throw new Error('Maksimal 150 foto per batch unggahan.');
  }
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  const startedAt = nowMs();
  await ensureSchema(sql, url);

  const photoById = new Map<string, string>();
  for (const item of rawUpdates) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!SAFE_ENTITY_ID_RE.test(id)) continue;
    const photoDataUrl = sanitizePhotoDataUrl(item.photoDataUrl);
    if (!photoDataUrl) continue;
    photoById.set(id, photoDataUrl);
  }
  if (photoById.size === 0) {
    return {
      updated: 0,
      metrics: finalizeBulkMetrics(
        'students_photos_bulk_update',
        startedAt,
        0,
        rawUpdates.length,
        0,
        0
      ),
    };
  }

  const entries = Array.from(photoById.entries());
  const BATCH_SIZE = 50;
  let updated = 0;
  let batchCount = 0;

  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    batchCount += 1;
    const chunk = entries.slice(i, i + BATCH_SIZE);
    const ids = chunk.map(([id]) => id);
    const photos = chunk.map(([, photo]) => photo);
    const rows = await sql`
      UPDATE sakala_students AS s
      SET photo_data_url = u.photo_data_url, updated_at = NOW()
      FROM UNNEST(${ids}::text[], ${photos}::text[]) AS u(id, photo_data_url)
      WHERE s.id = u.id
      RETURNING s.id
    `;
    updated += rows.length;
  }
  const metrics = finalizeBulkMetrics(
    'students_photos_bulk_update',
    startedAt,
    batchCount,
    rawUpdates.length,
    entries.length,
    updated
  );
  return { updated, metrics };
}

export async function bulkUpdateStudentPhotosInNeon(rawUpdates: unknown): Promise<number> {
  const { updated } = await bulkUpdateStudentPhotosWithMetricsInNeon(rawUpdates);
  return updated;
}

export async function updateStudentStatusInNeon(rawIds: unknown, rawStatus: unknown): Promise<number> {
  if (!Array.isArray(rawIds) || rawIds.length === 0) return 0;
  const ids = rawIds
    .filter((v): v is string => typeof v === 'string' && SAFE_ENTITY_ID_RE.test(v.trim()))
    .map((v) => v.trim());
  if (ids.length === 0) return 0;
  const status = rawStatus === 'graduated' || rawStatus === 'transferred' ? rawStatus : 'active';
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    UPDATE sakala_students
    SET status = ${status}, updated_at = NOW()
    WHERE id = ANY(${ids})
    RETURNING id
  `;
  return rows.length;
}

export async function deleteStudentsFromNeon(rawIds: unknown): Promise<number> {
  if (!Array.isArray(rawIds) || rawIds.length === 0) return 0;
  const ids = rawIds
    .filter((v): v is string => typeof v === 'string' && SAFE_ENTITY_ID_RE.test(v.trim()))
    .map((v) => v.trim());
  if (ids.length === 0) return 0;
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    DELETE FROM sakala_students
    WHERE id = ANY(${ids})
    RETURNING id
  `;
  return rows.length;
}

export async function listCardProjectsFromNeon(): Promise<{
  configured: boolean;
  projects: NeonCardProjectRow[];
}> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return { configured: false, projects: [] };
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    SELECT id, title, card_kind, template_id, orientation, payload, created_at, updated_at
    FROM sakala_card_projects
    ORDER BY updated_at DESC
    LIMIT 100
  `;
  return {
    configured: true,
    projects: rows.map((row) => {
      const r = row as Record<string, unknown>;
      const payload = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
      return {
        id: String(r.id ?? ''),
        title: String(r.title ?? ''),
        cardKind: String(r.card_kind ?? 'student'),
        templateId: String(r.template_id ?? 'sovereign-classic'),
        orientation: r.orientation === 'portrait' ? 'portrait' : 'landscape',
        payload: isPlainObject(payload) ? payload : {},
        createdAt: toIsoStringOrNull(r.created_at),
        updatedAt: toIsoStringOrNull(r.updated_at),
      };
    }),
  };
}

export async function saveCardProjectToNeon(rawProject: unknown): Promise<NeonCardProjectRow> {
  if (!isPlainObject(rawProject)) {
    throw new Error('Payload proyek kartu tidak valid.');
  }
  const id =
    typeof rawProject.id === 'string' && SAFE_ENTITY_ID_RE.test(rawProject.id.trim())
      ? rawProject.id.trim()
      : `cproj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const title = cleanShortText(rawProject.title, 160) || 'Proyek Kartu Baru';
  const cardKind = cleanShortText(rawProject.cardKind, 40) || 'student';
  const templateId = cleanShortText(rawProject.templateId, 80) || 'sovereign-classic';
  const orientation = rawProject.orientation === 'portrait' ? 'portrait' : 'landscape';
  const payload = isPlainObject(rawProject.payload) ? rawProject.payload : {};
  const payloadJson = JSON.stringify(payload);
  if (payloadJson.length > 1_500_000) {
    throw new Error('Ukuran proyek kartu terlalu besar (maksimal 1,5 MB).');
  }

  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    INSERT INTO sakala_card_projects (id, title, card_kind, template_id, orientation, payload, created_at, updated_at)
    VALUES (${id}, ${title}, ${cardKind}, ${templateId}, ${orientation}, ${payloadJson}::jsonb, NOW(), NOW())
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      card_kind = EXCLUDED.card_kind,
      template_id = EXCLUDED.template_id,
      orientation = EXCLUDED.orientation,
      payload = EXCLUDED.payload,
      updated_at = NOW()
    RETURNING *
  `;
  const r = rows[0] as Record<string, unknown>;
  const savedPayload = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
  return {
    id: String(r.id ?? id),
    title: String(r.title ?? title),
    cardKind: String(r.card_kind ?? cardKind),
    templateId: String(r.template_id ?? templateId),
    orientation: r.orientation === 'portrait' ? 'portrait' : 'landscape',
    payload: isPlainObject(savedPayload) ? savedPayload : payload,
    createdAt: toIsoStringOrNull(r.created_at),
    updatedAt: toIsoStringOrNull(r.updated_at),
  };
}

export async function deleteCardProjectFromNeon(rawId: unknown): Promise<boolean> {
  if (typeof rawId !== 'string' || !SAFE_ENTITY_ID_RE.test(rawId.trim())) {
    return false;
  }
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    DELETE FROM sakala_card_projects
    WHERE id = ${rawId.trim()}
    RETURNING id
  `;
  return rows.length > 0;
}

const DEFAULT_INSTITUTION_ID = 'default';

export function normalizeInstitutionProfileInput(raw: unknown): Omit<NeonInstitutionProfileRow, 'updatedAt'> {
  if (!isPlainObject(raw)) {
    throw new Error('Profil lembaga harus berupa objek yang valid.');
  }
  const id =
    typeof raw.id === 'string' && SAFE_ENTITY_ID_RE.test(raw.id.trim())
      ? raw.id.trim()
      : DEFAULT_INSTITUTION_ID;
  const accentRaw = typeof raw.accentColor === 'string' ? raw.accentColor.trim() : '#064E3B';
  const accentColor = SAFE_HEX_COLOR_RE.test(accentRaw) ? accentRaw : '#064E3B';

  return {
    id,
    institutionName: cleanShortText(raw.institutionName, 160),
    subHeader: cleanShortText(raw.subHeader, 200),
    accentColor,
    leaderName: cleanShortText(raw.leaderName, 120),
    leaderNip: cleanShortText(raw.leaderNip, 60),
    logoUrl: sanitizeImageDataUrlWithLimit(raw.logoUrl, 450_000, 'logo lembaga'),
    signatureUrl: sanitizeImageDataUrlWithLimit(raw.signatureUrl, 450_000, 'tanda tangan'),
    stampUrl: sanitizeImageDataUrlWithLimit(raw.stampUrl, 450_000, 'stempel lembaga'),
  };
}

function mapInstitutionProfileRow(row: Record<string, unknown>): NeonInstitutionProfileRow {
  return {
    id: String(row.id ?? DEFAULT_INSTITUTION_ID),
    institutionName: String(row.institution_name ?? ''),
    subHeader: String(row.sub_header ?? ''),
    accentColor: String(row.accent_color ?? '#064E3B'),
    leaderName: String(row.leader_name ?? ''),
    leaderNip: String(row.leader_nip ?? ''),
    logoUrl: String(row.logo_url ?? ''),
    signatureUrl: String(row.signature_url ?? ''),
    stampUrl: String(row.stamp_url ?? ''),
    updatedAt: toIsoStringOrNull(row.updated_at),
  };
}

export async function getInstitutionProfileFromNeon(
  rawId?: unknown
): Promise<{ configured: boolean; profile: NeonInstitutionProfileRow | null }> {
  const id =
    typeof rawId === 'string' && SAFE_ENTITY_ID_RE.test(rawId.trim())
      ? rawId.trim()
      : DEFAULT_INSTITUTION_ID;
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return { configured: false, profile: null };
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    SELECT id, institution_name, sub_header, accent_color, leader_name, leader_nip,
           logo_url, signature_url, stamp_url, updated_at
    FROM institution_profiles
    WHERE id = ${id}
    LIMIT 1
  `;
  return {
    configured: true,
    profile: rows[0] ? mapInstitutionProfileRow(rows[0] as Record<string, unknown>) : null,
  };
}

export async function upsertInstitutionProfileInNeon(
  rawProfile: unknown
): Promise<NeonInstitutionProfileRow> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  const p = normalizeInstitutionProfileInput(rawProfile);
  await ensureSchema(sql, url);
  const rows = await sql`
    INSERT INTO institution_profiles (
      id, institution_name, sub_header, accent_color, leader_name, leader_nip,
      logo_url, signature_url, stamp_url, updated_at
    )
    VALUES (
      ${p.id}, ${p.institutionName}, ${p.subHeader}, ${p.accentColor}, ${p.leaderName}, ${p.leaderNip},
      ${p.logoUrl}, ${p.signatureUrl}, ${p.stampUrl}, NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      institution_name = EXCLUDED.institution_name,
      sub_header = EXCLUDED.sub_header,
      accent_color = EXCLUDED.accent_color,
      leader_name = EXCLUDED.leader_name,
      leader_nip = EXCLUDED.leader_nip,
      logo_url = EXCLUDED.logo_url,
      signature_url = EXCLUDED.signature_url,
      stamp_url = EXCLUDED.stamp_url,
      updated_at = NOW()
    RETURNING *
  `;
  return mapInstitutionProfileRow(rows[0] as Record<string, unknown>);
}

export function normalizeCardTemplateInput(
  raw: unknown
): Omit<NeonCardTemplateRow, 'createdAt' | 'updatedAt'> {
  if (!isPlainObject(raw)) {
    throw new Error('Template kartu harus berupa objek JSON yang valid.');
  }
  const id =
    typeof raw.id === 'string' && SAFE_ENTITY_ID_RE.test(raw.id.trim())
      ? raw.id.trim()
      : `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const name = cleanShortText(raw.name, 140) || 'Template Kustom';
  const styleTag = cleanShortText(raw.styleTag, 80) || 'custom-studio';
  const roleCategory: 'pelajar' | 'guru' | 'panitia' =
    raw.roleCategory === 'guru' || raw.roleCategory === 'panitia' ? raw.roleCategory : 'pelajar';
  const orientation: 'portrait' | 'landscape' =
    raw.orientation === 'landscape' ? 'landscape' : 'portrait';
  const frontBackgroundUrl = sanitizeImageDataUrlWithLimit(
    raw.frontBackgroundUrl,
    950_000,
    'background sisi depan'
  );
  const backBackgroundUrl = sanitizeImageDataUrlWithLimit(
    raw.backBackgroundUrl,
    950_000,
    'background sisi belakang'
  );
  const frontElements = Array.isArray(raw.frontElements) ? raw.frontElements.slice(0, 60) : [];
  const backElements = Array.isArray(raw.backElements) ? raw.backElements.slice(0, 60) : [];
  if (JSON.stringify(frontElements).length + JSON.stringify(backElements).length > 400_000) {
    throw new Error('Ukuran elemen template terlalu besar.');
  }

  return {
    id,
    name,
    styleTag,
    roleCategory,
    orientation,
    frontBackgroundUrl,
    backBackgroundUrl,
    frontElements,
    backElements,
  };
}

function mapCardTemplateRow(row: Record<string, unknown>): NeonCardTemplateRow {
  const parseArr = (val: unknown): unknown[] => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  };
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? 'Template Kustom'),
    styleTag: String(row.style_tag ?? ''),
    roleCategory:
      row.role_category === 'guru' || row.role_category === 'panitia'
        ? row.role_category
        : 'pelajar',
    orientation: row.orientation === 'landscape' ? 'landscape' : 'portrait',
    frontBackgroundUrl: String(row.front_background_url ?? ''),
    backBackgroundUrl: String(row.back_background_url ?? ''),
    frontElements: parseArr(row.front_elements),
    backElements: parseArr(row.back_elements),
    createdAt: toIsoStringOrNull(row.created_at),
    updatedAt: toIsoStringOrNull(row.updated_at),
  };
}

export async function listCardTemplatesFromNeon(): Promise<{
  configured: boolean;
  templates: NeonCardTemplateRow[];
}> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    return { configured: false, templates: [] };
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    SELECT id, name, style_tag, role_category, orientation,
           front_background_url, back_background_url, front_elements, back_elements,
           created_at, updated_at
    FROM card_templates
    ORDER BY updated_at DESC
    LIMIT 60
  `;
  return {
    configured: true,
    templates: rows.map((r) => mapCardTemplateRow(r as Record<string, unknown>)),
  };
}

export async function upsertCardTemplateInNeon(rawTemplate: unknown): Promise<NeonCardTemplateRow> {
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  const t = normalizeCardTemplateInput(rawTemplate);
  const frontJson = JSON.stringify(t.frontElements);
  const backJson = JSON.stringify(t.backElements);
  await ensureSchema(sql, url);
  const rows = await sql`
    INSERT INTO card_templates (
      id, name, style_tag, role_category, orientation,
      front_background_url, back_background_url, front_elements, back_elements,
      created_at, updated_at
    )
    VALUES (
      ${t.id}, ${t.name}, ${t.styleTag}, ${t.roleCategory}, ${t.orientation},
      ${t.frontBackgroundUrl}, ${t.backBackgroundUrl}, ${frontJson}::jsonb, ${backJson}::jsonb,
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      style_tag = EXCLUDED.style_tag,
      role_category = EXCLUDED.role_category,
      orientation = EXCLUDED.orientation,
      front_background_url = EXCLUDED.front_background_url,
      back_background_url = EXCLUDED.back_background_url,
      front_elements = EXCLUDED.front_elements,
      back_elements = EXCLUDED.back_elements,
      updated_at = NOW()
    RETURNING *
  `;
  return mapCardTemplateRow(rows[0] as Record<string, unknown>);
}

export async function deleteCardTemplateFromNeon(rawId: unknown): Promise<boolean> {
  if (typeof rawId !== 'string' || !SAFE_ENTITY_ID_RE.test(rawId.trim())) {
    return false;
  }
  const url = getDatabaseUrl();
  const sql = getSqlClient();
  if (!sql || !url) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada server Neon.');
  }
  await ensureSchema(sql, url);
  const rows = await sql`
    DELETE FROM card_templates
    WHERE id = ${rawId.trim()}
    RETURNING id
  `;
  return rows.length > 0;
}

