import { z } from "zod";
import { normalizarNumero, type Linha } from "./planilha";

export const referenciaCalculoSchema = z.object({
  fonte: z.string().min(1).max(400), coluna: z.string().min(1).max(300),
  agregacao: z.enum(["valor", "soma"]).default("valor"),
  escopo: z.enum(["ligacao", "total"]).default("ligacao"),
  filtros: z.array(z.object({ coluna: z.string().max(300), valor: z.string().max(300) })).max(10).default([]),
});
export const calculoSchema = z.object({
  operacao: z.enum(["soma", "subtracao", "multiplicacao", "divisao", "composicao"]),
  separador: z.string().max(100).optional(),
  operandos: z.array(z.union([referenciaCalculoSchema, z.object({ constante: z.number().finite() })])).min(1).max(12),
});
export type Calculo = z.infer<typeof calculoSchema>;
export const chaveCalculo = (v: unknown) => v == null ? "" : String(v).trim().toUpperCase();

/** No arbitrary code or expression evaluation: only these four finite arithmetic operations. */
export function executarCalculo(calculo: Calculo, resolver: (referencia: z.infer<typeof referenciaCalculoSchema>) => number | string | null): number | string | null {
  const valores = calculo.operandos.map((o) => "constante" in o ? o.constante : resolver(o));
  if (calculo.operacao === "composicao") return valores.some(v => v == null || String(v).trim() === "") ? null : valores.map(String).join(calculo.separador ?? " ");
  if (valores.some((v) => typeof v !== "number" || !Number.isFinite(v))) return null;
  const [primeiro, ...resto] = valores;
  if (typeof primeiro !== "number") return null;
  let resultado = primeiro;
  for (const valor of resto) {
    if (typeof valor !== "number") return null;
    if (calculo.operacao === "soma") resultado += valor;
    if (calculo.operacao === "subtracao") resultado -= valor;
    if (calculo.operacao === "multiplicacao") resultado *= valor;
    if (calculo.operacao === "divisao") { if (valor === 0) return null; resultado /= valor; }
  }
  return Number.isFinite(resultado) ? resultado : null;
}
export function somarRegistros(linhas: Linha[], coluna: string): number | null {
  if (!linhas.length) return null;
  let total = 0;
  for (const linha of linhas) {
    const valor = normalizarNumero(linha[coluna]);
    if (valor === null || !Number.isFinite(valor)) return null;
    total += valor;
  }
  return Number.isFinite(total) ? total : null;
}
export function descreverCalculo(valor: Calculo): string {
  const validado = calculoSchema.safeParse(valor);
  if (!validado.success) return "Cálculo inválido: revise as configurações.";
  const calculo = validado.data;
  const op = { soma: " + ", subtracao: " − ", multiplicacao: " × ", divisao: " ÷ ", composicao: ` ${calculo.separador ?? " "} ` }[calculo.operacao];
  return calculo.operandos.map((o) => "constante" in o ? String(o.constante) : `${o.agregacao === "soma" ? "SOMA" : "VALOR"}(${o.fonte} › ${o.coluna}; ${o.escopo === "total" ? "total da fonte" : "por chave/grupo"}${o.filtros.length ? `; ${o.filtros.map((f) => `${f.coluna} = ${f.valor}`).join(", ")}` : ""})`).join(op);
}
