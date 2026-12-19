import { z } from "zod";
import * as XLSX from "xlsx";
import { reconhecerColunas65, type OpcoesCriticasRoa } from "./criticas-roa";

export const STATUS_LINHA = ["validado", "premissa"] as const;
export const ROTULOS_STATUS: Record<(typeof STATUS_LINHA)[number], string> = { validado: "Validado", premissa: "Premissa (validar)" };
const valorSchema = z.union([z.string().max(500), z.number().finite(), z.null()]);
export const linhaDominioSchema = z.object({
  valores: z.record(z.string().max(120), valorSchema),
  status: z.enum(STATUS_LINHA),
  fonte: z.string().max(300).optional(),
});
export type LinhaDominio = z.infer<typeof linhaDominioSchema>;
export const tabelaDominioSchema = z.object({
  nome: z.string().trim().min(1).max(120),
  descricao: z.string().max(2000).default(""),
  colunasChave: z.array(z.string().trim().min(1).max(120)).min(1).max(6),
  colunasResultado: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
  linhas: z.array(linhaDominioSchema).max(5000),
});
export type TabelaDominioEntrada = z.infer<typeof tabelaDominioSchema>;
export const LINHAS_PARTE_DOMINIO = 2000;
export const MAX_LINHAS_REFERENCIA = 1_000_000;
export const referenciaDominioSchema = z.object({
  modelo: z.enum(["origem65", "materiais"]),
  prefixo: z.string().regex(/^dominios-partes\/[^/]+\/[0-9a-f-]{36}$/),
  total: z.number().int().positive().max(MAX_LINHAS_REFERENCIA),
  partes: z.array(z.object({ hash: z.string().regex(/^[0-9a-f]{64}$/), linhas: z.number().int().positive().max(LINHAS_PARTE_DOMINIO) })).min(1).max(500),
}).superRefine((v, c) => {
  if (v.partes.reduce((n, p) => n + p.linhas, 0) !== v.total || v.partes.some((p, i) => i < v.partes.length - 1 && p.linhas !== LINHAS_PARTE_DOMINIO)) c.addIssue({ code: "custom", message: "Partes incompletas da tabela." });
});
export type ReferenciaDominio = z.infer<typeof referenciaDominioSchema>;
export type TabelaDominio = TabelaDominioEntrada & { id: string; versao: number; atualizadoPor: string; motivo: string; updatedAt: string; referenciaPartes?: ReferenciaDominio };
export const metaReferenciaSchema = tabelaDominioSchema.omit({ linhas: true });
export const salvarReferenciaSchema = metaReferenciaSchema.extend({ id: z.string().uuid().optional(), versaoAnterior: z.number().int().min(0), motivo: z.string().trim().min(3).max(1000), referencia: referenciaDominioSchema });
export function totalLinhasDominio(t: TabelaDominio) { return t.referenciaPartes?.total ?? t.linhas.length; }
export const salvarTabelaSchema = tabelaDominioSchema.extend({
  id: z.string().uuid().optional(),
  versaoAnterior: z.number().int().min(0),
  motivo: z.string().trim().min(3, "Informe o motivo da alteração.").max(1000),
});

const norm = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim().toUpperCase());
const num = (v: unknown) => { const s = norm(v); return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(",", ".")) : null; };

/** Valida colunas e chaves duplicadas (mesma combinação exata, inclusive "*"). */
export function validarTabela(t: TabelaDominioEntrada): string[] {
  const erros: string[] = [];
  const todas = [...t.colunasChave, ...t.colunasResultado];
  if (new Set(todas).size !== todas.length) erros.push("Colunas de chave e de resultado devem ter nomes diferentes.");
  const vistos = new Map<string, number>();
  t.linhas.forEach((l, i) => {
    const k = JSON.stringify(t.colunasChave.map((c) => norm(l.valores[c])));
    if (t.colunasChave.every((c) => norm(l.valores[c]) === "")) erros.push(`Linha ${i + 1}: chave vazia.`);
    if (vistos.has(k)) erros.push(`Linha ${i + 1}: chave repetida da linha ${vistos.get(k)! + 1}.`);
    else vistos.set(k, i);
  });
  return erros.slice(0, 20);
}

/** "*" é curinga; a linha com mais chaves exatas vence. Empate com resultados diferentes = sem correspondência. */
export function buscarLinha(t: Pick<TabelaDominioEntrada, "colunasChave" | "linhas">, chaves: unknown[]): LinhaDominio | undefined {
  let melhor: LinhaDominio | undefined; let pontos = -1; let empate = false;
  for (const l of t.linhas) {
    let p = 0; let ok = true;
    t.colunasChave.forEach((c, i) => {
      const k = norm(l.valores[c]);
      if (k === "*") return;
      if (k === norm(chaves[i]) || (num(k) !== null && num(k) === num(chaves[i]))) p++; else ok = false;
    });
    if (!ok) continue;
    if (p > pontos) { melhor = l; pontos = p; empate = false; }
    else if (p === pontos && JSON.stringify(l.valores) !== JSON.stringify(melhor?.valores)) empate = true;
  }
  return melhor && !empate ? melhor : undefined;
}

