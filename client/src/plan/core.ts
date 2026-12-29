import type { Plan } from "../../../shared/types.ts";

/** The common core of Ciência da Computação and Sistemas de Informação. */
export const CORE = "computacao";
/** The core alone means that there is no intended course yet. */
export const INTENDED = [CORE, "bcc", "bsi"] as const;
export type Intended = (typeof INTENDED)[number];

/** A saved plan can have the entry with any course, and then the entry means nothing. */
export function startedInCore({ course, entry }: Plan) {
  return course === CORE || (entry === CORE && INTENDED.some((id) => id === course));
}
