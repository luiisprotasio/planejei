import { checkPlan, isDone, semesterHours, withPast } from "./plan.ts";
import type { Catalog, Finding, Group, Pathway, Plan, Version } from "./types.ts";

export type { Finding } from "./types.ts";

/**
 * The catalog does not say which groups a container adds up, nor how much of a group with a range
 * counts as electives. The rule is clear only when every group asks for exact hours and they add up
 * to the course.
 */
export function hasClearHours({ groups }: Pathway, { totalHours }: Version): boolean {
  return (
    groups.every(({ kind, minHours, maxHours }) => kind !== "container" && minHours > 0 && minHours === maxHours) &&
    groups.reduce((sum, { minHours }) => sum + minHours, 0) === totalHours
  );
}

/** The group that takes subjects of any course. The older curricula call it "Formação Livre". */
export function generalCoreOf({ groups }: Pathway): Group | undefined {
  return groups.find(({ kind, name }) => kind === "free" && /Núcleo Geral|Formação Livre/.test(name));
}

/** Hours that the subjects in `placed` add to each group. What is outside the pathway goes to the general core. */
export function groupHours(catalog: Catalog, pathway: Pathway, placed: Set<string>) {
  const entries = Object.entries(pathway.subjects);
  const generalCore = generalCoreOf(pathway);
  const outside = [...placed].filter(
    (code) => Object.hasOwn(catalog.subjects, code) && !Object.hasOwn(pathway.subjects, code),
  );
  return pathway.groups.map((group) => {
    if (group === generalCore) return { group, codes: outside, ...semesterHours(catalog, outside) };
    const codes = entries.filter(([code, entry]) => entry.group === group.id && placed.has(code)).map(([code]) => code);
    return { group, codes, ...semesterHours(catalog, codes) };
  });
}

/**
 * The rules of SIGA's "Verificar consistência" over the current and future periods,
 * in period order. Findings about the whole plan come last.
 */
export function checkConsistency(catalog: Catalog, input: Plan): Finding[] {
  const plan = withPast(catalog, input);
  const version = catalog.courses
    .find((course) => course.id === plan.course)
    ?.versions.find((item) => item.id === plan.version);
  const pathway = version?.pathways.find((item) => item.id === plan.pathway);
  const subjects = new Map(Object.entries(pathway?.subjects ?? {}));
  const groups = new Map(pathway?.groups.map((group) => [group.id, group]));
  const pastCount = plan.past?.length ?? 0;
  const lastUsed = plan.semesters.findLastIndex((codes) => codes.length > 0);
  const placed = new Set([...plan.completed, ...plan.semesters.flat()]);
  const required = [...subjects].filter(([, entry]) => entry.period !== null);
  const issues = checkPlan(catalog, plan);
  const maxSemesters = version?.maxSemesters ?? undefined;
  // What was taken or planned before the column being checked
  const before = new Set(plan.completed);
  const findings: Finding[] = [];

  plan.semesters.forEach((codes, semester) => {
    const column = pastCount + semester;
    const add = (finding: Omit<Finding, "column">) => findings.push({ ...finding, column });

    if (semester <= lastUsed) {
      const counted = codes.filter((code) => !version?.hoursExemptGroups?.includes(subjects.get(code)?.group ?? ""));
      // Subjects already done stay in the minimum, but there is nothing left to request for them
      const left = codes.filter((code) => !isDone(plan, code, column));
      const load = counted.filter((code) => left.includes(code));
      const { known, unknown } = semesterHours(catalog, load);
      const internship = load.some((code) => groups.get(subjects.get(code)?.group ?? "")?.name === "Estágio Obrigatório");
      const max = (internship ? version?.internshipSemesterHours : undefined) ?? version?.maxSemesterHours ?? undefined;
      const min = version?.minSemesterHours ?? undefined;

      if (max !== undefined && known > max) {
        add({ rule: "max_hours", level: "problem", codes: load, hours: known, limit: max });
      } else if (max === undefined || unknown > 0) {
        const unsure = load.filter((code) => semesterHours(catalog, [code]).unknown > 0);
        add({ rule: "max_hours", level: "check", codes: unsure, hours: known, ...(max !== undefined && { limit: max }) });
      }
      const total = semesterHours(catalog, counted).known;
      if (semester < lastUsed && (min === undefined || total < min)) {
        add({ rule: "min_hours", level: "check", codes: counted, hours: total, ...(min !== undefined && { limit: min }) });
      }
      if (maxSemesters !== undefined && left.length > 0 && plan.currentPeriod + semester > maxSemesters) {
        add({ rule: "max_semesters", level: "problem", codes: left, limit: maxSemesters });
      }
    }

    for (const issue of issues.filter((item) => item.semester === semester)) {
      if (issue.kind === "unknown_subject") {
        add({ rule: "unknown_subject", level: "check", codes: [issue.code] });
      } else if (issue.kind === "unknown_prerequisite") {
        add({ rule: "prerequisite", level: "check", codes: [issue.code] });
      } else {
        add({ rule: "prerequisite", level: "problem", codes: [issue.code], missing: issue.missing });
      }
    }

    const taking = [...new Set(codes)].filter(
      (code) => (subjects.get(code)?.period ?? null) !== null && !isDone(plan, code, column),
    );
    const periods = taking.map((code) => subjects.get(code)!.period!);
    const latest = Math.max(...periods);
    if (latest - Math.min(...periods) > 2) {
      add({ rule: "three_periods", level: "problem", codes: taking });
    }

    // A late required subject whose prerequisites were all met before this column
    const pending = required
      .filter(
        ([code, { period, prerequisites }]) =>
          period! < latest &&
          !before.has(code) &&
          !codes.includes(code) &&
          prerequisites?.every((prerequisite) => before.has(prerequisite)),
      )
      .map(([code]) => code);
    if (pending.length > 0) {
      add({ rule: "pending_required", level: "check", codes: pending });
    }

    codes.forEach((code) => before.add(code));
  });

  const addPlanWide = (finding: Omit<Finding, "column">) => findings.push({ ...finding, column: null });
  const missing = required.map(([code]) => code).filter((code) => !placed.has(code));
  if (missing.length > 0) {
    addPlanWide({ rule: "missing_required", level: "problem", codes: missing });
  }
  if (version && pathway) {
    const generalCore = generalCoreOf(pathway);
    // With another free group, the hours above the maximum may belong to it
    const onlyFree = pathway.groups.filter(({ kind }) => kind === "free").length === 1;
    for (const { group, codes, known } of groupHours(catalog, pathway, placed)) {
      const finding = { rule: "group_hours", level: "check", codes, group: group.id, hours: known } as const;
      const counted = group.kind === "list" || group === generalCore;
      // Other free groups and containers never have their subjects listed well enough to confirm
      if (group.minHours > 0 && (!counted || known < group.minHours)) {
        addPlanWide({ ...finding, limit: group.minHours });
      } else if (group === generalCore && onlyFree && known > group.maxHours) {
        addPlanWide({ ...finding, limit: group.maxHours });
      }
    }
  }
  if (lastUsed >= 0 && maxSemesters === undefined) {
    addPlanWide({ rule: "max_semesters", level: "check", codes: [] });
  }

  return findings;
}