/** Lê a primeira aba (ou a indicada) de CSV (Windows-1252, ";") ou planilha em linhas de objetos. */
export function lerPlanilhaDominio(bytes: Uint8Array, nomeArquivo: string, aba?: string): Record<string, unknown>[] {
  const csv = /\.(csv|txt)$/i.test(nomeArquivo);
  const wb = csv
    ? XLSX.read(new TextDecoder(/^\xEF\xBB\xBF/.test(String.fromCharCode(...bytes.slice(0, 3))) ? "utf-8" : "windows-1252").decode(bytes), { type: "string", FS: ";", raw: true })
    : XLSX.read(bytes, { type: "array" });
  const ws = wb.Sheets[aba && wb.Sheets[aba] ? aba : wb.SheetNames[0] ?? ""];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null, raw: !csv ? true : false });
}

const texto = (v: unknown) => (v === null || v === undefined ? null : String(v).trim() || null);
const texOuNum = (v: unknown) => { const t = texto(v); return t === null ? null : /^\d+$/.test(t) ? t : t; };

/** "Apoio - Classificação Natureza.csv" → Natureza x NG/CA (chave CODNTZ_LCT em texto). */
export function tabelaNatureza(linhas: Record<string, unknown>[], fonte: string): TabelaDominioEntrada {
  return {
    nome: "Natureza x NG/CA",
    descricao: "CD_NG vazio fora da natureza 11 (9, 53, 55, 56, 84, 96) = sem NG: não gera linha no ROA. Natureza 11 depende da regra UC/COM. Linhas NAT.18x valem só quando o complemento da natureza 62 for igual à chave.",
    colunasChave: ["CODNTZ_LCT"],
    colunasResultado: ["DSCNTZ_LCT", "TXT_NG", "TXT_CA", "CD_NG", "CD_CA"],
    linhas: linhas.filter((l) => texto(l["CODNTZ_LCT"])).map((l) => ({
      valores: { CODNTZ_LCT: texto(l["CODNTZ_LCT"]), DSCNTZ_LCT: texto(l["DSCNTZ_LCT"]), TXT_NG: texto(l["TXT_NG"]), TXT_CA: texto(l["TXT_CA"]), CD_NG: texOuNum(l["CD_NG"]), CD_CA: texOuNum(l["CD_CA"]) },
      status: "validado" as const, fonte,
    })),
  };
}

/** "Apoio - Unidade de Medida.xlsb" (Planilha2) → chave (TUC, TB, A2). Fora do TUC 190 o 3º nível é classe de tensão e é ignorado. */
export function tabelaUnidade(linhas: Record<string, unknown>[], fonte: string): TabelaDominioEntrada {
  const porChave = new Map<string, LinhaDominio>();
  for (const l of linhas) {
    const cod = texto(l["CÓD."] ?? l["COD."] ?? l["CÓD"]);
    if (!cod || !/^\d+\.\d+(\.\d+)?$/.test(cod)) continue;
    const [tuc, tb, n3] = cod.split(".") as [string, string, string | undefined];
    const valores = { TUC: tuc, TB: tb.padStart(2, "0"), A2: tuc === "190" && n3 ? n3.padStart(2, "0") : "*", UNIDADE: texto(l["Unidade de Medida 1"]) };
    const k = `${valores.TUC}|${valores.TB}|${valores.A2}`;
    if (!porChave.has(k)) porChave.set(k, { valores, status: "validado", fonte });
  }
  const com: LinhaDominio[] = [
    { valores: { TUC: "*", TB: "00", A2: "*", UNIDADE: "UN" }, status: "premissa", fonte: "Regra COM sem atributos (tb = 00)" },
    { valores: { TUC: "190", TB: "00", A2: "*", UNIDADE: "M" }, status: "premissa", fonte: "Regra COM sem atributos (tb = 00), TUC 190" },
  ];
  return { nome: "Unidade de Medida", descricao: "Chave TUC.TB; no TUC 190 o 3º nível é o A2. Linhas COM sem atributos (tb = 00) são premissas a validar.", colunasChave: ["TUC", "TB", "A2"], colunasResultado: ["UNIDADE"], linhas: [...porChave.values(), ...com] };
}

