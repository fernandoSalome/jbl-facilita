/**
 * Roda a cada deploy (é idempotente): garante o usuário administrador, o template
 * padrão e, num banco vazio, o loteamento de demonstração São Judas Tadeu II.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { regiaoDaUf } from "../src/lib/orcamento2026";
import { doItem, idUniao, listaCompleta, textoBf, uniaoBenfeitorias } from "../src/lib/benfeitorias";
import { newToken } from "../src/lib/token";
import { centralNoJblTeste, areasDosEstudos, estudosDeAlagoas, estudosEBiblioteca, loteamentosNoFunil, mercadoSorocaba, mercadoSorocaba20km, raioXCompletoSorocaba, sorocabaNoPadrao, viabilidadesDentroDaArea, assinaturaDentroDaProposta, centralDeVerdade, valinhosComoModelo, imagensSaoJoseDosCampos } from "./seed-areas";
import { FORMATOS, FORMATOS_INICIAIS, aplicarDiff, INFRA_MAIS, infraMais, juntar, mesclarComum, parseContent, separarEmoji, trocarObras, type FormatoKey, type ObraItem, type QtdCalcKey } from "../src/lib/formatos";

const db = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "admin@jbl.com.br").toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const existing = await db.user.findUnique({ where: { email } });
  if (!existing) {
    if (!password) throw new Error("Defina ADMIN_PASSWORD para criar o administrador.");
    await db.user.create({
      data: { email, name: process.env.ADMIN_NAME ?? "Marcelo Aguilar", role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) },
    });
    console.log(`Administrador criado: ${email}`);
  }

  let template = await db.template.findFirst({ where: { key: "jbl-padrao" } });
  if (!template) {
    template = await db.template.create({
      data: {
        key: "jbl-padrao",
        name: "Proposta JBL padrão",
        description: "Site da proposta com carta, números do estudo, divisão, recebimentos e carta de intenção.",
      },
    });
  }

  // Tipos Infra+ (novos): nascem das versões atuais, antes de o laço abaixo criá-los com as listas iniciais
  await tiposInfraMais();

  // Cada formato precisa de pelo menos uma versão no template base (listas dos Words oficiais)
  for (const f of FORMATOS) {
    const has = await db.formatoVersion.findFirst({ where: { templateId: template.id, formato: f } });
    if (!has) {
      await db.formatoVersion.create({ data: { templateId: template.id, formato: f, content: FORMATOS_INICIAIS[f] as object } });
      console.log(`Formato criado no template: ${f}`);
    }
  }
  // Sem loteamento de demonstração: os loteamentos são cadastrados no portal

  // Propostas sem versão (criadas antes dos formatos) ficam com a versão atual do seu formato
  const semVersao = await db.proposal.findMany({ where: { formatoVersionId: null }, select: { id: true, templateId: true, formato: true } });
  for (const p of semVersao) {
    const v = await db.formatoVersion.findFirst({ where: { templateId: p.templateId, formato: p.formato }, orderBy: { createdAt: "desc" } });
    if (v) await db.proposal.update({ where: { id: p.id }, data: { formatoVersionId: v.id } });
  }

  await unificarTextos();
  await muroDoChacreamentoCondominio();
  await infraPelaPlanilha();
  await planilha2026NoChacreamentoAberto();
  await planilha2026EmTodos();
  await minutasComDadosNovosDaJbl();
  await cartaDaBrunaDesfeita();
  await minutasComSedeEmBarueri();
  await celularDoMarceloCorrigido();
  await obrasDoChacreamentoAbertoNoCondominio();
  await pctDaEtapaSobreAproveitavelNasEnviadas();
  await testePlanilhaNovaSaoFrancisco();
  await planilhaNovaEmTodas();
  await dissipadorNosChacreamentos();
  await biodigestorPorLoteNosChacreamentos();
  await obrasSemEtapa1EmTodas();
  await recebimentosE1CopiaEmTodas();
  await comprimentoE1Exato();
  // a cópia já foi criada (05/11/2026) e mudou de formato (08/11/2026): sem o sufixo "(Chacreamento Aberto)",
  // primaveraComoChacreamentoAberto criaria outra cópia, então não roda mais
  await primaveraParaChacreamentoCondominio();
  await valinhosParaLoteamentoAberto();
  await todasAsBenfeitoriasEmTodos();
  await campoSocietyNasBenfeitorias();
  await naoBloqueadasNaVersaoAtual();
  await listarBloqueadas();
  await areasDosEstudos(db);
  await estudosEBiblioteca(db);
  await raioXCompletoSorocaba(db);
  await estudosDeAlagoas(db);
  await loteamentosNoFunil(db);
  await sorocabaNoPadrao(db);
  await mercadoSorocaba(db);
  await centralNoJblTeste(db);
  await mercadoSorocaba20km(db);
  await viabilidadesDentroDaArea(db);
  await assinaturaDentroDaProposta(db);
  await centralDeVerdade(db);
  await valinhosComoModelo(db);
  await imagensSaoJoseDosCampos(db);
}

/**
 * Pedido do Fernando (05/11/2026): cópia da proposta da Chácara Primavera (Santa Isabel) como Chacreamento Aberto,
 * com as mesmas informações (planilha, textos, opções). A original não muda. A cópia é rascunho, com link novo e a
 * versão atual do Chacreamento Aberto no template. Uma vez só: se a cópia já existe (mesmo apagada), não faz nada.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function primaveraComoChacreamentoAberto() {
  const SUFIXO = " (Chacreamento Aberto)";
  const original = await db.proposal.findFirst({
    where: {
      deletedAt: null,
      NOT: { name: { endsWith: SUFIXO } },
      OR: [
        { project: { name: { contains: "Primavera", mode: "insensitive" }, municipio: { contains: "Isabel", mode: "insensitive" } } },
        { name: { contains: "Primavera", mode: "insensitive" }, project: { municipio: { contains: "Isabel", mode: "insensitive" } } },
      ],
    },
    orderBy: { updatedAt: "desc" },
    include: { project: true },
  });
  if (!original) return console.log("Cópia da Chácara Primavera: nenhuma proposta encontrada em Santa Isabel");
  const nome = `${original.name}${SUFIXO}`;
  if (await db.proposal.findFirst({ where: { projectId: original.projectId, name: nome } })) return;
  const versao = await db.formatoVersion.findFirst({ where: { templateId: original.templateId, formato: "chacreamento_aberto" }, orderBy: { createdAt: "desc" } });
  if (!versao) return console.log("Cópia da Chácara Primavera: o template não tem o Chacreamento Aberto");
  const { e1PctAproveitavel: _antiga, ...inputs } = (original.inputs ?? {}) as Record<string, unknown>;
  const copia = await db.proposal.create({
    data: {
      projectId: original.projectId,
      templateId: original.templateId,
      formato: "chacreamento_aberto",
      formatoVersionId: versao.id,
      name: nome,
      ownerName: original.ownerName,
      ownerPhone: original.ownerPhone,
      inputs: { ...inputs, planilhaNova: true, obrasSemEtapa1: true, regiao: inputs.regiao ?? regiaoDaUf(original.project.uf) } as object,
      options: original.options ?? {},
      overrides: original.overrides ?? {},
      publicToken: newToken(),
      createdById: original.createdById,
    },
  });
  console.log(`Cópia da Chácara Primavera: "${copia.name}" criada a partir de "${original.name}" (${original.formato} → chacreamento_aberto, ${original.project.name}, ${original.project.municipio})`);
}

/**
 * Pedido do Fernando (08/11/2026): a cópia "Sitio Primavera (Chacreamento Aberto)" virou Condomínio Urbano e, na
 * verdade, é Chacreamento Condomínio: passa a ser Chacreamento Condomínio, sem mudar os números (planilha, opções e
 * textos ficam). Só ela, se não estiver bloqueada; o nome troca o sufixo. Sem mexer na data de alteração; descarta o
 * PDF guardado. Depois de trocada, rodar de novo não acha mais nada.
 */
