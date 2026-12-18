import type { AppSettings } from '../domain/types';

const HONORIFIC_PREFIXES = new Set([
  'h',
  'hj',
  'dr',
  'drs',
  'dra',
  'prof',
  'kh',
  'k',
  'ust',
  'ustadz',
  'ustadzah',
  'ustdz',
  'bpk',
  'bapak',
  'ibu',
  'ny',
  'tn',
  'ir',
]);

export interface PersonalOperatorIdentity {
  initials: string;
  displayName: string | null;
  roleLabel: string;
  tooltip: string;
}

export function getIndonesianTimeGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function formatIndonesianFullDate(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString('id-ID');
  }
}

function stripAcademicSuffix(rawName: string): string {
  const commaIdx = rawName.indexOf(',');
  const base = commaIdx > 0 ? rawName.slice(0, commaIdx) : rawName;
  return base.replace(/\s+/g, ' ').trim();
}

function computeMonogram(rawLabel: string, fallback = 'MD'): string {
  const clean = stripAcademicSuffix(rawLabel);
  const words = clean
    .split(/[\s./-]+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ''))
    .filter(Boolean);

  const meaningful = words.filter(
    (w) => !HONORIFIC_PREFIXES.has(w.toLowerCase()),
  );
  const pool = meaningful.length > 0 ? meaningful : words;

  if (pool.length === 0) return fallback;
  if (pool.length === 1) {
    return pool[0].slice(0, 2).toUpperCase();
  }
  return `${pool[0][0] ?? ''}${pool[1][0] ?? ''}`.toUpperCase();
}

export function getPersonalOperatorIdentity(
  settings: Partial<AppSettings> | null | undefined,
): PersonalOperatorIdentity {
  const curriculumLeader = (settings?.curriculumLeaderName ?? '').trim();
  const headmaster = (settings?.headmasterName ?? '').trim();
  const schoolName = (settings?.schoolName ?? '').trim();

  if (curriculumLeader) {
    const shortName = stripAcademicSuffix(curriculumLeader);
    return {
      initials: computeMonogram(curriculumLeader, 'WK'),
      displayName: shortName,
      roleLabel: 'Waka Kurikulum',
      tooltip: `${shortName} · Pengaturan Madrasah`,
    };
  }

  if (headmaster) {
    const shortName = stripAcademicSuffix(headmaster);
    return {
      initials: computeMonogram(headmaster, 'KM'),
      displayName: shortName,
      roleLabel: 'Kepala Madrasah',
      tooltip: `${shortName} · Pengaturan Madrasah`,
    };
  }

  if (schoolName) {
    return {
      initials: computeMonogram(schoolName, 'MD'),
      displayName: null,
      roleLabel: schoolName,
      tooltip: `${schoolName} · Pengaturan Identitas`,
    };
  }

  return {
    initials: 'MD',
    displayName: null,
    roleLabel: 'Tata Usaha Madrasah',
    tooltip: 'Identitas & Pengaturan Madrasah',
  };
}
