import type { AppState, Day, ScheduleEntry, SchoolClass, Subject, Teacher } from './types';
import { segmentsFromBreaks, teachingPeriodsForDay } from './time';
import { normalizeSpecialRoom } from './validator';

export interface SwapTargetEvaluation {
  slotKey: string; // `${classId}|${day}|${jpNo}`
  classId: string;
  day: Day;
  jpNo: number;
  valid: boolean;
  mode: 'move' | 'swap' | 'self' | 'blocked';
  conflictCodes: string[];
  reason: string;
}

export interface ScheduleLookupIndex {
  entryByClassDayJp: Map<string, ScheduleEntry>;
  teacherSlotOwner: Map<string, ScheduleEntry>;
  roomSlotOwner: Map<string, ScheduleEntry>;
  activeTeachingSlotKeys: Set<string>;
  nonKbmLabelByDayJp: Map<string, string>;
  teacherById: Map<string, Teacher>;
  subjectById: Map<string, Subject>;
  classById: Map<string, SchoolClass>;
  teacherUnavailableSlotKeys: Set<string>;
  teacherAvailableDays: Map<string, Set<Day> | null>;
  teacherDistinctSubjects: Map<string, Set<string>>;
  periodsByDay: Map<Day, number[]>;
  segmentsByDay: Map<Day, number[][]>;
  breakPartnerMap: Map<string, number>;
  maxPeriods: number;
}

export function buildScheduleLookupIndex(
  state: AppState,
  entries: readonly ScheduleEntry[],
): ScheduleLookupIndex {
  const entryByClassDayJp = new Map<string, ScheduleEntry>();
  const teacherSlotOwner = new Map<string, ScheduleEntry>();
  const roomSlotOwner = new Map<string, ScheduleEntry>();
  const teacherDistinctSubjects = new Map<string, Set<string>>();

  const teacherById = new Map(state.teachers.map((t) => [t.id, t]));
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const classById = new Map(state.classes.map((c) => [c.id, c]));

  for (const e of entries) {
    entryByClassDayJp.set(`${e.classId}|${e.day}|${e.jpNo}`, e);
    teacherSlotOwner.set(`${e.teacherId}|${e.day}|${e.jpNo}`, e);
    const sub = subjectById.get(e.subjectId);
    const normRoom = normalizeSpecialRoom(sub?.specialRoom);
    if (normRoom) {
      roomSlotOwner.set(`${normRoom}|${e.day}|${e.jpNo}`, e);
    }
    const set = teacherDistinctSubjects.get(e.teacherId) ?? new Set<string>();
    set.add(e.subjectId);
    teacherDistinctSubjects.set(e.teacherId, set);
  }

  const activeTeachingSlotKeys = new Set<string>();
  const nonKbmLabelByDayJp = new Map<string, string>();
  for (const s of state.slots) {
    if (s.jpNo == null) continue;
    if (s.kind === 'TEACHING' && s.active && (s.activityType === 'KBM' || !s.activityType)) {
      activeTeachingSlotKeys.add(`${s.day}|${s.jpNo}`);
    } else {
      nonKbmLabelByDayJp.set(`${s.day}|${s.jpNo}`, s.activityName || s.label || s.activityType || 'Non-KBM');
    }
  }

  const teacherUnavailableSlotKeys = new Set<string>();
  const teacherAvailableDays = new Map<string, Set<Day> | null>();
  for (const t of state.teachers) {
    teacherAvailableDays.set(
      t.id,
      t.availableDays && t.availableDays.length > 0 ? new Set(t.availableDays) : null,
    );
    if (t.unavailableSlots) {
      for (const u of t.unavailableSlots) {
        teacherUnavailableSlotKeys.add(`${t.id}|${u.day}|${u.jpNo}`);
      }
    }
  }

  const periodsByDay = new Map<Day, number[]>();
  const segmentsByDay = new Map<Day, number[][]>();
  const breakPartnerMap = new Map<string, number>();
  let maxPeriods = 0;

  for (const day of state.settings.activeDays) {
    const periods = teachingPeriodsForDay(state.slots, day).filter((jp) => jp <= state.settings.maxDailyJP);
    periodsByDay.set(day, periods);
    const dayMax = periods.length ? Math.max(...periods) : 0;
    if (dayMax > maxPeriods) maxPeriods = dayMax;
    const rawSegs = segmentsFromBreaks(dayMax, state.settings.breakAfterJP);
    const activeSegs = rawSegs
      .map((seg) => seg.filter((jp) => periods.includes(jp)))
      .filter((seg) => seg.length > 0);
    segmentsByDay.set(day, activeSegs);

    for (let i = 0; i < activeSegs.length - 1; i++) {
      const before = activeSegs[i]!;
      const after = activeSegs[i + 1]!;
      const bEnd = before[before.length - 1]!;
      const aStart = after[0]!;
      breakPartnerMap.set(`${day}|${bEnd}`, aStart);
      breakPartnerMap.set(`${day}|${aStart}`, bEnd);
    }
  }

  return {
    entryByClassDayJp,
    teacherSlotOwner,
    roomSlotOwner,
    activeTeachingSlotKeys,
    nonKbmLabelByDayJp,
    teacherById,
    subjectById,
    classById,
    teacherUnavailableSlotKeys,
    teacherAvailableDays,
    teacherDistinctSubjects,
    periodsByDay,
    segmentsByDay,
    breakPartnerMap,
    maxPeriods,
  };
}

