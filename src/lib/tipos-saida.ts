import { z } from "zod";

/** Tipo de saída de um campo do layout. Opcional: sem tipo, o valor da origem é preservado como veio. */
export const TIPOS_SAIDA = ["texto", "inteiro", "decimal", "data"] as const;
export const tipoSaidaSchema = z.enum(TIPOS_SAIDA);
export type TipoSaida = z.infer<typeof tipoSaidaSchema>;
export const ROTULOS_TIPO_SAIDA: Record<TipoSaida, string> = { texto: "Texto", inteiro: "Inteiro", decimal: "Decimal", data: "Data" };

const DIA = 86_400_000;
const BASE_EXCEL = Date.UTC(1899, 11, 30);

/** Data civil (ano, mês, dia) → serial do Excel (sistema 1900). */
export function serialExcel(ano: number, mes: number, dia: number): number | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return Math.round((d.getTime() - BASE_EXCEL) / DIA);
}

/** Converte Date, aaaa-mm-dd ou dd/mm/aaaa em serial do Excel; outros valores retornam null. */
export function paraSerialData(v: unknown): number | null {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : serialExcel(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== "string") return null;
  const s = v.trim();
  const iso = s.match(/^(\d{4})([-/])(\d{2})\2(\d{2})(?:$|[T ])/);
  if (iso) return serialExcel(+iso[1]!, +iso[3]!, +iso[4]!);
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return serialExcel(+br[3]!, +br[2]!, +br[1]!);
  return null;
}

/** Serial do Excel → dd/mm/aaaa (somente exibição). */
export function serialParaTexto(serial: number): string {
  const d = new Date(BASE_EXCEL + Math.round(serial) * DIA);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** Campos monetários (Vl_*) ficam com no máximo 2 casas; nenhum outro número é arredondado. */
export const ehMonetario = (codigo: string) => /^VL_/i.test(codigo);
export const arredondar2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/R\$|\s/g, "");
  if (!/^-?[\d.,]+$/.test(s)) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
}

/** Tipo de dado da linha de tipos do layout Aneel (Varchar, Inteiro, Duplo, Data...). */
export function tipoDeDescricao(descricao: unknown): TipoSaida | undefined {
  const s = String(descricao ?? "").trim().toLowerCase();
  if (/^(varchar|texto|char)/.test(s)) return "texto";
  if (/^inteiro/.test(s)) return "inteiro";
  if (/^(duplo|decimal|numero|número)/.test(s)) return "decimal";
  if (/^data/.test(s)) return "data";
  return undefined;
}

/** Formato de célula do Excel ("@", "yyyy-mm-dd", "0", "#,##0.00") → tipo sugerido. */
export function tipoDeFormato(formato: unknown): TipoSaida | undefined {
  const f = String(formato ?? "").trim();
  if (!f || /^general$/i.test(f)) return undefined;
  if (f === "@") return "texto";
  const semTexto = f.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
  if (/[dy]/i.test(semTexto)) return "data";
  if (/0|#/.test(semTexto)) return /[.,]0/.test(semTexto) ? "decimal" : "inteiro";
  return undefined;
}

/** Sugestão: tipo lido do layout; sem ele, prefixos Dt_ (data) e Vl_ (decimal). Caso contrário, sem conversão. */
export function tipoSugerido(c: { codigo: string; tipo?: TipoSaida | undefined }): TipoSaida | undefined {
  if (c.tipo) return c.tipo;
  if (/^DT_/i.test(c.codigo)) return "data";
  if (ehMonetario(c.codigo)) return "decimal";
  return undefined;
}

/** Preserva o tipo de origem; Date vira serial do Excel. Sem eval: conversões fixas por tipo. */
export function converterSaida(v: unknown, tipo: TipoSaida | undefined, codigo: string): { valor: string | number | boolean | null; invalido: boolean } {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return { valor: null, invalido: false };
  const original = v instanceof Date ? paraSerialData(v) : typeof v === "string" ? v.trim() : typeof v === "number" || typeof v === "boolean" ? v : String(v);
  if (!tipo) return { valor: typeof original === "number" && ehMonetario(codigo) ? arredondar2(original) : original, invalido: false };
  if (tipo === "texto") return { valor: v instanceof Date ? serialParaIso(original as number) : String(original), invalido: false };
  if (tipo === "data") { const s = paraSerialData(v); return s === null ? { valor: null, invalido: true } : { valor: s, invalido: false }; }
  const n = numero(original);
  if (n === null) return { valor: null, invalido: true };
  if (tipo === "inteiro") return Number.isInteger(n) ? { valor: n, invalido: false } : { valor: null, invalido: true };
  return { valor: ehMonetario(codigo) ? arredondar2(n) : n, invalido: false };
}

function serialParaIso(serial: number): string {
  return new Date(BASE_EXCEL + Math.round(serial) * DIA).toISOString().slice(0, 10);
}

/** Exibição na tela: datas em dd/mm/aaaa, demais valores como texto. */
export function exibirValor(v: unknown, tipo: TipoSaida | undefined): string {
  if (v === null || v === undefined) return "";
  if (tipo === "data" && typeof v === "number") return serialParaTexto(v);
  return String(v);
}
