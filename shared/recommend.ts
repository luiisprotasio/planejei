import type {
  Area,
  Areas,
  Catalog,
  Classification,
  Entry,
  Level,
  Profile,
  Result,
  Student,
  Subject,
  Suggestion,
} from "./types.ts";

export type { Level, Result, Suggestion } from "./types.ts";

const LEVEL_RANK: Record<Level, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

const AREA_LABELS: Record<Area, string> = {
  software: "engenharia de software",
  data_ai: "dados e IA",
  systems_networks: "sistemas e redes",
  security: "segurança",
  theory: "teoria",
  algebra_analysis: "álgebra e análise",
  statistics: "estatística",
  optimization: "otimização",
  hardware: "hardware",
  graphics_games: "computação gráfica e jogos",
  hci: "interação humano-computador",
  management: "gestão",
  information_science: "ciência da informação",
  physics: "física",
};

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function comparePtBr(a: string, b: string): number {
  return a.localeCompare(b, "pt-BR");
}

function areaWeight(profile: Profile, area: Area): number {
  return Object.hasOwn(profile.weights, area) ? (profile.weights[area] ?? 0) : 0;
}

function scoreClassification(
  classification: Classification | null,
  profile: Profile,
): { score: number; areas: Area[] } {
  if (!classification) {
    return { score: 0, areas: [] };
  }

  const primaryScore = areaWeight(profile, classification.primary);
  let best = primaryScore;

  for (const secondary of classification.secondary) {
    const score = areaWeight(profile, secondary) / 2;
    if (score > best) {
      best = score;
    }
  }

  if (best <= 0) {
    return { score: 0, areas: [] };
  }

  const matchedAreas = new Set<Area>();
  if (primaryScore === best) {
    matchedAreas.add(classification.primary);
  }
  for (const secondary of classification.secondary) {
    if (areaWeight(profile, secondary) / 2 === best) {
      matchedAreas.add(secondary);
    }
  }

  return { score: best, areas: [...matchedAreas].sort(compareText) };
}

function scoreToLevel(score: number): Level | null {
  if (score >= 2.5) {
    return "high";
  }
  if (score >= 1.5) {
    return "medium";
  }
  if (score > 0) {
    return "low";
  }
  return null;
}

