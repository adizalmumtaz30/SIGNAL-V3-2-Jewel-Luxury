import type { AppState, Day, Requirement, ScheduleCandidate, ScheduleEntry } from './types';
import {
  normalizeSpecialRoom,
  scoreScheduleDetailed,
  validateMasterData,
  validateSchedule,
} from './validator';
import { segmentsFromBreaks, teachingPeriodsForDay } from './time';
import { buildScheduleLookupIndex, getValidSwapTargets } from './swapValidator';

interface Demand {
  requirement: Requirement;
  remaining: number;
}

export interface GeneratorOptions {
  overrideLimit?: number;
  onProgress?: (nodes: number) => void;
  shouldCancel?: () => boolean;
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function entryId(seed: number, index: number, reqId: string, day: string, jpNo: number): string {
  return `${seed.toString(36)}-${index.toString(36)}-${reqId}-${day}-${jpNo}`;
}

function cloneEntries(entries: readonly ScheduleEntry[]): ScheduleEntry[] {
  return entries.map((entry) => ({ ...entry }));
}

export function generateScheduleWithEngine(
  state: AppState,
  seed = Date.now() >>> 0,
  overrideLimitOrOptions?: number | GeneratorOptions,
): GenerateResultLike {
  const options: GeneratorOptions =
    typeof overrideLimitOrOptions === 'number'
      ? { overrideLimit: overrideLimitOrOptions }
      : (overrideLimitOrOptions ?? {});

  const masterIssues = validateMasterData(state);
  const masterErrors = masterIssues.filter((item) => item.severity === 'error');
  if (masterErrors.length) {
    return {
      status: 'INVALID_INPUT',
      nodes: 0,
      message: `Data master belum siap: ${masterErrors[0]!.title}. Perbaiki ${masterErrors.length} masalah sebelum membuat jadwal.`,
    };
  }

  const activeDays = state.settings.activeDays;
  const availablePeriodsByDay = new Map<Day, number[]>();
  const slotDomain: Array<{ day: Day; jpNo: number }> = [];
  for (const day of activeDays) {
    const periods = teachingPeriodsForDay(state.slots, day).filter((jp) => jp <= state.settings.maxDailyJP);
    availablePeriodsByDay.set(day, periods);
    for (const jpNo of periods) slotDomain.push({ day, jpNo });
  }
  if (!slotDomain.length) {
    return { status: 'INVALID_INPUT', nodes: 0, message: 'Struktur waktu tidak memiliki slot KBM aktif.' };
  }

  const demandRows: Demand[] = state.requirements
    .filter((requirement) => state.classes.some((item) => item.id === requirement.classId && item.isActive))
    .map((requirement) => ({ requirement, remaining: requirement.requiredJP }));
  const totalDemand = demandRows.reduce((sum, item) => sum + item.remaining, 0);
  if (totalDemand === 0) {
    return {
      status: 'INVALID_INPUT',
      nodes: 0,
      message: 'Belum ada kebutuhan JP. Lengkapi alokasi mata pelajaran terlebih dahulu.',
    };
  }

  for (const schoolClass of state.classes.filter((item) => item.isActive)) {
    const classDemand = demandRows
      .filter((item) => item.requirement.classId === schoolClass.id)
      .reduce((sum, item) => sum + item.remaining, 0);
    if (classDemand > slotDomain.length) {
      return {
        status: 'INVALID_INPUT',
        nodes: 0,
        message: `${schoolClass.name} membutuhkan ${classDemand} JP, melebihi kapasitas ${slotDomain.length} slot.`,
      };
    }
  }

  const teacherById = new Map(state.teachers.map((teacher) => [teacher.id, teacher]));
  const subjectById = new Map(state.subjects.map((subject) => [subject.id, subject]));
  const classById = new Map(state.classes.map((schoolClass) => [schoolClass.id, schoolClass]));

  const teacherUnavailableSet = new Set<string>();
  for (const teacher of state.teachers) {
    if (teacher.unavailableSlots) {
      for (const slot of teacher.unavailableSlots) {
        teacherUnavailableSet.add(`${teacher.id}|${slot.day}|${slot.jpNo}`);
      }
    }
  }

  const teacherAssignedSubjects = new Map<string, Set<string>>();
  for (const row of demandRows) {
    const set = teacherAssignedSubjects.get(row.requirement.teacherId) ?? new Set<string>();
    set.add(row.requirement.subjectId);
    teacherAssignedSubjects.set(row.requirement.teacherId, set);
  }

  const maxJP = Math.max(0, ...[...availablePeriodsByDay.values()].flat());
  const segmentsByDay = new Map<Day, number[][]>();
  const breakPartnerByDayJp = new Map<string, number>();
  for (const day of activeDays) {
    const periods = availablePeriodsByDay.get(day) ?? [];
    const dayMax = periods.length ? Math.max(...periods) : 0;
    const activeSegs = segmentsFromBreaks(dayMax, state.settings.breakAfterJP)
      .map((seg) => seg.filter((jp) => periods.includes(jp)))
      .filter((seg) => seg.length > 0);
    segmentsByDay.set(day, activeSegs);
    for (let s = 0; s < activeSegs.length - 1; s++) {
      const before = activeSegs[s]!;
      const after = activeSegs[s + 1]!;
      const bEnd = before[before.length - 1]!;
      const aStart = after[0]!;
      breakPartnerByDayJp.set(`${day}|${bEnd}`, aStart);
      breakPartnerByDayJp.set(`${day}|${aStart}`, bEnd);
    }
  }

  const entries: ScheduleEntry[] = [];
  const classSlotMap = new Map<string, ScheduleEntry>();
  const teacherSlotSet = new Set<string>();
  const roomSlotSet = new Set<string>();
  const entriesByClassDay = new Map<string, ScheduleEntry[]>();
  const teacherLoads = new Map<string, number>();
  const teacherDayLoads = new Map<string, number>();

  let bestPartialEntries: ScheduleEntry[] = [];
  let bestRemainingCount = totalDemand;

  let nodes = 0;
  const nodeLimit = Math.max(1500, Math.min(options.overrideLimit ?? state.settings.searchLimit, 100000));
  let limitHit = false;
  let cancelled = false;
  const random = mulberry32(seed);
  const deadEndHits = new Map<string, number>();

  const maxBlockForSubject = (subjectId: string): number => {
    const sub = subjectById.get(subjectId);
    return Math.min(4, Math.max(3, sub?.maxBlockJP ?? sub?.preferredBlockJP ?? 3));
  };

  const wouldViolateBlock = (
    classId: string,
    day: Day,
    jpNo: number,
    subjectId: string,
  ): boolean => {
    const partnerJp = breakPartnerByDayJp.get(`${day}|${jpNo}`);
    if (partnerJp !== undefined) {
      const partnerEntry = classSlotMap.get(`${classId}|${day}|${partnerJp}`);
      if (partnerEntry && partnerEntry.subjectId === subjectId) {
        return true; // HC-BLOCK-SPLIT-BY-BREAK
      }
    }

    const existing = entriesByClassDay.get(`${classId}|${day}`) ?? [];
    const map = new Map(existing.map((entry) => [entry.jpNo, entry.subjectId]));
    map.set(jpNo, subjectId);

    const periods = availablePeriodsByDay.get(day) ?? [];
    let tripleRuns = 0;
    let cursor = 0;
    while (cursor < periods.length) {
      const p = periods[cursor]!;
      const sid = map.get(p);
      if (!sid) {
        cursor += 1;
        continue;
      }
      let endCursor = cursor;
      while (
        endCursor + 1 < periods.length &&
        periods[endCursor + 1] === periods[endCursor]! + 1 &&
        map.get(periods[endCursor + 1]!) === sid
      ) {
        endCursor += 1;
      }
      const length = endCursor - cursor + 1;
      if (length > maxBlockForSubject(sid)) return true;
      if (length >= 3) tripleRuns += 1;
      cursor = endCursor + 1;
    }
    return tripleRuns > 1;
  };

  const partialRestRuleOk = (classId: string, day: Day): boolean => {
    const segs = segmentsByDay.get(day) ?? [];
    if (segs.length <= 1) return true;
    const dayRows = entriesByClassDay.get(`${classId}|${day}`) ?? [];
    if (!dayRows.length) return true;
    const byJP = new Map(dayRows.map((entry) => [entry.jpNo, entry]));

    for (let index = 0; index < segs.length - 1; index++) {
      const before = segs[index]!;
      const after = segs[index + 1]!;
      const beforeEnd = before[before.length - 1]!;
      const lastEntry = byJP.get(beforeEnd);
      if (!lastEntry) continue;
      const teacher = teacherById.get(lastEntry.teacherId);
      const distinctSubjects = teacher ? (teacherAssignedSubjects.get(teacher.id)?.size ?? 0) : 0;
      if (!teacher || distinctSubjects <= 1) continue;

      let runBefore = 0;
      for (let i = before.length - 1; i >= 0; i--) {
        if (byJP.get(before[i]!)?.teacherId !== teacher.id) break;
        runBefore += 1;
      }
      if (runBefore < 1 || runBefore > 3) continue;

      let runAfter = 0;
      for (let i = 0; i < after.length; i++) {
        if (byJP.get(after[i]!)?.teacherId !== teacher.id) break;
        runAfter += 1;
      }
      const maxAfter = ({ 1: 3, 2: 2, 3: 1 } as Record<number, number>)[runBefore] ?? 99;
      if (runAfter > maxAfter) return false;
    }
    return true;
  };

  const placementRank = (requirement: Requirement, day: Day, jpNo: number): number => {
    const classId = requirement.classId;
    const subjectId = requirement.subjectId;
    const before = classSlotMap.get(`${classId}|${day}|${jpNo - 1}`);
    const after = classSlotMap.get(`${classId}|${day}|${jpNo + 1}`);
    const breakPartner = breakPartnerByDayJp.get(`${day}|${jpNo}`);
    const beforeIsSameSegment = breakPartner !== jpNo - 1;
    const afterIsSameSegment = breakPartner !== jpNo + 1;

    const subject = subjectById.get(subjectId);
    const prefBlock = subject?.preferredBlockJP ?? 2;

    let rank = 0;
    const adjacentSameInSeg =
      (beforeIsSameSegment && before?.subjectId === subjectId) ||
      (afterIsSameSegment && after?.subjectId === subjectId);

    if (beforeIsSameSegment && before?.subjectId === subjectId) {
      rank += prefBlock >= 3 ? 10 : 7;
    }
    if (afterIsSameSegment && after?.subjectId === subjectId) {
      rank += prefBlock >= 3 ? 10 : 7;
    }

    // Penalize splitting the same subject into two disconnected sessions on the same day
    const existing = entriesByClassDay.get(`${classId}|${day}`);
    let sameSubjectCountToday = 0;
    if (existing) {
      for (let i = 0; i < existing.length; i++) {
        if (existing[i]!.subjectId === subjectId) {
          sameSubjectCountToday += 1;
          break;
        }
      }
    }
    if (sameSubjectCountToday > 0 && !adjacentSameInSeg) {
      rank -= 7.5;
    }

    // Balance daily teacher load (soft constraint)
    const tDayLoad = teacherDayLoads.get(`${requirement.teacherId}|${day}`) ?? 0;
    rank -= tDayLoad * 1.4;

    if (before && before.subjectId !== subjectId) rank += 0.6;
    if ((existing?.length ?? 0) < 2) rank += 1.4;
    rank -= jpNo === maxJP ? 0.1 : 0;
    return rank;
  };

  const slotsForRequirement = (
    requirement: Requirement,
  ): Array<{ day: Day; jpNo: number }> => {
    const schoolClass = classById.get(requirement.classId);
    const subject = subjectById.get(requirement.subjectId);
    const teacher = teacherById.get(requirement.teacherId);
    if (
      !schoolClass?.isActive ||
      !subject?.isActive ||
      !teacher?.isActive ||
      !teacher.subjectIds.includes(requirement.subjectId)
    ) {
      return [];
    }
    const teacherMaxWeekly = teacher.maxWeeklyJP > 0 ? teacher.maxWeeklyJP : (state.settings.maxWeeklyJP ?? 24);
    if ((teacherLoads.get(teacher.id) ?? 0) >= teacherMaxWeekly) return [];

    const allowedDays = teacher.availableDays && teacher.availableDays.length > 0 ? teacher.availableDays : activeDays;
    const normRoom = normalizeSpecialRoom(subject.specialRoom);
    const result: Array<{ day: Day; jpNo: number; rank: number }> = [];

    for (const day of activeDays) {
      if (!allowedDays.includes(day)) continue;
      for (const jpNo of availablePeriodsByDay.get(day) ?? []) {
        const cKey = `${requirement.classId}|${day}|${jpNo}`;
        const tKey = `${requirement.teacherId}|${day}|${jpNo}`;
        if (classSlotMap.has(cKey) || teacherSlotSet.has(tKey) || teacherUnavailableSet.has(tKey)) continue;
        if (normRoom && roomSlotSet.has(`${normRoom}|${day}|${jpNo}`)) continue;
        if (wouldViolateBlock(requirement.classId, day, jpNo, requirement.subjectId)) continue;
        result.push({
          day,
          jpNo,
          rank: placementRank(requirement, day, jpNo) + random() * 1.5,
        });
      }
    }

    result.sort((a, b) => b.rank - a.rank);
    return result.map(({ day, jpNo }) => ({ day, jpNo }));
  };

  function chooseNextDemand(): {
    index: number;
    candidates: Array<{ day: Day; jpNo: number }>;
  } | null {
    let bestIndex = -1;
    let bestCandidates: Array<{ day: Day; jpNo: number }> = [];
    let bestDomainSize = Number.POSITIVE_INFINITY;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < demandRows.length; index++) {
      const demand = demandRows[index]!;
      if (demand.remaining <= 0) continue;

      const candidates = slotsForRequirement(demand.requirement);
      if (candidates.length === 0) {
        return { index, candidates: [] };
      }

      const subject = subjectById.get(demand.requirement.subjectId);
      const teacher = teacherById.get(demand.requirement.teacherId);
      const hasRoomConstraint = Boolean(normalizeSpecialRoom(subject?.specialRoom)) ? 3 : 0;
      const blockWeight = (subject?.preferredBlockJP ?? 1) >= 2 ? 1.5 : 0;
      const teacherConstraintWeight =
        (teacher?.availableDays?.length ? 2 : 0) + (teacher?.unavailableSlots?.length ? 1.5 : 0);
      const pressure = demand.remaining / Math.max(1, candidates.length);
      const tieScore = pressure * 10 + hasRoomConstraint + blockWeight + teacherConstraintWeight;

      if (
        candidates.length < bestDomainSize ||
        (candidates.length === bestDomainSize && tieScore > bestScore)
      ) {
        bestIndex = index;
        bestCandidates = candidates;
        bestDomainSize = candidates.length;
        bestScore = tieScore;
      }
    }

    if (bestIndex < 0) return null;
    return { index: bestIndex, candidates: bestCandidates };
  }

