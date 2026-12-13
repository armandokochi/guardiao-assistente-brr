import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { consolidar, type Fonte } from "./formatacao";
import { preencherLayout } from "./preencher-layout";
import { aplicarFormatosCelula, lerEstrutura } from "./layout-aneel";
import { converterSaida, exibirValor, paraSerialData, tipoDeFormato } from "./tipos-saida";

const destino = { aba: "ROA", titulo: "ROA", colunas: [{ nome: "Atributo 1", codigo: "NR_A1" }, { nome: "CNPJ", codigo: "CNPJ_FORN" }, { nome: "Data", codigo: "DT_LCMTO" }, { nome: "Valor", codigo: "VL_TOT" }, { nome: "Quantidade", codigo: "QTD" }] };
const fonte: Fonte = { id: "mov.xlsx › Mov", arquivo: "mov.xlsx", aba: "Mov", colunas: ["A1", "CNPJ", "DATA", "VALOR", "QTD"], linhas: [
  { A1: "00", CNPJ: "07624206000131", DATA: new Date(2024, 2, 5), VALOR: 10.456, QTD: 1.23456 },
  { A1: "01", CNPJ: "07624206000131", DATA: new Date(2024, 11, 31), VALOR: "1.234,5", QTD: 2 },
] };
const mapa = [
  { codigo: "NR_A1", origem: { fonte: fonte.id, coluna: "A1" } },
  { codigo: "CNPJ_FORN", origem: { fonte: fonte.id, coluna: "CNPJ" } },
  { codigo: "DT_LCMTO", origem: { fonte: fonte.id, coluna: "DATA" } },
  { codigo: "VL_TOT", origem: { fonte: fonte.id, coluna: "VALOR" } },
  { codigo: "QTD", origem: { fonte: fonte.id, coluna: "QTD" } },
];

describe("origem direta preserva tipos", () => {
  const r = consolidar([fonte], { base: fonte.id, ligacoes: [] }, mapa, destino);
  it('texto "00" permanece "00" e "01" permanece "01"', () => {
    expect(r.linhas.map((l) => l["NR_A1"])).toEqual(["00", "01"]);
  });
  it("CNPJ mantém o zero à esquerda", () => expect(r.linhas[0]!["CNPJ_FORN"]).toBe("07624206000131"));
  it("Date vira data real (serial do Excel), não texto dd/mm/aaaa", () => {
    expect(r.linhas[0]!["DT_LCMTO"]).toBe(45356);
    expect(exibirValor(r.linhas[0]!["DT_LCMTO"], "data")).toBe("05/03/2024");
  });
  it("monetário fica com 2 casas; demais números não são arredondados", () => {
    expect(r.linhas.map((l) => l["VL_TOT"])).toEqual([10.46, 1234.5]);
    expect(r.linhas[0]!["QTD"]).toBe(1.23456);
  });
  it("tipo de saída escolhido converte e avisa quando incompatível", () => {
    const r2 = consolidar([fonte], { base: fonte.id, ligacoes: [] }, [{ ...mapa[4]!, tipoSaida: "inteiro" as const }, { ...mapa[0]!, tipoSaida: "inteiro" as const }], destino);
    expect(r2.linhas.map((l) => l["NR_A1"])).toEqual([0, 1]);
    expect(r2.linhas[0]!["QTD"]).toBeNull();
    expect(r2.avisos.join(" ")).toContain("QTD");
  });
  it("conversões fixas por tipo", () => {
    expect(converterSaida(12, "texto", "X").valor).toBe("12");
    expect(converterSaida("31/02/2024", "data", "DT_X").invalido).toBe(true);
    expect(paraSerialData("2024-03-05")).toBe(45356);
  });
});

describe("sugestão do tipo pelo layout", () => {
  it("lê a linha de tipos do layout Aneel", () => {
    const [a] = lerEstrutura([{ aba: "ROA", linhas: [["ROA"], [], ["Atributo", "Data", "Valor"], ["Varchar(2)", "Data", "Duplo"], ["NR_A1", "DT_LCMTO", "VL_TOT"]] }]);
    expect(a!.colunas.map((c) => c.tipo)).toEqual(["texto", "data", "decimal"]);
  });
  it("lê o formato da célula (@ e yyyy-mm-dd)", () => {
    expect(tipoDeFormato("@")).toBe("texto"); expect(tipoDeFormato("yyyy-mm-dd")).toBe("data"); expect(tipoDeFormato("#,##0.00")).toBe("decimal"); expect(tipoDeFormato("General")).toBeUndefined();
    const ws = XLSX.utils.aoa_to_sheet([["ROA"], [], ["Atributo", "Data"], ["NR_A1", "DT_LCMTO"], ["x", 1]]);
    ws["A5"]!.z = "@"; ws["B5"]!.z = "yyyy-mm-dd";
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "ROA");
    const est = lerEstrutura([{ aba: "ROA", linhas: XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null }) }]);
    expect(aplicarFormatosCelula(wb, est)[0]!.colunas.map((c) => c.tipo)).toEqual(["texto", "data"]);
  });
});

describe("exportação de datas", () => {
  function modelo() {
    const ws = XLSX.utils.aoa_to_sheet([["ROA"], [], ["Atributo", "Data"], ["NR_A1", "DT_LCMTO"], ["00", 45000]]);
    ws["B5"]!.z = "yyyy-mm-dd";
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "ROA");
    return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx", cellStyles: true }));
  }
  const layout = [{ aba: "ROA", titulo: "ROA", colunas: [{ nome: "Atributo", codigo: "NR_A1" }, { nome: "Data", codigo: "DT_LCMTO" }] }];
  it("Date e serial são gravados como número com o formato de data do modelo; texto mantém zeros", () => {
    const copia = preencherLayout(modelo(), layout, { ROA: [{ NR_A1: "00", DT_LCMTO: 45356 }, { NR_A1: "01", DT_LCMTO: new Date(2024, 11, 31) }] });
    const ws = XLSX.read(copia, { type: "array", cellNF: true }).Sheets["ROA"]!;
    expect(ws["A5"]?.v).toBe("00"); expect(ws["A6"]?.v).toBe("01");
    expect(ws["B5"]?.t).toBe("n"); expect(ws["B5"]?.v).toBe(45356); expect(ws["B5"]?.z).toBe("yyyy-mm-dd");
    expect(ws["B6"]?.v).toBe(45657);
  });
  it("datas em texto dd/mm/aaaa de processamentos antigos viram data real", () => {
    const ws = XLSX.read(preencherLayout(modelo(), layout, { ROA: [{ NR_A1: "00", DT_LCMTO: "05/03/2024" }] }), { type: "array" }).Sheets["ROA"]!;
    expect(ws["B5"]?.t).toBe("n"); expect(ws["B5"]?.v).toBe(45356);
  });
});
