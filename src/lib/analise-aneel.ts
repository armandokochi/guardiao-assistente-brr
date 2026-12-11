import { z } from "zod";
import type { Linha } from "./planilha";

export const valorSchema = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]);
export type Valor = z.infer<typeof valorSchema>;

export const achadoNovoSchema = z.object({
  regra_codigo: z.string().max(40),
  regra_texto: z.string().max(2000).optional(),
  linha: z.number().int().min(0),
  coluna: z.string().max(120),
  valor_original: valorSchema,
  valor_sugerido: valorSchema,
  comentario: z.string().max(2000),
  severidade: z.enum(["Alta", "Média", "Baixa"]),
  origem: z.enum(["automatica", "ia"]),
});
export type AchadoNovo = z.infer<typeof achadoNovoSchema>;

export type Achado = AchadoNovo & {
  id: string;
  rodada: string;
  status: "pendente" | "aceito" | "recusado";
  valor_final: Valor;
  decidido_por: string | null;
  decidido_em: string | null;
  created_at: string;
};

const vazio = (v: unknown) => v === null || v === undefined || v === "";
const num = (v: unknown) => (typeof v === "number" ? v : null);
export const paraValor = (v: unknown): Valor => (v === undefined ? null : typeof v === "object" && v !== null ? String(v) : (v as Valor));

/**
 * Checagens automáticas sobre TODAS as linhas (não dependem da IA):
 * vazio em coluna quase sempre preenchida, valor/quantidade negativo e linha duplicada.
 */
export function checagensAutomaticas(linhas: Linha[], colunas: string[]): AchadoNovo[] {
  const out: AchadoNovo[] = [];
  const total = linhas.length;
  for (const c of colunas) {
    const preenchidos = linhas.filter((l) => !vazio(l[c])).length;
    if (total >= 5 && preenchidos / total >= 0.9 && preenchidos < total) {
      linhas.forEach((l, i) => {
        if (vazio(l[c])) out.push({ regra_codigo: "AUTO-VAZIO", linha: i, coluna: c, valor_original: null, valor_sugerido: null, comentario: `Campo vazio, mas preenchido em ${Math.round((preenchidos / total) * 100)}% das linhas. Informe o valor.`, severidade: "Média", origem: "automatica" });
      });
    }
    if (/^(vl|voc|qtd)/i.test(c)) {
      linhas.forEach((l, i) => {
        const n = num(l[c]);
        if (n !== null && n < 0) out.push({ regra_codigo: "AUTO-NEGATIVO", linha: i, coluna: c, valor_original: n, valor_sugerido: Math.abs(n), comentario: "Valor ou quantidade negativo. Confirme o sinal.", severidade: "Alta", origem: "automatica" });
      });
    }
  }
  const vistos = new Map<string, number>();
  linhas.forEach((l, i) => {
    const k = JSON.stringify(colunas.map((c) => l[c] ?? null));
    const primeira = vistos.get(k);
    if (primeira === undefined) vistos.set(k, i);
    else if (colunas[0]) out.push({ regra_codigo: "AUTO-DUPLICADA", linha: i, coluna: colunas[0], valor_original: paraValor(l[colunas[0]]), valor_sugerido: null, comentario: `Linha idêntica à linha ${primeira + 1}. Verifique se é duplicidade.`, severidade: "Alta", origem: "automatica" });
  });
  return out;
}

/** Mantém só achados da IA que apontam para linha e coluna existentes, com o valor original real. */
export function validarAchadosIA(brutos: unknown[], linhas: Linha[], colunas: string[]): AchadoNovo[] {
  const cols = new Set(colunas);
  return brutos.flatMap((b) => {
    const r = z.object({
      regra: z.string().max(40),
      linha: z.number().int(),
      coluna: z.string(),
      comentario: z.string().max(2000),
      sugestao: valorSchema.optional(),
      severidade: z.enum(["Alta", "Média", "Baixa"]).catch("Média"),
    }).safeParse(b);
    if (!r.success || !cols.has(r.data.coluna) || r.data.linha < 0 || r.data.linha >= linhas.length) return [];
    return [{ regra_codigo: r.data.regra, linha: r.data.linha, coluna: r.data.coluna, valor_original: paraValor(linhas[r.data.linha]![r.data.coluna]), valor_sugerido: r.data.sugestao ?? null, comentario: r.data.comentario, severidade: r.data.severidade, origem: "ia" as const }];
  });
}