function checkClassDayBlockConstraintsO1(
  index: ScheduleLookupIndex,
  classId: string,
  day: Day,
  overrides: Map<number, ScheduleEntry | null>,
): { code: string; reason: string } | null {
  const periods = index.periodsByDay.get(day) ?? [];
  if (!periods.length) return null;

  const getSimulated = (jp: number): ScheduleEntry | undefined => {
    if (overrides.has(jp)) return overrides.get(jp) ?? undefined;
    return index.entryByClassDayJp.get(`${classId}|${day}|${jp}`);
  };

  // 1. Check break boundary subject split
  const segs = index.segmentsByDay.get(day) ?? [];
  for (let i = 0; i < segs.length - 1; i++) {
    const before = segs[i]!;
    const after = segs[i + 1]!;
    const bEnd = before[before.length - 1]!;
    const aStart = after[0]!;
    const left = getSimulated(bEnd);
    const right = getSimulated(aStart);
    if (left && right && left.subjectId === right.subjectId) {
      const subName = index.subjectById.get(left.subjectId)?.name ?? 'Mapel';
      return {
        code: 'HC-BLOCK-SPLIT-BY-BREAK',
        reason: `Blok ${subName} terpotong jeda istirahat antara JP ${bEnd} dan JP ${aStart}.`,
      };
    }
  }

  // 2. Check max contiguous subject run & max 1 triple run per class/day
  let tripleRuns = 0;
  let cursor = 0;
  while (cursor < periods.length) {
    const jp = periods[cursor]!;
    const current = getSimulated(jp);
    if (!current) {
      cursor += 1;
      continue;
    }
    let endCursor = cursor;
    while (
      endCursor + 1 < periods.length &&
      periods[endCursor + 1] === periods[endCursor]! + 1 &&
      getSimulated(periods[endCursor + 1]!)?.subjectId === current.subjectId
    ) {
      endCursor += 1;
    }
    const len = endCursor - cursor + 1;
    const subject = index.subjectById.get(current.subjectId);
    const maxAllowed = Math.min(4, Math.max(3, subject?.maxBlockJP ?? subject?.preferredBlockJP ?? 3));
    if (len > maxAllowed) {
      return {
        code: 'HC-SUBJECT-BLOCK-OVERFLOW',
        reason: `${subject?.name ?? 'Mapel'} melebihi batas ${maxAllowed} JP berturut-turut pada hari ${day}.`,
      };
    }
    if (len >= 3) tripleRuns += 1;
    cursor = endCursor + 1;
  }

  if (tripleRuns > 1) {
    return {
      code: 'HC-THREE-JP-BLOCK-LIMIT',
      reason: `Maksimal satu blok 3 JP per kelas pada hari ${day}.`,
    };
  }

  // 3. Multisubject teacher post-break rule
  for (let i = 0; i < segs.length - 1; i++) {
    const before = segs[i]!;
    const after = segs[i + 1]!;
    const bEnd = before[before.length - 1]!;
    const endEntry = getSimulated(bEnd);
    if (!endEntry) continue;
    const distinctSubjects = index.teacherDistinctSubjects.get(endEntry.teacherId)?.size ?? 0;
    if (distinctSubjects <= 1) continue;

    let runBefore = 0;
    for (let j = before.length - 1; j >= 0; j--) {
      if (getSimulated(before[j]!)?.teacherId !== endEntry.teacherId) break;
      runBefore += 1;
    }
    if (runBefore < 1 || runBefore > 3) continue;

    let runAfter = 0;
    for (let j = 0; j < after.length; j++) {
      if (getSimulated(after[j]!)?.teacherId !== endEntry.teacherId) break;
      runAfter += 1;
    }
    const maxAfter = ({ 1: 3, 2: 2, 3: 1 } as Record<number, number>)[runBefore] ?? 99;
    if (runAfter > maxAfter) {
      const teacherName = index.teacherById.get(endEntry.teacherId)?.name ?? 'Guru';
      return {
        code: 'HC-MULTISUBJECT-POST-BREAK',
        reason: `${teacherName} melewati batas guru multimapel setelah istirahat pada ${day}.`,
      };
    }
  }

  return null;
}

