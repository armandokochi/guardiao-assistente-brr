/** Infere tabelas de domínio a partir de um PARA de exemplo, por contagem (sem IA). */
export type LinhaInferida = { chave: string[]; saida: string[]; ocorrencias: number };
export type Conflito = { chave: string[]; saidas: { saida: string[]; ocorrencias: number }[] };
export type TabelaInferida = { colunasChave: string[]; colunasResultado: string[]; linhas: LinhaInferida[]; conflitos: Conflito[]; ignoradas: number };

const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
/** Códigos numéricos sem zeros à esquerda ("093" = "93"); texto em maiúsculas. */
export const normCodigo = (v: unknown) => { const s = txt(v).toUpperCase(); return /^\d+$/.test(s) ? String(Number(s)) : s; };
const SEP = "\u0001";

export const PRESETS_INFERENCIA = {
  natureza: { nome: "Natureza x NG/CA (inferida do exemplo)", colunasChave: ["CodigodaNaturezadosGasto"], colunasResultado: ["CD_NG", "CD_CA"] },
  unidade: { nome: "Unidade de medida (inferida do exemplo)", colunasChave: ["NR_TUC", "NR_A1", "NR_A2"], colunasResultado: ["UNIDADE"] },
} as const;

export function inferirTabela(exemplo: Record<string, unknown>[], colunasChave: string[], colunasResultado: string[]): TabelaInferida {
  const grupos = new Map<string, Map<string, number>>();
  let ignoradas = 0;
  for (const l of exemplo) {
    const chave = colunasChave.map((c) => normCodigo(l[c]));
    if (chave.every((c) => !c)) { ignoradas++; continue; }
    const k = chave.join(SEP), s = colunasResultado.map((c) => txt(l[c])).join(SEP);
    const g = grupos.get(k) ?? new Map<string, number>();
    g.set(s, (g.get(s) ?? 0) + 1); grupos.set(k, g);
  }
  const linhas: LinhaInferida[] = [], conflitos: Conflito[] = [];
  for (const [k, g] of [...grupos].sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true }))) {
    const saidas = [...g].map(([s, n]) => ({ saida: s.split(SEP), ocorrencias: n })).sort((a, b) => b.ocorrencias - a.ocorrencias);
    const chave = k.split(SEP);
    if (saidas.length > 1) conflitos.push({ chave, saidas });
    else linhas.push({ chave, saida: saidas[0]!.saida, ocorrencias: saidas[0]!.ocorrencias });
  }
  return { colunasChave, colunasResultado, linhas, conflitos, ignoradas };
}

/** Valores de chave presentes nos dados (DE/gerado) que não aparecem no exemplo. */
export function anomalias(valores: unknown[][], t: TabelaInferida): { chave: string[]; linhas: number }[] {
  const conhecidas = new Set([...t.linhas.map((l) => l.chave.join(SEP)), ...t.conflitos.map((c) => c.chave.join(SEP))]);
  const m = new Map<string, number>();
  for (const v of valores) { const k = v.map(normCodigo); if (k.every((x) => !x)) continue; const s = k.join(SEP); if (!conhecidas.has(s)) m.set(s, (m.get(s) ?? 0) + 1); }
  return [...m].map(([k, n]) => ({ chave: k.split(SEP), linhas: n })).sort((a, b) => b.linhas - a.linhas);
}

/** Linhas da tabela atual cuja saída diverge do exemplo para a mesma chave. */
export function divergencias(atual: { colunasChave: string[]; linhas: { valores: Record<string, unknown> }[] } | undefined, t: TabelaInferida): { chave: string[]; atual: string[]; exemplo: string[] }[] {
  if (!atual) return [];
  const idx = new Map(t.linhas.map((l) => [l.chave.join(SEP), l.saida]));
  return atual.linhas.flatMap((l) => {
    const k = t.colunasChave.map((c) => normCodigo(l.valores[c])).join(SEP); const ex = idx.get(k);
    const at = t.colunasResultado.map((c) => txt(l.valores[c]));
    return ex && ex.some((v, i) => normCodigo(v) !== normCodigo(at[i])) ? [{ chave: k.split(SEP), atual: at, exemplo: ex }] : [];
  });
}

/** Converte a tabela inferida em linhas de domínio; sem conflitos resolvidos, marca tudo como premissa a validar. */
export function paraLinhasDominio(t: TabelaInferida, fonte: string) {
  return t.linhas.map((l) => ({ valores: Object.fromEntries([...t.colunasChave.map((c, i) => [c, l.chave[i] ?? ""]), ...t.colunasResultado.map((c, i) => [c, l.saida[i] ?? ""])]), status: "premissa" as const, fonte: `${fonte} (${l.ocorrencias} ocorrências)`.slice(0, 300) }));
}
