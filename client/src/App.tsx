import { useEffect, useRef, useState } from "react";
import type { Plan } from "../../shared/types.ts";
import { catalog, profiles, type Draft } from "./data.ts";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { Home } from "./home/Home.tsx";
import { Intro, introIsDue, startVisit } from "./Intro.tsx";
import { CORE, startedInCore } from "./plan/core.ts";
import { PlanPage } from "./plan/PlanPage.tsx";
import { useRoute, type Route } from "./route.ts";
import { useScreen } from "./screen.ts";
import { Subjects } from "./subjects/Subjects.tsx";
import { useTheme } from "./theme.ts";
import { usePlan } from "./usePlan.ts";

const titles = {
  home: "Planejei",
  plan: "Meu plano | Planejei",
  subjects: "Matérias | Planejei",
};

// From left to right, as in the menu.
const order: Route[] = ["home", "subjects", "plan"];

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
  const [intro, setIntro] = useState(() => route === "home" && introIsDue());
  // The first screen has its own entrance (styles.css), unless the opening brings it in.
  const [entered, setEntered] = useState(intro);
  const shown = useScreen(main, route, order, () => {
    // Tells screen readers and the keyboard that the screen changed.
    main.current?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
    setEntered(true);
  });
  const { plan, recovered, backedUp, saving, changePlan } = usePlan();
  const [draft, setDraft] = useState(() => draftFrom(plan));
  const title = titles[route];

  useEffect(() => {
    startVisit();
    // Each screen starts at the top. Going back, the browser would scroll the old one while it leaves.
    history.scrollRestoration = "manual";
  }, []);

  useEffect(() => {
    document.title = title;
  }, [title]);

  function handlePlanChange(next: Plan | null) {
    changePlan(next);
    if (next) setDraft(draftFrom(next));
  }

  return (
    <>
      {intro && <Intro theme={theme} onEnd={() => setIntro(false)} />}
      <Header route={route} theme={theme} onToggleTheme={toggleTheme} />
      <main ref={main} tabIndex={-1} data-entering={entered ? "" : undefined}>
        {shown === "home" && <Home theme={theme} draft={draft} onDraftChange={setDraft} />}
        {shown === "plan" && (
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
        {shown === "subjects" && <Subjects />}
      </main>
      <Footer />
    </>
  );
}