function higherLevel(a: Level | null, b: Level | null): Level | null {
  if (a === null) {
    return b;
  }
  if (b === null) {
    return a;
  }
  return LEVEL_RANK[b] > LEVEL_RANK[a] ? b : a;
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
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

type ProfileEvaluation = {
  profile: Profile;
  level: Level | null;
  areas: Area[];
};

function evaluateSubject(
  subject: Subject,
  areas: Areas,
  selectedProfiles: Profile[],
): {
  level: Level | null;
  evaluations: ProfileEvaluation[];
  topics: string[];
} {
  if (!subject.isTopic) {
    const classification = Object.hasOwn(areas.subjects, subject.code)
      ? areas.subjects[subject.code]
      : null;

    let bestLevel: Level | null = null;
    const evaluations = selectedProfiles.map((profile) => {
      const { score, areas: matchedAreas } = scoreClassification(classification, profile);
      const level = scoreToLevel(score);
      bestLevel = higherLevel(bestLevel, level);
      return { profile, level, areas: matchedAreas };
    });

    return { level: bestLevel, evaluations, topics: [] };
  }

  const uniqueTitles = [
    ...new Set(Object.values(subject.topicTitles ?? {}).flat()),
  ].sort(comparePtBr);

  if (uniqueTitles.length === 0) {
    return {
      level: null,
      evaluations: selectedProfiles.map((profile) => ({
        profile,
        level: null,
        areas: [],
      })),
      topics: [],
    };
  }

  const titleMaxLevel = new Map<string, Level>();
  let overallLevel: Level | null = null;

  const evaluations: ProfileEvaluation[] = selectedProfiles.map((profile) => {
    let profileBest: Level | null = null;
    const bestAreas = new Set<Area>();

    for (const title of uniqueTitles) {
      const classification = Object.hasOwn(areas.topics, title)
        ? areas.topics[title]
        : null;
      const { score, areas: matchedAreas } = scoreClassification(classification, profile);
      const level = scoreToLevel(score);
      if (level === null) {
        continue;
      }

      const prevTitleLevel = titleMaxLevel.get(title) ?? null;
      const nextTitleLevel = higherLevel(prevTitleLevel, level);
      if (nextTitleLevel !== null) {
        titleMaxLevel.set(title, nextTitleLevel);
      }

      if (profileBest === null || LEVEL_RANK[level] > LEVEL_RANK[profileBest]) {
        profileBest = level;
        bestAreas.clear();
        for (const area of matchedAreas) {
          bestAreas.add(area);
        }
      } else if (LEVEL_RANK[level] === LEVEL_RANK[profileBest]) {
        for (const area of matchedAreas) {
          bestAreas.add(area);
        }
      }
    }

    overallLevel = higherLevel(overallLevel, profileBest);
    return {
      profile,
      level: profileBest,
      areas: [...bestAreas].sort(compareText),
    };
  });

  const topics =
    overallLevel === null
      ? []
      : uniqueTitles.filter((title) => titleMaxLevel.get(title) === overallLevel);

  return { level: overallLevel, evaluations, topics };
}

function sameLabel(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");
}

function buildReasons(
  level: Level,
  evaluations: ProfileEvaluation[],
  matches: string[],
  unlocks: string[],
): string[] {
  const reasons: string[] = [];
  const explained =
    matches.length > 0
      ? evaluations.filter((e) => e.level === "medium" || e.level === "high")
      : evaluations.filter((e) => e.level === "low");

  const prefix = level === "low" ? "Afinidade baixa com" : "Combina com";
  const byAreaText = new Map<string, string[]>();

  for (const item of explained) {
    const areaText = item.areas.map((area) => AREA_LABELS[area]).join(", ");
    const names = byAreaText.get(areaText);
    if (names) {
      names.push(item.profile.name);
    } else {
      byAreaText.set(areaText, [item.profile.name]);
    }
  }

  for (const [areaText, names] of byAreaText) {
    const joinedNames = names.join(" e ");
    if (names.length === 1 && sameLabel(joinedNames, areaText)) {
      reasons.push(`${prefix} ${joinedNames}.`);
    } else {
      reasons.push(`${prefix} ${joinedNames} (${areaText}).`);
    }
  }

  if (matches.length === 2) {
    reasons.push("Serve para as duas áreas que você escolheu.");
  }

  if (unlocks.length === 1) {
    reasons.push("Destrava 1 matéria com afinidade.");
  } else if (unlocks.length > 1) {
    reasons.push(`Destrava ${unlocks.length} matérias com afinidade.`);
  }

  return reasons;
}

export function affinity(
  classification: Classification | null,
  profile: Profile,
): Level | null {
  return scoreToLevel(scoreClassification(classification, profile).score);
}

export function recommend(
  catalog: Catalog,
  areas: Areas,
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

  if (
    !Array.isArray(student.profiles) ||
    student.profiles.length < 1 ||
    student.profiles.length > 2 ||
    student.profiles.some((id) => typeof id !== "string" || id.trim().length === 0) ||
    new Set(student.profiles).size !== student.profiles.length
  ) {
    throw new Error("Invalid profiles: expected 1 or 2 unique profile ids");
  }

  const profileById = new Map<string, Profile>();
  for (const profile of profiles) {
    if (!profileById.has(profile.id)) {
      profileById.set(profile.id, profile);
    }
  }

  const selectedProfiles = student.profiles
    .map((id) => {
      const profile = profileById.get(id);
      if (!profile) {
        throw new Error(`Unknown profile in profiles: ${id}`);
      }
      return profile;
    })
    .sort((a, b) => compareText(a.id, b.id));

  const completedSet = new Set<string>();
  const plannedSet = new Set<string>();
  const completedKnown: string[] = [];
  const plannedKnown: string[] = [];
  const unknownCodes: string[] = [];
  const unknownSeen = new Set<string>();

  for (const code of student.completed) {
    if (Object.hasOwn(catalog.subjects, code)) {
      completedSet.add(code);
      completedKnown.push(code);
    } else if (!unknownSeen.has(code)) {
      unknownSeen.add(code);
      unknownCodes.push(code);
    }
  }

  for (const code of student.planned) {
    if (Object.hasOwn(catalog.subjects, code)) {
      plannedSet.add(code);
      plannedKnown.push(code);
    } else if (!unknownSeen.has(code)) {
      unknownSeen.add(code);
      unknownCodes.push(code);
    }
  }

  const groupHours = new Map<string, number>();
  const groupHasUnknownHours = new Set<string>();
  const countedNonTopic = new Set<string>();

  for (const code of [...completedKnown, ...plannedKnown]) {
    if (!Object.hasOwn(pathway.subjects, code)) {
      continue;
    }
    const subject = catalog.subjects[code];
    if (!subject.isTopic) {
      if (countedNonTopic.has(code)) {
        continue;
      }
      countedNonTopic.add(code);
    }
    const groupId = pathway.subjects[code].group;
    if (subject.hours === null) {
      groupHasUnknownHours.add(groupId);
    } else {
      groupHours.set(groupId, (groupHours.get(groupId) ?? 0) + subject.hours);
    }
  }

  const groupById = new Map(pathway.groups.map((group) => [group.id, group]));
  const required: Result["required"] = [];

  type Candidate = {
    code: string;
    subject: Subject;
    entry: Entry;
    level: Level;
    evaluations: ProfileEvaluation[];
    matches: string[];
    offer: Suggestion["offer"];
    missing: string[];
    groupFull: boolean;
    topics: string[];
  };

  const candidates: Candidate[] = [];

  for (const [code, entry] of Object.entries(pathway.subjects)) {
    if (!Object.hasOwn(catalog.subjects, code)) {
      continue;
    }
    const subject = catalog.subjects[code];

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

    const { level, evaluations, topics } = evaluateSubject(
      subject,
      areas,
      selectedProfiles,
    );
    if (level === null) {
      continue;
    }

    const matches = evaluations
      .filter((e) => e.level === "medium" || e.level === "high")
      .map((e) => e.profile.id);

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
      evaluations,
      matches,
      offer,
      missing,
      groupFull,
      topics,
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

    const reasons = buildReasons(
      candidate.level,
      candidate.evaluations,
      candidate.matches,
      unlocks,
    );

    const warnings: string[] = [];
    if (candidate.entry.prerequisites === null) {
      warnings.push("Pré-requisito não publicado; confira com o colegiado.");
    }
    if (candidate.offer === null) {
      warnings.push("Sem histórico de oferta.");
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
      matches: candidate.matches,
      unlocks,
      offer: candidate.offer,
      missing: candidate.missing,
      groupFull: candidate.groupFull,
      topics: candidate.topics,
      reasons,
      warnings,
    };

    if (candidate.missing.length === 0) {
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

    const bothDiff = Number(b.matches.length === 2) - Number(a.matches.length === 2);
    if (bothDiff !== 0) {
      return bothDiff;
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

  return {
    required,
    available,
    blocked,
    unknownCodes,
  };
}
