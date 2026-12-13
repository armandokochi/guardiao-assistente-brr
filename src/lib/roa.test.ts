import { describe, expect, it } from "vitest";
import { cnpjValido, colunasSaoRoa, ehAbaRoa, validarRoa } from "./roa";
import { checagensAutomaticas } from "./analise-aneel";
import { consolidar, filtrarBase, ajustarJuncao, juncaoSchema, type Fonte } from "./formatacao";
import type { AbaLayout } from "./layout-aneel";

const COLS = ["IDE_RO_ANALITICO", "CD_ODI", "CD_CLS_CUSTO", "VL_TOT", "DT_LCMTO", "QTD", "FLG_PLPT", "CNPJ_FORN"];
const ok = { IDE_RO_ANALITICO: "1", CD_ODI: "OD1", CD_CLS_CUSTO: "C1", VL_TOT: 10, DT_LCMTO: "2024-05-31", QTD: 1, FLG_PLPT: 1, CNPJ_FORN: "11.222.333/0001-81" };

describe("ROA", () => {
  it("reconhece abas e colunas do ROA", () => {
    expect(ehAbaRoa("ROA")).toBe(true);
    expect(ehAbaRoa("AIS")).toBe(false);
    expect(colunasSaoRoa(COLS)).toBe(true);
    expect(colunasSaoRoa(["CD_ODI"])).toBe(false);
  });
  it("valida CNPJ pelos dígitos verificadores", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-82")).toBe(false);
    expect(cnpjValido("11111111111111")).toBe(false);
  });
  it("lançamento correto não gera achados", () => {
    expect(validarRoa([ok], COLS)).toEqual([]);
  });
  it("aponta obrigatório vazio, data inválida, flag fora de 0/1, número em texto, CNPJ e identificador repetido", () => {
    const r = validarRoa([ok, { ...ok, CD_ODI: null, DT_LCMTO: "31/02/2024", FLG_PLPT: "S", VL_TOT: "abc", CNPJ_FORN: "123" }], COLS);
    const regras = r.map((a) => a.regra_codigo).sort();
    expect(regras).toEqual(["ROA-CNPJ", "ROA-DATA", "ROA-FLAG", "ROA-IDE-DUPLICADO", "ROA-NUMERO", "ROA-OBRIGATORIO"]);
    expect(r.every((a) => a.linha === 1 && a.origem === "automatica")).toBe(true);
  });
  it("valor zero é alerta baixo", () => {
    expect(validarRoa([{ ...ok, VL_TOT: 0 }], COLS)[0]).toMatchObject({ regra_codigo: "ROA-VALOR-ZERO", severidade: "Baixa" });
  });
  it("checagens automáticas incluem as do ROA só quando as colunas são do ROA", () => {
    expect(checagensAutomaticas([{ ...ok, CD_ODI: null }], COLS).some((a) => a.regra_codigo === "ROA-OBRIGATORIO")).toBe(true);
    expect(checagensAutomaticas([{ CD_ODI: null, X: 1 }], ["CD_ODI", "X"]).some((a) => a.regra_codigo.startsWith("ROA"))).toBe(false);
  });
});

describe("filtros da base (obra encerrada)", () => {
  const linhas = [{ OBRA: "A", SIT: "Encerrada", V: 1 }, { OBRA: "B", SIT: "Em curso", V: 2 }, { OBRA: "C", SIT: "ENCERRADA ", V: 3 }, { OBRA: "D", SIT: null, V: 4 }];
  it("filtra por igual, diferente, preenchido e vazio, com vários valores por ;", () => {
    expect(filtrarBase(linhas, [{ coluna: "SIT", operador: "igual", valor: "encerrada" }]).map((l) => l["OBRA"])).toEqual(["A", "C"]);
    expect(filtrarBase(linhas, [{ coluna: "SIT", operador: "diferente", valor: "Encerrada" }]).map((l) => l["OBRA"])).toEqual(["B", "D"]);
    expect(filtrarBase(linhas, [{ coluna: "SIT", operador: "vazio" }]).map((l) => l["OBRA"])).toEqual(["D"]);
    expect(filtrarBase(linhas, [{ coluna: "SIT", operador: "igual", valor: "Em curso;Encerrada" }])).toHaveLength(3);
    expect(filtrarBase(linhas)).toHaveLength(4);
  });
  const fonte: Fonte = { id: "leg.xlsx › Razao", arquivo: "leg.xlsx", aba: "Razao", colunas: ["OBRA", "SIT", "V"], linhas };
  const destino: AbaLayout = { aba: "ROA", titulo: "Razao-analitico", colunas: [{ codigo: "CD_ODI", nome: "ODI" }, { codigo: "VL_TOT", nome: "Valor" }] } as AbaLayout;
  const mapa = [{ codigo: "CD_ODI", origem: { fonte: fonte.id, coluna: "OBRA" } }, { codigo: "VL_TOT", origem: { fonte: fonte.id, coluna: "V" } }];
  it("consolida 1 linha por lançamento de obra encerrada e informa as excluídas", () => {
    const r = consolidar([fonte], { base: fonte.id, ligacoes: [], filtros: [{ coluna: "SIT", operador: "igual", valor: "Encerrada" }] }, mapa, destino);
    expect(r.linhas).toEqual([{ CD_ODI: "A", VL_TOT: 1 }, { CD_ODI: "C", VL_TOT: 3 }]);
    expect(r.filtradas).toBe(2);
  });
  it("configurações antigas sem filtros continuam válidas e geram todas as linhas", () => {
    const antiga = juncaoSchema.parse({ base: fonte.id, ligacoes: [] });
    expect(antiga.filtros).toBeUndefined();
    expect(consolidar([fonte], antiga, mapa, destino).linhas).toHaveLength(4);
  });
  it("rejeita filtro com coluna ausente e o ajuste remove filtros de colunas inexistentes", () => {
    expect(() => consolidar([fonte], { base: fonte.id, ligacoes: [], filtros: [{ coluna: "X", operador: "vazio" }] }, mapa, destino)).toThrow(/Filtro/);
    expect(ajustarJuncao({ base: fonte.id, ligacoes: [], filtros: [{ coluna: "X", operador: "vazio" }, { coluna: "SIT", operador: "preenchido" }] }, [fonte]).filtros).toEqual([{ coluna: "SIT", operador: "preenchido" }]);
  });
});
