import type {
  Catalog,
  Entry,
  Fit,
  FitEntry,
  Level,
  Profile,
  Result,
  Student,
  Subject,
  Suggestion,
} from "./types.ts";

export type { Fit, FitEntry, Level, Result, Suggestion } from "./types.ts";

const LEVEL_RANK: Record<Level, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function comparePtBr(a: string, b: string): number {
  return a.localeCompare(b, "pt-BR");
}

function scoreOf(entry: FitEntry | null, profileId: string): number {
  if (!entry) {
    return 0;
  }
  return Object.hasOwn(entry.scores, profileId) ? (entry.scores[profileId] ?? 0) : 0;
}

function scoresToLevel(values: number[]): Level | null {
  if (values.length === 1) {
    const score = values[0]!;
    if (score >= 9) return "high";
    if (score >= 7) return "medium";
    if (score >= 4) return "low";
    return null;
  }

  const max = Math.max(...values);
  const sum = values.reduce((acc, value) => acc + value, 0);
  if (max >= 9 || sum > 16) return "high";
  if (max >= 7 || sum >= 12) return "medium";
  if (max >= 4) return "low";
  return null;
}

function tieBreakScore(values: number[]): number {
  if (values.length === 1) {
    return values[0]!;
  }
  const max = Math.max(...values);
  const min = Math.min(...values);
  return max + min / 2;
}

/** Orders two sets of scores in the chosen areas as subjects are ordered: by level, then by the best score. */
export function compareScores(a: number[], b: number[]): number {
  const rank = (values: number[]) => {
    const level = scoresToLevel(values);
    return level === null ? 0 : LEVEL_RANK[level];
  };
  return rank(b) - rank(a) || tieBreakScore(b) - tieBreakScore(a);
}

function computeOffer(
  offers: string[],
  offerTerms: string[],
): Suggestion["offer"] {
  if (offers.length === 0 || offerTerms.length === 0) {
    return null;
  }

  const uniqueOffers = [...new Set(offers)];
  const rate = Math.min(1, uniqueOffers.length / offerTerms.length);
  const hasOdd = uniqueOffers.some((term) => term.endsWith("/1"));
  const hasEven = uniqueOffers.some((term) => term.endsWith("/2"));

  const pattern =
    hasOdd && !hasEven ? "odd" : hasEven && !hasOdd ? "even" : "both";

  return { rate, pattern };
}

