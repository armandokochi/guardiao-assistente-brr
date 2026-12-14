import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { auditarTiposROA, CONTRATO_TIPOS_ROA, verificarCodigosIntegrais } from "@/lib/auditoria-tipos-roa";

const colunas = CONTRATO_TIPOS_ROA.map(c => ({ codigo: c.campo.replace(/\s/g, ""), codigoOficial: c.campo }));
function folha(campo: string, cell?: XLSX.CellObject) {
  const ws: XLSX.WorkSheet = {};
  if (cell) ws[XLSX.utils.encode_cell({ r: 4, c: CONTRATO_TIPOS_ROA.findIndex(c => c.campo === campo) })] = cell;
  return auditarTiposROA(ws, colunas, 1, "contraprova").find(c => c.campo === campo)!;
}
describe("Auditoria independente das 32 colunas", () => {
  it("classifica todas as colunas sem duplicidade, incluindo natureza auxiliar", () => {
    expect(CONTRATO_TIPOS_ROA).toHaveLength(32);
    expect(new Set(CONTRATO_TIPOS_ROA.map(c => c.campo)).size).toBe(32);
    expect(CONTRATO_TIPOS_ROA.filter(c => c.tipo === "texto")).toHaveLength(18);
    expect(CONTRATO_TIPOS_ROA.filter(c => c.tipo === "numero")).toHaveLength(10);
    expect(CONTRATO_TIPOS_ROA.filter(c => c.tipo === "vazia").map(c => c.campo)).toEqual(["FLG_PLPT", "CD_PEDIDO", "TXT_ITEMNF"]);
  });
  it.each(CONTRATO_TIPOS_ROA)("detecta tipo correto e contraprova em $campo", ({ campo, tipo }) => {
    const certo: XLSX.CellObject | undefined = tipo === "vazia" ? undefined : tipo === "texto" ? { t: "s", v: "001" } : { t: "n", v: 46000, ...(tipo === "data" ? { z: "dd/mm/yyyy" } : {}) };
    expect(folha(campo, certo)).toMatchObject({ status: "OK", corretas: 1, divergentes: 0 });
    const errado: XLSX.CellObject = tipo === "texto" ? { t: "n", v: 1, z: "@" } : { t: "s", v: "46000" };
    expect(folha(campo, errado)).toMatchObject({ status: "FALHA", divergentes: 1 });
  });
  it("não aprova tipo de coluna textual inteiramente vazia; vazio obrigatório é contado", () => {
    expect(folha("COD_ITEM")).toMatchObject({ status: "SEM DADOS", vazias: 1, corretas: 0 });
    expect(folha("CD_PEDIDO")).toMatchObject({ status: "OK", vazias: 1, corretas: 1 });
  });
  it("data numérica sem formato e texto com formato de data não passam", () => {
    expect(folha("DT_LCMTO", { t: "n", v: 46000 })).toMatchObject({ status: "FALHA" });
    expect(folha("DT_LCMTO", { t: "s", v: "13/12/2026", z: "dd/mm/yyyy" })).toMatchObject({ status: "FALHA" });
  });
  it("identifica espaços nas pontas sem confundir tipo e conteúdo, com endereço/documento", () => {
    expect(folha("TXT_DOC", { t: "s", v: " 001 " })).toMatchObject({ status: "OK", espacos: 1, amostrasEspacos: [{ documento: " 001 ", valor: " 001 " }] });
    expect(folha("TXT_DOC", { t: "s", v: "001" }).espacos).toBe(0);
  });
  it("coluna ausente é FALHA e fórmula preenchida não passa como vazio", () => {
    expect(auditarTiposROA({}, [], 1, "v4").every(c => c.colunaAusente && c.status === "FALHA")).toBe(true);
    expect(folha("CD_PEDIDO", { t: "s", v: "", f: 'IF(1=1,"",0)' }).status).toBe("FALHA");
  });
  it("limita amostras a cinco, mas conta todas as divergências", () => {
    const ws: XLSX.WorkSheet = {};
    for (let i = 0; i < 8; i++) ws[XLSX.utils.encode_cell({ r: i + 4, c: 4 })] = { t: "n", v: 123 };
    const r = auditarTiposROA(ws, colunas, 8, "v3").find(c => c.campo === "COD_ITEM")!;
    expect(r.divergentes).toBe(8); expect(r.amostras).toHaveLength(5);
  });
  it("pré-verificação aceita inteiros/texto/zeros e interrompe para não inteiro ou string decimal", () => {
    expect(() => verificarCodigosIntegrais([{ tuc: 190.0, cod_material: 90283.0 }, { tuc: 1126.0, cod_material: "00619109" }, { tuc: null }])).not.toThrow();
    expect(() => verificarCodigosIntegrais([{ tuc: 190.5 }])).toThrow("Interromper e consultar Luis");
    expect(() => verificarCodigosIntegrais([{ tuc: "190,0" }])).toThrow("não arredondar nem truncar");
  });
});