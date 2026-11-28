import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { ARQ, conversaMd, estudoDoChat, imagensDo, lerPedidoChat, promptChat, relatorioDoChat, textoDoPedido, type EstudoChat } from "./estudo-chat";
import { promptChatTexto, separarProposta } from "./estudo-chat-texto";
import { relatorioGravado, semNomes, type Relatorio } from "./relatorio";

/**
 * Chat ao lado do estudo (pedido 27/11/2026). Regras em estudo-chat.ts; aqui o banco e a fila da VPS.
 * Desde 28/11/2026 é um chat só por área, com os dois estudos (as mensagens antigas guardam o estudo de origem).
 */

const ESTUDOS: EstudoChat[] = ["estudo", "mercado"];
const campoRelatorio = (e: EstudoChat) => (e === "estudo" ? "relatorioCompleto" : "relatorioMercado");
const campoEstudo = (e: EstudoChat) => (e === "estudo" ? "estudo1" : "estudo2");

/** pedido do chat desta área ainda na fila ou rodando na VPS */
const pedidoAberto = (areaId: string) =>
  db.comandoClaude.findFirst({ where: { tipo: "chat", areaId, status: { in: ["fila", "rodando"] } }, select: { id: true, status: true } });

export async function conversaDoEstudo(areaId: string) {
  const [mensagens, aberto] = await Promise.all([
    db.estudoMensagem.findMany({ where: { areaId }, orderBy: { createdAt: "asc" }, take: 300 }),
    pedidoAberto(areaId),
  ]);
  return {
    mensagens: mensagens.map((m) => ({ id: m.id, papel: m.papel, autor: m.autor, texto: m.texto, proposta: m.proposta, inclusao: m.inclusao, em: m.createdAt.toISOString() })),
    esperando: aberto ? aberto.status : null,
  };
}

async function areaComEstudo(areaId: string) {
  const a = await db.area.findFirst({ where: { id: areaId, deletedAt: null }, select: { id: true, relatorioCompleto: true, relatorioMercado: true } });
  if (!a) throw new Error("Área não encontrada");
  if (!relatorioGravado(a.relatorioCompleto) && !relatorioGravado(a.relatorioMercado)) throw new Error("Esta área ainda não tem estudo completo");
}

/** Pergunta da equipe: vai para a fila do Claude da VPS (vagas rápidas) */
export async function perguntarAoEstudo(areaId: string, texto: string, autor: string) {
  await areaComEstudo(areaId);
  if (await pedidoAberto(areaId)) throw new Error("Espere a resposta anterior chegar");
  const m = await db.estudoMensagem.create({ data: { areaId, estudo: "ambos", papel: "eu", autor, texto } });
  const c = await db.comandoClaude.create({ data: { tipo: "chat", areaId, grupoJid: "", autor, texto: textoDoPedido({ modo: "pergunta", mensagemId: m.id }) } });
  await db.estudoMensagem.update({ where: { id: m.id }, data: { comandoId: c.id } });
}

/** "Inclui na pesquisa?" Não: fica só na conversa. Sim: o Claude aplica nos estudos. */
export async function responderInclusao(areaId: string, mensagemId: string, sim: boolean, autor: string) {
  const m = await db.estudoMensagem.findFirst({ where: { id: mensagemId, areaId, papel: "claude", inclusao: null } });
  if (!m) throw new Error("Essa resposta já foi respondida");
  if (!sim) {
    await db.estudoMensagem.update({ where: { id: m.id }, data: { inclusao: "nao" } });
    return;
  }
  await areaComEstudo(areaId);
  if (await pedidoAberto(areaId)) throw new Error("Espere a resposta anterior chegar");
  const c = await db.comandoClaude.create({ data: { tipo: "chat", areaId, grupoJid: "", autor, texto: textoDoPedido({ modo: "incluir", mensagemId: m.id }) } });
  await db.estudoMensagem.update({ where: { id: m.id }, data: { inclusao: "sim", comandoId: c.id } });
}

/** O que a VPS recebe: as instruções e os arquivos da pasta do chat (~/estudos/chat/<área>) */
export async function pedidoDoChat(c: { id: string; texto: string; areaId: string | null }) {
  const p = lerPedidoChat(c.texto);
  if (!p || !c.areaId) return null;
  const [a, msgs, alvo, originais] = await Promise.all([
    db.area.findFirst({ where: { id: c.areaId, deletedAt: null }, select: { id: true, nome: true, cidade: true, uf: true, hectares: true, etapa: true, estudo1: true, estudo2: true, relatorioCompleto: true, relatorioMercado: true } }),
    db.estudoMensagem.findMany({ where: { areaId: c.areaId }, orderBy: { createdAt: "asc" }, take: 300 }),
    db.estudoMensagem.findUnique({ where: { id: p.mensagemId } }),
    Promise.all(ESTUDOS.map((e) => db.comandoClaude.findFirst({ where: { tipo: e, areaId: c.areaId!, status: "feito" }, orderBy: { createdAt: "desc" }, select: { id: true } }))),
  ]);
  if (!a || !alvo) return null;
  const tem = ESTUDOS.filter((e) => relatorioGravado(a[campoRelatorio(e)]));
  const pasta = `chat/${a.id}`;
  const arquivos: Record<string, string> = {
    "area.json": JSON.stringify({ nome: a.nome, cidade: a.cidade, uf: a.uf, hectares: a.hectares, etapa: a.etapa }, null, 1),
    "conversa.md": conversaMd(msgs),
  };
  for (const e of tem) {
    arquivos[`relatorio-${ARQ[e]}.json`] = JSON.stringify(a[campoRelatorio(e)], null, 1);
    arquivos[`campos-${ARQ[e]}.json`] = JSON.stringify(a[campoEstudo(e)], null, 1);
  }
  return {
    id: c.id,
    tipo: "chat",
    modo: p.modo,
    pasta,
    texto: promptChat({ modo: p.modo, tem, pasta, pastasEstudo: originais.flatMap((o) => (o ? [`trabalho/${o.id}`] : [])), pergunta: alvo.texto, proposta: alvo.proposta }),
    arquivos,
  };
}

