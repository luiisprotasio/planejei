import type { Catalog, Issue, Pathway, Plan, Setup, Student, Version } from "./types.ts";

export type { Issue, Plan, Setup } from "./types.ts";

const COMPUTING_CORE_VERSION = "2024";
const INTENDED_COURSES = new Set<string>(["computacao", "bcc", "bsi"]);

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isNonEmptyString);
}

function cloneGrid(grid: string[][]): string[][] {
  return grid.map((col) => [...col]);
}

function clonePlan(plan: Plan, overrides: Partial<Plan> = {}): Plan {
  const entry = "entry" in overrides ? overrides.entry : plan.entry;
  const past = "past" in overrides ? overrides.past : plan.past;
  return {
    schema: overrides.schema ?? plan.schema,
    course: overrides.course ?? plan.course,
    version: overrides.version ?? plan.version,
    pathway: overrides.pathway ?? plan.pathway,
    ...(entry !== undefined ? { entry } : {}),
    profiles: [...(overrides.profiles ?? plan.profiles)],
    currentPeriod: overrides.currentPeriod ?? plan.currentPeriod,
    completed: [...(overrides.completed ?? plan.completed)],
    ...(past !== undefined ? { past: cloneGrid(past) } : {}),
    semesters: cloneGrid(overrides.semesters ?? plan.semesters),
  };
}

function findVersion(catalog: Catalog, courseId: string, versionId: string): Version | undefined {
  return catalog.courses
    .find((course) => course.id === courseId)
    ?.versions.find((version) => version.id === versionId);
}

function findPathway(
  catalog: Catalog,
  courseId: string,
  versionId: string,
  pathwayId: string,
): Pathway | undefined {
  return findVersion(catalog, courseId, versionId)?.pathways.find(
    (pathway) => pathway.id === pathwayId,
  );
}

function assertSubjectCode(code: string): void {
  if (!isNonEmptyString(code)) {
    throw new Error("Invalid subject code");
  }
}

function assertSemesterIndex(plan: Plan, semester: number): void {
  if (!Number.isInteger(semester) || semester < 0 || semester >= plan.semesters.length) {
    throw new RangeError(`Invalid semester: ${semester}`);
  }
}

function assertColumnIndex(plan: Plan, column: number): void {
  const total = (plan.past?.length ?? 0) + plan.semesters.length;
  if (!Number.isInteger(column) || column < 0 || column >= total) {
    throw new RangeError(`Invalid column: ${column}`);
  }
}

function validateSetup(
  catalog: Catalog,
  setup: Setup,
  checkMaxSemesters: boolean,
): { version: Version; pathway: Pathway; entry: Plan["entry"] } {
  const course = catalog.courses.find((c) => c.id === setup.course);
  if (!course) {
    throw new Error(`Unknown course: ${setup.course}`);
  }

  const version = course.versions.find((v) => v.id === setup.version);
  if (!version) {
    throw new Error(`Unknown version: ${setup.version}`);
  }

  const pathway = version.pathways.find((p) => p.id === setup.pathway);
  if (!pathway) {
    throw new Error(`Unknown pathway: ${setup.pathway}`);
  }

  if (setup.entry !== undefined && setup.entry !== "computacao") {
    throw new Error(`Invalid entry: ${String(setup.entry)}`);
  }
  const entry = setup.entry ?? (setup.course === "computacao" ? "computacao" : undefined);
  if (entry === "computacao" && !INTENDED_COURSES.has(setup.course)) {
    throw new Error(`Invalid entry for course: ${setup.course}`);
  }

  if (
    !Array.isArray(setup.profiles) ||
    setup.profiles.length > 2 ||
    setup.profiles.some((p) => !isNonEmptyString(p)) ||
    new Set(setup.profiles).size !== setup.profiles.length
  ) {
    throw new Error("Invalid profiles: expected 0 to 2 unique profile ids");
  }

  if (
    typeof setup.currentPeriod !== "number" ||
    !Number.isSafeInteger(setup.currentPeriod) ||
    setup.currentPeriod < 1 ||
    (checkMaxSemesters && version.maxSemesters !== null && setup.currentPeriod > version.maxSemesters)
  ) {
    throw new Error(`Invalid currentPeriod: ${setup.currentPeriod}`);
  }

  return { version, pathway, entry };
}

