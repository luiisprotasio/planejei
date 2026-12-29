// Only names that an official UFMG page ties to the letters of the code. Any other sector shows the letters alone:
// INU is kept that way, and EEE is a code of the Escola de Engenharia that no page found names.
// Departments: "Organização departamental da UFMG", at the end of
// https://www.ufmg.br/prograd/arquivos/FT/20262/QuadroOfertaFT
const departments = {
  CAD: "Ciências Administrativas",
  CIC: "Ciências Contábeis",
  DCC: "Ciência da Computação",
  ECN: "Ciências Econômicas",
  ELE: "Engenharia Elétrica",
  ELT: "Engenharia Eletrônica",
  ESA: "Engenharia Sanitária e Ambiental",
  EST: "Estatística",
  FIS: "Física",
  MAT: "Matemática",
  OTI: "Organização e Tratamento da Informação",
  QUI: "Química",
  TGI: "Teoria e Gestão da Informação",
};
// Codes of a whole unit. Each report lists them as offered under these letters.
const units = {
  // https://www.ufmg.br/prograd/wp-content/uploads/2025/01/Escola-de-Ciencia-da-Informacao.pdf
  ECI: "Escola de Ciência da Informação",
  // https://www.ufmg.br/prograd/wp-content/uploads/2025/01/Escola-de-Engenharia.pdf
  ENG: "Escola de Engenharia",
  // https://www.ufmg.br/prograd/wp-content/uploads/2025/01/Instituto-de-Ciencias-Biologicas.pdf
  ICB: "Instituto de Ciências Biológicas",
  // https://www.ufmg.br/prograd/wp-content/uploads/2025/01/Instituto-de-Ciencias-Exatas.pdf
  ICE: "Instituto de Ciências Exatas",
  // https://www.ufmg.br/prograd/wp-content/uploads/2025/01/Faculdade-de-Letras.pdf
  LET: "Faculdade de Letras",
};

export const SECTOR_NAMES: Partial<Record<string, string>> = { ...departments, ...units };

export function sectorLabel(id: string, count: number) {
  const name = SECTOR_NAMES[id];
  return `${name ? `${id} · ${name}` : id} (${count})`;
}
