import { notFound } from "next/navigation";
import Shell from "@/components/shell/Shell";
import type { NavItem } from "@/components/shell/SideNav";
import { ETAPAS, lerChecklist, nomeEtapa, progresso, tituloArea, validarDocumentos } from "@/lib/captacao";
import { buscarArea } from "@/lib/captacao-db";
import { respostasDosPassos } from "@/lib/captacao-estudos";
import { db } from "@/lib/db";
import { modoSimples } from "@/lib/modo";
import { lerAndamento, montarPassos, progressoPassos } from "@/lib/passo-a-passo";

export const dynamic = "force-dynamic";

/** Menu lateral da área, igual à maquete (19/11/2026): voltar, cabeçalho, checklist, documentos, etapas e "do projeto" */
export default async function AreaLayout({ params, children }: { params: { id: string }; children: React.ReactNode }) {
  const a = await buscarArea(params.id);
  if (!a) notFound();
  const b = `/app/captacao/${a.id}`;
  const i = ETAPAS.findIndex(([k]) => k === a.etapa);
  const reuniao = a.reuniaoId ? await db.compromisso.findFirst({ where: { id: a.reuniaoId, status: "marcado" }, select: { inicio: true } }) : null;
  const pct = progresso([...respostasDosPassos({ ...a, reuniao }), ...lerChecklist(a.checklist)]).pct;
  const passos = progressoPassos(montarPassos(lerAndamento(a.andamento), a.dono));
  const docsOk =Object.values(validarDocumentos(a.documentos)).filter((s) => s === "ok").length;
  const nav: NavItem[] = [
    { href: "/app/captacao", label: "Todas as áreas", simbolo: "◀", exact: true },
    { cabecalho: tituloArea(a), sub: [a.nome, nomeEtapa(a.etapa)].filter(Boolean).join(" · ") },
    // passo a passo que o proprietário acompanha pelo link (pedido 25/11/2026)
    { href: `${b}?aba=passos`, label: "Passo a passo", simbolo: "🧭", badge: `${passos.feitos}/${passos.total}`, destaque: true },
    { href: `${b}?aba=checklist`, label: "Checklist do estudo", simbolo: "✅", badge: `${pct}%` },
    { href: `${b}?aba=documentos`, label: "Documentos", simbolo: "📁", badge: `${docsOk}/15` },
    // o estudo completo abre dentro do projeto (pedido 20/11/2026)
    // e o chat dos dois estudos, sempre à mão no menu (pedido 28/11/2026)
    ...(a.relatorioCompleto || a.relatorioMercado ? ([{ href: `${b}?aba=estudo`, label: "Estudo completo", simbolo: "📄" }, { href: `${b}?aba=estudo&chat=1`, label: "Conversar com o estudo", simbolo: "💬" }] as NavItem[]) : []),
    { grupo: "Etapas" },
    ...ETAPAS.map(([k, n], j): NavItem => ({ href: `${b}?aba=etapa&ver=${k}`, label: `${j + 1} ${n}`, simbolo: j < i ? "✔" : j === i ? "●" : "○", ativoSemAba: j === i })),
    { grupo: "Do projeto" },
    // modo simples: custos e pessoas ficam no modo completo
    ...(modoSimples() ? [] : ([{ href: `${b}?aba=custos`, label: "Custos", simbolo: "💰" }, { href: `${b}?aba=pessoas`, label: "Pessoas", simbolo: "👥" }] as NavItem[])),
    { href: `${b}?aba=pagina`, label: "Página do estudo", simbolo: "🌐" },
    { href: `${b}?aba=config`, label: "Configurações", simbolo: "⚙️" },
  ];
  return <Shell nav={nav}>{children}</Shell>;
}
