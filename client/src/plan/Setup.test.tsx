import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Catalog, Plan } from "../../../shared/types.ts";
import { catalog, profiles, type Draft } from "../data.ts";
import { Setup } from "./Setup.tsx";

const select = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const values = (name: string) => [...select(name).options].map(({ value }) => value);
const choose = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const period = () => screen.getByRole<HTMLInputElement>("spinbutton", { name: "Em que período você está?" });
const typePeriod = (value: string) => fireEvent.change(period(), { target: { value } });
const create = () => fireEvent.click(screen.getByRole("button", { name: "Criar meu plano" }));

function open(draft: Partial<Draft> = {}, from: Catalog = catalog) {
  const onCreate = vi.fn<(plan: Plan) => void>();
  render(<Setup catalog={from} profiles={profiles} draft={{ course: "bcc", profiles: [], ...draft }} onCreate={onCreate} />);
  return onCreate;
}

function withoutLimit(): Catalog {
  const copy = structuredClone(catalog);
  for (const { versions } of copy.courses) for (const version of versions) version.maxSemesters = null;
  return copy;
}

describe("course, curriculum and pathway", () => {
  test.each(catalog.courses.map(({ id }) => id))("%s starts with the current curriculum", (course) => {
    open({ course });
    const current = catalog.courses.find(({ id }) => id === course)!.versions.find((version) => version.current)!;
    expect(select("Seu curso").value).toBe(course);
    expect(select("Currículo").value).toBe(current.id);
    expect(select("Currículo").selectedOptions[0]!.textContent).toBe(`${current.id} (atual)`);
    expect(values("Percurso")).toEqual(current.pathways.map(({ id }) => id));
  });

  test("changing the course changes the curricula and the pathways", () => {
    open();
    choose("Currículo", "2019");
    expect(values("Percurso")).toEqual(["01-02", "01-01"]);
    choose("Seu curso", "bmc");
    expect(values("Currículo")).toEqual(["2025"]);
    expect(values("Percurso")).toEqual(["01-07", "01-05", "01-04"]);
  });

  test("creates the plan with everything that was chosen", () => {
    const onCreate = open({ profiles: ["data-ai"] });
    choose("Currículo", "2019");
    choose("Percurso", "01-01");
    fireEvent.click(screen.getByRole("button", { name: "Matemática" }));
    typePeriod("1");
    create();
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      schema: 1,
      course: "bcc",
      version: "2019",
      pathway: "01-01",
      profiles: ["data-ai", "math"],
      currentPeriod: 1,
      completed: [],
      semesters: [[]],
    });
  });
});

describe("current period", () => {
  test("creates a plan in the 4th period with the 15 previous subjects", () => {
    const onCreate = open();
    typePeriod("4");
    create();
    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.lastCall![0].currentPeriod).toBe(4);
    expect(onCreate.mock.lastCall![0].completed).toHaveLength(15);
  });

  test.each(
    catalog.courses.flatMap(({ id, versions }) => {
      const max = versions.find(({ current }) => current)!.maxSemesters;
      return max === null ? [] : [[id, max] as const];
    }),
  )("%s accepts up to %i", (course, max) => {
    const onCreate = open({ course });
    expect(period().max).toBe(String(max));
    typePeriod(String(max + 1));
    create();
    expect(onCreate).not.toHaveBeenCalled();
    typePeriod(String(max));
    create();
    expect(onCreate).toHaveBeenCalledOnce();
  });

  test("computacao has no max and accepts a high valid period", () => {
    const onCreate = open({ course: "computacao" });
    expect(period().hasAttribute("max")).toBe(false);
    typePeriod("25");
    create();
    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.lastCall![0].course).toBe("computacao");
    expect(onCreate.mock.lastCall![0].currentPeriod).toBe(25);
  });

  test.each(["", "0", "-1", "2.5", "18"])("refuses %j next to the field", (value) => {
    const onCreate = open();
    typePeriod(value);
    create();
    expect(onCreate).not.toHaveBeenCalled();
    const error = screen.getByRole("alert");
    expect(error.textContent).toBe("Digite um número inteiro de 1 a 17.");
    expect(period().getAttribute("aria-invalid")).toBe("true");
    expect(period().getAttribute("aria-describedby")!.split(" ")).toContain(error.id);
    expect(document.activeElement).toBe(period());

    typePeriod("4");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(period().hasAttribute("aria-invalid")).toBe(false);
  });

  test("without a known limit, warns and accepts any period from 1", () => {
    const onCreate = open({}, withoutLimit());
    expect(
      screen.getByText("Não encontrei o máximo de semestres deste curso. Confira com o colegiado."),
    ).toBeTruthy();
    expect(period().hasAttribute("max")).toBe(false);
    typePeriod("0");
    create();
    expect(screen.getByRole("alert").textContent).toBe("Digite um número inteiro a partir de 1.");
    expect(onCreate).not.toHaveBeenCalled();
    typePeriod("40");
    create();
    expect(onCreate.mock.lastCall![0].currentPeriod).toBe(40);
  });
});
