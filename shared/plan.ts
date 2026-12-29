import type { Catalog, Issue, Pathway, Plan, Setup, Student, Version } from "./types.ts";

export type { Issue, Plan, Setup } from "./types.ts";

const COMPUTING_CORE_VERSION = "2024";
const INTENDED_COURSES = new Set<string>(["computacao", "bcc", "bsi"]);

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

function assertSemesterIndex(plan: Plan, semester: number): void {
  if (!Number.isInteger(semester) || semester < 0 || semester >= plan.semesters.length) {
    throw new RangeError(`Invalid semester: ${semester}`);
  }
}

export function createPlan(catalog: Catalog, setup: Setup): Plan {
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
    setup.profiles.some((p) => typeof p !== "string" || p.trim().length === 0) ||
    new Set(setup.profiles).size !== setup.profiles.length
  ) {
    throw new Error("Invalid profiles: expected 0 to 2 unique profile ids");
  }

  if (
    typeof setup.currentPeriod !== "number" ||
    !Number.isSafeInteger(setup.currentPeriod) ||
    setup.currentPeriod < 1 ||
    (version.maxSemesters !== null && setup.currentPeriod > version.maxSemesters)
  ) {
    throw new Error(`Invalid currentPeriod: ${setup.currentPeriod}`);
  }

  const completed = Object.entries(pathway.subjects)
    .filter(([, entry]) => entry.period !== null && entry.period < setup.currentPeriod)
    .sort(([codeA, entryA], [codeB, entryB]) =>
      (entryA.period as number) - (entryB.period as number) || codeA.localeCompare(codeB),
    )
    .map(([code]) => code);

  return {
    schema: 1,
    course: setup.course,
    version: setup.version,
    pathway: setup.pathway,
    ...(entry ? { entry } : {}),
    profiles: [...setup.profiles],
    currentPeriod: setup.currentPeriod,
    completed,
    semesters: [[]],
  };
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

  const version = targetCourse.versions.find((v) => v.id === COMPUTING_CORE_VERSION);
  if (!version) {
    throw new Error(`Unknown version: ${COMPUTING_CORE_VERSION}`);
  }

  const pathway = version.pathways[0];
  if (!pathway) {
    throw new Error(`Unknown pathway for ${course}/${version.id}`);
  }

  return {
    schema: plan.schema,
    course: targetCourse.id,
    version: version.id,
    pathway: pathway.id,
    entry: plan.entry,
    profiles: [...plan.profiles],
    currentPeriod: plan.currentPeriod,
    completed: [...plan.completed],
    semesters: plan.semesters.map((semester) => [...semester]),
  };
}

export function semesterLimit(catalog: Catalog, plan: Plan): number | null {
  const version = findVersion(catalog, plan.course, plan.version);
  if (!version || version.maxSemesters === null) {
    return null;
  }
  return Math.max(1, version.maxSemesters - plan.currentPeriod + 1);
}

export function addSemester(catalog: Catalog, plan: Plan): Plan {
  const limit = semesterLimit(catalog, plan);
  if (limit !== null && plan.semesters.length >= limit) {
    return plan;
  }
  return {
    ...plan,
    semesters: [...plan.semesters.map((s) => [...s]), []],
  };
}

export function removeLastSemester(plan: Plan): Plan {
  if (plan.semesters.length <= 1) {
    return plan;
  }
  return {
    ...plan,
    semesters: plan.semesters.slice(0, -1).map((s) => [...s]),
  };
}

export function addSubject(catalog: Catalog, plan: Plan, code: string, semester: number): Plan {
  assertSemesterIndex(plan, semester);
  if (typeof code !== "string" || code.trim().length === 0) {
    throw new Error("Invalid subject code");
  }

  const isTopic = Object.hasOwn(catalog.subjects, code) && catalog.subjects[code].isTopic;
  if (isTopic) {
    return {
      ...plan,
      semesters: plan.semesters.map((s, i) => (i === semester ? [...s, code] : [...s])),
    };
  }

  const alreadyOnlyHere =
    !plan.completed.includes(code) &&
    plan.semesters.every((s, i) =>
      i === semester
        ? s.includes(code) && s.filter((c) => c === code).length === 1
        : !s.includes(code),
    );
  if (alreadyOnlyHere) {
    return plan;
  }

  return {
    ...plan,
    completed: plan.completed.filter((c) => c !== code),
    semesters: plan.semesters.map((s, i) => {
      const without = s.filter((c) => c !== code);
      return i === semester ? [...without, code] : without;
    }),
  };
}

export function removeSubject(plan: Plan, code: string, semester: number): Plan {
  assertSemesterIndex(plan, semester);
  const index = plan.semesters[semester].indexOf(code);
  if (index === -1) {
    return plan;
  }
  return {
    ...plan,
    semesters: plan.semesters.map((s, i) =>
      i === semester ? [...s.slice(0, index), ...s.slice(index + 1)] : [...s],
    ),
  };
}

export function toggleCompleted(plan: Plan, code: string): Plan {
  if (typeof code !== "string" || code.trim().length === 0) {
    throw new Error("Invalid subject code");
  }
  if (plan.completed.includes(code)) {
    return {
      ...plan,
      completed: plan.completed.filter((c) => c !== code),
    };
  }
  return {
    ...plan,
    completed: [...plan.completed, code],
    semesters: plan.semesters.map((s) => s.filter((c) => c !== code)),
  };
}

export function checkPlan(catalog: Catalog, plan: Plan): Issue[] {
  const pathway = findPathway(catalog, plan.course, plan.version, plan.pathway);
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
  return {
    course: plan.course,
    version: plan.version,
    pathway: plan.pathway,
    profiles: [...plan.profiles],
    completed: [...plan.completed, ...plan.semesters.slice(0, semester).flat()],
    planned: plan.semesters.slice(semester).flat(),
  };
}
