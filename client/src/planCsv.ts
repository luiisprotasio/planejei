import type { Catalog, Plan } from "../../shared/types.ts";

export type CsvError = "too_big" | "not_planejei" | "newer_format" | "broken" | "unknown_course";

export const MAX_CSV_BYTES = 200_000;

/** Signatures only, for the screen to be wired; the next commit implements both. */
export function planToCsv(_catalog: Catalog, _plan: Plan): string {
  return "";
}

export function planFromCsv(_catalog: Catalog, _text: string): { plan: Plan } | { error: CsvError } {
  return { error: "broken" };
}
