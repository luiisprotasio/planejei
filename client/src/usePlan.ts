import { useState } from "react";
import type { Plan } from "../../shared/types.ts";
import { loadPlan, savePlan, type Loaded } from "./storage.ts";

type State = Loaded & { saving: boolean };

/** Reading `localStorage` can already throw when the browser blocks it. */
function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function openPlan(): State {
  const storage = browserStorage();
  if (!storage) return { plan: null, recovered: false, saving: false };
  return { ...loadPlan(storage), saving: true };
}

/** Writes only in `changePlan`, which always comes from an action of the person. */
export function usePlan() {
  const [state, setState] = useState(openPlan);

  function changePlan(plan: Plan | null) {
    const storage = browserStorage();
    setState({ plan, recovered: false, saving: storage !== null && savePlan(storage, plan) });
  }

  return { ...state, changePlan };
}
