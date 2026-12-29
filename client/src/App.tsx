import { useEffect, useRef, useState } from "react";
import type { Plan } from "../../shared/types.ts";
import { catalog, profiles, type Draft } from "./data.ts";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { Home } from "./home/Home.tsx";
import { CORE, startedInCore } from "./plan/core.ts";
import { PlanPage } from "./plan/PlanPage.tsx";
import { useRoute } from "./route.ts";
import { Subjects } from "./subjects/Subjects.tsx";
import { useTheme } from "./theme.ts";
import { usePlan } from "./usePlan.ts";

const titles = {
  home: "Planejei",
  plan: "Meu plano | Planejei",
  subjects: "Matérias | Planejei",
};

/** Starts from the plan, without what may have left the catalog. */
function draftFrom(plan: Plan | null): Draft {
  // The intended course is a choice inside the plan, not the course of the person.
  const chosen = plan && startedInCore(plan) ? CORE : plan?.course;
  const course = catalog.courses.find(({ id }) => id === chosen) ?? catalog.courses[0]!;
  return {
    course: course.id,
    profiles: profiles.map(({ id }) => id).filter((id) => plan?.profiles.includes(id)),
  };
}

export function App() {
  const route = useRoute();
  const { theme, toggleTheme } = useTheme();
  const main = useRef<HTMLElement>(null);
  const shownRoute = useRef(route);
  const { plan, recovered, backedUp, saving, changePlan } = usePlan();
  const [draft, setDraft] = useState(() => draftFrom(plan));
  const title = titles[route];

  useEffect(() => {
    document.title = title;
    if (shownRoute.current === route) return;
    shownRoute.current = route;
    // Tells screen readers and the keyboard that the screen changed.
    main.current?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
    // From now on each new screen comes in with motion (styles.css). The first one does not.
    main.current?.setAttribute("data-entering", "");
  }, [route, title]);

  function handlePlanChange(next: Plan | null) {
    changePlan(next);
    if (next) setDraft(draftFrom(next));
  }

  return (
    <>
      <Header route={route} theme={theme} onToggleTheme={toggleTheme} />
      <main ref={main} tabIndex={-1}>
        {route === "home" && <Home theme={theme} draft={draft} onDraftChange={setDraft} />}
        {route === "plan" && (
          <PlanPage
            catalog={catalog}
            profiles={profiles}
            theme={theme}
            draft={draft}
            plan={plan}
            recovered={recovered}
            backedUp={backedUp}
            saving={saving}
            onPlanChange={handlePlanChange}
          />
        )}
        {route === "subjects" && <Subjects />}
      </main>
      <Footer />
    </>
  );
}