  function recurse(remainingTotal: number): boolean {
    nodes++;
    if (nodes % 400 === 0) {
      if (options.shouldCancel?.()) {
        cancelled = true;
        return false;
      }
      options.onProgress?.(nodes);
    }
    if (nodes > nodeLimit) {
      limitHit = true;
      return false;
    }

    if (remainingTotal <= 16 && remainingTotal < bestRemainingCount) {
      bestRemainingCount = remainingTotal;
      bestPartialEntries = cloneEntries(entries);
    }

    if (remainingTotal === 0) {
      const report = validateSchedule(state, entries, { strictCoverage: true, includeSoftWarnings: false });
      return report.valid;
    }

    const choice = chooseNextDemand();
    if (!choice) return false;
    const demand = demandRows[choice.index]!;
    const requirement = demand.requirement;
    if (!choice.candidates.length) {
      deadEndHits.set(requirement.id, (deadEndHits.get(requirement.id) ?? 0) + 1);
      return false;
    }

    const subject = subjectById.get(requirement.subjectId);
    const normRoom = normalizeSpecialRoom(subject?.specialRoom);

    for (const slot of choice.candidates) {
      if (limitHit || cancelled) return false;
      const entry: ScheduleEntry = {
        id: entryId(seed, entries.length, requirement.id, slot.day, slot.jpNo),
        classId: requirement.classId,
        subjectId: requirement.subjectId,
        teacherId: requirement.teacherId,
        day: slot.day,
        jpNo: slot.jpNo,
      };
      const key = `${entry.classId}|${entry.day}|${entry.jpNo}`;
      const tKey = `${entry.teacherId}|${entry.day}|${entry.jpNo}`;
      const rKey = normRoom ? `${normRoom}|${entry.day}|${entry.jpNo}` : '';
      const tDayKey = `${entry.teacherId}|${entry.day}`;
      const groupKey = `${entry.classId}|${entry.day}`;

      entries.push(entry);
      classSlotMap.set(key, entry);
      teacherSlotSet.add(tKey);
      if (rKey) roomSlotSet.add(rKey);
      const group = entriesByClassDay.get(groupKey) ?? [];
      group.push(entry);
      entriesByClassDay.set(groupKey, group);
      teacherLoads.set(entry.teacherId, (teacherLoads.get(entry.teacherId) ?? 0) + 1);
      teacherDayLoads.set(tDayKey, (teacherDayLoads.get(tDayKey) ?? 0) + 1);
      demand.remaining--;

      // Eagerly check multisubject teacher post-break rule whenever placing on a break boundary or finishing the day
      const touchesBreak = breakPartnerByDayJp.has(`${entry.day}|${entry.jpNo}`);
      const dayPeriods = availablePeriodsByDay.get(entry.day) ?? [];
      const shouldCheckRest = touchesBreak || group.length >= dayPeriods.length;
      const restRulesOk = !shouldCheckRest || partialRestRuleOk(entry.classId, entry.day);

      if (restRulesOk && recurse(remainingTotal - 1)) return true;

      demand.remaining++;
      teacherLoads.set(entry.teacherId, (teacherLoads.get(entry.teacherId) ?? 1) - 1);
      if (teacherLoads.get(entry.teacherId) === 0) teacherLoads.delete(entry.teacherId);
      const nextTDay = (teacherDayLoads.get(tDayKey) ?? 1) - 1;
      if (nextTDay <= 0) teacherDayLoads.delete(tDayKey);
      else teacherDayLoads.set(tDayKey, nextTDay);
      group.pop();
      if (!group.length) entriesByClassDay.delete(groupKey);
      if (rKey) roomSlotSet.delete(rKey);
      teacherSlotSet.delete(tKey);
      classSlotMap.delete(key);
      entries.pop();

      if (limitHit || cancelled) return false;
    }
    return false;
  }

