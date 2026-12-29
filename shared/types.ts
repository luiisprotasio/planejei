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
  totalHours: number;
  maxSemesters: number | null;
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
};

export type Area =
  | "software"
  | "data_ai"
  | "systems_networks"
  | "security"
  | "theory"
  | "algebra_analysis"
  | "statistics"
  | "optimization"
  | "hardware"
  | "graphics_games"
  | "hci"
  | "management"
  | "information_science"
  | "physics";

export type Classification = {
  primary: Area;
  secondary: Area[];
  reviewed: boolean;
};

export type Areas = {
  subjects: Record<string, Classification | null>;
  topics: Record<string, Classification | null>;
};

export type Profile = {
  id: string;
  name: string;
  weights: Partial<Record<Area, 1 | 2 | 3>>;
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
  matches: string[];
  unlocks: string[];
  offer: { rate: number; pattern: "odd" | "even" | "both" } | null;
  missing: string[];
  groupFull: boolean;
  topics: string[];
  reasons: string[];
  warnings: string[];
};

export type Result = {
  required: { code: string; name: string; period: number; missing: string[] }[];
  available: Suggestion[];
  blocked: Suggestion[];
  unknownCodes: string[];
};