function checkPlacementAtSlotO1(
  index: ScheduleLookupIndex,
  moving: { classId: string; subjectId: string; teacherId: string },
  targetDay: Day,
  targetJpNo: number,
  displacedAtOrigin?: { classId: string; day: Day; jpNo: number },
): { code: string; reason: string } | null {
  const teacher = index.teacherById.get(moving.teacherId);
  const subject = index.subjectById.get(moving.subjectId);
  const allowedDays = index.teacherAvailableDays.get(moving.teacherId);

  if (allowedDays && !allowedDays.has(targetDay)) {
    return {
      code: 'HC-TEACHER-UNAVAILABLE-DAY',
      reason: `${teacher?.name ?? 'Guru'} tidak tersedia mengajar pada hari ${targetDay}.`,
    };
  }
  if (index.teacherUnavailableSlotKeys.has(`${moving.teacherId}|${targetDay}|${targetJpNo}`)) {
    return {
      code: 'HC-TEACHER-UNAVAILABLE-SLOT',
      reason: `${teacher?.name ?? 'Guru'} berhalangan tetap pada ${targetDay} JP ${targetJpNo}.`,
    };
  }

  const teacherOwner = index.teacherSlotOwner.get(`${moving.teacherId}|${targetDay}|${targetJpNo}`);
  if (
    teacherOwner &&
    teacherOwner.classId !== moving.classId &&
    !(
      displacedAtOrigin &&
      teacherOwner.classId === displacedAtOrigin.classId &&
      teacherOwner.day === displacedAtOrigin.day &&
      teacherOwner.jpNo === displacedAtOrigin.jpNo
    )
  ) {
    const clashClass = index.classById.get(teacherOwner.classId)?.name ?? teacherOwner.classId;
    return {
      code: 'HC-TEACHER-COLLISION',
      reason: `Bentrok Guru: ${teacher?.name ?? 'Guru'} mengajar Kelas ${clashClass} pada ${targetDay} JP ${targetJpNo}.`,
    };
  }

  const normRoom = normalizeSpecialRoom(subject?.specialRoom);
  if (normRoom) {
    const roomOwner = index.roomSlotOwner.get(`${normRoom}|${targetDay}|${targetJpNo}`);
    if (
      roomOwner &&
      roomOwner.classId !== moving.classId &&
      !(
        displacedAtOrigin &&
        roomOwner.classId === displacedAtOrigin.classId &&
        roomOwner.day === displacedAtOrigin.day &&
        roomOwner.jpNo === displacedAtOrigin.jpNo
      )
    ) {
      const clashClass = index.classById.get(roomOwner.classId)?.name ?? roomOwner.classId;
      return {
        code: 'HC-ROOM-COLLISION',
        reason: `Bentrok Ruang ${subject?.specialRoom}: dipakai Kelas ${clashClass} pada ${targetDay} JP ${targetJpNo}.`,
      };
    }
  }

  return null;
}

