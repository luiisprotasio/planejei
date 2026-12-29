import { describe, expect, test } from "vitest";
import { themes } from "./suggestionsData.ts";

describe("themes of a subject of topics", () => {
  test("the prefix of the offering does not make another theme", () => {
    expect(
      themes(
        [
          "TCC – GESTÃO DE EQUIPES",
          "TOPICOS EM SISTEMAS DE INFORMACAO -Gestão de Equipes",
          "TSI – Gestão de Equipes",
          "TSI: Gestao de equipes",
        ],
        ["product"],
      ),
    ).toEqual(["Gestão de Equipes"]);
  });

  test.each([
    ["TCC/TSI/TECC: Static Program Analysis (em inglês)", "Static Program Analysis (em inglês)"],
    ["TEI IV: Manutenção e Evolução de Software (FLEX)", "Manutenção e Evolução de Software"],
    ["TOPICOS ESPECIAIS EM INFORMATICA II - Redes", "Redes"],
    ["TOP. ESP. EM INFORMATICA II: Redes", "Redes"],
    ["TSI – EMPREENDIMENTOS EM INFORMÁTICA (DCC055)", "Empreendimentos em Informática"],
    ["TCC – Teoria dos Grafos", "Teoria dos Grafos"],
    ["Tópicos Avançados em Programação Competitiva", "Tópicos Avançados em Programação Competitiva"],
  ])("cleans %j", (raw, clean) => {
    expect(themes([raw], ["theory"])).toEqual([clean]);
  });

  test("themes with the same score are sorted in Portuguese", () => {
    expect(themes(["Redes", "Álgebra", "TCC: Banco de Dados"], ["theory"])).toEqual(["Álgebra", "Banco de Dados", "Redes"]);
  });
});