/**
 * A mesma pergunta para a ponte antiga, que ainda está na VPS (28/11/2026): tudo num texto só, entregue como
 * "classificar" (ela roda o texto e devolve a resposta). Só para perguntas; o "incluir" espera a ponte nova.
 */
export async function pedidoDoChatTexto(c: { id: string; texto: string; areaId: string | null }) {
  const p = lerPedidoChat(c.texto);
  if (!p || p.modo !== "pergunta" || !c.areaId) return null;
  const [a, msgs, alvo] = await Promise.all([
    db.area.findFirst({ where: { id: c.areaId, deletedAt: null }, select: { nome: true, cidade: true, uf: true, hectares: true, etapa: true, estudo1: true, estudo2: true, relatorioCompleto: true, relatorioMercado: true } }),
    db.estudoMensagem.findMany({ where: { areaId: c.areaId }, orderBy: { createdAt: "asc" }, take: 300 }),
    db.estudoMensagem.findUnique({ where: { id: p.mensagemId } }),
  ]);
  if (!a || !alvo) return null;
  const estudos = ESTUDOS.flatMap((e) => {
    const r = relatorioGravado(a[campoRelatorio(e)]);
    return r ? [{ estudo: e, relatorio: r, campos: a[campoEstudo(e)] }] : [];
  });
  // a pergunta já está no fim; o histórico vai sem ela
  const conversa = conversaMd(msgs.filter((m) => m.id !== alvo.id));
  const texto = promptChatTexto({ area: { nome: a.nome, cidade: a.cidade, uf: a.uf, hectares: a.hectares, etapa: a.etapa }, estudos, conversa, pergunta: alvo.texto });
  return { id: c.id, tipo: "classificar", texto, autor: null, area: null };
}

type RespostaVps ={ ok?: unknown; resposta?: unknown; proposta?: unknown; relatorios?: unknown; campos?: unknown };

/** Resposta da VPS: vira mensagem do chat; no "incluir", grava os estudos novos na área */
export async function respostaDoChat(c: { id: string; texto: string; areaId: string | null }, b: RespostaVps) {
  const p = lerPedidoChat(c.texto);
  if (!p || !c.areaId) return;
  const areaId = c.areaId;
  const resposta = typeof b.resposta === "string" ? b.resposta.trim().slice(0, 20_000) : "";
  const nova = (texto: string, proposta: string | null = null, inclusao: string | null = null) =>
    db.estudoMensagem.create({ data: { areaId, estudo: "ambos", papel: "claude", texto, proposta, inclusao, comandoId: c.id } });
  const falhou = async (texto: string) => {
    if (p.modo === "incluir") await db.estudoMensagem.update({ where: { id: p.mensagemId }, data: { inclusao: "erro" } }).catch(() => {});
    await nova(texto, null, "nao");
  };
  if (b.ok === false) return falhou(`⚠️ Não consegui ${p.modo === "incluir" ? "incluir nos estudos" : "responder"} agora. ${resposta.slice(0, 400)}`.trim());
  if (p.modo === "pergunta") {
    // ponte nova: proposta em campo próprio; ponte antiga: no fim do texto, depois de "PROPOSTA:"
    if (typeof b.proposta !== "string") {
      const s = separarProposta(resposta);
      await nova(s.resposta || "(sem resposta)", s.proposta);
      return;
    }
    const proposta = b.proposta.trim().slice(0, 2000);
    await nova(resposta || "(sem resposta)", proposta || null);
    return;
  }
  const a = await db.area.findFirst({ where: { id: areaId, deletedAt: null }, select: { dono: true, corretor: true, estudo1: true, estudo2: true, relatorioCompleto: true, relatorioMercado: true } });
  if (!a) return falhou("⚠️ Área não encontrada. Nada foi mudado.");
  const rels = (b.relatorios && typeof b.relatorios === "object" ? b.relatorios : {}) as Record<string, unknown>;
  const campos = (b.campos && typeof b.campos === "object" ? b.campos : {}) as Record<string, unknown>;
  const data: Prisma.AreaUpdateInput = {};
  // qualquer estudo devolvido fora do formato: nada é gravado
  for (const e of ESTUDOS) {
    if (rels[e] != null) {
      const rel = relatorioDoChat(rels[e], imagensDo(relatorioGravado(a[campoRelatorio(e)])));
      if (!rel) return falhou("⚠️ Não consegui incluir: o estudo novo voltou fora do formato. Nada foi mudado.");
      // nomes do proprietário e do corretor não vão para o link do parceiro (como no estudo da VPS)
      data[campoRelatorio(e)] = semNomes(rel, [a.dono ?? "", a.corretor ?? ""]) as Relatorio as unknown as Prisma.InputJsonValue;
    }
    if (campos[e] && typeof campos[e] === "object") data[campoEstudo(e)] = estudoDoChat(e, a[campoEstudo(e)], campos[e]) as unknown as Prisma.InputJsonValue;
  }
  if (!Object.keys(data).length) return falhou("⚠️ Não veio nenhuma mudança nos estudos. Nada foi mudado.");
  await db.area.update({ where: { id: areaId }, data });
  await db.estudoMensagem.update({ where: { id: p.mensagemId }, data: { inclusao: "feito" } }).catch(() => {});
  await nova(`✅ Incluído nos estudos.${resposta ? `\n\n${resposta}` : ""}`, null, "nao");
}