/** The board always shows from the 1st period to the minimum of the curriculum: the missing ones are empty. */
function fillMinimum(catalog: Catalog, plan: Plan): Plan {
  const minimum = findVersion(catalog, plan.course, plan.version)?.minSemesters ?? 0;
  const missing = minimum - (plan.past?.length ?? plan.currentPeriod - 1) - plan.semesters.length;
  if (missing <= 0) {
    return plan;
  }
  return clonePlan(plan, { semesters: [...plan.semesters, ...Array.from({ length: missing }, () => [])] });
}

export function createPlan(catalog: Catalog, setup: Setup): Plan {
  const { pathway, entry } = validateSetup(catalog, setup, true);

  const completed = Object.entries(pathway.subjects)
    .filter(([, subject]) => subject.period !== null && subject.period < setup.currentPeriod)
    .sort(
      ([codeA, entryA], [codeB, entryB]) =>
        (entryA.period as number) - (entryB.period as number) || codeA.localeCompare(codeB),
    )
    .map(([code]) => code);

  return fillMinimum(catalog, {
    schema: 1,
    course: setup.course,
    version: setup.version,
    pathway: setup.pathway,
    ...(entry ? { entry } : {}),
    profiles: [...setup.profiles],
    currentPeriod: setup.currentPeriod,
    completed,
    semesters: [[]],
  });
}

/** The plan as the board shows it: with its past columns and every period up to the minimum. */
export function withPast(catalog: Catalog, plan: Plan): Plan {
  return fillMinimum(catalog, addPast(catalog, plan));
}

function addPast(catalog: Catalog, plan: Plan): Plan {
  if (plan.past !== undefined) {
    return plan;
  }

  if (plan.currentPeriod <= 1) {
    const semesters = cloneGrid(plan.semesters);
    const first = semesters[0] ?? [];
    const seen = new Set(first);
    const prepended: string[] = [];
    for (const code of plan.completed) {
      if (!seen.has(code)) {
        seen.add(code);
        prepended.push(code);
      }
    }
    semesters[0] = [...prepended, ...first];
    return clonePlan(plan, { past: [], semesters });
  }

  const pastCount = plan.currentPeriod - 1;
  const past: string[][] = Array.from({ length: pastCount }, () => []);
  const pathway = findPathway(catalog, plan.course, plan.version, plan.pathway);

  for (const code of plan.completed) {
    const entry =
      pathway && Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
    const period = entry?.period ?? null;
    if (period !== null && Number.isInteger(period) && period >= 1 && period < plan.currentPeriod) {
      past[period - 1].push(code);
    } else {
      past[pastCount - 1].push(code);
    }
  }

  return clonePlan(plan, { past });
}

export function regularPast(catalog: Catalog, setup: Setup): string[][] {
  const { pathway } = validateSetup(catalog, setup, false);
  const past: string[][] = Array.from({ length: setup.currentPeriod - 1 }, () => []);

  const prior = Object.entries(pathway.subjects)
    .filter(
      ([, entry]) =>
        entry.period !== null && entry.period >= 1 && entry.period < setup.currentPeriod,
    )
    .sort(
      ([codeA, entryA], [codeB, entryB]) =>
        (entryA.period as number) - (entryB.period as number) || codeA.localeCompare(codeB),
    );

  for (const [code, entry] of prior) {
    past[(entry.period as number) - 1].push(code);
  }

  return past;
}

