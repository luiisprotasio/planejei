import type { Catalog, Plan } from "../../../shared/types.ts";

// This file stays small: the document, its style and what it needs are only loaded to print.
const load = () => import("./document.ts");

const FILE_NAME = "Plano de Estudos";
/** What shows that the person is back on the page, so the print window is closed. */
const BACK = ["pointerdown", "keydown", "hashchange"];

let cleanUp: (() => void) | undefined;
let running: Promise<void> | undefined;

/**
 * Optional: loads the font and the images before the tap. A phone only opens the print window close to it, so
 * the screen with the button can call this as soon as it shows.
 */
export async function preparePrint(): Promise<void> {
  await (await load()).loadAssets();
}

/** Monta o documento, espera fonte e imagens, abre a impressão e limpa tudo depois. */
export function printPlan(catalog: Catalog, plan: Plan): Promise<void> {
  running ??= open(catalog, plan).finally(() => (running = undefined));
  return running;
}

async function open(catalog: Catalog, plan: Plan) {
  const { buildDocument } = await load();
  const { host, style } = await buildDocument(catalog, plan);

  cleanUp?.();
  const title = document.title;
  const remove = () => {
    host.remove();
    style.remove();
    if (document.title === FILE_NAME) document.title = title;
    window.removeEventListener("afterprint", remove);
    BACK.forEach((event) => window.removeEventListener(event, remove, true));
    cleanUp = undefined;
  };
  cleanUp = remove;

  document.head.append(style);
  document.body.append(host);
  document.title = FILE_NAME;
  // On a phone print() returns at once, and "afterprint" can come while the print window still reads the page.
  // There, and in a browser that never says it ended, the document stays unseen until the person is back.
  if (!matchMedia("(pointer: coarse)").matches) window.addEventListener("afterprint", remove);
  try {
    window.print();
  } catch (error) {
    remove();
    throw error;
  }
  if (cleanUp === remove) BACK.forEach((event) => window.addEventListener(event, remove, true));
}