  let found = recurse(totalDemand);
  let resolvedEntries: ScheduleEntry[] = found ? cloneEntries(entries) : cloneEntries(bestPartialEntries);

  // Swap Repair Pass: if backtracking hit node limit or stalled near completion, resolve remaining gaps via 1-hop class swaps
  if (!found && !cancelled && bestRemainingCount > 0 && bestRemainingCount <= 16) {
    const repaired = repairPartialWithSwaps(state, resolvedEntries, seed, slotDomain);
    if (repaired) {
      resolvedEntries = repaired;
      found = true;
    }
  }

  if (cancelled) {
    return {
      status: 'CANCELLED',
      nodes,
      message: `Penyusunan jadwal dihentikan oleh operator setelah memeriksa ${nodes.toLocaleString('id-ID')} kombinasi.`,
    };
  }

  if (!found) {
    const status = limitHit ? 'SEARCH_LIMIT_REACHED' : 'INFEASIBLE';
    const topBottleneck = [...deadEndHits.entries()].sort((a, b) => b[1] - a[1])[0];
    let bottleneckHint = '';
    if (topBottleneck) {
      const req = demandRows.find((d) => d.requirement.id === topBottleneck[0])?.requirement;
      if (req) {
        const cName = classById.get(req.classId)?.name ?? req.classId;
        const sName = subjectById.get(req.subjectId)?.name ?? req.subjectId;
        const tName = teacherById.get(req.teacherId)?.name ?? req.teacherId;
        bottleneckHint = ` Titik kendala tersering: ${tName} (${sName} · Kelas ${cName}).`;
      }
    }
    return {
      status,
      nodes,
      message: limitHit
        ? `Pencarian mencapai batas ${nodeLimit.toLocaleString('id-ID')} langkah tanpa kandidat terverifikasi.${bottleneckHint} Coba naikkan batas langkah di Pengaturan atau kurangi batasan hari guru.`
        : `Tidak ditemukan susunan yang memenuhi seluruh aturan wajib jadwal setelah ruang pencarian selesai diperiksa.${bottleneckHint} Periksa kembali kebutuhan JP, ruang khusus, dan ketersediaan hari guru.`,
    };
  }