async function primaveraParaChacreamentoCondominio() {
  const p = await db.proposal.findFirst({
    where: {
      deletedAt: null, lockedAt: null, project: { municipio: { contains: "Isabel", mode: "insensitive" } },
      OR: [
        { formato: "condominio_urbano", name: { endsWith: " (Condomínio Urbano)" } },
        { formato: "chacreamento_aberto", name: { endsWith: " (Chacreamento Aberto)" } },
      ],
    },
  });
  if (!p) return;
  const versao = await db.formatoVersion.findFirst({ where: { templateId: p.templateId, formato: "chacreamento_condominio" }, orderBy: { createdAt: "desc" } });
  if (!versao) return console.log("Primavera → Chacreamento Condomínio: o template não tem o Chacreamento Condomínio");
  const nome = p.name.replace(/ \((Condomínio Urbano|Chacreamento Aberto)\)$/, " (Chacreamento Condomínio)");
  await db.$executeRaw`
    UPDATE "Proposal" SET "formato" = 'chacreamento_condominio', "formatoVersionId" = ${versao.id}, "name" = ${nome}, "pdfKey" = NULL
    WHERE "id" = ${p.id}`;
  console.log(`Primavera → Chacreamento Condomínio: "${p.name}" agora é "${nome}" (${p.formato} → chacreamento_condominio)`);
}

/**
 * Pedido do Fernando (12/11/2026): a proposta "Valinhos Club" (Condomínio Urbano) é, na verdade, Loteamento Aberto
 * e passa a se chamar "Chácaras Contenda", sem mudar os números (planilha, opções e textos ficam). Só ela, se não
 * estiver bloqueada e se houver uma só com esse nome. Sem mexer na data de alteração; descarta o PDF guardado.
 * Depois de trocada, rodar de novo não acha mais nada.
 */
async function valinhosParaLoteamentoAberto() {
  const ps = await db.proposal.findMany({ where: { deletedAt: null, lockedAt: null, name: "Valinhos Club", formato: "condominio_urbano" } });
  if (ps.length !== 1) return ps.length && console.log(`Valinhos → Loteamento Aberto: ${ps.length} propostas com esse nome, nada mudou`);
  const p = ps[0];
  const versao = await db.formatoVersion.findFirst({ where: { templateId: p.templateId, formato: "loteamento_aberto" }, orderBy: { createdAt: "desc" } });
  if (!versao) return console.log("Valinhos → Loteamento Aberto: o template não tem o Loteamento Aberto");
  await db.$executeRaw`
    UPDATE "Proposal" SET "formato" = 'loteamento_aberto', "formatoVersionId" = ${versao.id}, "name" = 'Chácaras Contenda', "pdfKey" = NULL
    WHERE "id" = ${p.id}`;
  console.log(`Valinhos → Loteamento Aberto: "${p.name}" agora é "Chácaras Contenda" (condominio_urbano → loteamento_aberto)`);
}

/**
 * Pedido do Fernando (13/11/2026): todos os tipos do template com todas as benfeitorias que existem em algum
 * deles, sem repetir (lib/benfeitorias.ts); na proposta se retira o que não vale. Nos templates: versão nova de
 * cada tipo. Nas propostas não bloqueadas: as que estão na versão mais recente passam para a nova (só muda isso);
 * as presas numa versão anterior ganham os itens que faltam como acrescentados na proposta. Itens retirados antes
 * na proposta voltam (depois se retira de novo o que não vale). Descarta o PDF guardado. Uma vez só: o tipo que já
 * tem versão depois do pedido não é mexido de novo.
 */