export function startPlan(
  catalog: Catalog,
  setup: Setup,
  past: string[][],
  completed?: string[],
): Plan {
  const { pathway, entry } = validateSetup(catalog, setup, false);

  if (!Array.isArray(past) || !past.every(isNonEmptyStringArray)) {
    throw new Error("Invalid past: expected array of subject code lists");
  }
  if (completed !== undefined && !isNonEmptyStringArray(completed)) {
    throw new Error("Invalid completed: expected array of subject codes");
  }

  const copiedPast = cloneGrid(past);
  const currentPeriod = copiedPast.length + 1;
  const finalCompleted =
    completed === undefined ? [...new Set(copiedPast.flat())] : [...new Set(completed)];
  const resumeAt = Math.min(setup.currentPeriod, currentPeriod);
  const excluded = new Set([...finalCompleted, ...copiedPast.flat()]);

  const remaining = Object.entries(pathway.subjects)
    .filter(
      ([code, subject]) =>
        subject.period !== null && subject.period >= resumeAt && !excluded.has(code),
    )
    .sort(
      ([codeA, entryA], [codeB, entryB]) =>
        (entryA.period as number) - (entryB.period as number) || codeA.localeCompare(codeB),
    );

  let semesters: string[][];
  if (remaining.length === 0) {
    semesters = [[]];
  } else {
    const lastPeriod = Math.max(...remaining.map(([, subject]) => subject.period as number));
    semesters = Array.from({ length: lastPeriod - resumeAt + 1 }, () => []);
    for (const [code, subject] of remaining) {
      semesters[(subject.period as number) - resumeAt].push(code);
    }
  }

  return fillMinimum(catalog, {
    schema: 1,
    course: setup.course,
    version: setup.version,
    pathway: setup.pathway,
    ...(entry ? { entry } : {}),
    profiles: [...setup.profiles],
    currentPeriod,
    completed: finalCompleted,
    past: copiedPast,
    semesters,
  });
}

export function placeSubject(
  catalog: Catalog,
  plan: Plan,
  code: string,
  column: number,
): Plan {
  assertSubjectCode(code);
  const normalized = withPast(catalog, plan);
  assertColumnIndex(normalized, column);

  const past = normalized.past!;
  const pastCount = past.length;
  const isPast = column < pastCount;
  const isTopic = Object.hasOwn(catalog.subjects, code) && catalog.subjects[code].isTopic;

  if (isTopic) {
    const nextPast = cloneGrid(past);
    const nextSemesters = cloneGrid(normalized.semesters);
    if (isPast) {
      nextPast[column].push(code);
    } else {
      nextSemesters[column - pastCount].push(code);
    }
    const nextCompleted =
      isPast && !normalized.completed.includes(code)
        ? [...normalized.completed, code]
        : [...normalized.completed];
    return clonePlan(normalized, {
      completed: nextCompleted,
      past: nextPast,
      semesters: nextSemesters,
    });
  }

  const inCompleted = normalized.completed.includes(code);
  if (
    plan.past !== undefined &&
    inCompleted === isPast &&
    past.every((col, i) =>
      isPast && i === column
        ? col.includes(code) && col.filter((c) => c === code).length === 1
        : !col.includes(code),
    ) &&
    normalized.semesters.every((col, i) =>
      !isPast && i === column - pastCount
        ? col.includes(code) && col.filter((c) => c === code).length === 1
        : !col.includes(code),
    )
  ) {
    return plan;
  }

  const nextPast = past.map((col, i) => {
    const without = col.filter((c) => c !== code);
    return isPast && i === column ? [...without, code] : without;
  });
  const nextSemesters = normalized.semesters.map((col, i) => {
    const without = col.filter((c) => c !== code);
    return !isPast && i === column - pastCount ? [...without, code] : without;
  });
  const nextCompleted = isPast
    ? inCompleted
      ? [...normalized.completed]
      : [...normalized.completed, code]
    : normalized.completed.filter((c) => c !== code);

  return clonePlan(normalized, {
    completed: nextCompleted,
    past: nextPast,
    semesters: nextSemesters,
  });
}

