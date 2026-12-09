import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Home, CalendarDays } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { SovereignSidebar } from '../src/components/SovereignSidebar';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('P1 Alur Kerja Operator, Aksesibilitas & Manajemen Fokus', () => {
  it('1. MotionSlideDrawer dan CommandPaletteModal memiliki topmost dialog Escape guard dan Tab focus trap', () => {
    const kpiMotionSrc = readProjectFile('src/components/KpiMotion.tsx');
    expect(kpiMotionSrc).toContain('function isTopmostDialog(');
    expect(kpiMotionSrc).toContain('function trapTabFocus(');
    expect(kpiMotionSrc).toContain('handleDrawerKeyDown');
    expect(kpiMotionSrc).toContain('prevFocusRef.current.isConnected');

    const drawerStart = kpiMotionSrc.indexOf('export function MotionSlideDrawer');
    const drawerBlock = kpiMotionSrc.slice(drawerStart);
    expect(drawerBlock).toContain('isTopmostDialog(panel)');
    expect(drawerBlock).toContain('trapTabFocus(panel, e)');
    expect(drawerBlock).toContain('if (!onClose || e.defaultPrevented || !isTopmost) return;');

    const paletteSrc = readProjectFile('src/components/CommandPaletteModal.tsx');
    expect(paletteSrc).toContain('const modalRef = useRef<HTMLDivElement>(null);');
    expect(paletteSrc).toContain('ref={modalRef}');
    expect(paletteSrc).toContain("e.key === 'Tab' && panel && isTopmost");
    expect(paletteSrc).toContain('if (e.defaultPrevented || !isTopmost) return;');
    expect(paletteSrc).toContain('previousFocusRef.current.isConnected');
  });

  it('2. Maximize preview memiliki semantik dialog/aria-modal, Tab trap, restore focus, dan HistoryScreen bersih dari listener ganda', () => {
    const livePreviewSrc = readProjectFile('src/components/LivePreviewViewport.tsx');
    expect(livePreviewSrc).toContain("role={isMaximized ? 'dialog' : 'region'}");
    expect(livePreviewSrc).toContain("aria-modal={isMaximized ? 'true' : undefined}");
    expect(livePreviewSrc).toContain('ref={maxBtnRef}');
    expect(livePreviewSrc).toContain('wasMaximizedRef');
    expect(livePreviewSrc).toContain("e.key === 'Tab' && stageRef.current");

    const scheduleViewportSrc = readProjectFile('src/components/ScheduleClassViewport.tsx');
    expect(scheduleViewportSrc).toContain("role={isMaximized ? 'dialog' : undefined}");
    expect(scheduleViewportSrc).toContain("aria-modal={isMaximized ? 'true' : undefined}");
    expect(scheduleViewportSrc).toContain('ref={maxBtnRef}');
    expect(scheduleViewportSrc).toContain('wasMaximizedRef');
    expect(scheduleViewportSrc).toContain("e.key === 'Tab' && blockRef.current");

    const historySrc = readProjectFile('src/screens/HistoryAndBackupScreen.tsx');
    expect(historySrc).not.toContain("window.addEventListener('keydown'");
  });

  it('3. SovereignSidebar mendukung Escape tooltip, fokus drawer mobile, dan menjaga Vault Lokal Aman', () => {
    const sidebarSrc = readProjectFile('src/components/SovereignSidebar.tsx');
    expect(sidebarSrc).toContain("if (e.key === 'Escape')");
    expect(sidebarSrc).toContain('mobileTriggerRef?: RefObject<HTMLButtonElement | null>');
    expect(sidebarSrc).toContain('asideRef');
    expect(sidebarSrc).toContain('handleDrawerTab');

    const markup = renderToStaticMarkup(
      createElement(SovereignSidebar, {
        activeScreen: 'overview',
        navGroups: [
          {
            sectionTitle: 'PERENCANAAN',
            items: [
              { id: 'overview', label: 'Beranda', icon: Home },
              { id: 'schedule', label: 'Jadwal Pelajaran', icon: CalendarDays },
            ],
          },
        ],
        sidebarOpen: false,
        sidebarCollapsed: false,
        schoolName: 'MTsN 1 Demo',
        academicYear: '2026/2027',
        semester: 'Ganjil',
        historyCount: 2,
        documentCount: 5,
        scheduleReady: true,
        onNavigate: () => {},
        onToggleCollapse: () => {},
        onCloseMobile: () => {},
        onOpenCommandPalette: () => {},
        onClickVault: () => {},
      }),
    );
    expect(markup).toContain('Vault Lokal Aman');
    expect(markup).toContain('2 versi · 5 arsip');

    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc).toContain('mobileMenuTriggerRef');
    expect(appSrc).toContain("document.querySelectorAll('[role=\"dialog\"][aria-modal=\"true\"]').length === 0");
  });

  it('4. CommandPaletteModal mencakup rute overview, requirements, generator, settings & tab mapel', () => {
    const paletteSrc = readProjectFile('src/components/CommandPaletteModal.tsx');
    expect(paletteSrc).toContain("id: 'nav-overview'");
    expect(paletteSrc).toContain("onNavigate('overview')");
    expect(paletteSrc).toContain("id: 'nav-requirements'");
    expect(paletteSrc).toContain("onNavigate('requirements')");
    expect(paletteSrc).toContain("id: 'nav-generator'");
    expect(paletteSrc).toContain("onNavigate('generator')");
    expect(paletteSrc).toContain("id: 'nav-settings'");
    expect(paletteSrc).toContain("onNavigate('settings')");
    expect(paletteSrc).toContain('onOpenSubjectsMaster?: () => void');
    expect(paletteSrc).toContain('if (onOpenSubjectsMaster)');

    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc).toContain('onOpenSubjectsMaster={() => {');
    expect(appSrc).toContain("setMasterTab('subjects');");
  });

  it('5. ScheduleScreen menampilkan tombol Undo 1-klik, lompat sel tepat dari Matriks Guru, menu keyboard, dan App.tsx < 2500 baris', () => {
    const schedSrc = readProjectFile('src/screens/ScheduleScreen.tsx');
    expect(schedSrc).toContain('onJumpToSlot?: (classId: string, day: Day, jpNo: number) => void;');
    expect(schedSrc).toContain('if (cls && onJumpToSlot)');
    expect(schedSrc).toContain('onJumpToSlot(cls.id, day, jpNo)');
    expect(schedSrc).toContain('<span>Urungkan</span>');
    expect(schedSrc).toContain('cellMenuRef');
    expect(schedSrc).toContain('cellMenuTriggerRef');
    expect(schedSrc).toContain("e.key === 'ArrowDown' || e.key === 'ArrowUp'");

    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc).toContain('onJumpToSlot={(classId, day, jpNo) => {');
    const lineCount = appSrc.split('\n').length;
    expect(lineCount).toBeLessThan(2500);
  });
});
