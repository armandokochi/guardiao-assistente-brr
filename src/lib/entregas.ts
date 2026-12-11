import * as XLSX from "xlsx";
import type { AbaLayout } from "./layout-aneel";

export type SituacaoAba = "Falta fazer" | "Consolidada" | "Analisada" | "Concluída";
export type ProcEntrega = { id: string; aba: string; created_at: string; achados: number; pendentes: number };

/** Processamento que vale por aba: o escolhido, senão o mais recente. */
export function escolherPorAba(procs: ProcEntrega[], escolhas: Record<string, string>) {
  const m = new Map<string, ProcEntrega>();
  for (const p of [...procs].sort((a, b) => a.created_at.localeCompare(b.created_at))) m.set(p.aba, p);
  for (const [aba, id] of Object.entries(escolhas)) { const p = procs.find((x) => x.id === id && x.aba === aba); if (p) m.set(aba, p); }
  return m;
}

export function situacao(p: ProcEntrega | undefined): SituacaoAba {
  if (!p) return "Falta fazer";
  if (!p.achados) return "Consolidada";
  return p.pendentes ? "Analisada" : "Concluída";
}

/** Resumo da entrega: situação de cada aba exigida, o que falta e se pode baixar a final. */
export function resumoEntrega(abas: string[], procs: ProcEntrega[], escolhas: Record<string, string>) {
  const valem = escolherPorAba(procs, escolhas);
  const itens = abas.map((aba) => ({ aba, proc: valem.get(aba), situacao: situacao(valem.get(aba)) }));
  const faltam = itens.filter((i) => i.situacao === "Falta fazer").map((i) => i.aba);
  return { itens, faltam, feitas: abas.length - faltam.length, completa: abas.length > 0 && faltam.length === 0 };
}

/** Uma planilha com todas as abas do layout, na ordem dele; abas sem dados saem só com cabeçalho e aviso. */
export function baixarEntrega(layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, nome: string) {
  const wb = XLSX.utils.book_new();
  for (const a of layout) {
    const linhas = dados[a.aba];
    const aoa: unknown[][] = [[a.titulo], linhas ? [] : ["PENDENTE — aba ainda não consolidada"], a.colunas.map((c) => c.nome), a.colunas.map((c) => c.codigo)];
    for (const l of linhas ?? []) aoa.push(a.colunas.map((c) => l[c.codigo] ?? null));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), a.aba.slice(0, 31));
  }
  XLSX.writeFile(wb, nome);
}