export function takeSubject(
  catalog: Catalog,
  plan: Plan,
  code: string,
  column: number,
): Plan {
  const normalized = withPast(catalog, plan);
  assertColumnIndex(normalized, column);

  const past = normalized.past!;
  const pastCount = past.length;
  const isPast = column < pastCount;
  const target = isPast ? past[column] : normalized.semesters[column - pastCount];
  const index = target.indexOf(code);
  if (index === -1) {
    return plan;
  }

  const nextPast = cloneGrid(past);
  const nextSemesters = cloneGrid(normalized.semesters);
  if (isPast) {
    nextPast[column].splice(index, 1);
  } else {
    nextSemesters[column - pastCount].splice(index, 1);
  }

  const stillInPast = nextPast.some((col) => col.includes(code));
  const stillInSemesters = nextSemesters.some((col) => col.includes(code));
  const keepCompleted = isPast ? stillInPast : stillInPast || stillInSemesters;
  const nextCompleted = keepCompleted
    ? [...normalized.completed]
    : normalized.completed.filter((c) => c !== code);

  return clonePlan(normalized, {
    completed: nextCompleted,
    past: nextPast,
    semesters: nextSemesters,
  });
}

export function isDone(plan: Plan, code: string, column: number): boolean {
  if (plan.past === undefined) {
    return false;
  }
  assertColumnIndex(plan, column);
  if (!plan.completed.includes(code)) {
    return false;
  }
  if (column < plan.past.length) {
    return true;
  }
  return !plan.past.some((col) => col.includes(code));
}

export function setCompleted(
  catalog: Catalog,
  plan: Plan,
  code: string,
  done: boolean,
): Plan {
  assertSubjectCode(code);
  const normalized = withPast(catalog, plan);
  const already = normalized.completed.includes(code);
  if (plan.past !== undefined && already === done) {
    return plan;
  }

  const nextCompleted = done
    ? already
      ? [...normalized.completed]
      : [...normalized.completed, code]
    : normalized.completed.filter((c) => c !== code);

  return clonePlan(normalized, { completed: nextCompleted });
}

function syncCompleted(
  completed: string[],
  nextPast: string[][],
  becamePast: string[],
  becameFuture: string[],
): string[] {
  let nextCompleted = [...completed];
  for (const code of becamePast) {
    if (!nextCompleted.includes(code)) {
      nextCompleted.push(code);
    }
  }
  if (becameFuture.length > 0) {
    const leaving = new Set(becameFuture);
    nextCompleted = nextCompleted.filter(
      (code) => !leaving.has(code) || nextPast.some((col) => col.includes(code)),
    );
  }
  return nextCompleted;
}

export function setCurrentPeriod(catalog: Catalog, plan: Plan, period: number): Plan {
  const normalized = withPast(catalog, plan);
  const columns = [...cloneGrid(normalized.past!), ...cloneGrid(normalized.semesters)];
  if (!Number.isInteger(period) || period < 1 || period > columns.length) {
    throw new RangeError(`Invalid currentPeriod: ${period}`);
  }
  if (period === normalized.currentPeriod) {
    return plan;
  }

  const oldPastCount = normalized.past!.length;
  const nextPastCount = period - 1;
  const nextPast = columns.slice(0, nextPastCount);
  const nextSemesters = columns.slice(nextPastCount);
  const becamePast =
    nextPastCount > oldPastCount ? columns.slice(oldPastCount, nextPastCount).flat() : [];
  const becameFuture =
    nextPastCount < oldPastCount ? columns.slice(nextPastCount, oldPastCount).flat() : [];

  return clonePlan(normalized, {
    currentPeriod: period,
    completed: syncCompleted(normalized.completed, nextPast, becamePast, becameFuture),
    past: nextPast,
    semesters: nextSemesters,
  });
}

export function movePeriod(catalog: Catalog, plan: Plan, from: number, to: number): Plan {
  const normalized = withPast(catalog, plan);
  assertColumnIndex(normalized, from);
  assertColumnIndex(normalized, to);
  if (from === to) {
    return plan;
  }

  const current = normalized.past!.length;
  const columns = [...cloneGrid(normalized.past!), ...cloneGrid(normalized.semesters)];
  const [moved] = columns.splice(from, 1);
  columns.splice(to, 0, moved);

  const nextPast = columns.slice(0, current);
  const nextSemesters = columns.slice(current);
  const becamePast =
    from >= current && to < current
      ? moved
      : from < current && to >= current
        ? nextPast[current - 1]
        : [];
  const becameFuture =
    from < current && to >= current
      ? moved
      : from >= current && to < current
        ? nextSemesters[0]
        : [];

  return clonePlan(normalized, {
    currentPeriod: current + 1,
    completed: syncCompleted(normalized.completed, nextPast, becamePast, becameFuture),
    past: nextPast,
    semesters: nextSemesters,
  });
}

