import cors from 'cors';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  bulkUpdateStudentPhotosWithMetricsInNeon,
  bulkUpsertStudentsWithMetricsInNeon,
  checkNeonConnection,
  deleteCardProjectFromNeon,
  deleteCardTemplateFromNeon,
  deleteStudentsFromNeon,
  getInstitutionProfileFromNeon,
  isNeonConfigured,
  listCardProjectsFromNeon,
  listCardTemplatesFromNeon,
  listStudentsFromNeon,
  loadWorkspaceFromNeon,
  loadWorkspaceSliceFromNeon,
  NeonConflictError,
  saveCardProjectToNeon,
  saveWorkspaceSliceToNeon,
  saveWorkspaceToNeon,
  updateStudentPhotoCropInNeon,
  updateStudentStatusInNeon,
  upsertCardTemplateInNeon,
  upsertInstitutionProfileInNeon,
  upsertStudentInNeon,
} from './server/neonDb.ts';

import { extractJsonFromGeminiText } from './server/aiJson.ts';

const app = express();
const rootDir = process.cwd();
const port = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const enableGemini = process.env.ENABLE_GEMINI_ASSISTANT !== 'false';
const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((value) => value.trim()).filter(Boolean);
const model = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI | null {
  if (!enableGemini) return null;
  const currentApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!currentApiKey) return null;
  return new GoogleGenAI({
    apiKey: currentApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseGeminiErrorInfo(error: unknown): { code: number; reason: string; message: string } {
  const rawMessage = error instanceof Error ? error.message : String(error ?? 'unknown error');
  let code = 0;
  let reason = '';
  let message = rawMessage;

  const statusProp = (error as { status?: unknown } | null)?.status;
  if (typeof statusProp === 'number') code = statusProp;

  try {
    const jsonStart = rawMessage.indexOf('{');
    if (jsonStart !== -1) {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ reason?: string }>;
        };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') code = parsed.error.code;
        if (typeof parsed.error.message === 'string') message = parsed.error.message;
        const detailReason = parsed.error.details?.find((d) => typeof d?.reason === 'string')?.reason;
        reason = detailReason || parsed.error.status || '';
      }
    }
  } catch {
    // Keep raw message if not JSON formatted
  }

  return { code, reason, message };
}

function isTransientGeminiError(error: unknown): boolean {
  const info = parseGeminiErrorInfo(error);
  if (info.reason === 'API_KEY_INVALID' || info.reason === 'PERMISSION_DENIED' || info.reason === 'NOT_FOUND') {
    return false;
  }
  if (info.code === 400 || info.code === 401 || info.code === 403 || info.code === 404) {
    return false;
  }
  return info.code === 429 || info.code >= 500 || /network|timeout|ECONNRESET|ETIMEDOUT|fetch failed/i.test(info.message);
}

const GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash';

