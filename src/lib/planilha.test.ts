import { describe, expect, it } from "vitest";
import { normalizarCabecalho, normalizarData, normalizarNumero, resumoEstatistico } from "./planilha";

describe("formatação modelo Aneel", () => {
  it("padroniza cabeçalhos", () => expect(normalizarCabecalho(" Número da Obra ")).toBe("NUMERO_DA_OBRA"));
  it("converte valor em reais", () => expect(normalizarNumero("R$ 1.234,56")).toBe(1234.56));
  it("converte data ISO para dd/mm/aaaa", () => expect(normalizarData("2024-03-05")).toBe("05/03/2024"));
  it("conta duplicadas e vazios", () => {
    const r = resumoEstatistico([{ a: 1, b: null }, { a: 1, b: null }, { a: 2, b: "x" }]);
    expect(r.duplicadas).toBe(1);
    expect(r.colunas[1]?.vazios).toBe(2);
  });
});
