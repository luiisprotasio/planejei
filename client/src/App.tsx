import { useEffect, useRef, useState } from "react";
import type { Plan } from "../../shared/types.ts";
import { catalog, profiles } from "./data.ts";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { Home } from "./home/Home.tsx";
import { InstallSheet, isIos } from "./InstallSheet.tsx";
import { useInstall } from "./install.ts";
import { Intro, introIsDue, startVisit } from "./Intro.tsx";
import { PlanPage } from "./plan/PlanPage.tsx";
import { useRoute, type Route } from "./route.ts";
import { useScreen } from "./screen.ts";
import { noAnswers } from "./start/answers.ts";
import { Subjects } from "./subjects/Subjects.tsx";
import { useTheme } from "./theme.ts";
import { usePlan } from "./usePlan.ts";

const titles = {
  home: "Planejei",
  plan: "Meu plano | Planejei",
  subjects: "Consulta | Planejei",
};

// From left to right, as in the menu.
const order: Route[] = ["home", "subjects", "plan"];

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
  // Here, so that a look at another screen does not lose the answers.
  const [answers, setAnswers] = useState(noAnswers);
  const install = useInstall(shown === "home" && !intro);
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
    // Another plan starts from the first question.
    if (!next) setAnswers(noAnswers);
  }

  return (
    <>
      {intro && <Intro theme={theme} onEnd={() => setIntro(false)} />}
      <Header route={route} theme={theme} onToggleTheme={toggleTheme} />
      <main ref={main} tabIndex={-1} data-entering={entered ? "" : undefined}>
        {shown === "home" && <Home theme={theme} plan={plan} />}
        {shown === "plan" && (
          <PlanPage
            catalog={catalog}
            profiles={profiles}
            theme={theme}
            answers={answers}
            onAnswersChange={setAnswers}
            plan={plan}
            recovered={recovered}
            backedUp={backedUp}
            saving={saving}
            onPlanChange={handlePlanChange}
          />
        )}
        {shown === "subjects" && <Subjects />}
      </main>
      <Footer
        install={
          install.way && { label: isIos(install.way) ? "Adicionar à Tela de Início" : "Instalar app", onOpen: install.show }
        }
      />
      {install.open && (
        <InstallSheet way={install.way!} hasPlan={plan !== null} onInstall={install.install} onClose={install.close} />
      )}
    </>
  );
}
