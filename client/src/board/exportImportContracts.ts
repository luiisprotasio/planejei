import type { Catalog, Plan } from "../../../shared/types.ts";

/**
 * Temporary local copies of the contracts from issues #96 (planCsv.ts) and #97 (print/).
 * Removed once #96 and #97 land on main.
 */
export type CsvError = "too_big" | "not_planejei" | "newer_format" | "broken" | "unknown_course";

export const MAX_CSV_BYTES = 200_000;

export type CsvResult = { plan: Plan } | { error: CsvError };

export type ExportImportDeps = {
  planToCsv(catalog: Catalog, plan: Plan): string;
  planFromCsv(catalog: Catalog, text: string): CsvResult;
  printPlan(catalog: Catalog, plan: Plan): Promise<void>;
};

export const defaultDeps: ExportImportDeps = {
  planToCsv: () => "",
  planFromCsv: () => ({ error: "broken" }),
  printPlan: async () => {},
};
