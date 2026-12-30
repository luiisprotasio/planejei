import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLIENT_DIR = join(import.meta.dirname, "..");
const SITE_URL = "https://luiisprotasio.github.io/planejei/";

function parseIndexHtml() {
  const html = readFileSync(join(CLIENT_DIR, "index.html"), "utf8");
  return new DOMParser().parseFromString(html, "text/html");
}

function pngDimensions(bytes: Buffer) {
  // PNG signature (8 bytes) + IHDR length/type (8 bytes) + width (4 bytes BE) + height (4 bytes BE).
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

describe("link preview metadata", () => {
  it("declares Open Graph, canonical and Twitter tags without changing title or description", () => {
    const doc = parseIndexHtml();
    const meta = (selector: string) => doc.head.querySelector(selector)?.getAttribute("content");

    // Existing tab title and page description remain untouched.
    expect(doc.title).toBe("Planejei");
    expect(meta('meta[name="description"]')).toBe("Veja as matérias do seu curso e simule os próximos semestres.");

    expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(SITE_URL);
    expect(meta('meta[property="og:type"]')).toBe("website");
    expect(meta('meta[property="og:site_name"]')).toBe("Planejei");
    expect(meta('meta[property="og:locale"]')).toBe("pt_BR");
    expect(meta('meta[property="og:url"]')).toBe(SITE_URL);
    expect(meta('meta[property="og:title"]')).toBe("Planejei: monte seu plano de estudos");
    expect(meta('meta[property="og:description"]')).toBe(
      "Veja as matérias do seu curso na UFMG, simule os próximos semestres e receba sugestões para a área que você quer seguir. Projeto independente.",
    );
    expect(meta('meta[property="og:image"]')).toBe(`${SITE_URL}previa.png`);
    expect(meta('meta[property="og:image:type"]')).toBe("image/png");
    expect(meta('meta[property="og:image:width"]')).toBe("1200");
    expect(meta('meta[property="og:image:height"]')).toBe("630");
    expect(meta('meta[property="og:image:alt"]')).toBe(
      "E o próximo semestre? Planejei. O mascote Nó caminha por uma trilha de matérias.",
    );
    expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");

    // Site does not preload or render the preview image on open.
    expect(doc.querySelector('[href*="previa.png"], [src*="previa.png"]')).toBeNull();
  });

  it("points og:image to a real PNG in client/public with the declared dimensions", () => {
    const doc = parseIndexHtml();
    const imageUrl = doc.head.querySelector('meta[property="og:image"]')?.getAttribute("content") ?? "";
    expect(imageUrl.startsWith(SITE_URL)).toBe(true);

    const filename = imageUrl.slice(SITE_URL.length);
    const bytes = readFileSync(join(CLIENT_DIR, "public", filename));
    const { width, height } = pngDimensions(bytes);

    expect(String(width)).toBe(doc.head.querySelector('meta[property="og:image:width"]')?.getAttribute("content"));
    expect(String(height)).toBe(doc.head.querySelector('meta[property="og:image:height"]')?.getAttribute("content"));
  });
});

describe("installed app", () => {
  it("opens the site on its own, with real icons of the declared sizes", () => {
    const doc = parseIndexHtml();
    expect(doc.head.querySelector('link[rel="manifest"]')?.getAttribute("href")).toBe("/manifest.webmanifest");
    const manifest = JSON.parse(readFileSync(join(CLIENT_DIR, "public", "manifest.webmanifest"), "utf8"));
    expect(manifest).toMatchObject({ name: "Planejei", start_url: "/planejei/", scope: "/planejei/", display: "standalone" });
    expect(manifest.icons.map(({ purpose }: { purpose: string }) => purpose)).toEqual(["any", "any", "maskable"]);

    const apple = doc.head.querySelector('link[rel="apple-touch-icon"]')!.getAttribute("href")!.slice(1);
    for (const { src, sizes } of [...manifest.icons, { src: apple, sizes: "180x180" }]) {
      const { width, height } = pngDimensions(readFileSync(join(CLIENT_DIR, "public", src)));
      expect(`${width}x${height}`, src).toBe(sizes);
    }
  });
});
