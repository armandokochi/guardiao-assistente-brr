import type { Fonte } from "./formatacao";
import { nomeCombina } from "./perfis";

/**
 * Relação geral de obras (RGO): origem opcional do ROA, ligada ao movimento por
 * codreg_ano + codobra. Só confere: CD_ODI segue o codcps do movimento quando a obra
 * falta na RGO ou diverge, e nunca é sobrescrito sem decisão explícita.
 */
export const CHAVE_RGO = ["codreg_ano", "codobra"] as const;
export type DivergenciaRgo = { chave: string; coluna: "codcps" | "codas"; movimento: string; rgo: string };
export type ConferenciaRgo = {
  arquivoRgo: string; obrasMovimento: number; encontradas: number; naoEncontradas: number;
  duplicadasRgo: number; divergencias: { codcps: number; codas: number }; amostra: DivergenciaRgo[];
  semColunas: string[];
};

const txt = (v: unknown) => v == null ? "" : String(v).trim().toUpperCase();
const chave = (l: Record<string, unknown>) => { const p = CHAVE_RGO.map((c) => txt(l[c])); return p.some((x) => !x) ? "" : p.join("-"); };

export const ehRgo = (f: Pick<Fonte, "arquivo">) => nomeCombina(f.arquivo, "relacao-geral-obra");

export function conferirRgo(movimento: Fonte, rgo: Fonte): ConferenciaRgo {
  const semColunas = [...CHAVE_RGO, "codcps"].flatMap((c) => [!movimento.colunas.includes(c) ? `${c} (movimento)` : null, !rgo.colunas.includes(c) ? `${c} (RGO)` : null]).filter((x): x is string => !!x);
  const base: ConferenciaRgo = { arquivoRgo: rgo.arquivo, obrasMovimento: 0, encontradas: 0, naoEncontradas: 0, duplicadasRgo: 0, divergencias: { codcps: 0, codas: 0 }, amostra: [], semColunas };
  if (semColunas.length) return base;
  const conferirCodas = movimento.colunas.includes("codas") && rgo.colunas.includes("codas");
  const indice = new Map<string, Record<string, unknown>>();
  for (const l of rgo.linhas) { const k = chave(l); if (!k) continue; if (indice.has(k)) base.duplicadasRgo++; else indice.set(k, l); }
  const obras = new Map<string, Record<string, unknown>>();
  for (const l of movimento.linhas) { const k = chave(l); if (k && !obras.has(k)) obras.set(k, l); }
  base.obrasMovimento = obras.size;
  for (const [k, l] of obras) {
    const r = indice.get(k);
    if (!r) { base.naoEncontradas++; continue; }
    base.encontradas++;
    for (const coluna of conferirCodas ? ["codcps", "codas"] as const : ["codcps"] as const) {
      const vm = txt(l[coluna]), vr = txt(r[coluna]);
      if (vm !== vr) { base.divergencias[coluna]++; if (base.amostra.length < 10) base.amostra.push({ chave: k, coluna, movimento: vm, rgo: vr }); }
    }
  }
  return base;
}
