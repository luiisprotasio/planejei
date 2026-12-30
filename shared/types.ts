export type Subject = {
  code: string;
  name: string;
  hours: number | null;
  hoursSource: string | null;
  syllabus: string | null;
  syllabusSource?: string;
  isTopic: boolean;
  offers: string[];
  topicTitles?: Record<string, string[]>;
};

export type Entry = {
  group: string;
  period: number | null;
  prerequisites: string[] | null;
  prerequisitesHint?: { prerequisites: string[]; source: string };
};

export type Group = {
  id: string;
  name: string;
  minHours: number;
  maxHours: number;
  kind: "list" | "free" | "container";
};

export type Pathway = {
  id: string;
  name: string;
  groups: Group[];
  subjects: Record<string, Entry>;
};

export type Version = {
  id: string;
  current: boolean;
  /** The source does not say from when, or for whom, this version is valid. */
  startUnknown?: boolean;
  totalHours: number;
  minSemesters: number | null;
  maxSemesters: number | null;
  /** Hours per semester; null or absent means unknown. */
  minSemesterHours?: number | null;
  maxSemesterHours?: number | null;
  /** Key in `Catalog.sources`. */
  semesterHoursSource?: string;
  /** Maximum of a semester that has the mandatory internship. */
  internshipSemesterHours?: number;
  /** Ids of the groups that stay outside the semester hour limits. */
  hoursExemptGroups?: string[];
  sources: string[];
  pathways: Pathway[];
};

export type Course = {
  id: string;
  name: string;
  versions: Version[];
};

export type Catalog = {
  sources: Record<string, string>;
  offerTerms: string[];
  courses: Course[];
  subjects: Record<string, Subject>;
  /** Codes that people often take for the general core, the best known first. */
  generalCore?: string[];
};

export type FitEntry = {
  scores: Record<string, number>;
  reviewed: boolean;
};

export type Fit = {
  subjects: Record<string, FitEntry | null>;
  topics: Record<string, FitEntry | null>;
};

export type Profile = {
  id: string;
  name: string;
};

export type Student = {
  course: string;
  version: string;
  pathway: string;
  profiles: string[];
  completed: string[];
  planned: string[];
};

export type Plan = {
  schema: 1;
  course: string;
  version: string;
  pathway: string;
  entry?: "computacao";
  profiles: string[];
  currentPeriod: number;
  completed: string[];
  past?: string[][];
  semesters: string[][];
};

export type Setup = Pick<
  Plan,
  "course" | "version" | "pathway" | "entry" | "profiles" | "currentPeriod"
>;

export type Issue = {
  code: string;
  semester: number;
  kind: "missing_prerequisite" | "unknown_prerequisite" | "unknown_subject";
  missing: string[];
};

export type Level = "high" | "medium" | "low";

export type Suggestion = {
  code: string;
  name: string;
  hours: number | null;
  group: string;
  level: Level;
  scores: Record<string, number>;
  matches: string[];
  unlocks: string[];
  offer: { rate: number; pattern: "odd" | "even" | "both" } | null;
  missing: string[];
  groupFull: boolean;
  topics: string[];
  topicTerm?: string;
  reasons: string[];
  warnings: string[];
};

export type Result = {
  required: { code: string; name: string; period: number; missing: string[] }[];
  available: Suggestion[];
  blocked: Suggestion[];
  topics: Suggestion[];
  unknownCodes: string[];
};

export type BaseSubjects = {
  all: string[];
  courses: Record<string, string[]>;
};

export type Finding = {
  rule:
    | "max_hours"
    | "min_hours"
    | "max_semesters"
    | "prerequisite"
    | "three_periods"
    | "pending_required"
    | "missing_required"
    | "group_hours"
    | "unknown_subject";
  level: "problem" | "check";
  /** Board column, from 0; null when it is about the whole plan. */
  column: number | null;
  codes: string[];
  missing?: string[];
  hours?: number;
  limit?: number;
  group?: string;
};
