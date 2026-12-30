import { expect, test } from "vitest";
import { catalog } from "../data.ts";
import { nameOf } from "./facade.ts";

test("no name stays in capital letters", () => {
  const required = catalog.courses.flatMap(({ versions }) =>
    versions.flatMap(({ pathways }) =>
      pathways.flatMap(({ subjects }) => Object.keys(subjects).filter((code) => subjects[code]!.period !== null)),
    ),
  );
  const names = [...new Set(required)].map((code) => nameOf(catalog, code));
  expect(names.filter((name) => name === name.toUpperCase())).toEqual([]);
});

test("writes names from the source without capital letters, keeping numerals", () => {
  expect(nameOf(catalog, "INU036")).toBe("Arquitetura e Organização de Computadores II");
  expect(nameOf(catalog, "ICE181")).toBe("Aprendizado de Máquina A");
  expect(nameOf(catalog, "ICE146")).toBe("Ética e Ciência de Dados");
  expect(nameOf(catalog, "CAD103")).toBe("Administração TGA");
});
