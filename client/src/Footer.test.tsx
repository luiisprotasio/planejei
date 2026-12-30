import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer.tsx";

describe("Footer", () => {
  it("renders the GitHub report/suggestion button with official SVG mark and keeps existing credits", () => {
    render(<Footer />);
    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("Projeto independente, sem vínculo oficial com a UFMG.");
    expect(footer.textContent).toContain("Confira os dados no SIGA antes da matrícula.");
    expect(footer.textContent).toContain("developed by luiisprotasio");

    const link = screen.getByRole("link", { name: /Relatar problema ou sugerir.*GitHub.*outra aba/i });
    expect(link.textContent?.trim()).toBe("Relatar problema ou sugerir");
    expect(link.getAttribute("href")).toBe("https://github.com/luiisprotasio/planejei/issues/new/choose");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.classList.contains("secondary")).toBe(true);

    const svg = link.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.querySelector("path")).not.toBeNull();
  });
});