export function addNextPeriod(catalog: Catalog, plan: Plan): Plan {
  const limit = semesterLimit(catalog, plan);
  if (limit !== null && plan.semesters.length >= limit) {
    return plan;
  }
  const normalized = withPast(catalog, plan);
  return clonePlan(normalized, {
    semesters: [...cloneGrid(normalized.semesters), []],
  });
}

/** A subject that leaves a past period stays done only while in another past one; the others, while anywhere. */
function completedWithout(
  completed: string[],
  removed: string[],
  fromPast: boolean,
  past: string[][],
  semesters: string[][],
): string[] {
  const leaving = new Set(removed);
  const still = new Set((fromPast ? past : [...past, ...semesters]).flat());
  return completed.filter((code) => !leaving.has(code) || still.has(code));
}

/**
 * Only periods after the minimum of the curriculum can be removed. It is about the position, not the period.
 * The only current or future period also stays, since the plan needs a current column.
 */
export function canRemovePeriod(catalog: Catalog, plan: Plan, column: number): boolean {
  const minimum = findVersion(catalog, plan.course, plan.version)?.minSemesters ?? 0;
  const pastCount = plan.past?.length ?? plan.currentPeriod - 1;
  return column >= minimum && (column < pastCount || plan.semesters.length > 1);
}

export function removePeriod(catalog: Catalog, plan: Plan, column: number): Plan {
  const normalized = withPast(catalog, plan);
  assertColumnIndex(normalized, column);
  if (!canRemovePeriod(catalog, normalized, column)) {
    return plan;
  }

  const past = normalized.past!;
  const isPast = column < past.length;
  const removed = isPast ? past[column] : normalized.semesters[column - past.length];
  const nextPast = cloneGrid(past.filter((_, i) => i !== column));
  const nextSemesters = cloneGrid(normalized.semesters.filter((_, i) => i !== column - past.length));

  return clonePlan(normalized, {
    currentPeriod: nextPast.length + 1,
    completed: completedWithout(normalized.completed, removed, isPast, nextPast, nextSemesters),
    past: nextPast,
    semesters: nextSemesters,
  });
}

/** Takes every subject out of a period and keeps the column. */
export function emptyPeriod(catalog: Catalog, plan: Plan, column: number): Plan {
  const normalized = withPast(catalog, plan);
  assertColumnIndex(normalized, column);

  const past = normalized.past!;
  const isPast = column < past.length;
  const removed = isPast ? past[column] : normalized.semesters[column - past.length];
  if (removed.length === 0) {
    return plan;
  }
  const nextPast = past.map((codes, i) => (i === column ? [] : [...codes]));
  const nextSemesters = normalized.semesters.map((codes, i) => (i === column - past.length ? [] : [...codes]));

  return clonePlan(normalized, {
    completed: completedWithout(normalized.completed, removed, isPast, nextPast, nextSemesters),
    past: nextPast,
    semesters: nextSemesters,
  });
}

