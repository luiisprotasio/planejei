import catalogJson from "../../data/catalog.json";
import profilesJson from "../../data/profiles.json";
import type { Catalog, Profile } from "../../shared/types.ts";

// JSON imports lose the exact types; shared/data.test.ts checks the files.
export const catalog = catalogJson as unknown as Catalog;
export const profiles = profilesJson as Profile[];

/** What the person chose on the home screen, before there is a plan. */
export type Draft = { course: string; profiles: string[] };
