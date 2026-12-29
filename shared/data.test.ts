import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Area, Catalog, Level, Profile, Result, Suggestion } from "./types.ts";

const VALID_AREAS = new Set<Area>([
  "software",
  "data_ai",
  "systems_networks",
  "security",
  "theory",
  "algebra_analysis",
  "statistics",
  "optimization",
  "hardware",
  "graphics_games",
  "hci",
  "management",
  "information_science",
  "physics",
]);

const VALID_LEVELS = new Set<Level>(["high", "medium", "low"]);
const VALID_PATTERNS = new Set(["odd", "even", "both"]);

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

function assertSuggestion(
  item: Suggestion,
  catalog: Catalog,
  profileIds: Set<string>,
): void {
  assert.equal(typeof item.code, "string");
  const subject = catalog.subjects[item.code];
  assert.ok(subject, `unknown subject code in example: ${item.code}`);
  assert.equal(item.name, subject.name, `name mismatch for ${item.code}`);
  assert.equal(item.hours, subject.hours, `hours mismatch for ${item.code}`);
  assert.equal(typeof item.group, "string");
  assert.ok(item.group.length > 0, `empty group for ${item.code}`);
  assert.ok(VALID_LEVELS.has(item.level), `invalid level for ${item.code}: ${item.level}`);

  assert.ok(Array.isArray(item.matches));
  for (const id of item.matches) {
    assert.ok(profileIds.has(id), `unknown profile id in matches: ${id}`);
  }

  assert.ok(Array.isArray(item.unlocks));
  for (const code of item.unlocks) {
    assert.ok(catalog.subjects[code], `unknown unlock code: ${code}`);
  }

  if (item.offer !== null) {
    assert.equal(typeof item.offer, "object");
    assert.equal(typeof item.offer.rate, "number");
    assert.ok(item.offer.rate >= 0 && item.offer.rate <= 1, `invalid offer rate for ${item.code}`);
    assert.ok(VALID_PATTERNS.has(item.offer.pattern), `invalid offer pattern for ${item.code}`);
  }

  assert.ok(Array.isArray(item.missing));
  for (const code of item.missing) {
    assert.ok(catalog.subjects[code], `unknown missing code: ${code}`);
  }

  assert.equal(typeof item.groupFull, "boolean");
  assert.ok(Array.isArray(item.topics));
  assert.ok(item.topics.every((t) => typeof t === "string" && t.length > 0));
  if (item.topics.length > 0) {
    assert.equal(subject.isTopic, true, `${item.code} has topics but isTopic is false`);
    const knownTitles = new Set(Object.values(subject.topicTitles ?? {}).flat());
    for (const title of item.topics) {
      assert.ok(knownTitles.has(title), `topic title not in catalog for ${item.code}: ${title}`);
    }
  }

  assert.ok(Array.isArray(item.reasons) && item.reasons.length > 0, `missing reasons for ${item.code}`);
  assert.ok(item.reasons.every((r) => typeof r === "string" && r.length > 0));
  assert.ok(Array.isArray(item.warnings));
  assert.ok(item.warnings.every((w) => typeof w === "string" && w.length > 0));
}

test("profiles match the spec", () => {
  const profiles = readJson<Profile[]>("../data/profiles.json");
  assert.deepEqual(
    profiles.map((p) => p.id),
    ["software", "data-ai", "systems", "theory", "math", "product", "hardware"],
  );

  for (const profile of profiles) {
    assert.equal(typeof profile.name, "string");
    assert.ok(profile.name.length > 0);
    for (const [area, weight] of Object.entries(profile.weights)) {
      assert.ok(VALID_AREAS.has(area as Area), `unknown area ${area} in ${profile.id}`);
      assert.ok(weight === 1 || weight === 2 || weight === 3, `invalid weight ${weight} for ${area}`);
    }
  }

  const math = profiles.find((p) => p.id === "math");
  assert.deepEqual(math?.weights, {
    algebra_analysis: 3,
    statistics: 2,
    optimization: 2,
    theory: 2,
    physics: 1,
    data_ai: 1,
  });
});

test("recommendation example matches Result and uses real catalog entries", () => {
  const catalog = readJson<Catalog>("../data/catalog.json");
  const profiles = readJson<Profile[]>("../data/profiles.json");
  const example = readJson<Result>("../data/examples/recommendation.json");
  const profileIds = new Set(profiles.map((p) => p.id));

  assert.ok(Array.isArray(example.required) && example.required.length > 0);
  for (const req of example.required) {
    const subject = catalog.subjects[req.code];
    assert.ok(subject, `unknown required code: ${req.code}`);
    assert.equal(req.name, subject.name, `required name mismatch for ${req.code}`);
    assert.equal(typeof req.period, "number");
    assert.ok(Number.isInteger(req.period) && req.period >= 1);
    assert.ok(Array.isArray(req.missing));
    for (const code of req.missing) {
      assert.ok(catalog.subjects[code], `unknown missing required prerequisite: ${code}`);
    }
  }

  assert.ok(Array.isArray(example.available) && example.available.length > 0);
  assert.ok(Array.isArray(example.blocked) && example.blocked.length > 0);
  assert.ok(Array.isArray(example.unknownCodes));
  assert.ok(example.unknownCodes.every((c) => typeof c === "string"));

  for (const item of example.available) {
    assertSuggestion(item, catalog, profileIds);
    assert.deepEqual(item.missing, [], `available item ${item.code} should not have missing prerequisites`);
  }
  for (const item of example.blocked) {
    assertSuggestion(item, catalog, profileIds);
    assert.ok(item.missing.length > 0, `blocked item ${item.code} should have missing prerequisites`);
  }

  const allSuggestions = [...example.available, ...example.blocked];
  assert.ok(allSuggestions.some((s) => s.offer === null), "example must include an item with no offer history");
  assert.ok(allSuggestions.some((s) => s.groupFull), "example must include an item in a full group");
  assert.ok(allSuggestions.some((s) => s.matches.length >= 2), "example must include an item matching two profiles");
  assert.ok(allSuggestions.some((s) => s.topics.length > 0), "example must include a topic subject");
});