async function generateGeminiContentWithRetry(
  client: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxAttempts = 3
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await client.models.generateContent(params);
    } catch (err) {
      lastError = err;
      const info = parseGeminiErrorInfo(err);
      if ((info.reason === 'NOT_FOUND' || info.code === 404) && params.model !== GEMINI_FALLBACK_MODEL) {
        const fallbackConfig = params.config ? { ...params.config } : undefined;
        if (fallbackConfig && 'thinkingConfig' in fallbackConfig) {
          delete (fallbackConfig as Record<string, unknown>).thinkingConfig;
        }
        return await client.models.generateContent({
          ...params,
          model: GEMINI_FALLBACK_MODEL,
          config: fallbackConfig,
        });
      }
      if (!isTransientGeminiError(err) || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 350 * Math.pow(2, attempt - 1);
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function resolveGeminiHttpError(routeName: string, error: unknown): { status: number; clientError: string } {
  const info = parseGeminiErrorInfo(error);
  const msgLower = info.message.toLowerCase();

  if (
    info.reason === 'API_KEY_INVALID' ||
    info.reason === 'PERMISSION_DENIED' ||
    info.code === 401 ||
    info.code === 403 ||
    msgLower.includes('api key not valid') ||
    msgLower.includes('api_key_invalid') ||
    msgLower.includes('permission denied')
  ) {
    console.warn(`Gemini ${routeName} unavailable (${info.reason || info.code || 'invalid key'}).`);
    return {
      status: 401,
      clientError:
        'API key Gemini pada server tidak valid atau ditolak. Silakan periksa atau pilih ulang GEMINI_API_KEY di panel Settings > Secrets.',
    };
  }

  if (info.reason === 'RESOURCE_EXHAUSTED' || info.code === 429) {
    console.warn(`Gemini ${routeName} rate/quota reached (429).`);
    return {
      status: 429,
      clientError:
        'Kuota permintaan Gemini API sementara tercapai (429). Tunggu sebentar atau periksa API key di Settings > Secrets.',
    };
  }

  if (info.reason === 'NOT_FOUND' || info.code === 404) {
    console.warn(`Gemini ${routeName} model not found (404).`);
    return {
      status: 404,
      clientError: `Model Gemini "${model}" tidak ditemukan atau belum didukung pada endpoint ini.`,
    };
  }

  console.error(`Gemini ${routeName} upstream error:`, info.message);
  return {
    status: 502,
    clientError: 'Layanan asisten AI sementara tidak merespons. Fungsi inti aplikasi tetap dapat digunakan.',
  };
}

const aiResponseCache = new Map<string, string>();
function getCachedAiText(keyParts: string[]): string | null {
  const hash = crypto.createHash('sha256').update(keyParts.join('|')).digest('hex');
  return aiResponseCache.get(hash) ?? null;
}
function setCachedAiText(keyParts: string[], value: string): void {
  const hash = crypto.createHash('sha256').update(keyParts.join('|')).digest('hex');
  if (aiResponseCache.size >= 120) {
    const firstKey = aiResponseCache.keys().next().value;
    if (firstKey) aiResponseCache.delete(firstKey);
  }
  aiResponseCache.set(hash, value);
}

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
if (corsOrigins.length) app.use(cors({ origin: corsOrigins }));

function requireAccessTokenIfConfigured(req: Request, res: Response, next: NextFunction): void {
  const configuredToken = process.env.SAKALA_ACCESS_TOKEN?.trim() || '';
  if (!configuredToken) {
    next();
    return;
  }
  const authHeader = req.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const altToken = (req.get('x-sakala-token') || '').trim();
  const presented = bearerToken || altToken;
  if (!presented) {
    res.status(401).json({ error: 'Token otorisasi server (SAKALA_ACCESS_TOKEN) diperlukan.' });
    return;
  }
  const expectedDigest = crypto.createHash('sha256').update(configuredToken).digest();
  const actualDigest = crypto.createHash('sha256').update(presented).digest();
  if (!crypto.timingSafeEqual(expectedDigest, actualDigest)) {
    res.status(401).json({ error: 'Token otorisasi server tidak valid.' });
    return;
  }
  next();
}

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  requireAccessTokenIfConfigured(req, res, next);
});

const aiJsonParser = express.json({ limit: '16kb', strict: true });
const workspaceJsonParser = express.json({ limit: '12mb', strict: true });

// Basic per-process throttle: defense-in-depth only, not a substitute for access control.
const windows = new Map<string, { start: number; count: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 8;
function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const current = windows.get(key);
  if (windows.size > 1000) {
    for (const [client, window] of windows) if (now - window.start >= WINDOW_MS) windows.delete(client);
  }
  if (!current || now - current.start >= WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    next();
    return;
  }
  if (current.count >= MAX_REQUESTS) {
    res.status(429).json({ error: 'Batas bantuan AI sementara tercapai. Coba lagi setelah beberapa menit.' });
    return;
  }
  current.count += 1;
  next();
}

const syncWindows = new Map<string, { start: number; count: number }>();
const SYNC_WINDOW_MS = 60 * 1000;
const MAX_SYNC_REQUESTS = 120;
function syncRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const current = syncWindows.get(key);
  if (syncWindows.size > 1000) {
    for (const [client, window] of syncWindows) if (now - window.start >= SYNC_WINDOW_MS) syncWindows.delete(client);
  }
  if (!current || now - current.start >= SYNC_WINDOW_MS) {
    syncWindows.set(key, { start: now, count: 1 });
    next();
    return;
  }
  if (current.count >= MAX_SYNC_REQUESTS) {
    res.status(429).json({ error: 'Terlalu banyak permintaan sinkronisasi dalam satu menit.' });
    return;
  }
  current.count += 1;
  next();
}