  // Soft-Constraint Polish Pass (bounded local swaps strictly preserving hard validity)
  resolvedEntries = polishSoftConstraints(state, resolvedEntries);

  const report = validateSchedule(state, resolvedEntries, { strictCoverage: true, includeSoftWarnings: true });
  if (!report.valid) {
    return {
      status: 'FAILED',
      nodes,
      message: 'Generator menemukan susunan tetapi validasi final menolaknya. Kandidat tidak disimpan sebagai valid.',
    };
  }

  const scoreBreakdown = scoreScheduleDetailed(state, resolvedEntries);
  const candidate: ScheduleCandidate = {
    id: `CAND-${seed.toString(36)}`,
    createdAt: new Date().toISOString(),
    seed,
    entries: resolvedEntries,
    report,
    score: scoreBreakdown.total,
    scoreBreakdown,
    label: `Kandidat ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`,
    searchNodes: nodes,
  };
  return {
    status: 'SUCCESS',
    candidate,
    nodes,
    message: 'Kandidat berhasil dibuat dan lolos validator deterministik.',
  };
}

function repairPartialWithSwaps(
  state: AppState,
  partialEntries: ScheduleEntry[],
  seed: number,
  slotDomain: Array<{ day: Day; jpNo: number }>,
): ScheduleEntry[] | null {
  const working = cloneEntries(partialEntries);
  const placedCount = new Map<string, number>();
  for (const e of working) {
    const k = `${e.classId}|${e.subjectId}|${e.teacherId}`;
    placedCount.set(k, (placedCount.get(k) ?? 0) + 1);
  }

  const missingReqs: Requirement[] = [];
  for (const req of state.requirements) {
    const k = `${req.classId}|${req.subjectId}|${req.teacherId}`;
    const diff = req.requiredJP - (placedCount.get(k) ?? 0);
    for (let i = 0; i < diff; i++) missingReqs.push(req);
  }
  if (!missingReqs.length) return working;

  let repairCounter = 0;
  for (const req of missingReqs) {
    let placed = false;

    // 1. Direct empty slot placement
    for (const slot of slotDomain) {
      const trial: ScheduleEntry = {
        id: entryId(seed, 5000 + repairCounter++, req.id, slot.day, slot.jpNo),
        classId: req.classId,
        subjectId: req.subjectId,
        teacherId: req.teacherId,
        day: slot.day,
        jpNo: slot.jpNo,
      };
      const candidateList = [...working, trial];
      const check = validateSchedule(state, candidateList, { strictCoverage: false, includeSoftWarnings: false });
      if (check.valid) {
        working.push(trial);
        placed = true;
        break;
      }
    }
    if (placed) continue;

    // 2. 1-hop same-class displacement swap: move existing entry in classId to an empty slot, place req in freed slot
    const index = buildScheduleLookupIndex(state, working);
    const classEntries = working.filter((e) => e.classId === req.classId);
    for (const existing of classEntries) {
      const swapTargets = getValidSwapTargets(
        state,
        working,
        { classId: existing.classId, day: existing.day, jpNo: existing.jpNo },
        index,
      );
      for (const evaluation of swapTargets.values()) {
        if (!evaluation.valid || evaluation.mode !== 'move') continue;
        // Simulate moving `existing` -> `evaluation` and placing `req` -> `existing`'s old slot
        const trialList = working.map((e) =>
          e.id === existing.id ? { ...e, day: evaluation.day, jpNo: evaluation.jpNo } : e,
        );
        trialList.push({
          id: entryId(seed, 6000 + repairCounter++, req.id, existing.day, existing.jpNo),
          classId: req.classId,
          subjectId: req.subjectId,
          teacherId: req.teacherId,
          day: existing.day,
          jpNo: existing.jpNo,
        });
        const check = validateSchedule(state, trialList, { strictCoverage: false, includeSoftWarnings: false });
        if (check.valid) {
          working.length = 0;
          working.push(...trialList);
          placed = true;
          break;
        }
      }
      if (placed) break;
    }

    if (!placed) return null;
  }

  const finalCheck = validateSchedule(state, working, { strictCoverage: true, includeSoftWarnings: false });
  return finalCheck.valid ? working : null;
}

