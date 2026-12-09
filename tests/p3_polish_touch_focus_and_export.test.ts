import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/domain/seed';
import { buildScheduleXlsxBytes } from '../src/utils/scheduleXlsxExport';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('P3 Keyboard Guard, Touch Hover, Focus Ring, Motion & Excel Export Polish', () => {
  it('1. MasterScreen & SettingsScreen menjaga Escape dialog topmost dan menonaktifkan shortcut saat modal aktif', () => {
    const masterSrc = readProjectFile('src/screens/MasterScreen.tsx');
    expect(masterSrc).toContain("document.querySelectorAll('[role=\"dialog\"][aria-modal=\"true\"]').length > 0");
    expect(masterSrc).not.toContain('setBulkConfirmMode(null);\n        }');

    const settingsSrc = readProjectFile('src/components/SettingsScreen.tsx');
    expect(settingsSrc).toContain('!event.defaultPrevented');
    expect(settingsSrc).toContain("document.querySelectorAll('[role=\"dialog\"][aria-modal=\"true\"]').length === 0");
    expect(settingsSrc).toContain('if (nonKbmMenuOpen || insertMenuState)');
  });

  it('2. SlotEditorModal & HistoryAndBackupScreen menandai ikon tombol dekoratif dengan aria-hidden="true"', () => {
    const slotSrc = readProjectFile('src/components/SlotEditorModal.tsx');
    expect(slotSrc).toContain('<Save size={15} aria-hidden="true" />');

    const historySrc = readProjectFile('src/screens/HistoryAndBackupScreen.tsx');
    expect(historySrc).toContain('<Upload size={15} aria-hidden="true" />');
  });

  it('3. OperatorOverviewScreen & signal-v3-jewel-identity.css menghormati prefers-reduced-motion serta fokus stepper terlihat', () => {
    const overviewSrc = readProjectFile('src/screens/OperatorOverviewScreen.tsx');
    expect(overviewSrc).toContain("import { useReducedMotion } from 'framer-motion';");
    expect(overviewSrc).toContain('const shouldReduceMotion = useReducedMotion();');
    expect(overviewSrc).toContain("shouldReduceMotion\n                      ? 'none'");

    const jewelCss = readProjectFile('src/styles/signal-v3-jewel-identity.css');
    expect(jewelCss).toContain('.s5-req-stepper:focus-within');
    expect(jewelCss).toContain('.schedule-cell-target-highlight {\n    animation: none !important;');
  });

  it('4. sakala-modern.css membatasi hover pada pointer halus, memberi umpan balik tekan tombol, dan membuka akses keyboard input berkas JSON', () => {
    const modernCss = readProjectFile('src/styles/sakala-modern.css');
    expect(modernCss).toContain('@media (hover: hover) and (pointer: fine)');
    expect(modernCss).toContain('.button-danger:active:not(:disabled)');
    expect(modernCss).toContain('.button-quiet:active:not(:disabled)');
    expect(modernCss).not.toMatch(/\.file-pick-button input\[type="file"\]\s*\{\s*display:\s*none;\s*\}/);
    expect(modernCss).toContain('.file-pick-button:focus-within');
  });

  it('5. Ekspor Excel (.xlsx) menggunakan font Arial, format desimal 0.0 Jam Efektif, dan pageSetup fitToWidth landscape', () => {
    const state = createDemoState();
    const bytes = buildScheduleXlsxBytes(state);
    const archive = unzipSync(bytes);

    const stylesXml = strFromU8(archive['xl/styles.xml']!);
    expect(stylesXml).toContain('<name val="Arial"/>');
    expect(stylesXml).not.toContain('Calibri');
    expect(stylesXml).toContain('<numFmt numFmtId="164" formatCode="0.0"/>');

    const sheet1Xml = strFromU8(archive['xl/worksheets/sheet1.xml']!);
    expect(sheet1Xml).toContain('<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
    expect(sheet1Xml).toContain('fitToWidth="1" fitToHeight="0"');

    const appLines = readProjectFile('src/App.tsx').split('\n').length;
    expect(appLines).toBeLessThan(2500);
  });
});