/**
 * Evaluates all same-class target slots for moving or swapping `selectedSlot` in O(1) per cell.
 */
export function getValidSwapTargets(
  state: AppState,
  schedule: readonly ScheduleEntry[],
  selectedSlot: { classId: string; day: Day; jpNo: number },
  precomputedIndex?: ScheduleLookupIndex,
): Map<string, SwapTargetEvaluation> {
  const index = precomputedIndex ?? buildScheduleLookupIndex(state, schedule);
  const results = new Map<string, SwapTargetEvaluation>();
  const sourceEntry = index.entryByClassDayJp.get(
    `${selectedSlot.classId}|${selectedSlot.day}|${selectedSlot.jpNo}`,
  );

  for (const day of state.settings.activeDays) {
    const periods = index.periodsByDay.get(day) ?? [];
    for (const jpNo of periods) {
      const slotKey = `${selectedSlot.classId}|${day}|${jpNo}`;

      if (day === selectedSlot.day && jpNo === selectedSlot.jpNo) {
        results.set(slotKey, {
          slotKey,
          classId: selectedSlot.classId,
          day,
          jpNo,
          valid: false,
          mode: 'self',
          conflictCodes: [],
          reason: 'Posisi slot sumber saat ini',
        });
        continue;
      }

      if (!index.activeTeachingSlotKeys.has(`${day}|${jpNo}`)) {
        const label = index.nonKbmLabelByDayJp.get(`${day}|${jpNo}`) ?? 'Non-KBM';
        results.set(slotKey, {
          slotKey,
          classId: selectedSlot.classId,
          day,
          jpNo,
          valid: false,
          mode: 'blocked',
          conflictCodes: ['HC-INVALID-SLOT'],
          reason: `Terkunci (${label})`,
        });
        continue;
      }

      if (!sourceEntry) {
        results.set(slotKey, {
          slotKey,
          classId: selectedSlot.classId,
          day,
          jpNo,
          valid: false,
          mode: 'blocked',
          conflictCodes: ['HC-EMPTY-SOURCE'],
          reason: 'Slot sumber kosong',
        });
        continue;
      }

      const targetEntry = index.entryByClassDayJp.get(slotKey);
      const conflictCodes: string[] = [];
      const reasons: string[] = [];

      // Forward check: move sourceEntry -> (day, jpNo)
      const forwardIssue = checkPlacementAtSlotO1(index, sourceEntry, day, jpNo);
      if (forwardIssue) {
        conflictCodes.push(forwardIssue.code);
        reasons.push(forwardIssue.reason);
      }

      // Reverse check if target slot is occupied (swap)
      if (targetEntry) {
        const reverseIssue = checkPlacementAtSlotO1(
          index,
          targetEntry,
          selectedSlot.day,
          selectedSlot.jpNo,
        );
        if (reverseIssue) {
          conflictCodes.push(reverseIssue.code);
          reasons.push(reverseIssue.reason);
        }
      }

      // Simulated day block/break integrity check (O(1) since day has <= 10 periods)
      if (day === selectedSlot.day) {
        const dayOverrides = new Map<number, ScheduleEntry | null>();
        dayOverrides.set(jpNo, { ...sourceEntry, day, jpNo });
        dayOverrides.set(
          selectedSlot.jpNo,
          targetEntry ? { ...targetEntry, day: selectedSlot.day, jpNo: selectedSlot.jpNo } : null,
        );
        const dayBlockIssue = checkClassDayBlockConstraintsO1(index, selectedSlot.classId, day, dayOverrides);
        if (dayBlockIssue) {
          conflictCodes.push(dayBlockIssue.code);
          reasons.push(dayBlockIssue.reason);
        }
      } else {
        const targetOverrides = new Map<number, ScheduleEntry | null>();
        targetOverrides.set(jpNo, { ...sourceEntry, day, jpNo });
        const targetBlockIssue = checkClassDayBlockConstraintsO1(
          index,
          selectedSlot.classId,
          day,
          targetOverrides,
        );
        if (targetBlockIssue) {
          conflictCodes.push(targetBlockIssue.code);
          reasons.push(targetBlockIssue.reason);
        }

        if (targetEntry) {
          const sourceOverrides = new Map<number, ScheduleEntry | null>();
          sourceOverrides.set(
            selectedSlot.jpNo,
            { ...targetEntry, day: selectedSlot.day, jpNo: selectedSlot.jpNo },
          );
          const sourceBlockIssue = checkClassDayBlockConstraintsO1(
            index,
            selectedSlot.classId,
            selectedSlot.day,
            sourceOverrides,
          );
          if (sourceBlockIssue) {
            conflictCodes.push(sourceBlockIssue.code);
            reasons.push(sourceBlockIssue.reason);
          }
        }
      }

      if (conflictCodes.length > 0) {
        results.set(slotKey, {
          slotKey,
          classId: selectedSlot.classId,
          day,
          jpNo,
          valid: false,
          mode: 'blocked',
          conflictCodes,
          reason: reasons[0]!,
        });
      } else if (targetEntry) {
        const targetSub = index.subjectById.get(targetEntry.subjectId);
        results.set(slotKey, {
          slotKey,
          classId: selectedSlot.classId,
          day,
          jpNo,
          valid: true,
          mode: 'swap',
          conflictCodes: [],
          reason: `Siap ditukar dengan ${targetSub?.name ?? targetSub?.code ?? 'Mapel'}`,
        });
      } else {
        results.set(slotKey, {
          slotKey,
          classId: selectedSlot.classId,
          day,
          jpNo,
          valid: true,
          mode: 'move',
          conflictCodes: [],
          reason: 'Bebas bentrok · Siap dipindahkan',
        });
      }
    }
  }

  return results;
}

