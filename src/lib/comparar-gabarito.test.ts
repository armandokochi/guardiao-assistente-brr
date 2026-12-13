import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { celulasIguais, compararComGabarito, diferencasXlsx, lerTabelaComChave } from "./comparar-gabarito";

describe("comparar com gabarito", () => {
  it("valores dentro da tolerância de 0,01 são iguais; fora não", () => {
    expect(celulasIguais(10.004, 10)).toBe(true);
    expect(celulasIguais(10.02, 10)).toBe(false);
    expect(celulasIguais("1.234,56", 1234.56)).toBe(true);
  });
  it("texto ignora maiúsculas e espaços, mas zero à esquerda conta", () => {
    expect(celulasIguais("  Obra  Encerrada ", "OBRA ENCERRADA")).toBe(true);
    expect(celulasIguais("00", 0)).toBe(false);
    expect(celulasIguais("07624206000131", "07624206000131")).toBe(true);
  });
  it("datas comparam pelo dia (serial, aaaa-mm-dd, dd/mm/aaaa ou Date)", () => {
    expect(celulasIguais(45357, "2024-03-06")).toBe(true);
    expect(celulasIguais("06/03/2024", new Date(2024, 2, 6))).toBe(true);
    expect(celulasIguais(45358, "2024-03-06")).toBe(false);
  });
  it("compara por chave, calcula % por coluna, linhas faltantes e ignora colunas", () => {
    const esperado = [{ TXT_DOC: "A", VL_TOT: 10, IDE_RO_ANALITICO: 1 }, { TXT_DOC: "B", VL_TOT: 5, IDE_RO_ANALITICO: 2 }, { TXT_DOC: "C", VL_TOT: 1, IDE_RO_ANALITICO: 3 }];
    const gerado = [{ txt_doc: "b", VL_TOT: 6, IDE_RO_ANALITICO: 9 }, { txt_doc: "a", VL_TOT: 10, IDE_RO_ANALITICO: 8 }, { txt_doc: "D", VL_TOT: 1 }];
    const r = compararComGabarito(gerado, esperado, { chave: "TXT_DOC", ignorar: ["ide_ro_analitico"] });
    expect(r.colunas).toEqual([{ coluna: "VL_TOT", iguais: 1, total: 2, percentual: 50 }]);
    expect(r.soGerado).toEqual(["D"]);
    expect(r.soEsperado).toEqual(["C"]);
    expect(r.diferencas).toEqual([{ chave: "B", coluna: "VL_TOT", gerado: 6, esperado: 5 }]);
    expect(r.percentual).toBeCloseTo(25);
  });
  it("100% quando tudo bate", () => {
    const l = [{ TXT_DOC: "A", X: "1" }];
    expect(compararComGabarito(l, l, { chave: "TXT_DOC" }).percentual).toBe(100);
  });
  it("lê a tabela a partir da linha que contém a chave e exporta as diferenças", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Título"], [], ["TXT_DOC", "VL_TOT"], ["A", 1]]), "ROA");
    expect(lerTabelaComChave(wb, "txt_doc")).toEqual([{ TXT_DOC: "A", VL_TOT: 1 }]);
    const r = compararComGabarito([{ TXT_DOC: "A", VL_TOT: 2 }], [{ TXT_DOC: "A", VL_TOT: 1 }], { chave: "TXT_DOC" });
    const lido = XLSX.read(diferencasXlsx(r), { type: "array" });
    expect(XLSX.utils.sheet_to_json(lido.Sheets["Diferenças"]!)).toEqual([{ TXT_DOC: "A", Coluna: "VL_TOT", Gerado: 2, Esperado: 1 }]);
  });
});
