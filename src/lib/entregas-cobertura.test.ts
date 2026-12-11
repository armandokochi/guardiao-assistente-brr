import { describe, expect, it } from "vitest";
import { medirCobertura, progressoEntrega, type Justificativa } from "./entregas";
import { complementarLinhas } from "./formatacao";
const aba = { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "ID", nome: "ID" }, { codigo: "VALOR", nome: "Valor" }] };
const linhas = [{ ID: 1, VALOR: null }, { ID: 2, VALOR: 0 }];
const proc = { id: "p", aba: "AIS", created_at: "2026-12-01", achados: 0, pendentes: 0, cobertura: medirCobertura(aba, linhas) };
const just: Justificativa = { aba: "AIS", coluna: "VALOR", justificativa: "Não aplicável conforme referência aprovada", aprovado_por: "Equipe", aprovado_em: "2026-12-01" };
describe("preenchimento e conclusão da entrega", () => {
  it("mede células reais, aceita zero e mantém vazio pendente", () => {
    expect(proc.cobertura).toMatchObject({ total: 4, preenchidas: 3, linhas: 2, colunas: 2, linhasCompletas: 1 });
    const r = progressoEntrega(["AIS"], [proc], {}, []); expect(r.percentual).toBe(75); expect(r.completa).toBe(false); expect(r.itens[0]?.pendentes).toBe(1);
  });
  it("só dispensa vazio após justificativa aprovada e mantém o valor vazio", () => {
    const r = progressoEntrega(["AIS"], [proc], {}, [just]);
    expect(r.percentual).toBe(100); expect(r.completa).toBe(true); expect(r.itens[0]).toMatchObject({ dispensadas: 1, linhasCompletas: 2, colunasCompletas: 2 });
    expect(linhas[0]?.VALOR).toBeNull();
  });
  it("revogar aprovação devolve o campo ao estado pendente", () => {
    expect(progressoEntrega(["AIS"], [proc], {}, [just]).completa).toBe(true);
    expect(progressoEntrega(["AIS"], [proc], {}, []).completa).toBe(false);
  });
  it("aba sem registros ou cobertura antiga não vira completa por existir um processamento", () => {
    const vazio = { ...proc, cobertura: medirCobertura(aba, []) }; expect(progressoEntrega(["AIS"], [vazio], {}, []).completa).toBe(false);
    expect(progressoEntrega(["AIS"], [{ ...proc, cobertura: null }], {}, []).percentual).toBe(0);
  });
  it("aba não trabalhada só conclui com justificativa de aba inteira", () => {
    const r = progressoEntrega(["AIS", "ROD"], [proc], {}, [just]); expect(r.percentual).toBe(50); expect(r.completa).toBe(false);
    expect(r.itens[1]?.percentual).toBeNull();
    expect(progressoEntrega(["AIS", "ROD"], [proc], {}, [just, { ...just, aba: "ROD", coluna: "" }]).completa).toBe(true);
  });
  it("escolha explícita determina a cobertura e ignora justificativas de outra aba", () => {
    const novo = { ...proc, id: "novo", created_at: "2026-12-02", cobertura: medirCobertura(aba, [{ ID: 1, VALOR: 5 }]) };
    expect(progressoEntrega(["AIS"], [proc, novo], { AIS: "p" }, [{ ...just, aba: "ROD" }]).completa).toBe(false);
  });
});
describe("frentes dentro da aba", () => {
  it("conta as colunas e linhas próprias de cada frente, sem exigir campos de outro bloco", () => {
    const saldo = [{ codigo: "CONTA", nome: "Conta" }, { codigo: "SALDO", nome: "Saldo" }, { codigo: "DATA", nome: "Data" }];
    const c = medirCobertura(aba, [{ ID: 1, VALOR: 7, __frente: "Movimentação" }, { CONTA: 10, SALDO: 8, DATA: "2026-12-01", __frente: "Saldo" }], ["Movimentação", "Saldo"], { Movimentação: aba.colunas, Saldo: saldo });
    const r = progressoEntrega(["AIS"], [{ ...proc, cobertura: c }], {}, []);
    expect(c).toMatchObject({ total: 5, preenchidas: 5, colunas: 5 }); expect(r.completa).toBe(true); expect(r.itens[0]).toMatchObject({ colunasCompletas: 5, linhasCompletas: 2, frentesConcluidas: 2 });
  });
  it("uma frente preenchida não conclui a aba quando outra continua sem dados", () => {
    const c = medirCobertura(aba, [{ ID: 1, VALOR: 2, __frente: "Movimentação" }], ["Movimentação", "Amortização"]);
    const r = progressoEntrega(["AIS"], [{ ...proc, cobertura: c }], {}, []); expect(r.completa).toBe(false); expect(r.percentual).toBe(50); expect(r.itens[0]?.frentesFaltando).toEqual(["Amortização"]);
    expect(progressoEntrega(["AIS"], [{ ...proc, cobertura: c }], {}, [{ ...just, coluna: "" }]).completa).toBe(true);
  });
});
describe("complementação por chave Aneel", () => {
  it("completa campos vazios, adiciona linhas e preserva dados e linhas anteriores", () => {
    const anteriores = [{ ID: 1, VALOR: null, OUTRO: 10 }, { ID: 2, VALOR: 7 }];
    expect(complementarLinhas(anteriores, [{ ID: 1, VALOR: 12, OUTRO: null }, { ID: 3, VALOR: 4 }], ["ID"])).toEqual([{ ID: 1, VALOR: 12, OUTRO: 10 }, { ID: 2, VALOR: 7 }, { ID: 3, VALOR: 4 }]);
    expect(anteriores[0]?.VALOR).toBeNull();
  });
  it("recusa conflito em valor aprovado sem alterar o anterior", () => {
    const anterior = [{ ID: 1, VALOR: 7 }]; expect(() => complementarLinhas(anterior, [{ ID: 1, VALOR: 8 }], ["ID"])).toThrow("Conflito"); expect(anterior[0]?.VALOR).toBe(7);
  });
  it("recusa chave ausente, vazia e duplicada", () => {
    expect(() => complementarLinhas([{ ID: 1 }], [{ ID: 1 }], [])).toThrow("Selecione a chave");
    expect(() => complementarLinhas([{ ID: 1 }], [{ ID: null }], ["ID"])).toThrow("vazia");
    expect(() => complementarLinhas([{ ID: 1 }], [{ ID: 1 }, { ID: 1 }], ["ID"])).toThrow("duplicada");
  });
  it("usa chave composta, sem confundir registros de contas diferentes", () => {
    expect(complementarLinhas([{ ID: 1, CONTA: "A", VALOR: 2 }], [{ ID: 1, CONTA: "B", VALOR: 3 }], ["ID", "CONTA"])).toHaveLength(2);
  });
});