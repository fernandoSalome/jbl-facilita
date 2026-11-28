import { describe, expect, it } from "vitest";
import { MAX_BYTES_PROMPT, promptChatTexto, relatorioEmTexto, separarProposta } from "./estudo-chat-texto";
import type { Relatorio } from "./relatorio";

const rel: Relatorio = {
  titulo: "Valinhos",
  lede: "<b>Área</b> de 8,75 ha",
  veredito: "Viável com condição",
  destaque: "",
  secoes: [
    {
      titulo: "Raio-x",
      blocos: [
        { t: "p", html: "APP de <b>50 m</b> &amp; LT" },
        { t: "tabela", cab: ["Item", "Valor"], linhas: [["Zona", "ZDE1"]] },
        { t: "img", img: "x", legenda: "Mapa" },
      ],
    },
  ],
};

describe("chat do estudo pela ponte antiga", () => {
  it("estudo vira texto sem HTML", () => {
    const t = relatorioEmTexto(rel);
    expect(t).toContain("APP de 50 m & LT");
    expect(t).toContain("| Zona | ZDE1 |");
    expect(t).toContain("[imagem: Mapa]");
    expect(t).not.toContain("<b>");
  });

  it("o texto cabe no limite mesmo com estudo enorme", () => {
    const grande: Relatorio = { ...rel, secoes: [{ titulo: "x", blocos: [{ t: "p", html: "ção ".repeat(80_000) }] }] };
    const p = promptChatTexto({ area: { nome: "A" }, estudos: [{ estudo: "estudo", relatorio: grande, campos: {} }, { estudo: "mercado", relatorio: rel, campos: {} }], conversa: "(conversa nova)", pergunta: "Quanto é descartado?" });
    expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(MAX_BYTES_PROMPT);
    expect(p).toContain("Quanto é descartado?");
    expect(p).toContain("cortado");
  });

  it("separa a proposta do fim da resposta", () => {
    expect(separarProposta("Resposta.\n\nPROPOSTA: acrescentar a faixa da LT na seção 3")).toEqual({ resposta: "Resposta.", proposta: "acrescentar a faixa da LT na seção 3" });
    expect(separarProposta("Resposta.\n**PROPOSTA:** nada")).toEqual({ resposta: "Resposta.", proposta: null });
    expect(separarProposta("Só resposta")).toEqual({ resposta: "Só resposta", proposta: null });
  });
});
