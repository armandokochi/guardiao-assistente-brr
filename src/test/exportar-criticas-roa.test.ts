import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { prepararExcelCriticas } from "@/lib/exportar-criticas-roa";
import type { ResultadoCriticasRoa } from "@/lib/criticas-roa";

const resultado: ResultadoCriticasRoa = {
  achados: Array.from({ length: 65 }, (_, i) => ({ regra_codigo: "ROA-C1", severidade: "Alta", linha: i, coluna: "VL_TOT", valor_original: i === 0 ? null : -12.34, valor_sugerido: null, comentario: `Comentário integral ${i + 1}\nSegunda linha`, origem: "automatica" })),
  obras: Array.from({ length: 61 }, (_, i) => ({ obra: `001-${i + 1}`, roa: 12.34, origem: 0, diferenca: 12.34, saldo: null, fechada: false })),
  naoExecutadas: [{ codigo: "C7", motivo: "Sem coluna de complemento; não conferido." }],
};
const contexto = { contexto: "Distribuidora · 12/2026 · ROA", linhas: Array.from({ length: 65 }, (_, i) => ({ TXT_DOC: `000${i + 1}` })) };
const ler = (bytes: Uint8Array) => XLSX.read(bytes, { type: "array" });
const tabela = (wb: XLSX.WorkBook, nome: string) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nome]!, { header: 1, defval: null });

describe("Excel integral das críticas", () => {
  it("exporta todos os achados e obras, preserva tipos, nulos, TXT_DOC e comentários sem mutar o resultado", async () => {
    const antes = JSON.stringify({ resultado, contexto });
    const wb = ler(await prepararExcelCriticas(resultado, contexto, { data: new Date("2026-12-14T01:00:00Z") }));
    expect(wb.SheetNames).toEqual(["Resumo", "Achados", "Conciliação", "Subtotais ODI", "Não executadas"]);
    const achados = tabela(wb, "Achados"), obras = tabela(wb, "Conciliação");
    expect(achados).toHaveLength(66);
    expect(achados[65]).toEqual(["ROA-C1", "Alta", 65, "00065", "VL_TOT", -12.34, "Comentário integral 65\nSegunda linha", "linha", null]);
    expect(achados[1]?.[5]).toBeNull();
    expect(obras).toHaveLength(62);
    expect(obras[61]).toEqual(["001-61", 12.34, 0, 12.34, null, "Diferença", null, "Não", null, null, null]);
    expect(tabela(wb, "Não executadas")[1]).toEqual(["C7", "Sem coluna de complemento; não conferido."]);
    expect(tabela(wb, "Resumo")).toContainEqual(["Achados", 65]);
    expect(JSON.stringify({ resultado, contexto })).toBe(antes);
  });
  it("divide por limite de aba sem perder ou repetir registros e repete o cabeçalho", async () => {
    const wb = ler(await prepararExcelCriticas(resultado, contexto, { limiteLinhas: 25 }));
    expect(wb.SheetNames).toContain("Achados 3");
    expect(wb.SheetNames).toContain("Conciliação 3");
    const rows = [1, 2, 3].flatMap(p => tabela(wb, `Achados ${p}`).slice(1));
    expect(rows.map(r => r[2])).toEqual(Array.from({ length: 65 }, (_, i) => i + 1));
    expect(tabela(wb, "Achados 3")[0]).toEqual(tabela(wb, "Achados 1")[0]);
  });
  it("exporta abas com cabeçalhos quando não há achados, obras ou fontes", async () => {
    const wb = ler(await prepararExcelCriticas({ achados: [], obras: [], naoExecutadas: [] }, { contexto: "ROA vazio", linhas: [] }));
    for (const nome of ["Achados", "Conciliação", "Não executadas"]) expect(tabela(wb, nome)).toHaveLength(1);
  });
});
it("agregados têm linha/TXT_DOC/valor vazios e subtotais não ocultam diferenças opostas", async () => {
  const r: ResultadoCriticasRoa = { achados: [{ ...resultado.achados[0]!, linha: null, escopo: "arquivo", identificacao: "origem-86.xlsx", coluna: "", valor_original: null }], obras: [{ obra: "001-1", odi: "001", roa: 100, origem: 99, diferenca: 1, referenciaAssinada: -99, saldo: 1, fechada: false }, { obra: "001-2", odi: "001", roa: 100, origem: 101, diferenca: -1, referenciaAssinada: -101, saldo: -1, fechada: false }], naoExecutadas: [] };
  const wb = ler(await prepararExcelCriticas(r, contexto));
  expect(tabela(wb, "Achados")[1]?.slice(2, 6)).toEqual([null, null, null, null]);
  expect(tabela(wb, "Achados")[1]?.slice(7)).toEqual(["arquivo", "origem-86.xlsx"]);
  expect(tabela(wb, "Subtotais ODI")[1]).toEqual(["001", 2, 0, 200, 200, 0, -200, 0, "Diferença nas sub-obras"]);
});
it("exporta resultado real sem C8 e com uma crítica por data inválida, mantendo fontes e totais", async () => {
  const { criticasRoa } = await import("@/lib/criticas-roa");
  const cols = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "VL_TOT", "DT_LCMTO"];
  const linhas = [45300, null, "inválida"].map((d, i) => ({ IDE_RO_ANALITICO: i + 1, CD_ODI: "926", CD_SUBODI: "926-399", VL_TOT: 10, DT_LCMTO: d, TXT_DOC: `D${i}` }));
  const antes = JSON.stringify(linhas), r = criticasRoa(linhas, cols);
  const wb = ler(await prepararExcelCriticas(r, { contexto: "ROA 926-399", linhas }));
  expect(tabela(wb, "Achados").filter(row => row[4] === "DT_LCMTO")).toHaveLength(2);
  expect(tabela(wb, "Resumo")).toContainEqual(["Achados", r.achados.length]);
  expect(tabela(wb, "Resumo")).toContainEqual(["Críticas não executadas", r.naoExecutadas.length]);
  expect(tabela(wb, "Não executadas").slice(1).every(row => row[0] !== "C8")).toBe(true);
  for (const sheet of wb.SheetNames) expect(JSON.stringify(tabela(wb, sheet))).not.toContain("C8");
  expect(JSON.stringify(linhas)).toBe(antes);
});