async function todasAsBenfeitoriasEmTodos() {
  const PEDIDO = new Date("2026-11-13T03:04:00Z"); // antes das versões novas (03:04:29): o passo não roda de novo
  // começa pelo tipo com a lista mais completa; os outros acrescentam o que falta
  const ORDEM = ["chacreamento_condominio", "condominio_urbano", "loteamento_aberto", "chacreamento_aberto", "chacreamento_condominio_infra", "chacreamento_aberto_infra"] as const;
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    const antes = await Promise.all(ORDEM.map((f) => db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f, createdAt: { lt: PEDIDO } }, orderBy: { createdAt: "desc" } })));
    const conteudos = ORDEM.map((f, n) => (antes[n] ? parseContent(antes[n]!.content, f) : null));
    const u = uniaoBenfeitorias(conteudos.filter((c) => c !== null).map((c) => ({ itens: c!.benfeitorias, ov: c!.overrides })));
    if (!u.length) continue;
    for (const [n, f] of ORDEM.entries()) {
      const v = antes[n], c = conteudos[n];
      const ultima = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!v || !c || !ultima || ultima.id !== v.id) continue; // sem versão ou já mexido depois do pedido
      const nova = await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: { ...c, benfeitorias: listaCompleta(u, c.benfeitorias, c.overrides) } as object } });
      console.log(`Benfeitorias: template ${c.label} com ${u.length} itens (antes ${c.benfeitorias.length})`);
      const ps = await db.proposal.findMany({ where: { templateId: t.id, formato: f, lockedAt: null, deletedAt: null } });
      let mudaram = 0;
      for (const p of ps) {
        const ov = (p.overrides ?? {}) as Record<string, unknown>;
        const diff = (ov["lista.benfeitorias"] ?? {}) as { added?: { id: string; texto: string; emoji?: string }[]; removed?: string[] };
        if (!p.formatoVersionId || p.formatoVersionId === v.id) {
          // mesma versão (ou sem versão fixa, que mostra a mais recente): passa para a nova; os acrescentados na proposta que agora estão no template saem do diff
          const added = (diff.added ?? []).filter((b) => doItem(u, b, ov) < 0);
          await db.$executeRaw`
            UPDATE "Proposal" SET "formatoVersionId" = ${nova.id}, "pdfKey" = NULL,
              "overrides" = jsonb_set(COALESCE("overrides", '{}'::jsonb), '{lista.benfeitorias}', ${JSON.stringify({ added, removed: [] })}::jsonb, true)
            WHERE "id" = ${p.id}`;
        } else {
          const pv = await db.formatoVersion.findUnique({ where: { id: p.formatoVersionId! } });
          if (!pv || pv.createdAt >= PEDIDO) continue;
          const pc = parseContent(pv.content, f);
          const ovTudo = { ...pc.overrides, ...ov };
          // versão anterior: tudo o que a proposta tem (template + acrescentados), sem retirar nada, e o que falta no fim
          const tem = aplicarDiff(pc.benfeitorias, { added: diff.added ?? [] });
          const ja = new Set(tem.map((b) => doItem(u, b, ovTudo)));
          const faltam = u.flatMap((x, i) => (ja.has(i) ? [] : [{ id: idUniao(i), texto: x.texto }]));
          await db.$executeRaw`
            UPDATE "Proposal" SET "pdfKey" = NULL,
              "overrides" = jsonb_set(COALESCE("overrides", '{}'::jsonb), '{lista.benfeitorias}', ${JSON.stringify({ added: [...(diff.added ?? []), ...faltam], removed: [] })}::jsonb, true)
            WHERE "id" = ${p.id}`;
        }
        mudaram++;
      }
      if (mudaram) console.log(`Benfeitorias: ${mudaram} proposta(s) não bloqueada(s) do tipo ${c.label} com todas`);
    }
    console.log(`Benfeitorias (lista única): ${u.map((x) => x.texto).join(" · ")}`);
  }
}

/**
 * Pedido do Fernando (13/11/2026): a benfeitoria "Espaço gourmet integrado com campo society (25×45, grama natural) e
 * vestiários" passa a ser "Campo society (25×45, grama natural) e vestiários" (o emoji fica). Nos templates: versão
 * nova de cada tipo que tem o item. Nas propostas não bloqueadas: as que estão na versão mais recente passam para a
 * nova, e todas ganham o texto novo no item (vale também onde o texto tinha sido editado). Descarta o PDF guardado.
 * Uma vez só: o tipo com versão depois do pedido não é mexido de novo.
 */
async function campoSocietyNasBenfeitorias() {
  const PEDIDO = new Date("2026-11-13T03:14:00Z");
  const NOVO = "Campo society (25×45, grama natural) e vestiários";
  const velho = (t: string) => /gourmet integrado com campo society/i.test(t);
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    for (const f of FORMATOS) {
      const v = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!v || v.createdAt >= PEDIDO) continue;
      const c = parseContent(v.content, f);
      const alvo = c.benfeitorias.filter((b) => velho(textoBf(b, c.overrides)));
      if (!alvo.length) continue;
      const overrides = { ...c.overrides };
      for (const b of alvo) delete overrides[`li.${b.id}.texto`];
      const benfeitorias = c.benfeitorias.map((b) => (alvo.includes(b) ? { ...b, texto: `${separarEmoji(b.texto).emoji ?? "⚽"} ${NOVO}` } : b));
      const nova = await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: { ...c, benfeitorias, overrides } as object } });
      console.log(`Campo society: template ${c.label}`);
      const ps = await db.proposal.findMany({ where: { templateId: t.id, formato: f, lockedAt: null, deletedAt: null } });
      let n = 0;
      for (const p of ps) {
        const ov = (p.overrides ?? {}) as Record<string, unknown>;
        const pv = !p.formatoVersionId || p.formatoVersionId === v.id ? v : await db.formatoVersion.findUnique({ where: { id: p.formatoVersionId } });
        if (!pv) continue;
        const pc = parseContent(pv.content, f);
        const itens = aplicarDiff(pc.benfeitorias, ov["lista.benfeitorias"]);
        const ids = itens.filter((b) => velho(textoBf(b, { ...pc.overrides, ...ov }))).map((b) => b.id);
        const mover = pv.id === v.id;
        if (!ids.length && !mover) continue;
        // texto novo por cima no item da proposta (o que estava escrito à mão nele também troca)
        const textos = JSON.stringify(Object.fromEntries(ids.map((id) => [`li.${id}.texto`, NOVO])));
        if (mover) await db.$executeRaw`UPDATE "Proposal" SET "formatoVersionId" = ${nova.id}, "pdfKey" = NULL, "overrides" = COALESCE("overrides", '{}'::jsonb) || ${textos}::jsonb WHERE "id" = ${p.id}`;
        else await db.$executeRaw`UPDATE "Proposal" SET "pdfKey" = NULL, "overrides" = COALESCE("overrides", '{}'::jsonb) || ${textos}::jsonb WHERE "id" = ${p.id}`;
        if (ids.length) n++;
      }
      if (n) console.log(`Campo society: ${n} proposta(s) não bloqueada(s) do tipo ${c.label}`);
    }
  }
}

/**
 * Pedido do Fernando (15/11/2026): o texto da primeira etapa mudou no template, mas o salvamento foi aplicado só nos
 * rascunhos (a lista vinha marcada só com eles). Faz o mesmo que salvar com todas marcadas: as propostas não
 * bloqueadas passam para a versão atual do seu tipo (o que foi mudado dentro de cada proposta continua valendo).
 * Uma vez só: o tipo salvo de novo depois do pedido não é mexido.
 */
async function naoBloqueadasNaVersaoAtual() {
  const PEDIDO = new Date("2026-11-15T03:30:00Z");
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    for (const f of FORMATOS) {
      const v = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!v || v.createdAt >= PEDIDO) continue;
      const ps = await db.proposal.findMany({
        where: { templateId: t.id, formato: f, lockedAt: null, deletedAt: null, NOT: { formatoVersionId: v.id } },
        select: { id: true, name: true, overrides: true },
      });
      for (const p of ps) {
        await db.$executeRaw`UPDATE "Proposal" SET "formatoVersionId" = ${v.id}, "pdfKey" = NULL WHERE "id" = ${p.id}`;
        const proprio = "txt.e1t2" in ((p.overrides ?? {}) as Record<string, unknown>);
        console.log(`Versão atual do template: ${p.name} (${f})${proprio ? " · texto da primeira etapa editado na própria proposta (continua o dela)" : ""}`);
      }
    }
  }
}