/**
 * Evaluates placing an unplaced requirement `(classId, subjectId, teacherId)` at `(day, jpNo)` in O(1).
 */
export function evaluateSinglePlacementO1(
  index: ScheduleLookupIndex,
  candidate: { classId: string; subjectId: string; teacherId: string },
  day: Day,
  jpNo: number,
): SwapTargetEvaluation {
  const slotKey = `${candidate.classId}|${day}|${jpNo}`;
  if (!index.activeTeachingSlotKeys.has(`${day}|${jpNo}`)) {
    const label = index.nonKbmLabelByDayJp.get(`${day}|${jpNo}`) ?? 'Non-KBM';
    return {
      slotKey,
      classId: candidate.classId,
      day,
      jpNo,
      valid: false,
      mode: 'blocked',
      conflictCodes: ['HC-INVALID-SLOT'],
      reason: `Bukan jam KBM aktif (${label})`,
    };
  }

  const issue = checkPlacementAtSlotO1(index, candidate, day, jpNo);
  if (issue) {
    return {
      slotKey,
      classId: candidate.classId,
      day,
      jpNo,
      valid: false,
      mode: 'blocked',
      conflictCodes: [issue.code],
      reason: issue.reason,
    };
  }

  const simulated = new Map<number, ScheduleEntry | null>();
  simulated.set(jpNo, {
    id: 'PREVIEW',
    classId: candidate.classId,
    subjectId: candidate.subjectId,
    teacherId: candidate.teacherId,
    day,
    jpNo,
  });
  const blockIssue = checkClassDayBlockConstraintsO1(index, candidate.classId, day, simulated);
  if (blockIssue) {
    return {
      slotKey,
      classId: candidate.classId,
      day,
      jpNo,
      valid: false,
      mode: 'blocked',
      conflictCodes: [blockIssue.code],
      reason: blockIssue.reason,
    };
  }

  const existing = index.entryByClassDayJp.get(slotKey);
  return {
    slotKey,
    classId: candidate.classId,
    day,
    jpNo,
    valid: true,
    mode: existing ? 'swap' : 'move',
    conflictCodes: [],
    reason: existing ? 'Gantikan slot terisi' : 'Bebas bentrok · Siap ditempatkan',
  };
}
