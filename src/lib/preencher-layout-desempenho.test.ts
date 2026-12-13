import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { preencherLayout, preencherLayoutAsync } from "./preencher-layout";

// 32 colunas no formato do ROA (nomes e códigos técnicos), com uma linha de exemplo do modelo.
const codigos = ["IDE_RO_ANALITICO", "CD_ODI", "TXT_DOC", "DT_LCMTO", "VL_TOT", "NR_A1", "NR_A2", "NR_A3", "NR_A4", "NR_A5", "NR_A6", "CNPJ_FORN",
  ...Array.from({ length: 20 }, (_, i) => `TXT_C${i + 1}`)];
const layout = [{ aba: "ROA", titulo: "ROA", colunas: codigos.map((c) => ({ codigo: c, nome: `Nome ${c}` })) }];
function modelo() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([["Razão de Obras Analítico"], [], codigos.map((c) => `Nome ${c}`), codigos, codigos.map(() => "exemplo")]);
  XLSX.utils.book_append_sheet(wb, ws, "ROA");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Outra aba"], [1]]), "AIS");
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
}
const linha = (i: number) => Object.fromEntries(codigos.map((c, j) => [c, c === "VL_TOT" ? (i % 30 === 0 ? -i : i) / 100 : c === "DT_LCMTO" ? 45357 : c.startsWith("NR_A") ? (i % 2 ? "01" : "00") : c === "CNPJ_FORN" ? "07624206000131" : c === "TXT_DOC" ? `DOC${i}` : `v${i}-${j}`]));
const gerar = (n: number) => Array.from({ length: n }, (_, i) => linha(i + 1));
function relidas(bytes: Uint8Array) {
  const ws = XLSX.read(bytes, { type: "array" }).Sheets["ROA"]!;
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { range: 3, defval: null, raw: true });
}

describe("desempenho e integridade da cópia do layout", () => {
  it("5.000 linhas em poucos segundos, lidas de volta iguais às gravadas", () => {
    const dados = gerar(5000), t = performance.now();
    const bytes = preencherLayout(modelo(), layout, { ROA: dados });
    const ms = performance.now() - t;
    expect(ms).toBeLessThan(15_000);
    const lidas = relidas(bytes);
    expect(lidas).toHaveLength(5000);
    expect(lidas[0]).toMatchObject({ TXT_DOC: "DOC1", NR_A1: "01", CNPJ_FORN: "07624206000131", DT_LCMTO: 45357 });
    expect(lidas[4999]).toMatchObject({ TXT_DOC: "DOC5000", NR_A2: "00" });
    expect(XLSX.read(bytes, { type: "array" }).Sheets["AIS"]?.["A1"]?.v).toBe("Outra aba");
  }, 60_000);
  it("41.728 linhas em menos de 60 s, em fatias com progresso, sem perda de linhas", async () => {
    const dados = gerar(41_728), progresso: number[] = [], t = performance.now();
    const bytes = await preencherLayoutAsync(modelo(), layout, { ROA: dados }, { progresso: (p) => progresso.push(p.feitas) });
    expect(performance.now() - t).toBeLessThan(60_000);
    expect(progresso.length).toBeGreaterThan(10);
    expect(progresso.at(-1)).toBe(41_728);
    const lidas = relidas(bytes);
    expect(lidas).toHaveLength(41_728);
    expect(new Set(lidas.map((l) => l["TXT_DOC"])).size).toBe(41_728);
    const soma = lidas.reduce((s, l) => s + Number(l["VL_TOT"]), 0), esperado = dados.reduce((s, l) => s + Number(l["VL_TOT"]), 0);
    expect(Math.abs(soma - esperado)).toBeLessThan(0.01);
    expect(lidas.filter((l) => Number(l["VL_TOT"]) < 0)).toHaveLength(dados.filter((l) => Number(l["VL_TOT"]) < 0).length);
  }, 120_000);
});
