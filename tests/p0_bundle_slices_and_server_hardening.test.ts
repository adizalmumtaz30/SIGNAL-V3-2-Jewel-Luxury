import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractSlicePayloadFromState,
  loadWorkspaceSliceFromNeon,
  normalizeWorkspaceSliceName,
  saveWorkspaceSliceToNeon,
  validateWorkspaceSlicePayload,
} from '../server/neonDb';
import { createDemoState } from '../src/domain/seed';
import {
  diffWorkspaceDomains,
  extractWorkspaceSlice,
} from '../src/storage/neonSync';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('P0 Bundle Splitting, Modular Neon Slices & Server Hardening', () => {
  it('1. Vite manualChunks & React.lazy di App.tsx memisahkan modul berat tanpa melampaui batas baris', () => {
    const viteCfg = readProjectFile('vite.config.ts');
    for (const chunkName of [
      'vendor-react',
      'vendor-motion',
      'vendor-icons',
      'vendor-pdf',
      'vendor-docs',
      'vendor-editor',
      'vendor-charts',
      'vendor-dnd',
      'vendor-capture',
    ]) {
      expect(viteCfg).toContain(chunkName);
    }

    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc.split('\n').length).toBeLessThan(2500);
    for (const lazyComp of [
      'WorkloadDashboard',
      'AttendanceScreen',
      'PersuratanWorkspace',
      'SchoolCardsScreen',
      'SettingsScreen',
      'QuickValidationModal',
      'SchedulePdfExportModal',
      'EntityEditModal',
      'CommandPaletteModal',
      'TimeMachineDrawer',
      'InspectorSlideDrawer',
      'TeacherAssignmentDrawer',
    ]) {
      expect(appSrc).toMatch(new RegExp(`const ${lazyComp} = lazy(?:WithRetry)?\\(`));
    }
    expect(appSrc).toContain('<Suspense');
  });

  it('2. Server Neon slice helpers memvalidasi allowlist slice, menyaring field kanonik, dan menjaga skema utama sakala_workspaces', async () => {
    expect(normalizeWorkspaceSliceName('attendance')).toBe('attendance');
    expect(normalizeWorkspaceSliceName('persuratan')).toBe('persuratan');
    expect(() => normalizeWorkspaceSliceName('settings')).toThrow();
    expect(() => normalizeWorkspaceSliceName('../admin')).toThrow();

    const demo = createDemoState();
    const attSlice = extractSlicePayloadFromState(
      { ...demo, rogueField: 'ignored' } as unknown as Record<string, unknown>,
      'attendance',
    );
    expect(Object.keys(attSlice).sort()).toEqual([
      'attendance',
      'holidays',
    ]);
    expect('rogueField' in attSlice).toBe(false);

    const persuratanSlice = extractSlicePayloadFromState(
      { ...demo, rogueField: 'ignored' } as unknown as Record<string, unknown>,
      'persuratan',
    );
    expect(Object.keys(persuratanSlice).sort()).toEqual([
      'customTemplates',
      'documentAttachments',
      'documentVersions',
      'documents',
      'intakeDrafts',
      'templatePreferences',
    ]);

    expect(validateWorkspaceSlicePayload('attendance', attSlice)).toEqual(attSlice);
    expect(validateWorkspaceSlicePayload('persuratan', persuratanSlice)).toEqual(persuratanSlice);

    expect(() => validateWorkspaceSlicePayload('attendance', null)).toThrow();
    expect(() =>
      validateWorkspaceSlicePayload('attendance', { attendance: 'invalid' }),
    ).toThrow();
    expect(() =>
      validateWorkspaceSlicePayload('persuratan', { documents: 'invalid' }),
    ).toThrow();

    const prevDb = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const unloaded = await loadWorkspaceSliceFromNeon('attendance');
      expect(unloaded).toEqual({
        configured: false,
        exists: false,
        slice: 'attendance',
        payload: null,
        updatedAt: null,
      });

      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/sakala_test';
      await expect(
        saveWorkspaceSliceToNeon('attendance', attSlice, undefined, {
          expectedUpdatedAt: 'invalid-iso',
        }),
      ).rejects.toThrow('Format expectedUpdatedAt tidak valid.');
    } finally {
      if (prevDb === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = prevDb;
      }
    }

    const neonDbSrc = readProjectFile('server/neonDb.ts');
    expect(neonDbSrc).toContain('CREATE TABLE IF NOT EXISTS sakala_workspaces');
    expect(neonDbSrc).toContain('CREATE TABLE IF NOT EXISTS sakala_workspace_slices');
  });

  it('3. diffWorkspaceDomains mengisolasi perubahan Attendance & Persuratan dari mutasi core jadwal', () => {
    const base = createDemoState();

    const attOnly = {
      ...base,
      attendance: [...(base.attendance ?? [])],
    };
    expect(diffWorkspaceDomains(base, attOnly)).toEqual({
      coreChanged: false,
      attendanceChanged: true,
      persuratanChanged: false,
    });

    const persuratanOnly = {
      ...base,
      documents: [...(base.documents ?? [])],
    };
    expect(diffWorkspaceDomains(base, persuratanOnly)).toEqual({
      coreChanged: false,
      attendanceChanged: false,
      persuratanChanged: true,
    });

    const coreOnly = {
      ...base,
      draft: [...(base.draft ?? [])],
    };
    expect(diffWorkspaceDomains(base, coreOnly)).toEqual({
      coreChanged: true,
      attendanceChanged: false,
      persuratanChanged: false,
    });

    const extractedAtt = extractWorkspaceSlice(base, 'attendance');
    expect(Array.isArray(extractedAtt.attendance)).toBe(true);
    const extractedPersuratan = extractWorkspaceSlice(base, 'persuratan');
    expect(Array.isArray(extractedPersuratan.documents)).toBe(true);
  });

  it('4. Server mengamankan trust proxy, header keamanan kompatibel iframe, guard token opsional, slice endpoints & fallback model Gemini', () => {
    const serverSrc = readProjectFile('server.ts');
    const envExample = readProjectFile('.env.example');

    expect(serverSrc).toContain("app.set('trust proxy', 1)");
    expect(serverSrc).toContain("'X-Content-Type-Options', 'nosniff'");
    expect(serverSrc).toContain("'Referrer-Policy', 'strict-origin-when-cross-origin'");
    expect(serverSrc).not.toContain('X-Frame-Options');
    expect(serverSrc).toContain('SAKALA_ACCESS_TOKEN');
    expect(serverSrc).toContain('timingSafeEqual');
    expect(serverSrc).toContain("app.get('/api/workspace/slice/:slice'");
    expect(serverSrc).toContain("app.put('/api/workspace/slice/:slice'");
    expect(serverSrc).toContain('GEMINI_FALLBACK_MODEL');
    expect(serverSrc).not.toMatch(/\bSIGNAL\b/);

    expect(envExample).toContain('SAKALA_ACCESS_TOKEN=');
  });
});