export function changeIntendedCourse(
  catalog: Catalog,
  plan: Plan,
  course: "computacao" | "bcc" | "bsi",
): Plan {
  if (plan.entry !== "computacao") {
    throw new Error("Plan has no computing core entry");
  }
  if (!INTENDED_COURSES.has(course)) {
    throw new Error(`Invalid intended course: ${String(course)}`);
  }

  const targetCourse = catalog.courses.find((c) => c.id === course);
  if (!targetCourse) {
    throw new Error(`Unknown course: ${course}`);
  }

  // The curriculum stays when the core has it too.
  const inCore = catalog.courses.find((c) => c.id === "computacao")?.versions.some((v) => v.id === plan.version);
  const versionId = inCore ? plan.version : COMPUTING_CORE_VERSION;
  const version = targetCourse.versions.find((v) => v.id === versionId);
  if (!version) {
    throw new Error(`Unknown version: ${versionId}`);
  }

  const pathway = version.pathways[0];
  if (!pathway) {
    throw new Error(`Unknown pathway for ${course}/${version.id}`);
  }

  const semesters = cloneGrid(plan.semesters);
  if (plan.past !== undefined && plan.course === "computacao" && course !== "computacao") {
    const already = new Set([...plan.completed, ...plan.past.flat(), ...semesters.flat()]);
    const missingRequired = Object.entries(pathway.subjects)
      .filter(
        ([code, subject]) =>
          subject.period !== null && subject.period >= 4 && !already.has(code),
      )
      .sort(
        ([codeA, entryA], [codeB, entryB]) =>
          (entryA.period as number) - (entryB.period as number) || codeA.localeCompare(codeB),
      );

    for (const [code, subject] of missingRequired) {
      const semIndex = Math.max(0, 4 - plan.currentPeriod) + ((subject.period as number) - 4);
      while (semesters.length <= semIndex) {
        semesters.push([]);
      }
      semesters[semIndex].push(code);
    }
  }

  return fillMinimum(
    catalog,
    clonePlan(plan, {
      course: targetCourse.id,
      version: version.id,
      pathway: pathway.id,
      entry: plan.entry,
      semesters,
    }),
  );
}

export function semesterLimit(catalog: Catalog, plan: Plan): number | null {
  const version = findVersion(catalog, plan.course, plan.version);
  if (!version || version.maxSemesters === null) {
    return null;
  }
  return Math.max(1, version.maxSemesters - plan.currentPeriod + 1);
}

export function checkPlan(catalog: Catalog, plan: Plan): Issue[] {
  const pathway = findPathway(catalog, plan.course, plan.version, plan.pathway);
  const pastCount = plan.past?.length ?? 0;
  const done = new Set(plan.completed);
  const issues: Issue[] = [];

  for (let semester = 0; semester < plan.semesters.length; semester++) {
    const codes = plan.semesters[semester];
    const checked = new Set<string>();

    for (const code of codes) {
      if (checked.has(code)) {
        continue;
      }
      checked.add(code);

      if (isDone(plan, code, pastCount + semester)) {
        continue;
      }

      if (!Object.hasOwn(catalog.subjects, code)) {
        issues.push({ code, semester, kind: "unknown_subject", missing: [] });
        continue;
      }

      const entry =
        pathway && Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
      if (!entry || entry.prerequisites === null) {
        issues.push({ code, semester, kind: "unknown_prerequisite", missing: [] });
        continue;
      }

      const missing = entry.prerequisites.filter((prereq) => !done.has(prereq));
      if (missing.length > 0) {
        issues.push({ code, semester, kind: "missing_prerequisite", missing });
      }
    }

    for (const code of codes) {
      done.add(code);
    }
  }

  return issues;
}

export function semesterHours(
  catalog: Catalog,
  codes: string[],
): { known: number; unknown: number } {
  let known = 0;
  let unknown = 0;

  for (const code of codes) {
    const subject = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code] : undefined;
    if (subject && typeof subject.hours === "number") {
      known += subject.hours;
    } else {
      unknown += 1;
    }
  }

  return { known, unknown };
}

export function studentAt(plan: Plan, semester: number): Student {
  assertSemesterIndex(plan, semester);
  const pastCount = plan.past?.length ?? 0;
  const priorPlanned: string[] = [];
  for (let s = 0; s < semester; s++) {
    const column = pastCount + s;
    for (const code of plan.semesters[s]) {
      if (!isDone(plan, code, column)) {
        priorPlanned.push(code);
      }
    }
  }
  const planned: string[] = [];
  for (let s = semester; s < plan.semesters.length; s++) {
    const column = pastCount + s;
    for (const code of plan.semesters[s]) {
      if (!isDone(plan, code, column)) {
        planned.push(code);
      }
    }
  }

  return {
    course: plan.course,
    version: plan.version,
    pathway: plan.pathway,
    profiles: [...plan.profiles],
    completed: [...plan.completed, ...priorPlanned],
    planned,
  };
}
