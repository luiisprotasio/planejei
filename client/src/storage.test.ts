import { describe, expect, test, vi } from "vitest";
import type { Plan } from "../../shared/types.ts";
import { loadPlan, parsePlan, savePlan, type Loaded } from "./storage.ts";

const PLAN_KEY = "planejei.plan";
const BACKUP_KEY = "planejei.plan.backup";

function samplePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    currentPeriod: 4,
    completed: ["DCC203", "DCC219", "DCC221"],
    semesters: [["DCC206"], ["DCC030", "DCC030"]],
    ...overrides,
  };
}

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe("savePlan and loadPlan", () => {
  test("returns null without recovery when nothing is saved", () => {
    const storage = makeMemoryStorage();
    const legacy: Loaded = { plan: null, recovered: false };
    expect(legacy.backedUp).toBeUndefined();
    expect(loadPlan(storage)).toEqual({ plan: null, recovered: false, backedUp: false });
    expect(storage.getItem(BACKUP_KEY)).toBeNull();
  });

  test("round-trips a valid plan, including unknown subject codes and 0 or 2 profiles", () => {
    const storage = makeMemoryStorage();
    const plan = samplePlan({
      profiles: ["software", "data-ai"],
      completed: ["DCC203", "ZZZ999"],
      semesters: [["DCC206", "OLD001"], []],
    });
    const frozen = Object.freeze({
      ...plan,
      profiles: Object.freeze([...plan.profiles]) as unknown as string[],
      completed: Object.freeze([...plan.completed]) as unknown as string[],
      semesters: Object.freeze(
        plan.semesters.map((s) => Object.freeze([...s]) as unknown as string[]),
      ) as unknown as string[][],
    });

    expect(savePlan(storage, frozen)).toBe(true);
    expect(storage.getItem(PLAN_KEY)).not.toBeNull();
    expect(storage.getItem(BACKUP_KEY)).toBeNull();
    expect(loadPlan(storage)).toEqual({ plan, recovered: false, backedUp: false });

    const noProfiles = samplePlan({ profiles: [] });
    expect(savePlan(storage, noProfiles)).toBe(true);
    expect(loadPlan(storage)).toEqual({ plan: noProfiles, recovered: false, backedUp: false });

    const withEntry = samplePlan({ course: "computacao", entry: "computacao" });
    expect(savePlan(storage, withEntry)).toBe(true);
    expect(loadPlan(storage)).toEqual({ plan: withEntry, recovered: false, backedUp: false });

    const withPast = samplePlan({
      currentPeriod: 4,
      past: [["DCC203", "OLD001"], [], ["DCC221"]],
    });
    const frozenPast = Object.freeze({
      ...withPast,
      past: Object.freeze(
        withPast.past!.map((p) => Object.freeze([...p]) as unknown as string[]),
      ) as unknown as string[][],
    });
    expect(savePlan(storage, frozenPast)).toBe(true);
    expect(loadPlan(storage)).toEqual({ plan: withPast, recovered: false, backedUp: false });

    const firstPeriodPast = samplePlan({ currentPeriod: 1, completed: [], past: [] });
    expect(savePlan(storage, firstPeriodPast)).toBe(true);
    expect(loadPlan(storage)).toEqual({ plan: firstPeriodPast, recovered: false, backedUp: false });

    const maxPeriod = samplePlan({ currentPeriod: 99 });
    expect(savePlan(storage, maxPeriod)).toBe(true);
    expect(loadPlan(storage)).toEqual({ plan: maxPeriod, recovered: false, backedUp: false });
  });

  test("savePlan(storage, null) clears the active plan without touching the backup", () => {
    const storage = makeMemoryStorage({
      [PLAN_KEY]: JSON.stringify(samplePlan()),
      [BACKUP_KEY]: "older backup",
    });

    expect(savePlan(storage, null)).toBe(true);
    expect(storage.getItem(PLAN_KEY)).toBeNull();
    expect(storage.getItem(BACKUP_KEY)).toBe("older backup");
  });

  test.each([
    ["invalid JSON", "{not valid json"],
    ["empty string", ""],
    ["JSON null", "null"],
    ["JSON array", "[]"],
    ["JSON primitive", "42"],
    ["unknown schema version 2", JSON.stringify({ ...samplePlan(), schema: 2 })],
    ["string schema", JSON.stringify({ ...samplePlan(), schema: "1" })],
    ["missing schema", JSON.stringify({ ...samplePlan(), schema: undefined })],
    ["non-string course", JSON.stringify({ ...samplePlan(), course: 123 })],
    ["empty course", JSON.stringify({ ...samplePlan(), course: "" })],
    ["empty version", JSON.stringify({ ...samplePlan(), version: "" })],
    ["empty pathway", JSON.stringify({ ...samplePlan(), pathway: "" })],
    ["non-array profiles", JSON.stringify({ ...samplePlan(), profiles: "software" })],
    [
      "more than two profiles",
      JSON.stringify({ ...samplePlan(), profiles: ["software", "data-ai", "math"] }),
    ],
    [
      "duplicate profiles",
      JSON.stringify({ ...samplePlan(), profiles: ["software", "software"] }),
    ],
    ["non-string profile", JSON.stringify({ ...samplePlan(), profiles: [1] })],
    ["empty profile", JSON.stringify({ ...samplePlan(), profiles: [""] })],
    ["string currentPeriod", JSON.stringify({ ...samplePlan(), currentPeriod: "4" })],
    ["zero currentPeriod", JSON.stringify({ ...samplePlan(), currentPeriod: 0 })],
    ["negative currentPeriod", JSON.stringify({ ...samplePlan(), currentPeriod: -2 })],
    ["fractional currentPeriod", JSON.stringify({ ...samplePlan(), currentPeriod: 2.5 })],
    ["currentPeriod above 99", JSON.stringify({ ...samplePlan(), currentPeriod: 100 })],
    ["huge currentPeriod", JSON.stringify({ ...samplePlan(), currentPeriod: 2 ** 40 })],
    ["non-array completed", JSON.stringify({ ...samplePlan(), completed: "DCC203" })],
    ["non-string item in completed", JSON.stringify({ ...samplePlan(), completed: [123] })],
    ["empty item in completed", JSON.stringify({ ...samplePlan(), completed: [""] })],
    ["non-array semesters", JSON.stringify({ ...samplePlan(), semesters: "DCC206" })],
    ["empty semesters list", JSON.stringify({ ...samplePlan(), semesters: [] })],
    ["non-array semester entry", JSON.stringify({ ...samplePlan(), semesters: ["DCC206"] })],
    ["non-string code in semester", JSON.stringify({ ...samplePlan(), semesters: [[42]] })],
    ["empty code in semester", JSON.stringify({ ...samplePlan(), semesters: [[""]] })],
    ["unknown entry course", JSON.stringify({ ...samplePlan(), entry: "bcc" })],
    ["empty entry", JSON.stringify({ ...samplePlan(), entry: "" })],
    ["null entry", JSON.stringify({ ...samplePlan(), entry: null })],
    ["non-string entry", JSON.stringify({ ...samplePlan(), entry: 123 })],
    ["boolean entry", JSON.stringify({ ...samplePlan(), entry: true })],
    ["null past", JSON.stringify({ ...samplePlan(), past: null })],
    ["non-array past", JSON.stringify({ ...samplePlan(), past: "DCC203" })],
    ["object past", JSON.stringify({ ...samplePlan(), past: {} })],
    ["flat string array past", JSON.stringify({ ...samplePlan(), currentPeriod: 2, past: ["DCC203"] })],
    ["non-string code in past", JSON.stringify({ ...samplePlan(), currentPeriod: 2, past: [[42]] })],
    ["empty code in past", JSON.stringify({ ...samplePlan(), currentPeriod: 2, past: [[""]] })],
    ["whitespace code in past", JSON.stringify({ ...samplePlan(), currentPeriod: 2, past: [["   "]] })],
    ["past shorter than currentPeriod - 1", JSON.stringify({ ...samplePlan(), currentPeriod: 4, past: [[], []] })],
    ["past longer than currentPeriod - 1", JSON.stringify({ ...samplePlan(), currentPeriod: 4, past: [[], [], [], []] })],
    ["non-empty past in 1st period", JSON.stringify({ ...samplePlan(), currentPeriod: 1, past: [[]] })],
  ])("recovers and backs up when saved value is %s", (_label, raw) => {
    const storage = makeMemoryStorage({ [PLAN_KEY]: raw });

    expect(loadPlan(storage)).toEqual({ plan: null, recovered: true, backedUp: true });
    expect(storage.getItem(BACKUP_KEY)).toBe(raw);
    expect(storage.getItem(PLAN_KEY)).toBeNull();

    // A second load does not repeat recovery or overwrite the backup
    expect(loadPlan(storage)).toEqual({ plan: null, recovered: false, backedUp: false });
    expect(storage.getItem(BACKUP_KEY)).toBe(raw);
  });

  test("strips unexpected keys and ignores __proto__ from untrusted JSON", () => {
    const raw = `{"schema":1,"course":"bcc","version":"2024","pathway":"01","profiles":[],"currentPeriod":1,"completed":[],"semesters":[[]],"__proto__":{"polluted":true},"extra":"nope"}`;
    const storage = makeMemoryStorage({ [PLAN_KEY]: raw });

    const loaded = loadPlan(storage);
    expect(loaded).toEqual({
      plan: {
        schema: 1,
        course: "bcc",
        version: "2024",
        pathway: "01",
        profiles: [],
        currentPeriod: 1,
        completed: [],
        semesters: [[]],
      },
      recovered: false,
      backedUp: false,
    });
    expect("extra" in loaded.plan!).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  test("keeps original corrupted data intact and reports backedUp false when writing the backup throws", () => {
    const raw = "{corrupted";
    const storage = makeMemoryStorage({ [PLAN_KEY]: raw });
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded", "QuotaExceededError");
    });

    expect(loadPlan(storage)).toEqual({ plan: null, recovered: true, backedUp: false });
    expect(storage.getItem(PLAN_KEY)).toBe(raw);
    expect(storage.getItem(BACKUP_KEY)).toBeNull();
  });

  test("reports backedUp true when backup succeeds even if removing the original entry throws", () => {
    const raw = "{corrupted";
    const storage = makeMemoryStorage({ [PLAN_KEY]: raw });
    vi.spyOn(storage, "removeItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });

    expect(loadPlan(storage)).toEqual({ plan: null, recovered: true, backedUp: true });
    expect(storage.getItem(BACKUP_KEY)).toBe(raw);
  });

  test("handles blocked storage on load without crashing", () => {
    const storage = makeMemoryStorage();
    vi.spyOn(storage, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });

    expect(loadPlan(storage)).toEqual({ plan: null, recovered: false, backedUp: false });
  });

  test("savePlan returns false when setItem or removeItem throws", () => {
    const storage = makeMemoryStorage();
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded", "QuotaExceededError");
    });
    vi.spyOn(storage, "removeItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });

    expect(savePlan(storage, samplePlan())).toBe(false);
    expect(savePlan(storage, null)).toBe(false);
  });

  test("works with browser window.localStorage", () => {
    const plan = samplePlan();
    expect(savePlan(window.localStorage, plan)).toBe(true);
    expect(loadPlan(window.localStorage)).toEqual({ plan, recovered: false, backedUp: false });
  });
});

describe("parsePlan", () => {
  test("validates an object already read the same way as the saved text", () => {
    const plan = samplePlan();
    expect(parsePlan(plan)).toEqual(plan);
    expect(parsePlan(JSON.stringify(plan))).toEqual(plan);
    expect(parsePlan({ ...plan, currentPeriod: 100 })).toBeNull();
    expect(parsePlan(null)).toBeNull();
  });
});
