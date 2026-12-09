import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('P2 Konsistensi Visual, Tipografi, Simbol UI & Safeguard Aksi Destruktif', () => {
  it('1. Modal primitive menetapkan type="button" & aria-hidden ikon dekoratif serta RequirementsScreen bebas Escape listener ganda', () => {
    const primSrc = readProjectFile('src/components/ScreenPrimitives.tsx');
    expect(primSrc).toContain(
      '<button type="button" className="icon-button" onClick={onClose} aria-label="Tutup dialog">',
    );
    expect(primSrc).toContain('<div className="empty-icon" aria-hidden="true">');
    expect(primSrc).toContain('<div className="modal-title-icon" aria-hidden="true">');

    const reqSrc = readProjectFile('src/screens/RequirementsScreen.tsx');
    expect(reqSrc).not.toContain("window.addEventListener('keydown'");
    expect(reqSrc).toContain('pendingDeleteReq');
  });

  it('2. GeneratorScreen memproteksi hapus kandidat dengan modal konfirmasi sebelum memanggil onDeleteCandidate', () => {
    const genSrc = readProjectFile('src/screens/GeneratorScreen.tsx');
    expect(genSrc).toContain('pendingDeleteCandidate');
    expect(genSrc).toContain('setPendingDeleteCandidate(cand)');
    expect(genSrc).toContain('title="Konfirmasi Hapus Kandidat"');
    expect(genSrc).toContain('s5-bulk-confirm-callout is-danger');
    expect(genSrc).toContain('Ya, Hapus Kandidat');
    expect(genSrc).toMatch(/onDeleteCandidate\(pendingDeleteCandidate\.id\)/);
  });

  it('3. Simbol raw peringatan dan panah manual di TemplateManager & ScheduleScreen diganti ikon Lucide SVG', () => {
    const tplSrc = readProjectFile('src/components/persuratan/TemplateManager.tsx');
    expect(tplSrc).not.toContain('⚠ {w}');
    expect(tplSrc).toContain('<AlertTriangle size={13}');

    const schedSrc = readProjectFile('src/screens/ScheduleScreen.tsx');
    expect(schedSrc).not.toContain("'✕ Bentrok'");
    expect(schedSrc).not.toContain("'↳ Pindah Sini'");
    expect(schedSrc).toContain('<XCircle size={12} aria-hidden="true" />');
    expect(schedSrc).toContain('<span>Bentrok</span>');
    expect(schedSrc).toContain('<ArrowLeftRight size={12} aria-hidden="true" />');
    expect(schedSrc).toContain('<span>Pindah Sini</span>');
  });

  it('4. Grid jam berhalangan guru & grafik Recharts menegakkan ukuran teks >= 12px serta heading Sorotan Keseimbangan Harian non-uppercase', () => {
    const entitySrc = readProjectFile('src/components/EntityEditModal.tsx');
    expect(entitySrc).not.toMatch(/fontSize:\s*'10\.5px'|fontSize:\s*'11px'|fontSize:\s*'11\.5px'/);
    expect(entitySrc).toContain("fontSize: '12px'");

    const drawerSrc = readProjectFile('src/components/InspectorSlideDrawer.tsx');
    expect(drawerSrc).not.toMatch(/fontSize:\s*'10\.5px'|fontSize:\s*'11px'|fontSize:\s*'11\.5px'/);
    expect(drawerSrc).toContain("fontSize: '12px'");

    const workloadSrc = readProjectFile('src/components/WorkloadDashboard.tsx');
    expect(workloadSrc).not.toMatch(/fontSize:\s*11(\.5)?\b/);
    expect(workloadSrc).toContain("tick={{ fill: '#465D56', fontSize: 12, fontWeight: 600 }}");
    expect(workloadSrc).toContain('Sorotan Keseimbangan Harian');
    expect(workloadSrc).not.toMatch(
      /letterSpacing:\s*'0\.05em'[^}]*textTransform:\s*'uppercase'[\s\S]{0,80}Sorotan Keseimbangan Harian/,
    );
  });

  it('5. CSS menyatukan utility kelas Validasi/Generator, ring fokus :focus-visible, reduced-motion, dan menjaga App.tsx < 2500 baris', () => {
    const cssSrc = readProjectFile('src/styles/sakala-design-system.css');
    expect(cssSrc).toContain('.s5-validation-success-card');
    expect(cssSrc).toContain('.s5-validation-success-icon');
    expect(cssSrc).toContain('.s5-gen-seed-input');
    expect(cssSrc).toContain('.s5-cand-kpi-grid');
    expect(cssSrc).toContain('.s5-cand-kpi-box');
    expect(cssSrc).toContain('.s5-cand-class-pill');
    expect(cssSrc).toContain('.quick-cell-trigger:focus-visible');
    expect(cssSrc).toContain('.s5-dock-btn:focus-visible');
    expect(cssSrc).toContain('.s5-info-icon-trigger:focus-visible');
    expect(cssSrc).toContain('.s5-live-retry-btn:focus-visible');
    expect(cssSrc).toContain('.s5-gen-seed-input:focus-visible');
    expect(cssSrc).toContain('.spinning,');
    expect(cssSrc).toContain('.s5-radar-pulse,');
    expect(cssSrc).toContain('.s5-live-pulse-dot');
    expect(cssSrc).toContain('animation: none !important;');

    const valSrc = readProjectFile('src/screens/ValidationScreen.tsx');
    expect(valSrc).toContain('s5-validation-success-card');
    expect(valSrc).toContain('s5-validation-success-icon');

    const genSrc = readProjectFile('src/screens/GeneratorScreen.tsx');
    expect(genSrc).toContain('s5-gen-seed-input');
    expect(genSrc).toContain('s5-cand-kpi-grid');
    expect(genSrc).toContain('s5-cand-kpi-box');
    expect(genSrc).toContain('s5-cand-class-pill');

    const appLines = readProjectFile('src/App.tsx').split('\n').length;
    expect(appLines).toBeLessThan(2500);
  });
});
