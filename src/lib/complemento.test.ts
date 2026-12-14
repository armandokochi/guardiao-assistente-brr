import { describe, expect, it } from "vitest";
import { checagensAutomaticas } from "./analise-aneel";
import { LIMITE_CONFLITOS, analisarComplemento, camposGerados, complementarLinhas, validarSequencia, verificarChaveUnica } from "./formatacao";

const G = ["IDE"];
const aprovadas = [{ IDE: 1, DOC: "A", __frente: "P", VL: 10 }, { IDE: 2, DOC: "B", __frente: "P", VL: 20 }];
const chaves = ["DOC", "__frente"];

describe("complementação com campo gerado", () => {
  it("ignora o IDE na comparação, mantém o aprovado e numera as novas após o maior", () => {
    const novas = [{ IDE: 1, DOC: "C", __frente: "P", VL: 5 }, { IDE: 2, DOC: "A", __frente: "P", VL: 10 }, { IDE: 3, DOC: "D", __frente: "P", VL: 7 }, { IDE: 4, DOC: "B", __frente: "P", VL: 20 }];
    const { linhas, resumo } = analisarComplemento(aprovadas, novas, chaves, G);
    expect(resumo.conflitos).toBe(0);
    expect(resumo.preservadas).toBe(2); expect(resumo.adicionadas).toBe(2);
    expect(linhas!.map((l) => [l["DOC"], l["IDE"]])).toEqual([["A", 1], ["B", 2], ["C", 3], ["D", 4]]);
    expect(resumo.problemasSequencia).toEqual([]);
    expect(aprovadas[0]!.IDE).toBe(1);
  });
  it("conflito real em outra coluna continua bloqueando e descreve aprovado × novo", () => {
    const novas = [{ IDE: 9, DOC: "A", __frente: "P", VL: 11 }, { IDE: 8, DOC: "B", __frente: "P", VL: 21 }];
    const { linhas, resumo } = analisarComplemento(aprovadas, novas, chaves, G);
    expect(linhas).toBeNull();
    expect(resumo.conflitos).toBe(2); expect(resumo.porColuna).toEqual({ VL: 2 });
    expect(resumo.amostra[0]).toEqual({ chave: "A · P", coluna: "VL", aprovado: 10, novo: 11 });
    expect(() => complementarLinhas(aprovadas, novas, chaves, G)).toThrow(/Conflito em 2 valor\(es\) na chave DOC .*VL: 2.*aprovado 10 × novo 11/);
    expect(aprovadas[0]!.VL).toBe(10);
  });
  it("sem marcar como gerado, o IDE diferente ainda é conflito (regra antiga)", () => {
    expect(() => complementarLinhas(aprovadas, [{ IDE: 5, DOC: "A", __frente: "P", VL: 10 }], chaves)).toThrow("Conflito");
  });
  it("chave duplicada ou vazia em qualquer base bloqueia", () => {
    expect(analisarComplemento(aprovadas, [{ DOC: "C", __frente: "P" }, { DOC: "C", __frente: "P" }], chaves, G).resumo.chaveDuplicada.nova).toBe(1);
    expect(analisarComplemento([...aprovadas, { IDE: 3, DOC: "A", __frente: "P", VL: 1 }], [], chaves, G).resumo.chaveDuplicada.aprovada).toBe(1);
    expect(() => complementarLinhas(aprovadas, [{ DOC: "", __frente: "P" }], chaves, G)).toThrow("vazia");
    expect(verificarChaveUnica([{ DOC: "A" }, { DOC: "a " }], ["DOC"])).toMatch(/não é única/);
    expect(verificarChaveUnica([{ DOC: "A" }, { DOC: "B" }], ["DOC"])).toBe("");
  });
  it("rejeita numeração com repetido, faltante ou vazio", () => {
    expect(validarSequencia([{ IDE: 1 }, { IDE: 2 }], "IDE")).toEqual([]);
    expect(validarSequencia([{ IDE: 1 }, { IDE: 1 }], "IDE")[0]).toMatch(/repetido/);
    expect(validarSequencia([{ IDE: 1 }, { IDE: 3 }], "IDE")[0]).toMatch(/faltantes.*2/);
    expect(validarSequencia([{ IDE: 1 }, { IDE: null }], "IDE")[0]).toMatch(/sem número/);
    expect(() => complementarLinhas([{ IDE: 1, DOC: "A" }, { IDE: 3, DOC: "B" }], [{ IDE: 1, DOC: "C" }], ["DOC"], G)).toThrow(/Numeração inválida/);
  });
  it("só regras puramente sequenciais são campos gerados", () => {
    expect(camposGerados([{ codigo: "IDE", regra: { passos: [{ tipo: "sequencia" }] } }, { codigo: "X", regra: { passos: [{ tipo: "sequencia" }, { tipo: "constante" }] } }, { codigo: "Y" }])).toEqual(["IDE"]);
  });
  it("decisão explícita 'usar origem' aplica o 0, fica registrada e zera pendências", () => {
    const aprov = [{ IDE: 1, DOC: "A", __frente: "P", VL: 100.5 }];
    const d = { chave: "A · P", coluna: "VL", aprovado: 100.5, novo: 0, decisao: "usar_origem" as const, motivo: "Sem lançamento na origem" };
    const { linhas, resumo } = analisarComplemento(aprov, [{ IDE: 7, DOC: "A", __frente: "P", VL: 0 }], chaves, G, [d]);
    expect(resumo.conflitos).toBe(0); expect(resumo.decididos).toEqual([d]);
    expect(linhas).toEqual([{ IDE: 1, DOC: "A", __frente: "P", VL: 0 }]);
    expect(aprov[0]!.VL).toBe(100.5);
  });
  it("decisão desatualizada ou com motivo curto não é aplicada", () => {
    const aprov = [{ IDE: 1, DOC: "A", __frente: "P", VL: 100.5 }];
    const base = { chave: "A · P", coluna: "VL", novo: 0, decisao: "usar_origem" as const };
    const velha = analisarComplemento(aprov, [{ DOC: "A", __frente: "P", VL: 0 }], chaves, G, [{ ...base, aprovado: 100, motivo: "Sem lançamento" }]);
    expect(velha.linhas).toBeNull(); expect(velha.resumo.conflitos).toBe(1); expect(velha.resumo.decisoesDesatualizadas).toBe(1);
    expect(() => complementarLinhas(aprov, [{ DOC: "A", __frente: "P", VL: 0 }], chaves, G, )).toThrow("Conflito");
    expect(analisarComplemento(aprov, [{ DOC: "A", __frente: "P", VL: 0 }], chaves, G, [{ ...base, aprovado: 100.5, motivo: "ok" }]).linhas).toBeNull();
  });
  it("acima do limite de conflitos bloqueia informando o total, sem truncar", () => {
    const n = LIMITE_CONFLITOS + 3;
    const aprov = Array.from({ length: n }, (_, i) => ({ IDE: i + 1, DOC: `D${i}`, __frente: "P", VL: 1 }));
    const { resumo } = analisarComplemento(aprov, aprov.map((l) => ({ ...l, VL: 2 })), chaves, G);
    expect(resumo.conflitos).toBe(n); expect(resumo.excedeLimite).toBe(true); expect(resumo.pendentes).toHaveLength(LIMITE_CONFLITOS);
    expect(() => complementarLinhas(aprov, aprov.map((l) => ({ ...l, VL: 2 })), chaves, G)).toThrow(`Há ${n} conflitos reais`);
  });
  it("ROA-VALOR-ZERO continua ativo para a linha que voltou a 0", () => {
    const cols = ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO", "TXT_DOC"];
    const achados = checagensAutomaticas([{ IDE_RO_ANALITICO: 1, CD_ODI: 5, VL_TOT: 0, DT_LCMTO: 46265, TXT_DOC: "X" }], cols);
    expect(achados.some((a) => a.regra_codigo === "ROA-VALOR-ZERO")).toBe(true);
  });
});