/** Só informa no log do deploy quais propostas estão bloqueadas e desde quando (para conferir o congelamento) */
async function listarBloqueadas() {
  const lista = await db.proposal.findMany({
    where: { lockedAt: { not: null }, deletedAt: null },
    select: { name: true, status: true, lockedAt: true, lockedBy: true, project: { select: { name: true } } },
    orderBy: { lockedAt: "asc" },
  });
  for (const p of lista) console.log(`Bloqueada: ${p.name} (${p.project.name}) · ${p.status} · desde ${p.lockedAt!.toISOString()} por ${p.lockedBy ?? "?"}`);
}

/**
 * Pedido do Fernando (03/11/2026): o custo das obras na proposta passa a ser sobre a área aproveitável menos a
 * área dos lotes da 1ª etapa, com os nomes embaixo dos números ("Área aproveitável − primeira etapa" ×
 * "Valor m² infraestrutura"). Todas as propostas menos as bloqueadas, que seguem como foram enviadas.
 * Só acrescenta a marca, sem mexer na data de alteração, e descarta o PDF guardado (sai de novo com a conta nova).
 * Rodar de novo não marca as que já têm.
 */
async function obrasSemEtapa1EmTodas() {
  const n = await db.$executeRaw`
    UPDATE "Proposal" SET "inputs" = '{"obrasSemEtapa1": true}'::jsonb || COALESCE("inputs", '{}'::jsonb), "pdfKey" = NULL
    WHERE "lockedAt" IS NULL AND NOT (COALESCE("inputs", '{}'::jsonb) ? 'obrasSemEtapa1')`;
  if (n) console.log(`Obras sem a área da 1ª etapa em ${n} proposta(s) não bloqueada(s)`);
}

/**
 * Pedido do Fernando (06/11/2026): recebimentos da 1ª etapa (entrada, multiplicador e anos) com o botão "Copiar da
 * Planilha Geral", como o reajuste: ligado copia da gleba geral, desligado usa os da etapa. Todas as propostas menos
 * as bloqueadas, que seguem como foram enviadas. Só acrescenta a marca, sem mexer na data de alteração, e descarta o
 * PDF guardado. Rodar de novo não marca as que já têm.
 */
async function recebimentosE1CopiaEmTodas() {
  const n = await db.$executeRaw`
    UPDATE "Proposal" SET "inputs" = '{"recebE1Copia": true}'::jsonb || COALESCE("inputs", '{}'::jsonb), "pdfKey" = NULL
    WHERE "lockedAt" IS NULL AND NOT (COALESCE("inputs", '{}'::jsonb) ? 'recebE1Copia')`;
  if (n) console.log(`Recebimentos da 1ª etapa com "Copiar da Planilha Geral" em ${n} proposta(s) não bloqueada(s)`);
}

/**
 * Pedido do Fernando (06/11/2026): o comprimento do lote da 1ª etapa veio de metragem ÷ frente (500 ÷ 12,30 =
 * 40,6504…) e foi gravado arredondado (40,65): o lote ficava 499,995 m² e o valor do lote R$ 1,50 a menos. Volta ao
 * comprimento exato quando frente × comprimento erra a metragem por menos de 0,01 m². Menos nas bloqueadas, sem
 * mexer na data de alteração; descarta o PDF guardado. Rodar de novo não acha mais nada.
 */
async function comprimentoE1Exato() {
  const lista = await db.$queryRaw<{ id: string; inputs: Record<string, unknown> }[]>`
    SELECT "id", "inputs" FROM "Proposal" WHERE "lockedAt" IS NULL AND ("inputs"->>'compLoteE1') IS NOT NULL`;
  const num = (x: unknown) => (typeof x === "number" && x > 0 ? x : null);
  let n = 0;
  for (const p of lista) {
    const i = p.inputs;
    const comp = num(i.compLoteE1), frente = num(i.frenteE1) ?? num(i.frenteLote), lote = num(i.loteEtapa1) ?? num(i.metragemLote);
    if (!comp || !frente || !lote) continue;
    const erro = Math.abs(frente * comp - lote);
    if (erro < 1e-9 || erro >= 0.01) continue;
    await db.$executeRaw`
      UPDATE "Proposal" SET "inputs" = jsonb_set("inputs", '{compLoteE1}', to_jsonb(${lote / frente}::float8)), "pdfKey" = NULL
      WHERE "id" = ${p.id}`;
    n++;
  }
  if (n) console.log(`Comprimento do lote da 1ª etapa exato (sem arredondar) em ${n} proposta(s) não bloqueada(s)`);
}

/**
 * Pedido do Fernando (02/11/2026): o % da 1ª etapa na proposta passa a ser sobre a área total do terreno,
 * menos nas propostas já enviadas ou bloqueadas até a mudança: nelas fica sobre a área aproveitável,
 * como o cliente recebeu (marca e1PctAproveitavel nos dados da planilha). Só olha o que aconteceu antes
 * do corte, então rodar de novo não marca proposta enviada depois.
 */
/**
 * Pedido do Fernando (02/11/2026): testar a planilha nova (JBL_Planilha(+)Infra, 01/11/2026) numa cópia da
 * proposta de São Francisco, sem mexer em nenhuma outra. A cópia (rascunho, link novo) ganha a marca
 * planilhaNova: custo das obras pelo orçamento item a item com os preços da região e o campo do investidor.
 * A original não muda. Roda uma vez só: se já existe uma proposta com a marca (mesmo apagada), não faz nada.
 */
