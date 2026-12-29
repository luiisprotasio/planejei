import type { JSX } from "react";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";

export function Suggestions(_props: {
  catalog: Catalog;
  profiles: Profile[];
  plan: Plan;
  onAdd(code: string, semester: number): void;
}): JSX.Element | null {
  return null;
}