app.get(['/healthz', '/health'], (_req: Request, res: Response) => {
  res.status(200).send('OK');
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    app: 'SAKALA',
    version: '1.2.1',
    aiAvailable: Boolean(getGeminiClient()),
    databaseConfigured: isNeonConfigured(),
  });
});

app.get('/api/db/status', async (_req: Request, res: Response) => {
  const status = await checkNeonConnection();
  res.status(status.configured && !status.connected ? 502 : 200).json(status);
});

app.get('/api/workspace', syncRateLimit, async (_req: Request, res: Response) => {
  try {
    const record = await loadWorkspaceFromNeon();
    res.json(record);
  } catch (error) {
    console.error('Neon workspace load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(502).json({
      configured: isNeonConfigured(),
      exists: false,
      state: null,
      updatedAt: null,
      error: 'Gagal memuat data ruang kerja dari database Neon.',
    });
  }
});

app.put('/api/workspace', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({
      ok: false,
      configured: false,
      error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).',
    });
    return;
  }

  try {
    const expectedUpdatedAt =
      typeof req.body?.expectedUpdatedAt === 'string' || req.body?.expectedUpdatedAt === null
        ? req.body.expectedUpdatedAt
        : null;
    const forceOverwrite = Boolean(req.body?.forceOverwrite);
    const syncSlices = Boolean(req.body?.syncSlices);
    const result = await saveWorkspaceToNeon(req.body?.state, undefined, {
      expectedUpdatedAt,
      forceOverwrite,
      syncSlices,
    });
    res.json({
      ok: true,
      configured: true,
      updatedAt: result.updatedAt,
      sliceUpdatedAt: result.sliceUpdatedAt,
    });
  } catch (error) {
    if (error instanceof NeonConflictError) {
      res.status(409).json({
        ok: false,
        configured: true,
        conflict: true,
        serverUpdatedAt: error.serverUpdatedAt,
        error: error.message,
      });
      return;
    }
    const message = error instanceof Error ? error.message : 'Gagal menyimpan data ke database Neon.';
    const isClientError =
      message.includes('Payload') ||
      message.includes('pengaturan') ||
      message.includes('Struktur') ||
      message.includes('Format') ||
      message.includes('Identitas');
    if (!isClientError) {
      console.error('Neon workspace save failed:', message);
    }
    res.status(isClientError ? 400 : 502).json({
      ok: false,
      configured: true,
      error: isClientError ? message : 'Gagal menyimpan data ruang kerja ke database Neon.',
    });
  }
});

app.get('/api/workspace/slice/:slice', syncRateLimit, async (req: Request, res: Response) => {
  try {
    const record = await loadWorkspaceSliceFromNeon(req.params.slice);
    res.json(record);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal memuat slice workspace dari Neon.';
    const isClientError = message.includes('tidak valid');
    if (!isClientError) {
      console.error('Neon workspace slice load failed:', message);
    }
    res.status(isClientError ? 400 : 502).json({
      configured: isNeonConfigured(),
      exists: false,
      slice: req.params.slice,
      payload: null,
      updatedAt: null,
      error: isClientError ? message : 'Gagal memuat slice data ruang kerja dari database Neon.',
    });
  }
});

