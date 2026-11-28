import { describe, expect, it } from "vitest";
import { MAX_MODELO, pedidoComModelo } from "./estudo-modelo";
import type { Relatorio } from "./relatorio";

const rel: Relatorio = { titulo: "Chácaras Contenda", lede: "", veredito: "", destaque: "", secoes: [{ titulo: "Zona", blocos: [{ t: "p", html: "<b>ZDE1</b>" }] }] };

describe("estudo modelo", () => {
  it("sem modelo, o pedido não muda", () => {
    expect(pedidoComModelo("Viabilidade Legal de X", "estudo", null)).toBe("Viabilidade Legal de X");
  });
  it("com modelo, vai o estudo em texto e a regra de usar só a forma", () => {
    const p = pedidoComModelo("Viabilidade Legal de X", "estudo", { nome: "Chácaras Contenda", cidade: "Valinhos", relatorio: rel });
    expect(p.startsWith("Viabilidade Legal de X")).toBe(true);
    expect(p).toContain("ZDE1");
    expect(p).toContain("não copie números");
  });
  it("modelo enorme é cortado", () => {
    const grande: Relatorio = { ...rel, secoes: [{ titulo: "x", blocos: [{ t: "p", html: "a".repeat(MAX_MODELO * 2) }] }] };
    expect(pedidoComModelo("p", "mercado", { nome: "A", cidade: "B", relatorio: grande }).length).toBeLessThan(MAX_MODELO + 2000);
  });
});
