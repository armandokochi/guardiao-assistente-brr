import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { preencherLayout } from "./preencher-layout";

const layout = [{ aba: "AIS", titulo: "AIS", colunas: [{ nome: "Identificador", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }, { nome: "Futuro", codigo: "FUTURO" }] }];
function modelo() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([["Título oficial"], [], ["Identificador", "Valor", "Futuro"], ["ID", "VALOR", "FUTURO"], [null, null, "Exemplo do modelo"]]);
  ws["!cols"] = [{ wch: 28 }, { wch: 20 }, { wch: 25 }]; ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  XLSX.utils.book_append_sheet(wb, ws, "AIS"); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Outra aba intacta"], [123]]), "ROD");
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
}
describe("cópia do arquivo de layout original", () => {
  it("preserva todas as partes fora da aba preenchida, incluindo estilos e outra aba", () => {
    const original = modelo(); const copia = preencherLayout(original, layout, { AIS: [{ ID: "001", VALOR: 12, FUTURO: null }] });
    const antes = unzipSync(original), depois = unzipSync(copia);
    for (const path of Object.keys(antes).filter((p) => p !== "xl/worksheets/sheet1.xml")) expect(depois[path]).toEqual(antes[path]);
    const wb = XLSX.read(copia, { type: "array" });
    expect(wb.SheetNames).toEqual(["AIS", "ROD"]); expect(wb.Sheets["AIS"]?.["A1"]?.v).toBe("Título oficial");
    expect(wb.Sheets["AIS"]?.["A5"]?.v).toBe("001"); expect(wb.Sheets["AIS"]?.["B5"]?.v).toBe(12); expect(wb.Sheets["AIS"]?.["C5"]?.v).toBeUndefined();
    expect(unzipSync(original)).toEqual(antes);
  });
  it("preserva a fórmula do modelo quando não há proposta e recusa substituição silenciosa", () => {
    const parts = unzipSync(modelo()); const p = "xl/worksheets/sheet1.xml";
    parts[p] = strToU8(strFromU8(parts[p]!).replace('<sheetData>', '<sheetData>').replace(/<c r="C5"[^>]*>.*?<\/c>/, '<c r="C5"><f>SUM(B5:B6)</f><v>0</v></c>'));
    const bytes = zipSync(parts);
    const copia = XLSX.read(preencherLayout(bytes, layout, { AIS: [{ ID: 1, VALOR: 5, FUTURO: null }] }), { type: "array" });
    expect(copia.Sheets["AIS"]?.["C5"]?.f).toBe("SUM(B5:B6)");
    expect(() => preencherLayout(bytes, layout, { AIS: [{ FUTURO: 7 }] })).toThrow("contém uma fórmula");
  });
  it("não escreve fórmulas executáveis provenientes de texto da extração", () => {
    const wb = XLSX.read(preencherLayout(modelo(), layout, { AIS: [{ ID: "=HYPERLINK(\"https://example.org\")" }] }), { type: "array" });
    expect(wb.Sheets["AIS"]?.["A5"]?.t).toBe("s"); expect(wb.Sheets["AIS"]?.["A5"]?.f).toBeUndefined();
  });
  it("recusa layout sem a aba ou colunas correspondentes", () => {
    expect(() => preencherLayout(modelo(), [{ ...layout[0]!, aba: "Ausente" }], { Ausente: [{ ID: 1 }] })).toThrow("não está no arquivo");
    expect(() => preencherLayout(modelo(), [{ ...layout[0]!, colunas: [{ nome: "Inexistente", codigo: "X" }] }], { AIS: [{ X: 1 }] })).toThrow("localizar todas as colunas");
  });
  it("respeita linhas de tipos e códigos, sem substituir o cabeçalho", () => {
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["AIS"], [], ["Identificador", "Valor", "Futuro"], ["Inteiro", "Duplo", "Texto"], ["ID", "VALOR", "FUTURO"]]), "AIS");
    const result = XLSX.read(preencherLayout(new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })), layout, { AIS: [{ ID: 1 }] }), { type: "array" });
    expect(result.Sheets["AIS"]?.["A5"]?.v).toBe("ID"); expect(result.Sheets["AIS"]?.["A6"]?.v).toBe(1);
  });
  it("preserva códigos quando algumas colunas do modelo não possuem código técnico", () => {
    const l = [{ aba: "AIS", titulo: "AIS", colunas: [{ codigo: "ID", nome: "Identificador" }, { codigo: "VALOR", nome: "Valor" }, { codigo: "TAXA", nome: "Taxa" }, { codigo: "Futuro", nome: "Futuro" }] }];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["AIS"], [], ["Identificador", "Valor", "Taxa", "Futuro"], ["ID", "VALOR", "TAXA"]]), "AIS");
    const result = XLSX.read(preencherLayout(new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })), l, { AIS: [{ ID: 1, VALOR: 12 }] }), { type: "array" });
    expect(result.Sheets["AIS"]?.["A4"]?.v).toBe("ID"); expect(result.Sheets["AIS"]?.["B4"]?.v).toBe("VALOR"); expect(result.Sheets["AIS"]?.["A5"]?.v).toBe(1);
  });
  it("preserva as contas fixas de 5A, procura pela conta e limpa somente valores de exemplo", () => {
    const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet([["5A"], [], ["Movimentação"], ["Identificador Linha", "Conta contábil", "Valor"], ["Inteiro", "Varchar(9)", "Duplo"], ["ID", "CONTA", "VALOR"], [1, 222330101, 0], [2, 222330102, 0]]); XLSX.utils.book_append_sheet(wb, ws, "5A");
    const l = [{ aba: "5A", titulo: "5A", colunas: [{ nome: "Identificador Linha", codigo: "ID" }, { nome: "Conta contábil", codigo: "CONTA" }, { nome: "Valor", codigo: "VALOR" }] }];
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const copia = XLSX.read(preencherLayout(bytes, l, { "5A": [{ ID: 999, CONTA: 222330102, VALOR: 12 }] }), { type: "array" });
    expect(copia.Sheets["5A"]?.["A7"]?.v).toBe(1); expect(copia.Sheets["5A"]?.["B7"]?.v).toBe(222330101); expect(copia.Sheets["5A"]?.["C7"]?.v).toBeUndefined();
    expect(copia.Sheets["5A"]?.["A8"]?.v).toBe(2); expect(copia.Sheets["5A"]?.["C8"]?.v).toBe(12);
    expect(() => preencherLayout(bytes, l, { "5A": [{ CONTA: 123, VALOR: 9 }] })).toThrow("única linha fixa");
    const limpa = XLSX.read(preencherLayout(bytes, l, {}, []), { type: "array" }); expect(limpa.Sheets["5A"]?.["B7"]?.v).toBeUndefined();
  });
  it("preenche cada frente sem misturar blocos com cabeçalhos repetidos", () => {
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["5A"], [], ["Movimentação"], ["Identificador Linha", "Conta contábil", "Valor"], ["Inteiro", "Varchar", "Duplo"], ["ID", "CONTA", "VALOR"], [1, 10, 0], [], ["Amortização"], ["Identificador Linha", "Conta contábil", "Valor"], ["Inteiro", "Varchar", "Duplo"], ["ID", "CONTA", "VALOR"], [1, 10, 0]]), "5A");
    const l = [{ aba: "5A", titulo: "5A", colunas: [{ nome: "Identificador Linha", codigo: "ID" }, { nome: "Conta contábil", codigo: "CONTA" }, { nome: "Valor", codigo: "VALOR" }] }];
    const r = XLSX.read(preencherLayout(new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })), l, { "5A": [{ CONTA: 10, VALOR: 7, __frente: "Frente 2 · Amortização" }] }), { type: "array" });
    expect(r.Sheets["5A"]?.["C7"]?.v).toBeUndefined(); expect(r.Sheets["5A"]?.["C13"]?.v).toBe(7);
  });
  it("remove registros de exemplo de abas não processadas e linhas que sobram", () => {
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Extrato"], [], ["Ano", "Valor"], [2021, 99], [2021, 88]]), "Extrato");
    const l = [{ aba: "Extrato", titulo: "Extrato", colunas: [{ nome: "Ano", codigo: "Ano" }, { nome: "Valor", codigo: "Valor" }] }];
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const copia = XLSX.read(preencherLayout(bytes, l, { Extrato: [{ Ano: 2026, Valor: 12 }] }), { type: "array" }); expect(copia.Sheets["Extrato"]?.["A4"]?.v).toBe(2026); expect(copia.Sheets["Extrato"]?.["A5"]?.v).toBeUndefined();
    const vazia = XLSX.read(preencherLayout(bytes, l, {}), { type: "array" }); expect(vazia.Sheets["Extrato"]?.["B4"]?.v).toBeUndefined(); expect(vazia.Sheets["Extrato"]?.["A3"]?.v).toBe("Ano");
  });
});