function polishSoftConstraints(state: AppState, entries: ScheduleEntry[]): ScheduleEntry[] {
  let best = cloneEntries(entries);
  const initialBreakdown = scoreScheduleDetailed(state, best);
  if ((initialBreakdown.splitSessionPenalty ?? 0) === 0 && (initialBreakdown.teacherSpreadPenalty ?? 0) === 0) {
    return best;
  }

  let bestScore = initialBreakdown.total;
  let evaluations = 0;
  const maxEvaluations = 120;
  const index = buildScheduleLookupIndex(state, best);

  // Identify only slots belonging to split same-day sessions or overloaded teacher-days
  const splitSlots = new Set<string>();
  const teacherDayCount = new Map<string, number>();
  for (const e of best) {
    const tdk = `${e.teacherId}|${e.day}`;
    teacherDayCount.set(tdk, (teacherDayCount.get(tdk) ?? 0) + 1);
  }
  for (const cls of state.classes) {
    if (!cls.isActive) continue;
    for (const day of state.settings.activeDays) {
      const periods = index.periodsByDay.get(day) ?? [];
      const subjectRuns = new Map<string, number>();
      let prevSub: string | null = null;
      for (const jp of periods) {
        const entry = index.entryByClassDayJp.get(`${cls.id}|${day}|${jp}`);
        const subId = entry?.subjectId ?? null;
        if (subId && subId !== prevSub) {
          subjectRuns.set(subId, (subjectRuns.get(subId) ?? 0) + 1);
        }
        prevSub = subId;
      }
      for (const jp of periods) {
        const entry = index.entryByClassDayJp.get(`${cls.id}|${day}|${jp}`);
        if (!entry) continue;
        if ((subjectRuns.get(entry.subjectId) ?? 0) > 1 || (teacherDayCount.get(`${entry.teacherId}|${day}`) ?? 0) >= 4) {
          splitSlots.add(entry.id);
        }
      }
    }
  }

  for (const src of best) {
    if (evaluations >= maxEvaluations) break;
    if (!splitSlots.has(src.id)) continue;

    const currentIdx = buildScheduleLookupIndex(state, best);
    const targets = getValidSwapTargets(
      state,
      best,
      { classId: src.classId, day: src.day, jpNo: src.jpNo },
      currentIdx,
    );
    for (const tEval of targets.values()) {
      if (evaluations >= maxEvaluations) break;
      if (!tEval.valid || tEval.mode === 'self') continue;
      evaluations++;
      const targetEntry = currentIdx.entryByClassDayJp.get(tEval.slotKey);
      const candidate = best.map((e) => {
        if (e.id === src.id) return { ...e, day: tEval.day, jpNo: tEval.jpNo };
        if (targetEntry && e.id === targetEntry.id) return { ...e, day: src.day, jpNo: src.jpNo };
        return e;
      });
      const candScore = scoreScheduleDetailed(state, candidate).total;
      if (candScore > bestScore) {
        const report = validateSchedule(state, candidate, { strictCoverage: true, includeSoftWarnings: false });
        if (report.valid) {
          best = candidate;
          bestScore = candScore;
          break;
        }
      }
    }
  }

  return best;
}

type GenerateResultLike = {
  status:
    | 'QUEUED'
    | 'RUNNING'
    | 'SUCCESS'
    | 'INFEASIBLE'
    | 'SEARCH_LIMIT_REACHED'
    | 'INVALID_INPUT'
    | 'CANCELLED'
    | 'FAILED';
  candidate?: ScheduleCandidate;
  nodes: number;
  message: string;
};