function computeMedian(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function latestTopicTerm(subject: Subject): string | null {
  const terms = Object.entries(subject.topicTitles ?? {})
    .filter(([, titles]) => titles.length > 0)
    .map(([term]) => term)
    .sort(compareText);
  return terms.length > 0 ? terms.at(-1)! : null;
}

function noDccOfferWarning(offerTerms: string[]): string {
  const sorted = [...new Set(offerTerms)].sort(compareText);
  if (sorted.length === 0) {
    return "Sem histórico de oferta.";
  }
  return `Não apareceu nas ofertas do DCC de ${sorted[0]} a ${sorted.at(-1)}.`;
}

function isDcc(code: string): boolean {
  return code.startsWith("DCC");
}

function evaluateSubject(
  subject: Subject,
  fit: Fit,
  selectedProfiles: Profile[],
): {
  level: Level | null;
  scores: Record<string, number>;
  topics: string[];
  topicTerm?: string;
} {
  if (!subject.isTopic) {
    const entry = Object.hasOwn(fit.subjects, subject.code)
      ? fit.subjects[subject.code] ?? null
      : null;

    if (entry === null) {
      return { level: null, scores: {}, topics: [] };
    }

    const scores: Record<string, number> = {};
    const values: number[] = [];
    for (const profile of selectedProfiles) {
      const value = scoreOf(entry, profile.id);
      scores[profile.id] = value;
      values.push(value);
    }

    return {
      level: scoresToLevel(values),
      scores,
      topics: [],
    };
  }

  const term = latestTopicTerm(subject);
  if (term === null) {
    return { level: null, scores: {}, topics: [] };
  }

  const uniqueTitles = [...new Set(subject.topicTitles?.[term] ?? [])].sort(comparePtBr);
  const scores: Record<string, number> = {};
  const values: number[] = [];

  for (const profile of selectedProfiles) {
    let best = 0;
    for (const title of uniqueTitles) {
      const entry = Object.hasOwn(fit.topics, title) ? fit.topics[title] ?? null : null;
      const value = scoreOf(entry, profile.id);
      if (value > best) {
        best = value;
      }
    }
    scores[profile.id] = best;
    values.push(best);
  }

  const level = scoresToLevel(values);
  if (level === null) {
    return { level: null, scores, topics: [], topicTerm: term };
  }

  const matchingTitles = uniqueTitles.filter((title) => {
    const entry = Object.hasOwn(fit.topics, title) ? fit.topics[title] ?? null : null;
    if (!entry) return false;
    const titleValues = selectedProfiles.map((profile) => scoreOf(entry, profile.id));
    return scoresToLevel(titleValues) !== null;
  });

  const topics =
    matchingTitles.length > 0
      ? matchingTitles
      : uniqueTitles.filter((title) => {
          const entry = Object.hasOwn(fit.topics, title) ? fit.topics[title] ?? null : null;
          return selectedProfiles.some((profile) => scoreOf(entry, profile.id) > 0);
        });

  return { level, scores, topics, topicTerm: term };
}

function buildReasons(
  scores: Record<string, number>,
  selectedProfiles: Profile[],
  unlocks: string[],
): string[] {
  const orderedProfiles = [...selectedProfiles].sort(
    (a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0) || compareText(a.id, b.id),
  );

  const reasons: string[] = [];
  for (const profile of orderedProfiles) {
    const value = scores[profile.id] ?? 0;
    if (value > 0) {
      reasons.push(`Nota ${value} em ${profile.name}.`);
    }
  }

  if (unlocks.length > 0) {
    const noun = unlocks.length === 1 ? "matéria sugerida" : "matérias sugeridas";
    reasons.push(`Destrava ${unlocks.length} ${noun} (${unlocks.join(", ")}).`);
  }

  return reasons;
}

type Candidate = {
  code: string;
  subject: Subject;
  entry: Entry;
  level: Level;
  scores: Record<string, number>;
  matches: string[];
  offer: Suggestion["offer"];
  missing: string[];
  groupFull: boolean;
  topics: string[];
  topicTerm?: string;
};

export function recommend(
  catalog: Catalog,
  fit: Fit,
  profiles: Profile[],
  student: Student,
): Result {
  const course = catalog.courses.find((c) => c.id === student.course);
  if (!course) {
    throw new Error(`Unknown course: ${student.course}`);
  }
  const version = course.versions.find((v) => v.id === student.version);
  if (!version) {
    throw new Error(`Unknown version: ${student.version}`);
  }
  const pathway = version.pathways.find((p) => p.id === student.pathway);
  if (!pathway) {
    throw new Error(`Unknown pathway: ${student.pathway}`);
  }

  if (student.profiles.length < 1 || student.profiles.length > 2) {
    throw new Error("Student must select 1 or 2 profiles.");
  }
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const selectedIds = new Set<string>();
  const selectedProfiles: Profile[] = [];
  for (const id of student.profiles) {
    if (selectedIds.has(id)) {
      throw new Error(`Duplicate profile: ${id}`);
    }
    const profile = profileById.get(id);
    if (!profile) {
      throw new Error(`Unknown profile: ${id}`);
    }
    selectedIds.add(id);
    selectedProfiles.push(profile);
  }

  const completedSet = new Set(student.completed);
  const plannedSet = new Set(student.planned);
  const takenOrPlanned = new Set([...completedSet, ...plannedSet]);

  const unknownCodes = [...new Set([...student.completed, ...student.planned])]
    .filter((code) => !Object.hasOwn(catalog.subjects, code))
    .sort(compareText);

  const groupById = new Map(pathway.groups.map((g) => [g.id, g]));
  const groupHours = new Map<string, number>();
  const groupHasUnknownHours = new Set<string>();

  for (const code of takenOrPlanned) {
    if (!Object.hasOwn(pathway.subjects, code) || !Object.hasOwn(catalog.subjects, code)) {
      continue;
    }
    const entry = pathway.subjects[code]!;
    const subject = catalog.subjects[code]!;
    if (subject.hours === null) {
      groupHasUnknownHours.add(entry.group);
    } else {
      groupHours.set(entry.group, (groupHours.get(entry.group) ?? 0) + subject.hours);
    }
  }

  const required: Result["required"] = [];
  const candidates: Candidate[] = [];

  for (const [code, entry] of Object.entries(pathway.subjects)) {
    if (!Object.hasOwn(catalog.subjects, code)) {
      continue;
    }
    const subject = catalog.subjects[code]!;

    if (entry.period !== null) {
      if (completedSet.has(code) || plannedSet.has(code)) {
        continue;
      }
      const missing =
        entry.prerequisites === null
          ? []
          : [...new Set(entry.prerequisites.filter((prereq) => !completedSet.has(prereq)))];
      required.push({
        code,
        name: subject.name,
        period: entry.period,
        missing,
      });
      continue;
    }

    if (plannedSet.has(code)) {
      continue;
    }
    if (completedSet.has(code) && !subject.isTopic) {
      continue;
    }

    const { level, scores, topics, topicTerm } = evaluateSubject(
      subject,
      fit,
      selectedProfiles,
    );
    if (level === null) {
      continue;
    }

    const matches = selectedProfiles
      .filter((profile) => (scores[profile.id] ?? 0) >= 7)
      .map((profile) => profile.id)
      .sort(compareText);

    const missing =
      entry.prerequisites === null
        ? []
        : [...new Set(entry.prerequisites.filter((prereq) => !completedSet.has(prereq)))];

    const offer = computeOffer(subject.offers, catalog.offerTerms);
    const group = groupById.get(entry.group);
    const groupFull =
      group !== undefined &&
      group.kind !== "container" &&
      (groupHours.get(entry.group) ?? 0) >= group.maxHours;

    candidates.push({
      code,
      subject,
      entry,
      level,
      scores,
      matches,
      offer,
      missing,
      groupFull,
      topics,
      ...(topicTerm !== undefined ? { topicTerm } : {}),
    });
  }

  required.sort((a, b) => a.period - b.period || compareText(a.code, b.code));

  const highOrMedium = candidates.filter(
    (c) => c.level === "high" || c.level === "medium",
  );

  const knownRates = candidates.flatMap((c) =>
    c.offer !== null ? [c.offer.rate] : [],
  );
  const medianRate = computeMedian(knownRates);

  const available: Suggestion[] = [];
  const blocked: Suggestion[] = [];
  const topicsList: Suggestion[] = [];

  for (const candidate of candidates) {
    const unlocks = completedSet.has(candidate.code)
      ? []
      : highOrMedium
          .filter(
            (other) =>
              other.code !== candidate.code &&
              other.entry.prerequisites !== null &&
              other.entry.prerequisites.includes(candidate.code),
          )
          .map((other) => other.code)
          .sort(compareText);

    const reasons = buildReasons(candidate.scores, selectedProfiles, unlocks);

    const warnings: string[] = [];
    if (candidate.entry.prerequisites === null) {
      warnings.push("Pré-requisito não publicado; confira com o colegiado.");
    }
    if (candidate.offer === null) {
      warnings.push(
        isDcc(candidate.code)
          ? noDccOfferWarning(catalog.offerTerms)
          : "Sem histórico de oferta.",
      );
    }
    if (candidate.subject.hours === null) {
      warnings.push("Carga horária não publicada; confira com o colegiado.");
    }
    if (candidate.groupFull) {
      warnings.push("A carga máxima deste grupo já foi atingida.");
    } else if (groupHasUnknownHours.has(candidate.entry.group)) {
      warnings.push(
        "Há matéria sem carga conhecida neste grupo; a soma pode estar incompleta.",
      );
    }

    const suggestion: Suggestion = {
      code: candidate.code,
      name: candidate.subject.name,
      hours: candidate.subject.hours,
      group: candidate.entry.group,
      level: candidate.level,
      scores: candidate.scores,
      matches: candidate.matches,
      unlocks,
      offer: candidate.offer,
      missing: candidate.missing,
      groupFull: candidate.groupFull,
      topics: candidate.topics,
      ...(candidate.topicTerm !== undefined ? { topicTerm: candidate.topicTerm } : {}),
      reasons,
      warnings,
    };

    if (candidate.subject.isTopic) {
      topicsList.push(suggestion);
    } else if (candidate.missing.length === 0) {
      available.push(suggestion);
    } else {
      blocked.push(suggestion);
    }
  }

  const compareSuggestions = (a: Suggestion, b: Suggestion): number => {
    const groupDiff = Number(a.groupFull) - Number(b.groupFull);
    if (groupDiff !== 0) {
      return groupDiff;
    }

    const levelDiff = LEVEL_RANK[b.level] - LEVEL_RANK[a.level];
    if (levelDiff !== 0) {
      return levelDiff;
    }

    const aNoDcc = isDcc(a.code) && a.offer === null;
    const bNoDcc = isDcc(b.code) && b.offer === null;
    const dccOfferDiff = Number(aNoDcc) - Number(bNoDcc);
    if (dccOfferDiff !== 0) {
      return dccOfferDiff;
    }

    const aTie = tieBreakScore(Object.values(a.scores));
    const bTie = tieBreakScore(Object.values(b.scores));
    if (bTie !== aTie) {
      return bTie - aTie;
    }

    const unlocksDiff = b.unlocks.length - a.unlocks.length;
    if (unlocksDiff !== 0) {
      return unlocksDiff;
    }

    const rateDiff = (b.offer?.rate ?? medianRate) - (a.offer?.rate ?? medianRate);
    if (rateDiff !== 0) {
      return rateDiff;
    }

    return compareText(a.code, b.code);
  };

  available.sort(compareSuggestions);
  blocked.sort(compareSuggestions);
  topicsList.sort(compareSuggestions);

  return {
    required,
    available,
    blocked,
    topics: topicsList,
    unknownCodes,
  };
}
