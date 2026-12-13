import * as XLSX from "xlsx";
import type { AbaLayout } from "./layout-aneel";
import { ehColunasRoa, PADRAO_ROA, vazioEhEsperado, type VazioEsperado } from "./criticas-config";

export type SituacaoAba = "Falta fazer" | "Consolidada" | "Analisada" | "Concluída";
export type ProcEntrega = { id: string; aba: string; created_at: string; achados: number; pendentes: number };

export type Cobertura = { linhas: number; colunas: number; total: number; preenchidas: number; porColuna: Record<string, number>; linhasCompletas: number; padroesVazios: Record<string, number>; frentesEsperadas?: string[]; frentesPresentes?: string[]; colunasPorFrente?: Record<string, AbaLayout["colunas"]>; linhasPorColuna?: Record<string, number>; vaziosEsperados?: number; vaziosChave?: string };
export type Justificativa = { aba: string; coluna: string; justificativa: string; aprovado_por: string; aprovado_em: string };
export function medirCobertura(layout: AbaLayout, linhas: Record<string, unknown>[], frentesEsperadas: string[] = ["Principal"], colunasPorFrente: Record<string, AbaLayout["colunas"]> = {}, vazios?: VazioEsperado[]): Cobertura {
  // Sem configuração, o ROA usa os vazios esperados padrão; outros quadros continuam como antes.
  const regras = vazios ?? (ehColunasRoa(layout.colunas.map((c) => c.codigo)) ? PADRAO_ROA.vaziosEsperados : []);
  let esperados = 0;
    const porColuna: Record<string, number> = frentesEsperadas.length > 1 ? {} : Object.fromEntries(layout.colunas.map((c) => [c.codigo, 0]));
  let preenchidas = 0;
  let total = 0;
  const linhasPorColuna: Record<string, number> = {};
  const padroesVazios: Record<string, number> = {};
  for (const l of linhas) {
    const frente = typeof l["__frente"] === "string" ? l["__frente"] : frentesEsperadas[0] ?? "Principal";
    const cs = colunasPorFrente[frente] ?? layout.colunas;
    total += cs.length;
    const prefixo = frentesEsperadas.length > 1 ? `${frente}\u001f` : "";
    const vazias = cs.filter((c) => {
    const codigo = `${prefixo}${c.codigo}`;
    linhasPorColuna[codigo] = (linhasPorColuna[codigo] ?? 0) + 1;
    const v = l[c.codigo];
    const cheio = v != null && String(v).trim() !== "";
    if (cheio || vazioEhEsperado(l, c.codigo, regras)) { if (!cheio) esperados++; preenchidas++; porColuna[codigo] = (porColuna[codigo] ?? 0) + 1; return false; }
    return true;
    }).map((c) => `${prefixo}${c.codigo}`);
    const k = JSON.stringify(vazias); padroesVazios[k] = (padroesVazios[k] ?? 0) + 1;
  }
  const colunas = frentesEsperadas.length > 1 ? frentesEsperadas.reduce((n, f) => n + (colunasPorFrente[f] ?? layout.colunas).length, 0) : (colunasPorFrente[frentesEsperadas[0] ?? "Principal"] ?? layout.colunas).length;
  return { linhas: linhas.length, colunas, total, preenchidas, porColuna, linhasCompletas: padroesVazios["[]"] ?? 0, padroesVazios, frentesEsperadas, frentesPresentes: [...new Set(linhas.map((l) => typeof l["__frente"] === "string" ? l["__frente"] : frentesEsperadas[0] ?? "Principal"))], colunasPorFrente, linhasPorColuna, vaziosEsperados: esperados, vaziosChave: chaveVazios(regras ?? []) };
}

/** Identifica as regras de vazio usadas, para recalcular coberturas medidas com regras diferentes. */
export const chaveVazios = (regras: VazioEsperado[]) => JSON.stringify(regras.map((r) => [r.campos, r.quando ?? null]));

/** Unknown rows never produce a fabricated percentage; waivers resolve blanks but do not fill them. */
export function progressoEntrega(abas: string[], procs: (ProcEntrega & { cobertura?: Cobertura | null })[], escolhas: Record<string, string>, justificativas: Justificativa[]) {
  const valem = escolherPorAba(procs, escolhas);
  const itens = abas.map((aba) => {
    const proc = valem.get(aba) as (ProcEntrega & { cobertura?: Cobertura | null }) | undefined;
    const c = proc?.cobertura;
    const js = justificativas.filter((j) => j.aba === aba);
    const dispensada = js.some((j) => !j.coluna);
    const colunas = new Set(js.map((j) => j.coluna));
    const dispensarColuna = (c: string) => dispensada || colunas.has(c.split("\u001f").at(-1) ?? c);
    const padroes = Object.entries(c?.padroesVazios ?? {}).map(([k, n]) => ({ colunas: JSON.parse(k) as string[], n }));
    const dispensadas = padroes.reduce((n, p) => n + p.n * p.colunas.filter(dispensarColuna).length, 0);
    const pendentes = c ? c.total - c.preenchidas - dispensadas : null;
    const frentesFaltando = (c?.frentesEsperadas ?? ["Principal"]).filter((f) => !(c?.frentesPresentes ?? (c?.linhas ? ["Principal"] : [])).includes(f));
    const frentesConcluidas = (c?.frentesEsperadas ?? ["Principal"]).filter((f) => !frentesFaltando.includes(f) && padroes.filter((p) => (c?.frentesEsperadas?.length ?? 1) <= 1 || p.colunas.some((col) => col.startsWith(`${f}\u001f`))).every((p) => p.colunas.every(dispensarColuna))).length;
    const completa = dispensada || !!(c && c.total > 0 && pendentes === 0 && !frentesFaltando.length);
    return { aba, proc, cobertura: c ?? null, dispensadas, pendentes, completa, dispensada, frentesFaltando, frentesConcluidas,
      colunasCompletas: c && c.linhas > 0 ? Object.entries(c.linhasPorColuna ?? c.porColuna).filter(([col, n]) => (c.porColuna[col] ?? 0) === (c.linhasPorColuna ? n : c.linhas) || dispensarColuna(col)).length : 0,
      linhasCompletas: padroes.filter((p) => p.colunas.every(dispensarColuna)).reduce((n, p) => n + p.n, 0),
      percentual: dispensada ? 100 : c && c.total > 0 ? Math.floor((c.preenchidas + dispensadas) / c.total * (1 - frentesFaltando.length / (c.frentesEsperadas?.length || 1)) * 10000) / 100 : null };
  });
  const feitas = itens.filter((i) => i.completa).length;
  return { itens, feitas, faltam: itens.filter((i) => !i.completa).map((i) => i.aba), completa: abas.length > 0 && feitas === abas.length,
    percentual: abas.length ? Math.floor(itens.reduce((n, i) => n + (i.percentual ?? 0), 0) / abas.length * 100) / 100 : 0 };
}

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
