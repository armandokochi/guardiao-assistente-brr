import { LayoutDashboard, FileSearch, Wand2, FileSpreadsheet, Workflow, PackageCheck, ListChecks, MessagesSquare, ShieldAlert, Building2, LibraryBig, Settings2, Home, CalendarCheck, SlidersHorizontal, Scale, BookOpen, GitCompare, Table2, ArrowLeftRight, FileCog, type LucideIcon } from "lucide-react";

import type { FileRouteTypes } from "@/routeTree.gen";

export type ItemMenu = { to: FileRouteTypes["to"]; label: string; icon: LucideIcon; search?: Record<string, string> };
export type GrupoMenu = { id: string; label: string; icon: LucideIcon; itens: ItemMenu[] };

/** Menu agrupado: os nomes e rotas são os de sempre; só a organização mudou. */
export const GRUPOS_MENU: GrupoMenu[] = [
  { id: "inicio", label: "Início", icon: Home, itens: [{ to: "/", label: "Painel", icon: LayoutDashboard }] },
  { id: "operacao", label: "Operação do mês", icon: CalendarCheck, itens: [
    { to: "/entregas", label: "Entregas Aneel", icon: PackageCheck },
    { to: "/formatacao", label: "Formatação Aneel", icon: Wand2 },
    { to: "/analise", label: "Análise de planilhas", icon: FileSearch },
    { to: "/comparar-gabarito", label: "Comparar com gabarito", icon: GitCompare },
    { to: "/processamentos", label: "Processamentos", icon: Workflow },
  ] },
  { id: "configuracao", label: "Configuração do DE × PARA", icon: SlidersHorizontal, itens: [
    { to: "/configuracao-de-para", label: "Configuração DE × PARA", icon: ArrowLeftRight },
    { to: "/configuracao-de-para", label: "Tabelas de domínio", icon: Table2, search: { secao: "dominios" } },
    { to: "/conformidade-roa", label: "Conformidade do ROA", icon: ListChecks },
    { to: "/layout-aneel", label: "Layout Aneel", icon: FileSpreadsheet },
  ] },
  { id: "governanca", label: "Governança", icon: Scale, itens: [
    { to: "/regras", label: "Regras de negócio", icon: ListChecks },
    { to: "/distribuidoras", label: "Distribuidoras", icon: Building2 },
    { to: "/configuracao-administrativa", label: "Configuração administrativa", icon: Settings2 },
  ] },
  { id: "conhecimento", label: "Conhecimento", icon: BookOpen, itens: [
    { to: "/documentos", label: "Documentos contábeis", icon: LibraryBig },
    { to: "/documentos-padrao", label: "Documentos padrão", icon: FileCog },
    { to: "/assistente", label: "Assistente", icon: MessagesSquare },
    { to: "/relatorios", label: "Risco de glosa", icon: ShieldAlert },
  ] },
];

/** Item ativo: mesma rota e, quando o item tem seção, mesma seção. */
export function itemAtivo(item: ItemMenu, caminho: string, secao: string | undefined): boolean {
  if (item.to === "/") return caminho === "/";
  if (caminho !== item.to) return false;
  return (item.search?.["secao"] ?? undefined) === (secao === "perfis" ? undefined : secao || undefined);
}

export function grupoDe(caminho: string, secao?: string): GrupoMenu | undefined {
  return GRUPOS_MENU.find((g) => g.itens.some((i) => itemAtivo(i, caminho, secao)));
}

export type Migalha = { label: string; to?: FileRouteTypes["to"]; search?: Record<string, string> };
/** Breadcrumb a partir da rota atual. A Configuração DE × PARA é aberta a partir da Formatação. */
export function migalhas(caminho: string, secao?: string): Migalha[] {
  if (caminho === "/") return [];
  if (caminho === "/exibicao-telas") return [{ label: "Operação do mês" }, { label: "Entregas Aneel", to: "/entregas" }, { label: "Exibição de telas" }];
  if (caminho === "/configuracao-de-para") {
    const base: Migalha[] = [{ label: "Operação do mês" }, { label: "Formatação Aneel", to: "/formatacao" }];
    return secao === "dominios" || secao === "perfis" ? [...base, { label: "Configuração DE × PARA", to: "/configuracao-de-para" }, { label: secao === "perfis" ? "Perfis" : "Tabelas de domínio" }] : [...base, { label: "Configuração DE × PARA" }];
  }
  const g = grupoDe(caminho, secao);
  const item = g?.itens.find((i) => itemAtivo(i, caminho, secao));
  return g && item ? [{ label: g.label }, { label: item.label }] : [];
}
