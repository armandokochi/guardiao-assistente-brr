import { z } from "zod";

/** Condição estruturada (sem código livre) para declarar um vazio esperado. */
export const condicaoVazioSchema = z.object({
  coluna: z.string().min(1).max(120),
  operador: z.enum(["igual", "diferente", "vazio", "preenchido"]),
  valores: z.array(z.string().max(120)).max(50).optional(),
});
export type CondicaoVazio = z.infer<typeof condicaoVazioSchema>;

export const vazioEsperadoSchema = z.object({
  campos: z.array(z.string().min(1).max(120)).min(1).max(60),
  quando: condicaoVazioSchema.optional(),
  motivo: z.string().max(500).default(""),
});
export type VazioEsperado = z.infer<typeof vazioEsperadoSchema>;

export const configAbaSchema = z.object({
  referenciasRoa: z.object({
    odi65: z.string().max(300).optional(), obra65: z.string().max(300).optional(), valor65: z.string().max(300).optional(), natureza65: z.string().max(300).optional(), data65: z.string().max(300).optional(), ano65: z.string().max(300).optional(), mes65: z.string().max(300).optional(), dia65: z.string().max(300).optional(),
    movimento: z.string().max(400).optional(), chaveMovimento: z.string().max(300).optional(), chaveRoa: z.string().max(120).optional(), complemento: z.string().max(300).optional(),
  }).optional(),
  /** Colunas em que valor negativo é legítimo (não gera AUTO-NEGATIVO). */
  negativosPermitidos: z.array(z.string().max(120)).max(60).optional(),
  /** Coluna do indicador D/C: com ela, só alerta quando o sinal contraria o indicador. */
  colunaDC: z.string().max(120).optional(),
  vaziosEsperados: z.array(vazioEsperadoSchema).max(100).optional(),
  /** Formato de exibição da data de lançamento (DT_LCMTO) no Excel; a célula continua sendo data real. Opcional: ausente = padrão aaaa/mm/dd. */
  formatoDataLancamento: z.enum(["aaaa/mm/dd", "aaaa-mm-dd", "dd/mm/aaaa"]).optional(),
  /** Linhas por arquivo no download fracionado da aba. Opcional: ausente = 500.000; máximo 1.000.000. */
  linhasPorArquivo: z.number().int().min(1).max(1_000_000).optional(),
});
export type ConfigCriticasAba = z.infer<typeof configAbaSchema>;
export const configCriticasSchema = z.record(z.string().max(120), configAbaSchema);
export type ConfigCriticas = z.infer<typeof configCriticasSchema>;

const NG_MATERIAL = ["1", "2"];
/** Padrão do ROA, usado quando o layout não tem configuração própria para a aba. */
export const PADRAO_ROA: Required<Pick<ConfigCriticasAba, "negativosPermitidos" | "vaziosEsperados">> & ConfigCriticasAba = {
  negativosPermitidos: ["VL_TOT", "QTD"],
  vaziosEsperados: [
    { campos: ["CD_PEDIDO", "TXT_ITEMNF", "FLG_PLPT"], motivo: "Sempre vazios no ROA." },
    { campos: ["COD_ITEM", "NR_TUC", "UNIDADE", "NR_A1", "NR_A2", "NR_A3", "NR_A4", "NR_A5", "NR_A6"], quando: { coluna: "CD_NG", operador: "diferente", valores: NG_MATERIAL }, motivo: "Só preenchidos em material (NG 1 ou 2)." },
    { campos: ["TXT_NOM_FORN", "CNPJ_FORN", "NR_SERIENF"], quando: { coluna: "TXT_NF", operador: "vazio" }, motivo: "Sem nota fiscal não há fornecedor." },
  ],
};

export const FORMATOS_DATA = { "aaaa/mm/dd": "yyyy\\/mm\\/dd", "aaaa-mm-dd": "yyyy\\-mm\\-dd", "dd/mm/aaaa": "dd/mm/yyyy" } as const;
export type FormatoData = keyof typeof FORMATOS_DATA;
export const FORMATO_DATA_ROA_PADRAO: FormatoData = "aaaa/mm/dd";
/** Formatos de data aplicados na exportação: no ROA, DT_LCMTO usa o formato configurado ou o padrão aaaa/mm/dd. */
export function formatosDataExportacao(config: unknown, layout: { aba: string; colunas: { codigo: string }[] }[]): Record<string, Record<string, string>> {
  const r = configCriticasSchema.safeParse(config ?? {});
  const out: Record<string, Record<string, string>> = {};
  for (const a of layout) {
    if (!ehColunasRoa(a.colunas.map((c) => c.codigo))) continue;
    const f = (r.success ? r.data[a.aba]?.formatoDataLancamento : undefined) ?? FORMATO_DATA_ROA_PADRAO;
    out[a.aba] = { DT_LCMTO: FORMATOS_DATA[f] };
  }
  return out;
}

export const LINHAS_POR_ARQUIVO_PADRAO = 500_000;
export const LINHAS_POR_ARQUIVO_MAXIMO = 1_000_000;
/** Linhas por arquivo no download fracionado: a configurada na aba ROA (limitada a 1.000.000) ou 500.000. */
export function linhasPorArquivoExportacao(config: unknown, aba?: string): number {
  const r = configCriticasSchema.safeParse(config ?? {});
  const v = r.success && aba ? r.data[aba]?.linhasPorArquivo : undefined;
  return Math.min(LINHAS_POR_ARQUIVO_MAXIMO, Math.max(1, v ?? LINHAS_POR_ARQUIVO_PADRAO));
}

const ROA_COLS = ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO"];
export const ehColunasRoa = (colunas: string[]) => ROA_COLS.every((c) => colunas.includes(c));

/** Configuração efetiva da aba: a salva no layout ou, no ROA, o padrão. */
export function configDaAba(config: unknown, aba: string, colunas: string[]): ConfigCriticasAba {
  const r = configCriticasSchema.safeParse(config ?? {});
  const salva = r.success ? r.data[aba] : undefined;
  const base = ehColunasRoa(colunas) ? PADRAO_ROA : {};
  return { ...base, ...(salva ?? {}) };
}

const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const mesmo = (a: string, b: string) => a.toUpperCase() === b.toUpperCase() || (/^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(b) && Number(a) === Number(b));

export function condicaoAtende(l: Record<string, unknown>, c: CondicaoVazio | undefined): boolean {
  if (!c) return true;
  const v = txt(l[c.coluna]);
  const em = (c.valores ?? []).some((x) => mesmo(v, x.trim()));
  switch (c.operador) {
    case "vazio": return v === "";
    case "preenchido": return v !== "";
    case "igual": return em;
    case "diferente": return !em;
  }
}

/** Indica se o vazio da coluna, nesta linha, é esperado por alguma regra. */
export function vazioEhEsperado(l: Record<string, unknown>, coluna: string, regras: VazioEsperado[] | undefined): boolean {
  return (regras ?? []).some((r) => r.campos.includes(coluna) && condicaoAtende(l, r.quando));
}

export function descreverVazio(r: VazioEsperado): string {
  const c = r.quando;
  const cond = !c ? "sempre" : c.operador === "vazio" ? `quando ${c.coluna} está vazio` : c.operador === "preenchido" ? `quando ${c.coluna} está preenchido` : `quando ${c.coluna} ${c.operador === "igual" ? "é" : "não é"} ${(c.valores ?? []).join(" ou ")}`;
  return `${r.campos.join(", ")}: vazio ${cond}`;
}
