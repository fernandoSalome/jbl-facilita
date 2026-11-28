/**
 * Chat do estudo pela ponte antiga da VPS (pedido 28/11/2026: "o chat só pensa, não responde... destrave").
 * A ponte que está na VPS ainda não conhece o pedido "chat" (pasta com os arquivos); ela só sabe rodar um texto
 * pronto e devolver a resposta. Então a pergunta vai com tudo dentro do próprio texto: a área, os estudos em texto
 * corrido, a conversa e a pergunta. O Claude responde e, no fim, escreve a proposta depois de "PROPOSTA:".
 * O "incluir na pesquisa" continua só pela ponte nova (precisa gravar os arquivos do estudo).
 * Funções puras.
 */
import { ESTUDOS_CHAT, type EstudoChat } from "./estudo-chat";
import type { Relatorio } from "./relatorio";

/** a ponte antiga passa o texto como argumento do comando: no Linux, até 128 KB por argumento */
export const MAX_BYTES_PROMPT = 110_000;
const MARCA = "PROPOSTA:";

const bytes = (t: string) => new TextEncoder().encode(t).length;
const semHtml = (h: string) =>
  h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** O estudo completo em texto corrido (as imagens viram só a legenda) */
export function relatorioEmTexto(r: Relatorio): string {
  const linhas: string[] = [`# ${semHtml(r.titulo)}`];
  for (const x of [r.lede, r.veredito, r.destaque]) if (x) linhas.push(semHtml(x));
  for (const s of r.secoes) {
    linhas.push(`\n## ${semHtml(s.titulo)}`);
    for (const b of s.blocos) {
      if (b.t === "p") linhas.push(semHtml(b.html));
      else if (b.t === "sub") linhas.push(`### ${semHtml(b.texto)}`);
      else if (b.t === "lista") b.itens.forEach((i, n) => linhas.push(`${b.ordenada ? `${n + 1}.` : "-"} ${semHtml(i)}`));
      else if (b.t === "kv") b.itens.forEach(([k, v]) => linhas.push(`- ${semHtml(k)}: ${semHtml(v)}`));
      else if (b.t === "tiles") b.itens.forEach((i) => linhas.push(`- ${semHtml(i.k)}: ${semHtml(i.n)} ${semHtml(i.d)}`.trim()));
      else if (b.t === "cols") b.cols.forEach((c) => linhas.push(`${semHtml(c.titulo)}: ${c.itens.map(semHtml).join("; ")}`));
      else if (b.t === "tabela") [b.cab, ...b.linhas].forEach((l) => linhas.push(`| ${l.map(semHtml).join(" | ")} |`));
      else if (b.t === "img") linhas.push(`[imagem: ${semHtml(b.legenda)}]`);
    }
  }
  return linhas.join("\n");
}

/** corta o texto para caber em `max` bytes */
function cortar(t: string, max: number): string {
  if (bytes(t) <= max) return t;
  let fim = t.length;
  while (fim > 0 && bytes(t.slice(0, fim)) > max - 80) fim = Math.floor(fim * 0.9);
  return `${t.slice(0, fim)}\n\n[… estudo cortado aqui por tamanho]`;
}

export type EstudoEmTexto = { estudo: EstudoChat; relatorio: Relatorio; campos: unknown };

/** Instruções completas num texto só, para a ponte antiga */
export function promptChatTexto(p: { area: Record<string, unknown>; estudos: EstudoEmTexto[]; conversa: string; pergunta: string }): string {
  const cabeca = `Você é o analista de loteamentos da JBL Incorporadora conversando com a equipe sobre os estudos de uma área. Tudo o que precisa está abaixo: a área, os estudos completos, os campos do formulário e a conversa até aqui. Responda em português do Brasil, direto, como numa conversa (até 40 linhas; listas curtas e **negrito** podem). Use o que está nos estudos e diga de onde tirou (estudo e seção) e o grau de certeza; se o estudo não tiver a resposta, diga isso e o que precisaria ser conferido. Não invente número.

ÁREA: ${JSON.stringify(p.area)}`;
  const fim = `## CONVERSA ATÉ AQUI

${p.conversa}

## A EQUIPE ESCREVEU AGORA

${p.pergunta}

Responda à mensagem. Depois, numa linha própria no fim, escreva "${MARCA}" seguido de 1 a 5 linhas com o que você mudaria, tiraria ou acrescentaria nos estudos com base nesta conversa (qual estudo e seção). Se nada mudaria, escreva "${MARCA} nada".`;
  const sobra = MAX_BYTES_PROMPT - bytes(cabeca) - bytes(fim) - 200;
  const cada = Math.max(Math.floor(sobra / Math.max(p.estudos.length, 1)), 0);
  const blocos = p.estudos.map((e) =>
    cortar(`## ${ESTUDOS_CHAT[e.estudo].toUpperCase()}\n\nCampos do formulário: ${JSON.stringify(e.campos ?? {})}\n\n${relatorioEmTexto(e.relatorio)}`, cada),
  );
  return [cabeca, ...blocos, fim].join("\n\n");
}

/** Separa a resposta da proposta ("PROPOSTA: …" no fim); "nada" vira sem proposta */
export function separarProposta(texto: string): { resposta: string; proposta: string | null } {
  const i = texto.lastIndexOf(MARCA);
  if (i < 0) return { resposta: texto.trim(), proposta: null };
  const proposta = texto.slice(i + MARCA.length).replace(/^\*+|\*+$/g, "").trim();
  const resposta = texto.slice(0, i).replace(/\**\s*$/, "").trim();
  return { resposta: resposta || texto.trim(), proposta: !proposta || /^nada\.?$/i.test(proposta) ? null : proposta.slice(0, 2000) };
}