/** Importação genérica: o usuário indica colunas de chave e de resultado. */
export function tabelaGenerica(nome: string, linhas: Record<string, unknown>[], colunasChave: string[], colunasResultado: string[], fonte: string): TabelaDominioEntrada {
  return { nome, descricao: "", colunasChave, colunasResultado, linhas: linhas.filter((l) => colunasChave.some((c) => texto(l[c]))).map((l) => ({ valores: Object.fromEntries([...colunasChave, ...colunasResultado].map((c) => [c, texOuNum(l[c])])), status: "validado" as const, fonte })) };
}

export const importarSchema = z.object({ documentoId: z.string().uuid(), modelo: z.enum(["natureza", "unidade", "generica", "origem65", "materiais"]), aba: z.string().max(120).optional(), nome: z.string().max(120).optional(), colunasChave: z.array(z.string().max(120)).max(6).optional(), colunasResultado: z.array(z.string().max(120)).max(20).optional() });
export const sugerirSchema = z.object({ tabelaId: z.string().uuid(), faltantes: z.array(z.object({ chaves: z.array(z.string().max(300)).max(6), linhas: z.number().int(), valor: z.number() })).min(1).max(30) });

export type ModeloDominio = z.infer<typeof importarSchema>["modelo"];
export const modeloReferencia = (m: ModeloDominio): m is "origem65" | "materiais" => m === "origem65" || m === "materiais";
export function colunaCodigoMaterial(colunas: string[]) {
  const exata = colunas.filter(c => /^cod_item$/i.test(c));
  if (exata.length === 1) return exata[0];
  const diretas = colunas.filter(c => /^(cod|cd)_?(item|mat|material)$/i.test(c));
  if (diretas.length === 1) return diretas[0];
  if (diretas.length > 1) return undefined;
  const encontradas = colunas.filter(c => /^(cod|cd)_?(item|mat)/i.test(c));
  return encontradas.length === 1 ? encontradas[0] : undefined;
}
export function compativelOrigem65(t: Pick<TabelaDominioEntrada, "colunasChave" | "colunasResultado">, op?: OpcoesCriticasRoa["colunas65"]) {
  const c = reconhecerColunas65([...t.colunasChave, ...t.colunasResultado], op);
  return !!(c.odi && c.obra && c.valor);
}
export function compativelMateriais(t: Pick<TabelaDominioEntrada, "colunasChave" | "colunasResultado">) {
  return !!colunaCodigoMaterial([...t.colunasChave, ...t.colunasResultado]);
}
/** Um identificador de registro distingue lançamentos repetidos, sem somar ou descartar fontes. */
export function tabelaReferencia(modelo: "origem65" | "materiais", linhas: Record<string, unknown>[], fonte: string): TabelaDominioEntrada {
  if (!linhas.length) throw new Error("A planilha está vazia.");
  const cabecalho = new Set<string>();
  for (const l of linhas) Object.keys(l).forEach(c => cabecalho.add(c));
  const colunas = [...cabecalho];
  const c = reconhecerColunas65(colunas);
  const material = colunaCodigoMaterial(colunas);
  if (modelo === "origem65" && !(c.odi && c.obra && c.valor)) throw new Error("Cabeçalho da Origem-65: faltam codreg_ano, numobra ou vallct_lct.");
  if (modelo === "materiais" && !material) throw new Error("Cabeçalho de materiais: código não reconhecido ou ambíguo; use COD_ITEM ou uma única coluna codmat/coditem.");
  const campos: [string, string | undefined][] = modelo === "materiais" ? [["COD_ITEM", material]] : [["codreg_ano", c.odi], ["numobra", c.obra], ["vallct_lct", c.valor], ["codntz_lct", c.natureza]];
  const chave = modelo === "origem65" ? "REGISTRO_ORIGEM65" : "REGISTRO_MATERIAL";
  const resultados = campos.filter(([, col]) => col).map(([destino]) => destino);
  return {
    nome: modelo === "origem65" ? "Origem-65" : "Cadastro de materiais",
    descricao: modelo === "origem65" ? "Base comparativa C1. Todos os lançamentos são preservados, inclusive repetições por obra e valores com sinal." : "Base comparativa C5. Todos os registros de códigos são preservados; não altera o documento original.",
    colunasChave: [chave], colunasResultado: resultados,
    linhas: linhas.map((l, i) => ({ valores: Object.fromEntries([[chave, i + 1], ...campos.filter(([, col]) => col).map(([destino, col]) => [destino, typeof l[col!] === "number" ? l[col!] : texto(l[col!])])]), status: "validado", fonte })),
  };
}
export function converterModeloDominio(modelo: ModeloDominio, linhas: Record<string, unknown>[], fonte: string, nome = "", chaves: string[] = [], resultados: string[] = []) {
  return modeloReferencia(modelo) ? tabelaReferencia(modelo, linhas, fonte) : modelo === "natureza" ? tabelaNatureza(linhas, fonte) : modelo === "unidade" ? tabelaUnidade(linhas, fonte) : tabelaGenerica(nome, linhas, chaves, resultados, fonte);
}
