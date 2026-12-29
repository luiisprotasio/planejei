import baseJson from "../../data/base.json";
import catalogJson from "../../data/catalog.json";
import profilesJson from "../../data/profiles.json";
import type { BaseSubjects, Catalog, Profile } from "../../shared/types.ts";

// JSON imports lose the exact types; shared/data.test.ts checks the files.
export const catalog = catalogJson as unknown as Catalog;
export const profiles = profilesJson as Profile[];
export const base = baseJson as BaseSubjects;