app.put('/api/workspace/slice/:slice', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({
      ok: false,
      configured: false,
      error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).',
    });
    return;
  }

  try {
    const expectedUpdatedAt =
      typeof req.body?.expectedUpdatedAt === 'string' || req.body?.expectedUpdatedAt === null
        ? req.body.expectedUpdatedAt
        : null;
    const forceOverwrite = Boolean(req.body?.forceOverwrite);
    const result = await saveWorkspaceSliceToNeon(req.params.slice, req.body?.payload, undefined, {
      expectedUpdatedAt,
      forceOverwrite,
    });
    res.json({ ok: true, configured: true, slice: result.slice, updatedAt: result.updatedAt });
  } catch (error) {
    if (error instanceof NeonConflictError) {
      res.status(409).json({
        ok: false,
        configured: true,
        conflict: true,
        serverUpdatedAt: error.serverUpdatedAt,
        error: error.message,
      });
      return;
    }
    const message = error instanceof Error ? error.message : 'Gagal menyimpan slice workspace ke Neon.';
    const isClientError =
      message.includes('tidak valid') ||
      message.includes('Payload') ||
      message.includes('Struktur') ||
      message.includes('Format');
    if (!isClientError) {
      console.error('Neon workspace slice save failed:', message);
    }
    res.status(isClientError ? 400 : 502).json({
      ok: false,
      configured: true,
      error: isClientError ? message : 'Gagal menyimpan slice ruang kerja ke database Neon.',
    });
  }
});

app.get('/api/students', syncRateLimit, async (_req: Request, res: Response) => {
  try {
    const result = await listStudentsFromNeon();
    res.json(result);
  } catch (error) {
    console.error('Neon students load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(502).json({
      configured: isNeonConfigured(),
      students: [],
      error: 'Gagal memuat data induk siswa dari database Neon.',
    });
  }
});

app.post('/api/students', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const student = await upsertStudentInNeon(req.body?.student ?? req.body);
    res.json({ ok: true, student });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan data siswa ke Neon.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/students/bulk', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const { students, metrics } = await bulkUpsertStudentsWithMetricsInNeon(req.body?.students);
    res.setHeader(
      'Server-Timing',
      `neon-bulk;dur=${metrics.durationMs};desc="${metrics.batchCount} batches/${metrics.processedCount} rows"`
    );
    res.json({ ok: true, count: students.length, students });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal mengimpor data siswa ke Neon.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/students/photos/bulk', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const { updated, metrics } = await bulkUpdateStudentPhotosWithMetricsInNeon(req.body?.updates);
    res.setHeader(
      'Server-Timing',
      `neon-bulk;dur=${metrics.durationMs};desc="${metrics.batchCount} batches/${metrics.processedCount} rows"`
    );
    res.json({ ok: true, updated });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal mengunggah foto siswa ke Neon.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/students/status', syncRateLimit, aiJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const updated = await updateStudentStatusInNeon(req.body?.ids, req.body?.status);
    res.json({ ok: true, updated });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal memperbarui status siswa.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/students/:id/photo-crop', syncRateLimit, aiJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const student = await updateStudentPhotoCropInNeon(req.params.id, req.body?.photoCrop ?? req.body);
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan di database Neon.' });
      return;
    }
    res.json({ ok: true, student });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal memperbarui posisi foto siswa.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/students', syncRateLimit, aiJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const deleted = await deleteStudentsFromNeon(req.body?.ids);
    res.json({ ok: true, deleted });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus data siswa dari Neon.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/institution-profile', syncRateLimit, async (_req: Request, res: Response) => {
  try {
    const result = await getInstitutionProfileFromNeon();
    res.json(result);
  } catch (error) {
    console.error('Neon institution profile load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(502).json({
      configured: isNeonConfigured(),
      profile: null,
      error: 'Gagal memuat profil lembaga dari database Neon.',
    });
  }
});

app.put('/api/institution-profile', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const profile = await upsertInstitutionProfileInNeon(req.body?.profile ?? req.body);
    res.json({ ok: true, profile });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan profil lembaga ke Neon.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/card-templates', syncRateLimit, async (_req: Request, res: Response) => {
  try {
    const result = await listCardTemplatesFromNeon();
    res.json(result);
  } catch (error) {
    console.error('Neon card templates load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(502).json({
      configured: isNeonConfigured(),
      templates: [],
      error: 'Gagal memuat template kustom dari database Neon.',
    });
  }
});

app.post('/api/card-templates', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const template = await upsertCardTemplateInNeon(req.body?.template ?? req.body);
    res.json({ ok: true, template });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan template kartu ke Neon.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/card-templates/:id', syncRateLimit, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const deleted = await deleteCardTemplateFromNeon(req.params.id);
    res.json({ ok: true, deleted });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus template kartu.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/card-projects', syncRateLimit, async (_req: Request, res: Response) => {
  try {
    const result = await listCardProjectsFromNeon();
    res.json(result);
  } catch (error) {
    console.error('Neon card projects load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(502).json({
      configured: isNeonConfigured(),
      projects: [],
      error: 'Gagal memuat proyek kartu dari database Neon.',
    });
  }
});