async function testePlanilhaNovaSaoFrancisco() {
  const [{ n }] = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM "Proposal" WHERE "inputs" ? 'planilhaNova'`;
  if (n > 0) return;
  const projetos = await db.project.findMany({
    where: { deletedAt: null, name: { contains: "Francisco", mode: "insensitive" } },
    orderBy: { updatedAt: "desc" },
  });
  const ids = projetos.map((p) => p.id);
  const original = await db.proposal.findFirst({
    where: { deletedAt: null, OR: [{ projectId: { in: ids } }, { name: { contains: "Francisco", mode: "insensitive" } }] },
    orderBy: { updatedAt: "desc" },
    include: { project: true },
  });
  if (!original) return console.log("Teste da planilha nova: nenhuma proposta de São Francisco encontrada");
  const { e1PctAproveitavel: _antiga, ...inputs } = (original.inputs ?? {}) as Record<string, unknown>;
  const copia = await db.proposal.create({
    data: {
      projectId: original.projectId,
      templateId: original.templateId,
      formato: original.formato,
      formatoVersionId: original.formatoVersionId,
      name: `${original.name} (planilha nova)`,
      ownerName: original.ownerName,
      ownerPhone: original.ownerPhone,
      inputs: { ...inputs, planilhaNova: true, regiao: regiaoDaUf(original.project.uf) },
      options: original.options ?? {},
      overrides: original.overrides ?? {},
      publicToken: newToken(),
      createdById: original.createdById,
    },
  });
  console.log(`Teste da planilha nova: "${copia.name}" criada a partir de "${original.name}" (${original.project.name}, ${original.project.uf ?? "sem UF"} → ${regiaoDaUf(original.project.uf)})`);
}

/**
 * Pedidos do Fernando: a planilha nova (orçamento das obras pela região, investidor) vale nos rascunhos e nas
 * propostas novas (03/11/2026) e depois em todas, enviadas inclusive, menos as bloqueadas (03/11/2026).
 * Só acrescenta a marca e a região do estado do loteamento, sem mexer na data de alteração.
 */
async function planilhaNovaEmTodas() {
  const lista = await db.$queryRaw<{ id: string; uf: string | null }[]>`
    SELECT p."id", pr."uf" FROM "Proposal" p JOIN "Project" pr ON pr."id" = p."projectId"
    WHERE p."lockedAt" IS NULL AND NOT (p."inputs" ? 'planilhaNova')`;
  for (const r of lista) {
    const marca = JSON.stringify({ planilhaNova: true, regiao: regiaoDaUf(r.uf) });
    await db.$executeRaw`UPDATE "Proposal" SET "inputs" = ${marca}::jsonb || "inputs" WHERE "id" = ${r.id}`;
  }
  if (lista.length) console.log(`Planilha nova ligada em ${lista.length} proposta(s) não bloqueada(s)`);
}

/**
 * Pedido do Fernando (03/11/2026): nos templates do Chacreamento Aberto e do Chacreamento Condomínio, o
 * "Dissipador de drenagem" sai de "A projetar" e fica com 1 un. (como nos tipos urbanos), para o exemplo.
 * Cria uma versão nova do tipo (como o editor de templates); as propostas não mudam. Uma vez só: versões
 * salvas depois do pedido ficam como estiverem.
 */
async function dissipadorNosChacreamentos() {
  const PEDIDO = new Date("2026-11-03T04:00:00Z");
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    for (const f of ["chacreamento_aberto", "chacreamento_condominio"] as const) {
      const v = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!v || v.createdAt >= PEDIDO) continue;
      const c = parseContent(v.content, f);
      const umDissipador = (i: ObraItem): ObraItem =>
        /dissipador/i.test(i.obra) && i.qtd.kind === "projetar" ? { ...i, qtd: { kind: "fixa", text: "1 un." } } : i;
      const infra = c.infra.map(umDissipador), complementar = c.complementar.map(umDissipador);
      if (infra.every((x, n) => x === c.infra[n]) && complementar.every((x, n) => x === c.complementar[n])) continue;
      await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: { ...c, infra, complementar } as object } });
      console.log(`Dissipador de drenagem com 1 un. no template ${c.label}`);
    }
  }
}

/**
 * Pedido do Marcelo (03/11/2026): no Chacreamento Aberto e no Chacreamento Condomínio, o "Esgotamento sanitário:
 * biodigestor ou fossa" sai de "A projetar" e fica com a quantidade de lotes (um por chácara, como as árvores).
 * Versão nova do tipo; as propostas não mudam. Versões salvas depois do pedido ficam como estiverem.
 */
async function biodigestorPorLoteNosChacreamentos() {
  const PEDIDO = new Date("2026-11-03T12:00:00Z");
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    for (const f of ["chacreamento_aberto", "chacreamento_condominio"] as const) {
      const v = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!v || v.createdAt >= PEDIDO) continue;
      const c = parseContent(v.content, f);
      const porLote = (i: ObraItem): ObraItem =>
        /biodigestor|fossa/i.test(i.obra) && i.qtd.kind === "projetar" ? { ...i, qtd: { kind: "calc", key: "arvores" } } : i;
      const infra = c.infra.map(porLote), complementar = c.complementar.map(porLote);
      if (infra.every((x, n) => x === c.infra[n]) && complementar.every((x, n) => x === c.complementar[n])) continue;
      await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: { ...c, infra, complementar } as object } });
      console.log(`Biodigestor com a quantidade de lotes no template ${c.label}`);
    }
  }
}

async function pctDaEtapaSobreAproveitavelNasEnviadas() {
  const CORTE = new Date("2026-11-02T06:00:00Z");
  // SQL direto: só acrescenta a marca, sem mexer na data de alteração da proposta
  const n = await db.$executeRaw`
    UPDATE "Proposal" SET "inputs" = "inputs" || '{"e1PctAproveitavel": true}'::jsonb
    WHERE "createdAt" < ${CORTE}
      AND NOT ("inputs" ? 'e1PctAproveitavel')
      AND "lockedAt" < ${CORTE}`;
  if (n) console.log(`% da 1ª etapa sobre a área aproveitável mantido em ${n} proposta(s) bloqueada(s)`);
  // Pedido do Fernando (03/11/2026): em todas as outras (enviadas inclusive, menos as bloqueadas) a 1ª etapa
  // passa a ser sobre a área total do terreno, na planilha e no texto da proposta
  const m = await db.$executeRaw`
    UPDATE "Proposal" SET "inputs" = "inputs" - 'e1PctAproveitavel'
    WHERE "lockedAt" IS NULL AND "inputs" ? 'e1PctAproveitavel'`;
  if (m) console.log(`1ª etapa sobre a área total do terreno em ${m} proposta(s) não bloqueada(s)`);
}

/**
 * Pedido do Fernando (01/11/2026): dois tipos novos de loteamento.
 * - Chacreamento Aberto Infra+: obras e benfeitorias do Loteamento Aberto Urbano; lei, modelo e tamanhos do Chacreamento Aberto.
 * - Chacreamento Condomínio Infra+: obras e benfeitorias do Condomínio Urbano; lei, modelo e tamanhos do Chacreamento Condomínio.
 * Copiados das versões atuais do template, com os textos já editados; os textos compartilhados são os de hoje
 * (os mesmos dos outros tipos). Depois cada tipo é editado à parte. Roda uma vez só: se o tipo já tem versão, não faz nada.
 */
async function tiposInfraMais() {
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    const faltam: (keyof typeof INFRA_MAIS)[] = [];
    for (const k of Object.keys(INFRA_MAIS) as (keyof typeof INFRA_MAIS)[]) {
      if (!(await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: k } }))) faltam.push(k);
    }
    if (!faltam.length) continue;
    const antigos = FORMATOS.filter((f) => !(f in INFRA_MAIS));
    const versoes = [];
    for (const f of antigos) {
      const v = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (v) versoes.push({ formato: f as FormatoKey, content: parseContent(v.content, f), createdAt: v.createdAt });
    }
    if (versoes.length !== antigos.length) continue; // template incompleto: o laço do main cria com as listas iniciais
    const m = mesclarComum(versoes);
    for (const k of faltam) {
      const { label, obrasDe, leiDe } = INFRA_MAIS[k];
      const content = juntar(m.comum, infraMais(label, m.tipos[obrasDe], m.tipos[leiDe]));
      await db.formatoVersion.create({ data: { templateId: t.id, formato: k, content: content as object } });
      console.log(`Tipo novo: ${label} (obras de ${obrasDe}, lei de ${leiDe}) · ${content.infra.length} obras, ${content.complementar.length} complementares, ${content.benfeitorias.length} benfeitorias`);
    }
  }
}

/**
 * Pedido da equipe (28/10/2026): no template, o chacreamento em condomínio fica com as mesmas obras
 * (infraestrutura e infraestrutura complementar) do chacreamento aberto, com os textos de lá; as
 * obras que eram dele saem. O aberto não muda, nem as benfeitorias e o resto do condomínio.
 * Como no "Salvar" do template, só os rascunhos que estavam na versão atual passam para a nova;
 * as propostas já enviadas ficam como estão. Roda uma vez só: se o condomínio já tem versão
 * depois do pedido (esta troca ou uma edição no editor), não faz nada.
 */
async function obrasDoChacreamentoAbertoNoCondominio() {
  const PEDIDO = new Date("2026-10-29T00:16:00Z");
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    const ultima = (f: string) => db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
    const [vAb, vCc] = [await ultima("chacreamento_aberto"), await ultima("chacreamento_condominio")];
    if (!vAb || !vCc || vCc.createdAt >= PEDIDO) continue;
    const ab = parseContent(vAb.content, "chacreamento_aberto");
    const content = trocarObras(ab, parseContent(vCc.content, "chacreamento_condominio"));
    const v = await db.formatoVersion.create({ data: { templateId: t.id, formato: "chacreamento_condominio", content: content as object } });
    const n = await db.proposal.updateMany({
      where: { templateId: t.id, formato: "chacreamento_condominio", formatoVersionId: vCc.id, status: "rascunho" },
      data: { formatoVersionId: v.id },
    });
    console.log(`Chacreamento condomínio com as obras do aberto: ${ab.infra.length} de infraestrutura, ${ab.complementar.length} complementares · ${n.count} rascunho(s)`);
  }
}

/**
 * A sede da JBL na carta e na minuta é a matriz em Barueri (antes era a de São Paulo).
 * Minutas ainda em revisão (não enviadas) que já tinham sido abertas/editadas: troca o endereço.
 */
async function minutasComSedeEmBarueri() {
  const SP = "Rua Ribeirão Claro, 655 – Bairro: Vila Olímpia, São Paulo/SP – CEP: 04549-060";
  const BARUERI = "Matriz - Alameda Rio Negro, n.º 503, Cj. 2011 - 20º Andar - Alphaville Empresarial - Barueri/SP";
  const cartas = await db.intentLetter.findMany({ where: { minutaStatus: "revisao", minutaHtml: { contains: SP } }, select: { id: true, minutaHtml: true } });
  for (const c of cartas) await db.intentLetter.update({ where: { id: c.id }, data: { minutaHtml: c.minutaHtml!.split(SP).join(BARUERI) } });
  if (cartas.length) console.log(`Minutas com a sede em Barueri: ${cartas.length}`);
}

/** Pedido da equipe (28/10/2026): celular digitado com um dígito a mais na carta JBL-2026-98F118 */
async function celularDoMarceloCorrigido() {
  const c = await db.intentLetter.findUnique({ where: { protocolo: "JBL-2026-98F118" }, select: { id: true, data: true } });
  const d = (c?.data ?? null) as { proprietario?: Record<string, string> } | null;
  if (!c || !d?.proprietario || d.proprietario.telefone?.replace(/\D/g, "") !== "119040091744") return;
  await db.intentLetter.update({ where: { id: c.id }, data: { data: { ...d, proprietario: { ...d.proprietario, telefone: "11940091744" } } } });
  console.log("Celular corrigido na carta JBL-2026-98F118");
}

/**
 * Pedido da equipe (28/10/2026): a proposta da Bruna no Rancho Fundo volta a ficar como se ela
 * não tivesse mandado nada. Apaga as cartas (e o documento na Autentique, se houver), os registros
 * de envio e devolve o status. Só o que ela mandou até agora: uma carta nova continua valendo.
 */
async function cartaDaBrunaDesfeita() {
  const ATE = new Date("2026-10-28T05:00:00Z");
  const propostas = await db.proposal.findMany({
    where: { project: { name: { contains: "Rancho Fundo", mode: "insensitive" } }, OR: [{ ownerName: { contains: "Bruna", mode: "insensitive" } }, { name: { contains: "Bruna", mode: "insensitive" } }] },
    select: { id: true, name: true, status: true, firstViewedAt: true, letters: { where: { createdAt: { lt: ATE } }, select: { id: true, autentiqueId: true } } },
  });
  for (const p of propostas) {
    if (!p.letters.length && p.status !== "carta_recebida") continue;
    for (const l of p.letters) {
      if (l.autentiqueId && process.env.AUTENTIQUE_TOKEN) {
        await fetch("https://api.autentique.com.br/v2/graphql", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.AUTENTIQUE_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ query: `mutation { deleteDocument(id: "${l.autentiqueId.replace(/[^A-Za-z0-9_-]/g, "")}") }` }),
        }).catch(() => {});
      }
    }
    const cartas = await db.intentLetter.deleteMany({ where: { id: { in: p.letters.map((l) => l.id) } } });
    const eventos = await db.proposalEvent.deleteMany({ where: { proposalId: p.id, type: { in: ["letter", "letter_start", "letter_signed"] }, createdAt: { lt: ATE } } });
    if (p.status === "carta_recebida") await db.proposal.update({ where: { id: p.id }, data: { status: p.firstViewedAt ? "aberta" : "enviada" } });
    console.log(`Carta desfeita: proposta "${p.name}" (${cartas.count} carta(s), ${eventos.count} registro(s))`);
  }
}

/**
 * Carta de intenção com os dados da empresa do modelo oficial (CNPJ, sede na Vila Olímpia e o
 * sócio administrador). Minutas em revisão que já foram editadas: troca só o trecho da JBL e a
 * assinatura (as edições continuam). As já enviadas para assinatura não mudam. Roda uma vez só.
 */
async function minutasComDadosNovosDaJbl() {
  const ANTIGO = ", com sede jurídica na Alameda Rio Negro, n.º 503, Cj. 2011, 20º andar – Alphaville Empresarial, Barueri/SP, representada neste ato por seu sócio administrador, doravante ";
  const NOVO =
    ", inscrita no CNPJ sob n.º 58.521.773/0001-01, com sede jurídica na Rua Ribeirão Claro, 655 – Bairro: Vila Olímpia, São Paulo/SP – CEP: 04549-060, representada neste ato pelo sócio administrador, Felipe Stampini Oliveira Lopes, brasileiro, solteiro, engenheiro civil, portador do CPF: n.º 104.945.466-97 e n.º do documento de identidade: CNH: n.º 05625886555 - Órgão Emissor: SNT/MG, nascido em 20/9/1993, natural da cidade de Visconde do Rio Branco/MG, doravante ";
  const ASSIN = "<strong>JBL Incorporadora Urbanismo e Empreendimentos Ltda</strong></div>";
  const cartas = await db.intentLetter.findMany({ where: { minutaStatus: "revisao", minutaHtml: { contains: "Alameda Rio Negro" } }, select: { id: true, minutaHtml: true } });
  for (const c of cartas) {
    const html = c.minutaHtml!.split(ANTIGO).join(NOVO).split(ASSIN).join("<strong>JBL Incorporadora Urbanismo e Empreendimentos Ltda</strong><br><small>CNPJ sob n.º 58.521.773/0001-01</small></div>");
    await db.intentLetter.update({ where: { id: c.id }, data: { minutaHtml: html } });
  }
  if (cartas.length) console.log(`Minutas com os dados novos da JBL: ${cartas.length}`);
}

/**
 * A planilha nova (JBL Planilha Infla, 2026) vira a regra em todos os tipos de loteamento:
 * marca a versão atual de cada tipo com as fórmulas de 2026 e passa a calcular os itens que
 * ela calcula e estavam "A projetar" (calçadas, reservatório, casa química, rede de drenagem,
 * poços de visita, bocas de lobo, bigode). A ligação de esgoto passa a ter a conta própria
 * (rua + 4 m por lote). Os textos não mudam. Leva todas as propostas do tipo para a versão
 * nova (o que foi ajustado em cada proposta continua por cima). Roda uma vez só.
 */
async function planilha2026EmTodos() {
  const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/<[^>]+>/g, " ");
  const REGRAS: [RegExp, QtdCalcKey][] = [
    [/^\s*calcadas/, "calcadas"],
    [/reservatorio de agua/, "reservatorio"],
    [/casa quimica/, "casaQuimica"],
    [/rede de drenagem/, "drenagem"],
    [/pocos? de visita/, "pocosVisita"],
    [/boca de lobo/, "bocaLobo"],
    [/bigode/, "bigode"],
  ];
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    for (const f of FORMATOS) {
      const atual = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!atual) continue;
      const marcado = (atual.content as { planilha?: unknown } | null)?.planilha === "2026";
      const c = parseContent(atual.content, f);
      const trocados: string[] = [];
      const ajustar = <T extends { id: string; obra: string; qtd: { kind: string; key?: string; label?: string } }>(itens: T[]) =>
        itens.map((it) => {
          const ov = c.overrides[`li.${it.id}.obra`];
          const nome = sem(typeof ov === "string" ? ov.replace(/^html:/, "") : it.obra);
          if (it.qtd.kind === "calc" && it.qtd.key === "ligacoes" && /esgoto/.test(nome) && !/agua/.test(nome)) {
            trocados.push(`${it.obra} → ligacoesEsgoto`);
            return { ...it, qtd: { kind: "calc", key: "ligacoesEsgoto" } };
          }
          if (it.qtd.kind !== "projetar" || it.qtd.label) return it;
          const regra = REGRAS.find(([re]) => re.test(nome));
          if (!regra) return it;
          trocados.push(`${it.obra} → ${regra[1]}`);
          return { ...it, qtd: { kind: "calc", key: regra[1] } };
        });
      const infra = ajustar(c.infra);
      const complementar = ajustar(c.complementar);
      if (marcado && !trocados.length) continue;
      const v = await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: { ...c, planilha: "2026", infra, complementar } as object } });
      const n = await db.proposal.updateMany({ where: { templateId: t.id, formato: f }, data: { formatoVersionId: v.id } });
      console.log(`Planilha 2026 (${f}): ${trocados.join("; ") || "nenhum item convertido"} · ${n.count} proposta(s)`);
    }
  }
}

/**
 * Chacreamento aberto passa a usar as fórmulas de obra da planilha nova (JBL Planilha Infla, 2026):
 * rede elétrica = comprimento das vias, ligação de água = (rua + 3) × lotes, calçadas = vias − rua,
 * reservatório = 1 a cada 100 lotes, casa química = 1. Calçadas, reservatório e casa química, que
 * estavam "A projetar", passam a ser calculados. Só este tipo de loteamento. Roda uma vez só.
 */
async function planilha2026NoChacreamentoAberto() {
  const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/<[^>]+>/g, " ");
  const REGRAS: [RegExp, "calcadas" | "reservatorio" | "casaQuimica"][] = [
    [/^calcadas/, "calcadas"],
    [/reservatorio de agua/, "reservatorio"],
    [/casa quimica/, "casaQuimica"],
  ];
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    const atual = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: "chacreamento_aberto" }, orderBy: { createdAt: "desc" } });
    if (!atual) continue;
    const c = parseContent(atual.content, "chacreamento_aberto");
    if (c.planilha === "2026") continue;
    const trocados: string[] = [];
    const ajustar = <T extends { id: string; obra: string; qtd: { kind: string; label?: string } }>(itens: T[]) =>
      itens.map((it) => {
        if (it.qtd.kind !== "projetar" || it.qtd.label) return it;
        const ov = c.overrides[`li.${it.id}.obra`];
        const nome = sem(typeof ov === "string" ? ov.replace(/^html:/, "") : it.obra);
        const regra = REGRAS.find(([re]) => re.test(nome));
        if (!regra) return it;
        trocados.push(`${it.obra} → ${regra[1]}`);
        return { ...it, qtd: { kind: "calc", key: regra[1] } };
      });
    const content = { ...c, planilha: "2026", infra: ajustar(c.infra), complementar: ajustar(c.complementar) };
    const v = await db.formatoVersion.create({ data: { templateId: t.id, formato: "chacreamento_aberto", content: content as object } });
    const n = await db.proposal.updateMany({ where: { templateId: t.id, formato: "chacreamento_aberto" }, data: { formatoVersionId: v.id } });
    console.log(`Chacreamento aberto com a planilha 2026: ${trocados.join("; ") || "nenhum item convertido"} · ${n.count} proposta(s)`);
  }
}

/**
 * Itens de obra que estavam "A projetar", mas que a aba Custo da planilha calcula pelos dados
 * do parcelamento: passam a ser calculados (em todos os tipos de loteamento). Os outros itens
 * (poço, reservatório, drenagem, construção civil…) continuam "A projetar": a planilha não tem
 * conta para eles. Cria uma versão nova do template de cada tipo que mudou e leva todas as
 * propostas desse tipo para ela (o que foi ajustado em cada proposta continua por cima).
 * Roda uma vez só: depois de convertidos, não há mais o que trocar.
 */
async function infraPelaPlanilha() {
  const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/<[^>]+>/g, " ");
  const REGRAS: [RegExp, "logradouros" | "rede" | "ligacoes" | "eletrica" | "arvores"][] = [
    [/abertura de logradouros/, "logradouros"], // F57: área das ruas
    [/pavimentac/, "logradouros"], // F57
    [/rede principal de (agua|esgoto)/, "rede"], // F58: comprimento das vias
    [/ligac(ao|oes)( de)?( rede)?( de)? (agua|esgoto)/, "ligacoes"], // F59
    [/rede eletrica/, "eletrica"], // F60
    [/plantio de arvores/, "arvores"], // O40: um por lote
  ];
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    for (const f of FORMATOS) {
      const atual = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (!atual) continue;
      const c = parseContent(atual.content, f);
      const trocados: string[] = [];
      const ajustar = <T extends { id: string; obra: string; qtd: { kind: string; label?: string } }>(itens: T[]) =>
        itens.map((it) => {
          if (it.qtd.kind !== "projetar" || it.qtd.label) return it;
          const ov = c.overrides[`li.${it.id}.obra`];
          const nome = sem(typeof ov === "string" ? ov.replace(/^html:/, "") : it.obra);
          const regra = REGRAS.find(([re]) => re.test(nome));
          if (!regra) return it;
          trocados.push(`${it.obra} → ${regra[1]}`);
          return { ...it, qtd: { kind: "calc", key: regra[1] } };
        });
      const infra = ajustar(c.infra);
      const complementar = ajustar(c.complementar);
      if (!trocados.length) continue;
      const v = await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: { ...c, infra, complementar } as object } });
      const n = await db.proposal.updateMany({ where: { templateId: t.id, formato: f }, data: { formatoVersionId: v.id } });
      console.log(`Obras pela planilha (${f}): ${trocados.join("; ")} · ${n.count} proposta(s)`);
    }
  }
}

/**
 * Chacreamento em condomínio: o item do muro passa a ter o texto do documento oficial,
 * em versão compacta. Só neste tipo de loteamento. Cria uma versão nova do template e
 * leva para ela as propostas que estavam na versão atual (as que estavam numa versão
 * anterior continuam nela, com o aviso de template desatualizado). Roda uma vez só:
 * se o texto novo já estiver lá, não faz nada.
 */
async function muroDoChacreamentoCondominio() {
  const NOVO = "Muro frontal imponente de alvenaria (pilares em relevo e chapéus de concreto) e portões de ferro estilo colonial";
  const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/<[^>]+>/g, " ");
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    const atual = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: "chacreamento_condominio" }, orderBy: { createdAt: "desc" } });
    if (!atual) continue;
    const c = parseContent(atual.content, "chacreamento_condominio");
    const textoDe = (b: { id: string; texto: string }) => {
      const ov = c.overrides[`li.${b.id}.texto`];
      return typeof ov === "string" ? ov.replace(/^html:/, "") : b.texto;
    };
    const item = c.benfeitorias.find((b) => /muro frontal/.test(sem(textoDe(b))));
    if (!item || /pilares em relevo/.test(sem(textoDe(item)))) continue;
    // o emoji continua o do item (fica à parte do texto)
    const emoji = item.emoji ?? separarEmoji(item.texto).emoji ?? undefined;
    const content = {
      ...c,
      benfeitorias: c.benfeitorias.map((b) => (b.id === item.id ? { ...b, texto: NOVO, ...(emoji ? { emoji } : {}) } : b)),
      overrides: { ...c.overrides, [`li.${item.id}.texto`]: NOVO },
    };
    const v = await db.formatoVersion.create({ data: { templateId: t.id, formato: "chacreamento_condominio", content: content as object } });
    const n = await db.proposal.updateMany({ where: { templateId: t.id, formato: "chacreamento_condominio", formatoVersionId: atual.id }, data: { formatoVersionId: v.id } });
    console.log(`Chacreamento condomínio: texto do muro atualizado (versão ${v.id}, ${n.count} proposta(s))`);
  }
}

/**
 * Textos compartilhados entre os tipos de loteamento. Antes cada formato tinha os seus;
 * agora só listas, lei e padrões mudam por tipo. Quando as versões mais recentes dos 4
 * formatos têm textos diferentes, junta tudo (o alterado em um vale para todos; no mesmo
 * texto alterado em dois formatos, vale o mais recente), cria uma versão nova de cada
 * formato e coloca todas as propostas nela. Os textos personalizados de cada proposta
 * continuam por cima. Nada é apagado: as versões antigas ficam guardadas.
 */
async function unificarTextos() {
  const templates = await db.template.findMany({ where: { key: "jbl-padrao" } });
  for (const t of templates) {
    const versoes = [];
    for (const f of FORMATOS) {
      const v = await db.formatoVersion.findFirst({ where: { templateId: t.id, formato: f }, orderBy: { createdAt: "desc" } });
      if (v) versoes.push({ formato: f, content: parseContent(v.content, f), createdAt: v.createdAt });
    }
    if (versoes.length !== FORMATOS.length) continue;
    const m = mesclarComum(versoes);
    if (m.iguais) continue;

    for (const f of FORMATOS) {
      const content = { ...juntar(m.comum, m.tipos[f]), ...(m.conflitos.length ? { conflitos: m.conflitos } : {}) };
      const v = await db.formatoVersion.create({ data: { templateId: t.id, formato: f, content: content as object } });
      const n = await db.proposal.updateMany({ where: { templateId: t.id, formato: f }, data: { formatoVersionId: v.id } });
      console.log(`Textos unificados: ${f} → versão ${v.id} (${n.count} proposta(s))`);
    }
    console.log(`Template "${t.name}": ${Object.keys(m.comum.overrides).length} texto(s) compartilhado(s), ${m.conflitos.length} diferente(s) entre os tipos`);
    for (const c of m.conflitos) console.log(`  ${c.k}: valeu o de ${c.escolhido} (havia em ${c.opcoes.map((o) => o.formato).join(", ")})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
