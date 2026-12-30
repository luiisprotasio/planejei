import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer.tsx";

describe("Footer", () => {
  it("keeps the independent project notice and credit without the GitHub report button", () => {
    render(<Footer />);
    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("Projeto independente, sem vínculo oficial com a UFMG.");
    expect(footer.textContent).toContain("Confira os dados no SIGA antes da matrícula.");
    expect(footer.textContent).toContain("developed by luiisprotasio");
    expect(screen.queryByRole("link", { name: /Relatar problema/i })).toBeNull();
  });
});
