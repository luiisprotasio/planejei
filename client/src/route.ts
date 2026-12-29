import { useSyncExternalStore } from "react";

export type Route = "home" | "plan" | "subjects";

const routes = new Map<string, Route>([
  ["#/", "home"],
  ["#/plano", "plan"],
  ["#/consulta", "subjects"],
  // The address that the screen had when it was called "Matérias".
  ["#/materias", "subjects"],
]);

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => routes.get(location.hash) ?? "home");
}
