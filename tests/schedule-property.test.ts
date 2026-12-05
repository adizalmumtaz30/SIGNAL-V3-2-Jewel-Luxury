import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/domain/seed';
import { generateSchedule } from '../src/domain/generator';
import { buildTimeSlots, createDefaultPeriodDefinitions } from '../src/domain/time';
import {
  buildScheduleFingerprint,
  validateMasterData,
  validateSchedule,
} from '../src/domain/validator';
import type {
  AppState,
  Day,
  Requirement,
  ScheduleEntry,
  SchoolClass,
  Subject,
  Teacher,
} from '../src/domain/types';

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, minInclusive: number, maxInclusive: number): number {
  return minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/**
 * Independent set-based anti-clash oracle decoupled from validator.ts internals.
 */
function inspectScheduleOracle(state: AppState, entries: readonly ScheduleEntry[]) {
  const classSlots = new Map<string, number>();
  const teacherSlots = new Map<string, number>();
  const classTotals = new Map<string, number>();
  const teacherTotals = new Map<string, number>();

  for (const e of entries) {
    const cKey = `${e.classId}|${e.day}|${e.jpNo}`;
    classSlots.set(cKey, (classSlots.get(cKey) ?? 0) + 1);

    const tKey = `${e.teacherId}|${e.day}|${e.jpNo}`;
    teacherSlots.set(tKey, (teacherSlots.get(tKey) ?? 0) + 1);

    classTotals.set(e.classId, (classTotals.get(e.classId) ?? 0) + 1);
    teacherTotals.set(e.teacherId, (teacherTotals.get(e.teacherId) ?? 0) + 1);
  }

  const hasClassCollision = [...classSlots.values()].some((count) => count > 1);
  const hasTeacherCollision = [...teacherSlots.values()].some((count) => count > 1);
  const maxClassJP = Math.max(0, ...classTotals.values());
  const overloadedTeachers = state.teachers.filter((t) => {
    const limit = t.maxWeeklyJP > 0 ? t.maxWeeklyJP : (state.settings.maxWeeklyJP ?? 24);
    return (teacherTotals.get(t.id) ?? 0) > limit;
  });

  return {
    hasClassCollision,
    hasTeacherCollision,
    maxClassJP,
    classTotals,
    teacherTotals,
    overloadedTeachers,
  };
}

/**
 * Builds a randomized valid 40 JP/week madrasah configuration for levels VII-IX.
 */
function buildRandom40JpState(seed: number, classCount = 3): AppState {
  const rng = createPrng(seed);
  const base = createDemoState();
  base.settings.activeDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
  base.settings.teachingPeriodsPerDay = 8;
  base.settings.maxDailyJP = 8;
  base.settings.breakAfterJP = [3, 6];
  base.settings.periodDefinitions = createDefaultPeriodDefinitions(8, [3, 6], 40);
  base.slots = buildTimeSlots(base.settings);

  const levels = ['VII', 'VIII', 'IX'];
  const classes: SchoolClass[] = Array.from({ length: classCount }, (_, idx) => ({
    id: `PBT-CLS-${idx + 1}`,
    name: `${levels[idx % levels.length]}-P${idx + 1}`,
    level: levels[idx % levels.length]!,
    isActive: true,
  }));

  // Partition 40 JP across 10 subjects (between 2 and 5 JP each) summing strictly to 40
  const subjectIds = base.subjects.slice(0, 10).map((s) => s.id);
  const hours = new Array<number>(subjectIds.length).fill(4); // starts at 40
  for (let step = 0; step < 12; step++) {
    const a = randInt(rng, 0, hours.length - 1);
    const b = randInt(rng, 0, hours.length - 1);
    if (a !== b && hours[a]! < 5 && hours[b]! > 2) {
      hours[a]! += 1;
      hours[b]! -= 1;
    }
  }

  // Assign each subject to its own qualified teacher with maxWeeklyJP = 24
  const subjects: Subject[] = base.subjects.slice(0, 10);
  const teachers: Teacher[] = subjects.map((sub, idx) => ({
    id: `PBT-TCH-${idx + 1}`,
    code: `P-${idx + 1}`,
    name: `Guru Uji ${idx + 1}`,
    subjectIds: [sub.id],
    maxWeeklyJP: 24,
    isActive: true,
  }));

  const requirements: Requirement[] = [];
  for (const cls of classes) {
    subjects.forEach((sub, sIdx) => {
      requirements.push({
        id: `${cls.id}-${sub.id}`,
        classId: cls.id,
        subjectId: sub.id,
        teacherId: teachers[sIdx]!.id,
        requiredJP: hours[sIdx]!,
      });
    });
  }

  return {
    ...base,
    classes,
    subjects,
    teachers,
    requirements,
    draft: null,
    activeSchedule: null,
    candidates: [],
    history: [],
  };
}

describe('Property-Based Testing — Invarian Anti-Bentrok & Batas 40 JP Jadwal', () => {
  it('1. Properti Generator & Invarian 40 JP: 30 skenario acak terisi tepat 40 JP/kelas tanpa bentrok guru maupun kelas', () => {
    for (let trial = 0; trial < 30; trial++) {
      const seed = 10_000 + trial * 7919;
      const classCount = (trial % 3) + 2; // 2, 3, or 4 classes (each 40 JP; max 20 JP/teacher <= 24)
      const state = buildRandom40JpState(seed, classCount);

      const masterErrors = validateMasterData(state).filter((i) => i.severity === 'error');
      expect(masterErrors, `seed=${seed}`).toHaveLength(0);

      const result = generateSchedule(state, seed, 65_000);
      expect(result.status, `seed=${seed}: ${result.message}`).toBe('SUCCESS');
      const entries = result.candidate!.entries;

      const oracle = inspectScheduleOracle(state, entries);
      expect(oracle.hasClassCollision, `seed=${seed} class collision`).toBe(false);
      expect(oracle.hasTeacherCollision, `seed=${seed} teacher collision`).toBe(false);
      expect(oracle.overloadedTeachers, `seed=${seed} overloaded teachers`).toHaveLength(0);

      for (const cls of state.classes) {
        expect(oracle.classTotals.get(cls.id), `seed=${seed} class ${cls.id} must equal 40 JP`).toBe(40);
      }

      const report = validateSchedule(state, entries);
      expect(report.valid, `seed=${seed} validator hard errors=${report.hardErrorCount}`).toBe(true);

      // Permutation-invariance / determinism of canonical schedule fingerprint
      const rng = createPrng(seed ^ 0x9e3779b9);
      const shuffled = shuffle(entries, rng);
      expect(buildScheduleFingerprint(shuffled)).toBe(buildScheduleFingerprint(entries));
    }
  });

  it('2. Properti Mutasi & Pertukaran Acak (60 simulasi): validator selalu sinkron dengan oracle bentrok dan batas 40 JP', () => {
    const baseState = createDemoState();
    const baseEntries = baseState.activeSchedule!;
    expect(baseEntries.length).toBe(baseState.classes.length * 40);

    const rng = createPrng(20261205);
    const activeDays = baseState.settings.activeDays;

    // Trial group A (25 simulations): random same-class slot swaps between two entries of a random class
    for (let trial = 0; trial < 25; trial++) {
      const mutated = baseEntries.map((e) => ({ ...e }));
      const targetClass = baseState.classes[randInt(rng, 0, baseState.classes.length - 1)]!;
      const classIndices = mutated
        .map((e, idx) => (e.classId === targetClass.id ? idx : -1))
        .filter((idx) => idx >= 0);

      const idxA = classIndices[randInt(rng, 0, classIndices.length - 1)]!;
      const idxB = classIndices[randInt(rng, 0, classIndices.length - 1)]!;
      const a = mutated[idxA]!;
      const b = mutated[idxB]!;

      // Swap day & jpNo inside the same class (total stays 40 JP/class)
      const tmpDay = a.day;
      const tmpJp = a.jpNo;
      a.day = b.day;
      a.jpNo = b.jpNo;
      b.day = tmpDay;
      b.jpNo = tmpJp;

      const oracle = inspectScheduleOracle(baseState, mutated);
      const report = validateSchedule(baseState, mutated);

      // Total per class always stays strictly 40 JP across swaps
      for (const cls of baseState.classes) {
        expect(oracle.classTotals.get(cls.id)).toBe(40);
      }
      expect(oracle.hasClassCollision).toBe(false);

      if (oracle.hasTeacherCollision) {
        expect(report.valid, `swap trial=${trial} must fail on teacher collision`).toBe(false);
        expect(report.issues.some((i) => i.code === 'HC-TEACHER-COLLISION')).toBe(true);
      }
    }

    // Trial group B (20 simulations): adversarial teacher collision injection across classes
    for (let trial = 0; trial < 20; trial++) {
      const mutated = baseEntries.map((e) => ({ ...e }));
      const teacher = baseState.teachers[randInt(rng, 0, baseState.teachers.length - 1)]!;
      const teacherEntries = mutated.filter((e) => e.teacherId === teacher.id);
      if (teacherEntries.length >= 2) {
        // Force two entries of the same teacher in two different classes onto the identical (day, jpNo)
        const e1 = teacherEntries[0]!;
        const e2 = teacherEntries.find((e) => e.classId !== e1.classId) ?? teacherEntries[1]!;
        const occupiedOtherClassSlot = mutated.find(
          (e) => e.classId === e2.classId && e.day === e1.day && e.jpNo === e1.jpNo,
        );
        if (occupiedOtherClassSlot) {
          occupiedOtherClassSlot.day = e2.day;
          occupiedOtherClassSlot.jpNo = e2.jpNo;
        }
        e2.day = e1.day;
        e2.jpNo = e1.jpNo;

        const oracle = inspectScheduleOracle(baseState, mutated);
        const report = validateSchedule(baseState, mutated);
        expect(oracle.hasTeacherCollision, `collision trial=${trial}`).toBe(true);
        expect(report.valid, `collision trial=${trial}`).toBe(false);
        expect(report.issues.some((i) => i.code === 'HC-TEACHER-COLLISION')).toBe(true);
      }
    }

    // Trial group C (15 simulations): overflowing a class beyond 40 JP or teacher beyond maxWeeklyJP is always rejected
    for (let trial = 0; trial < 15; trial++) {
      const mutated = baseEntries.map((e) => ({ ...e }));
      const cls = baseState.classes[randInt(rng, 0, baseState.classes.length - 1)]!;
      const req = baseState.requirements.find((r) => r.classId === cls.id)!;
      const day: Day = activeDays[randInt(rng, 0, activeDays.length - 1)]!;
      const jpNo = randInt(rng, 1, 8);

      // Push class from 40 JP -> 41 JP
      mutated.push({
        id: `EXTRA-41-${trial}`,
        classId: cls.id,
        subjectId: req.subjectId,
        teacherId: req.teacherId,
        day,
        jpNo,
      });

      const oracle = inspectScheduleOracle(baseState, mutated);
      const report = validateSchedule(baseState, mutated);
      expect(oracle.classTotals.get(cls.id)).toBe(41);
      expect(report.valid, `overflow 41 JP trial=${trial} must be invalid`).toBe(false);
      expect(report.hardErrorCount).toBeGreaterThan(0);
    }
  });

  it('3. Properti Batas Kapasitas 40 JP pada Data Master: kebutuhan > 40 JP selalu diblokir sebelum penjadwalan', () => {
    const rng = createPrng(991177);

    for (let trial = 0; trial < 25; trial++) {
      const state = buildRandom40JpState(70_000 + trial, 2);
      const overBy = randInt(rng, 1, 6);
      const targetClass = state.classes[trial % state.classes.length]!;
      const targetReq = state.requirements.find((r) => r.classId === targetClass.id)!;
      targetReq.requiredJP += overBy; // Pushes class demand to 41..46 JP (> 40 JP capacity)

      const masterIssues = validateMasterData(state);
      expect(
        masterIssues.some((i) => i.code === 'DATA-CLASS-DEMAND-CAPACITY' && i.severity === 'error'),
        `trial=${trial} overBy=${overBy} must trigger DATA-CLASS-DEMAND-CAPACITY`,
      ).toBe(true);

      const gen = generateSchedule(state, 70_000 + trial, 5000);
      expect(gen.status, `trial=${trial} must refuse generation when >40 JP`).toBe('INVALID_INPUT');
    }
  });
});