app.post('/api/card-projects', syncRateLimit, workspaceJsonParser, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const project = await saveCardProjectToNeon(req.body?.project ?? req.body);
    res.json({ ok: true, project });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan proyek kartu ke Neon.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/card-projects/:id', syncRateLimit, async (req: Request, res: Response) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server (DATABASE_URL).' });
    return;
  }
  try {
    const deleted = await deleteCardProjectFromNeon(req.params.id);
    res.json({ ok: true, deleted });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus proyek kartu.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/ai/explain', aiJsonParser, rateLimit, async (req: Request, res: Response) => {
  const aiClient = getGeminiClient();
  if (!aiClient) {
    res.status(503).json({
      error:
        'Asisten AI belum diaktifkan atau GEMINI_API_KEY belum terpasang di Settings > Secrets. SAKALA tetap berfungsi penuh tanpa AI.',
    });
    return;
  }
  const issue = typeof req.body?.issue === 'string' ? req.body.issue.trim().slice(0, 2000) : '';
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 1200) : '';
  if (!issue && !question) {
    res.status(400).json({ error: 'Kirim deskripsi konflik atau pertanyaan singkat.' });
    return;
  }
  const cached = getCachedAiText(['explain', issue, question]);
  if (cached) {
    res.json({ answer: cached, cached: true });
    return;
  }
  const prompt = [
    'Anda adalah asisten penjelas untuk aplikasi penjadwalan sekolah SAKALA.',
    'Jelaskan masalah secara ringkas dalam bahasa Indonesia (maksimal 180 kata), lalu berikan 1-3 langkah pemeriksaan yang aman.',
    'Jangan pernah menyatakan jadwal valid, menerbitkan jadwal, mengubah data, atau mengesampingkan aturan deterministik.',
    'Jangan meminta nama lengkap siswa, data pribadi, kredensial, atau data rahasia.',
    'Semua saran hanyalah bantuan. Validator program adalah sumber keputusan final.',
    issue ? `Deskripsi konflik/hasil validator: ${issue}` : '',
    question ? `Pertanyaan operator: ${question}` : '',
  ].filter(Boolean).join('\n\n');
  try {
    const result = await generateGeminiContentWithRetry(aiClient, {
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = result.text?.trim() || 'Gemini tidak mengembalikan penjelasan. Gunakan hasil validator aplikasi.';
    setCachedAiText(['explain', issue, question], text);
    res.json({ answer: text });
  } catch (error) {
    const mapped = resolveGeminiHttpError('explain', error);
    res.status(mapped.status).json({ error: mapped.clientError });
  }
});

