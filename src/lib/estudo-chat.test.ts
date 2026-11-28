import { describe, expect, it } from "vitest";
import { lerEstudo1 } from "./captacao-estudos";
import { conversaMd, estudoDoChat, imagensDo, lerPedidoChat, lerPergunta, promptChat, relatorioDoChat, textoDoPedido } from "./estudo-chat";

describe("chat do estudo", () => {
  it("pergunta: vazia ou longa demais não vale", () => {
    expect(lerPergunta("  dá condomínio?  ")).toBe("dá condomínio?");
    expect(lerPergunta("   ")).toBeNull();
    expect(lerPergunta("x".repeat(4001))).toBeNull();
  });

  it("pedido da fila vai e volta; texto estranho é recusado", () => {
    const p = { modo: "incluir", mensagemId: "abc" } as const;
    expect(lerPedidoChat(textoDoPedido(p))).toEqual(p);
    // pedido de antes do chat único (trazia o estudo) ainda vale
    expect(lerPedidoChat('{"modo":"pergunta","estudo":"estudo","mensagemId":"m1"}')).toEqual({ modo: "pergunta", mensagemId: "m1" });
    expect(lerPedidoChat('{"modo":"apagar","mensagemId":"a"}')).toBeNull();
    expect(lerPedidoChat("Viabilidade Legal do KMZ")).toBeNull();
  });

  it("conversa em Markdown diz se a equipe aceitou incluir", () => {
    const md = conversaMd([
      { papel: "eu", autor: "Fernando", texto: "Dá condomínio?", proposta: null, inclusao: null, createdAt: new Date("2026-11-27T12:00:00Z") },
      { papel: "claude", autor: null, texto: "Dá, na ZREU-1.", proposta: "Seção 7: incluir condomínio", inclusao: "nao", createdAt: new Date("2026-11-27T12:01:00Z") },
    ]);
    expect(md).toContain("### Fernando");
    expect(md).toContain("Proposta de mudança no estudo: Seção 7");
    expect(md).toContain("não incluir");
  });

  it("um chat para os dois estudos: na pergunta não altera; no incluir grava os estudos novos", () => {
    const base = { tem: ["estudo", "mercado"] as ("estudo" | "mercado")[], pasta: "chat/a1", pastasEstudo: ["trabalho/c1", "trabalho/c2"], pergunta: "Dá condomínio?" };
    const per = promptChat({ ...base, modo: "pergunta" });
    expect(per).toContain("NÃO altere os arquivos dos estudos");
    expect(per).toContain("relatorio-legal.json");
    expect(per).toContain("relatorio-mercado.json");
    expect(per).toContain("trabalho/c2/");
    const inc = promptChat({ ...base, modo: "incluir", proposta: "Seção 7: incluir condomínio" });
    expect(inc).toContain("relatorio-<legal|mercado>-novo.json");
    expect(inc).toContain("Seção 7: incluir condomínio");
    expect(promptChat({ ...base, tem: ["mercado"], modo: "pergunta" })).not.toContain("relatorio-legal.json");
  });

  it("relatório devolvido: limpa HTML perigoso, recusa imagem nova e bloco desconhecido", () => {
    const antes = { titulo: "T", lede: "", veredito: "", destaque: "", secoes: [{ titulo: "S", blocos: [{ t: "img" as const, img: "/api/assets/x1", legenda: "mapa" }] }] };
    const r = relatorioDoChat(
      {
        titulo: "Estudo <b>novo</b>",
        secoes: [
          { titulo: "Zona", blocos: [{ t: "p", html: "ok <script>alert(1)</script><b>forte</b>" }, { t: "img", img: "https://mal.com/x.png" }, { t: "img", img: "/api/assets/x1", legenda: "mapa" }, { t: "iframe", src: "x" }] },
          { titulo: "Vazia", blocos: [] },
        ],
      },
      imagensDo(antes),
    );
    expect(r?.titulo).toBe("Estudo novo");
    expect(r?.secoes).toHaveLength(1);
    expect(r?.secoes[0].blocos).toHaveLength(2);
    const p = r?.secoes[0].blocos[0];
    expect(p && p.t === "p" && p.html).not.toContain("script");
    expect(relatorioDoChat({ titulo: "", secoes: [] }, new Set())).toBeNull();
  });

  it("campos do formulário: mudam os do Claude, ficam o andamento e o voltar ao original", () => {
    const antes = { status: "perguntado", zona: "ZREU-1", loteMinimo: "250 m²", originais: { zona: "ZR" } };
    const e = estudoDoChat("estudo", antes, { zona: "ZREU-1 · EDD-2 (escolher)", status: "sim", originais: {} }) as ReturnType<typeof lerEstudo1>;
    expect(e.zona).toBe("ZREU-1 · EDD-2 (escolher)");
    expect(e.loteMinimo).toBe("250 m²");
    expect(e.status).toBe("perguntado");
    expect(e.originais).toEqual({ zona: "ZR" });
  });
});
