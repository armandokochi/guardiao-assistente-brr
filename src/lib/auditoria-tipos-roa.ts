import * as XLSX from "xlsx";
import { tipoDeFormato } from "./tipos-saida";

export type ClasseTipoROA = "texto" | "numero" | "data" | "vazia";
/** Single 32-column type definition shared with the narrowly scoped operational ROA conversion. */
export const CONTRATO_TIPOS_ROA: { campo: string; tipo: ClasseTipoROA }[] = [
  ["IDE_RO_ANALITICO", "numero"], ["CD_ODI", "numero"], ["CD_SUBODI", "texto"],
  ["CD_CLS_CUSTO", "numero"], ["COD_ITEM", "texto"], ["CD_NG", "texto"], ["CD_CA", "texto"],
  ["FLG_PLPT", "vazia"], ["QTD", "numero"], ["UNIDADE", "texto"], ["VL_TOT", "numero"],
  ["DT_LCMTO", "data"], ["CD_PEDIDO", "vazia"], ["TXT_DOC", "texto"], ["NR_TI", "numero"],
  ["NR_TUC", "texto"], ["NR_A1", "texto"], ["NR_A2", "texto"], ["NR_A3", "texto"],
  ["NR_A4", "texto"], ["NR_A5", "texto"], ["NR_A6", "texto"], ["TXT_NOM_FORN", "texto"],
  ["TXT_NF", "texto"], ["TXT_ITEMNF", "vazia"], ["NR_SERIENF", "texto"], ["CNPJ_FORN", "texto"],
  ["FLG_DOA_OE", "numero"], ["FLG_INCOR_OE", "numero"], ["DESCRICAO", "texto"],
  ["Cod_UAR", "numero"], ["Codigo da Natureza dos Gasto", "numero"],
].map(([campo, tipo]) => ({ campo: campo!, tipo: tipo as ClasseTipoROA }));

export type AmostraTipoROA = { celula: string; documento: string; valor: unknown; tipoObtido: string; formato: string; motivo: string };
export type ColunaAuditadaROA = {
  versao: string; campo: string; esperado: ClasseTipoROA; total: number; preenchidas: number;
  corretas: number; vazias: number; divergentes: number; espacos: number; colunaAusente: boolean;
  status: "OK" | "FALHA" | "SEM DADOS"; amostras: AmostraTipoROA[]; amostrasEspacos: AmostraTipoROA[];
};
const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
const vazia = (c: XLSX.CellObject | undefined) => !c || (!c.f && (c.v === undefined || c.v === null || c.v === ""));

/** Read with cellDates:false and cellNF:true to verify the stored serial and the actual cell format. */
export function auditarTiposROA(ws: XLSX.WorkSheet, colunas: readonly { codigo: string; codigoOficial?: string | undefined }[], linhas: number, versao: string, primeiraLinha = 4): ColunaAuditadaROA[] {
  const doc = colunas.findIndex(c => norm(c.codigo) === norm("TXT_DOC"));
  return CONTRATO_TIPOS_ROA.map(({ campo, tipo }): ColunaAuditadaROA => {
    const ci = colunas.findIndex(c => norm(c.codigoOficial ?? c.codigo) === norm(campo));
    const r: ColunaAuditadaROA = { versao, campo, esperado: tipo, total: linhas, preenchidas: 0, corretas: 0, vazias: 0, divergentes: 0, espacos: 0, colunaAusente: ci < 0, status: "OK", amostras: [], amostrasEspacos: [] };
    if (ci < 0) { r.status = "FALHA"; return r; }
    for (let i = 0; i < linhas; i++) {
      const ref = XLSX.utils.encode_cell({ r: primeiraLinha + i, c: ci });
      const c = ws[ref] as XLSX.CellObject | undefined;
      const valor = c?.v;
      const amostra = (motivo: string): AmostraTipoROA => ({ celula: ref, documento: doc < 0 ? "" : String(ws[XLSX.utils.encode_cell({ r: primeiraLinha + i, c: doc })]?.v ?? ""), valor: valor ?? null, tipoObtido: c?.t ?? "ausente", formato: String(c?.z ?? ""), motivo });
      if (vazia(c)) { r.vazias++; if (tipo === "vazia") r.corretas++; continue; }
      r.preenchidas++;
      const numero = c?.t === "n" && typeof valor === "number" && Number.isFinite(valor);
      const correto = !c?.f && (tipo === "texto" ? c?.t === "s" && typeof valor === "string" : tipo === "numero" ? numero : tipo === "data" ? numero && Number(valor) > 0 && Number(valor) <= 2958465 && tipoDeFormato(c?.z) === "data" : false);
      if (correto) r.corretas++;
      else { r.divergentes++; if (r.amostras.length < 5) r.amostras.push(amostra(tipo === "vazia" ? "Célula preenchida; esperado vazio em todas as linhas." : `Tipo/armazenamento incompatível com ${tipo}.`)); }
      if (tipo === "texto" && typeof valor === "string" && valor !== valor.trim()) {
        r.espacos++; if (r.amostrasEspacos.length < 5) r.amostrasEspacos.push(amostra("Espaços sobrando nas pontas."));
      }
    }
    r.status = r.divergentes ? "FALHA" : tipo !== "vazia" && !r.preenchidas ? "SEM DADOS" : "OK";
    return r;
  });
}

/** Preflight evidence only; unsupported codes require an owner decision, never rounding or truncation. */
export function verificarCodigosIntegrais(linhas: readonly Record<string, unknown>[]): void {
  for (const [i, l] of linhas.entries()) for (const campo of ["tuc", "cod_material"]) {
    const v = l[campo];
    if (v === null || v === undefined || v === "") continue;
    if (typeof v === "number" && Number.isFinite(v) && Number.isInteger(v)) continue;
    if (typeof v === "string" && /^\d+$/.test(v.trim())) continue;
    throw new Error(`Interromper e consultar Luis: ${campo}, linha ${i + 1}, valor ${JSON.stringify(v)} exige conversão não aprovada; não arredondar nem truncar.`);
  }
}

export type RelatorioTiposROA = {
  data: string; suite: string; suiteVerde: boolean; vigente: number;
  hashes: { versao: number; definicao: string; validacao: string | null }[];
  gabaritos: { versao: string; antes: number; relido: number; linhas: number }[];
  comparacoes: { caso: string; campo: string; antes: unknown; depois: unknown; esperado: unknown; statusAntes: string; statusDepois: string }[];
  celulas: ColunaAuditadaROA[]; dependencias: string[];
};