app.post('/api/ai/parse-roster', aiJsonParser, rateLimit, async (req: Request, res: Response) => {
  const aiClient = getGeminiClient();
  if (!aiClient) {
    res.status(503).json({
      error:
        'Asisten AI belum aktif (periksa GEMINI_API_KEY di Settings > Secrets). Gunakan fitur Impor Excel/CSV.',
    });
    return;
  }
  const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim().slice(0, 10000) : '';
  const mode = req.body?.mode === 'committee' || req.body?.mode === 'participant' ? req.body.mode : 'students';
  const defaultClassName = typeof req.body?.defaultClassName === 'string' ? req.body.defaultClassName.trim().slice(0, 40) : '';
  if (!rawText || rawText.length < 4) {
    res.status(400).json({ error: 'Tempel daftar teks mentah terlebih dahulu.' });
    return;
  }

  const cached = getCachedAiText(['parse-roster', mode, defaultClassName, rawText]);
  if (cached) {
    res.json({ items: JSON.parse(cached), cached: true });
    return;
  }

  const prompt = [
    `Ekstrak daftar ${mode === 'committee' ? 'panitia acara sekolah' : mode === 'participant' ? 'peserta kegiatan/ujian sekolah' : 'siswa madrasah'} dari teks bebas berikut menjadi JSON terstruktur.`,
    defaultClassName ? `Jika kelas tidak disebut per baris, gunakan kelas default "${defaultClassName}".` : '',
    'Bersihkan nomor urut (misal "1.", "-") dari nama. Pastikan nama menggunakan kapitalisasi Title Case yang rapi.',
    'Teks sumber:\n' + rawText,
  ].filter(Boolean).join('\n\n');

  try {
    const result = await generateGeminiContentWithRetry(aiClient, {
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              fullName: { type: Type.STRING, description: 'Nama lengkap tanpa nomor urut' },
              codeOrId: { type: Type.STRING, description: 'NISN, NIS, atau Nomor Peserta jika ada, kosongkan jika tidak ada' },
              secondaryId: { type: Type.STRING, description: 'NIS atau NIP tambahan jika ada' },
              className: { type: Type.STRING, description: 'Nama kelas/rombel (misal VII-A) atau unit' },
              roleOrDetail: { type: Type.STRING, description: 'Jabatan panitia, ruang ujian, atau info tambahan' },
              gender: { type: Type.STRING, description: 'L untuk laki-laki atau P untuk perempuan' },
              guardianName: { type: Type.STRING, description: 'Nama wali jika disebut' },
            },
            required: ['fullName'],
          },
        },
      },
    });

    const jsonStr = result.text ?? '[]';
    const parsed = extractJsonFromGeminiText(jsonStr);
    const items = Array.isArray(parsed) ? parsed.slice(0, 250) : [];
    setCachedAiText(['parse-roster', mode, defaultClassName, rawText], JSON.stringify(items));
    res.json({ items });
  } catch (error) {
    const mapped = resolveGeminiHttpError('parse-roster', error);
    res.status(mapped.status).json({ error: mapped.clientError });
  }
});

app.post('/api/ai/card-rules', aiJsonParser, rateLimit, async (req: Request, res: Response) => {
  const aiClient = getGeminiClient();
  if (!aiClient) {
    res.status(503).json({
      error:
        'Asisten AI belum aktif (periksa GEMINI_API_KEY di Settings > Secrets). Tata tertib dapat diedit manual.',
    });
    return;
  }
  const cardKind = typeof req.body?.cardKind === 'string' ? req.body.cardKind.trim().slice(0, 40) : 'student';
  const eventTitle = typeof req.body?.eventTitle === 'string' ? req.body.eventTitle.trim().slice(0, 120) : '';
  const schoolName = typeof req.body?.schoolName === 'string' ? req.body.schoolName.trim().slice(0, 120) : 'Madrasah Tsanawiyah';

  const cached = getCachedAiText(['card-rules', cardKind, eventTitle, schoolName]);
  if (cached) {
    res.json({ rules: JSON.parse(cached), cached: true });
    return;
  }

  const prompt = `Buat tepat 4 butir ketentuan / tata tertib singkat untuk sisi belakang kartu sekolah jenis "${cardKind}" ${eventTitle ? `untuk kegiatan "${eventTitle}"` : ''} di ${schoolName}. Setiap butir maksimal 14 kata dalam bahasa Indonesia resmi yang sopan dan langsung dapat dicetak di kartu.`;

  try {
    const result = await generateGeminiContentWithRetry(aiClient, {
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    });
    const parsed = extractJsonFromGeminiText(result.text ?? '[]');
    const rules = Array.isArray(parsed)
      ? parsed.filter((r): r is string => typeof r === 'string' && r.trim().length > 0).slice(0, 5)
      : [];
    setCachedAiText(['card-rules', cardKind, eventTitle, schoolName], JSON.stringify(rules));
    res.json({ rules });
  } catch (error) {
    const mapped = resolveGeminiHttpError('card-rules', error);
    res.status(mapped.status).json({ error: mapped.clientError });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(rootDir, 'dist');
    app.use(express.static(distPath, { index: 'index.html', maxAge: '1h' }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'), (error) => {
        if (error && !res.headersSent) res.status(404).send('Build aplikasi belum tersedia. Jalankan npm run build.');
      });
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SAKALA server listening on http://0.0.0.0:${port}`);
    if (!getGeminiClient()) console.log('Gemini assistant OFF. Core scheduling features do not require an API key.');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
