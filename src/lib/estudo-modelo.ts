/**
 * Estudo modelo (pedido 28/11/2026: "a pesquisa de Valinhos ficou impecável, ela pode ser a base pras outras e
 * próximas"). Todo estudo novo da VPS recebe, no próprio pedido (entrada.json), o estudo da área marcada como modelo
 * em texto corrido, para seguir a mesma forma: seções, tabelas, grau de certeza e "como foi conferido".
 * Funções puras.
 */
import { relatorioEmTexto } from "./estudo-chat-texto";
import type { Relatorio } from "./relatorio";

/** o pedido vai num arquivo (entrada.json), sem o limite de argumento; ainda assim, curto */
export const MAX_MODELO = 120_000;

export function pedidoComModelo(pedido: string, tipo: "estudo" | "mercado", modelo: { nome: string; cidade: string; relatorio: Relatorio } | null): string {
  if (!modelo) return pedido;
  const nome = tipo === "estudo" ? "Viabilidade Legal" : "Viabilidade Mercadológica";
  let texto = relatorioEmTexto(modelo.relatorio);
  if (texto.length > MAX_MODELO) texto = `${texto.slice(0, MAX_MODELO)}\n\n[… modelo cortado aqui por tamanho]`;
  return `${pedido}

MODELO A SEGUIR: a equipe aprovou a ${nome} de ${modelo.nome} (${modelo.cidade}) como a base dos próximos estudos. Faça este estudo na mesma forma: as mesmas seções e a mesma ordem, o mesmo nível de detalhe, as tabelas com o grau de certeza e "como foi conferido" em cada item, os números com a conta e a fonte, e o parecer no mesmo tom. Os dados são os desta área; do modelo, use só a forma (não copie números, leis nem conclusões dele). O ~/estudos/CLAUDE.md e o padrão continuam valendo; se algo do padrão não aparecer no modelo, faça também.

--- INÍCIO DO MODELO (${modelo.nome}) ---
${texto}
--- FIM DO MODELO ---`;
}
