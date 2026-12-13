import { describe, expect, it } from "vitest";
import { criticasRoa, colunasUsadasPorArquivo, COL_NATUREZA_ROA } from "./criticas-roa";
import { checagensAutomaticas } from "./analise-aneel";
import { medirCobertura } from "./entregas";
import { configDaAba, vazioEhEsperado, PADRAO_ROA } from "./criticas-config";

const COLS = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "CD_CLS_CUSTO", "COD_ITEM", "CD_NG", "CD_CA", "FLG_PLPT", "QTD", "UNIDADE", "VL_TOT", "DT_LCMTO", "CD_PEDIDO", "TXT_DOC", "NR_TUC", "NR_A1", "TXT_NOM_FORN", "TXT_NF", "TXT_ITEMNF", "CNPJ_FORN", "NR_SERIENF", COL_NATUREZA_ROA, "COMPL"];
let seq = 0;
const linha = (o: Record<string, unknown>) => ({ IDE_RO_ANALITICO: `L${++seq}`, CD_ODI: "100", CD_SUBODI: "100-1", CD_CLS_CUSTO: "X", DT_LCMTO: 45300, VL_TOT: 0, [COL_NATUREZA_ROA]: "2184", ...o });
const mat = (o: Record<string, unknown> = {}) => linha({ CD_NG: "1", COD_ITEM: "M1", QTD: 1, UNIDADE: "UN", NR_TUC: "190", VL_TOT: 100, ...o });
const natureza = { colunasChave: ["CODNTZ_LCT"], linhas: ["2184", "93", "62", "9"].map((c) => ({ valores: { CODNTZ_LCT: c } })) };
const regras = (r: ReturnType<typeof criticasRoa>, c: string) => r.achados.filter((a) => a.regra_codigo === `ROA-${c}`);

describe("críticas do ROA", () => {
  it("C1 fecha quando ROA = soma absoluta da origem-65 e saldo com natureza 9 é zero; ignora linhas sem obra", () => {
    const linhas = [mat({ VL_TOT: 100 }), linha({ CD_NG: "3", CD_CA: "5", VL_TOT: 50 })];
    const o65 = { arquivo: "origem-65.xlsx", colunas: ["codreg_ano", "vallct_lct", "codntz_lct", "datlct_lct"], linhas: [
      { codreg_ano: "100-1", vallct_lct: 100, codntz_lct: "2184", datlct_lct: 45300 },
      { codreg_ano: "100-1", vallct_lct: 50, codntz_lct: "93", datlct_lct: 45300 },
      { codreg_ano: "100-1", vallct_lct: -150, codntz_lct: "9", datlct_lct: 45310 },
      { codreg_ano: "", vallct_lct: 999, codntz_lct: "93" },
    ] };
    const r = criticasRoa(linhas, COLS, { origem65: o65 });
    expect(r.obras).toEqual([{ obra: "100-1", roa: 150, origem: 150, diferenca: 0, saldo: 0, fechada: true }]);
    expect(regras(r, "C1")).toHaveLength(0);
    const r2 = criticasRoa([mat({ VL_TOT: 90 })], COLS, { origem65: o65 });
    expect(regras(r2, "C1")).toHaveLength(1);
    expect(r2.obras[0]!.diferenca).toBe(-60);
  });

  it("C8 acusa lançamento posterior à natureza 9 da mesma obra", () => {
    const o65 = { arquivo: "o65", colunas: ["codreg_ano", "vallct_lct", "codntz_lct", "datlct_lct"], linhas: [{ codreg_ano: "100-1", vallct_lct: 0, codntz_lct: "9", datlct_lct: 45300 }] };
    const r = criticasRoa([mat({ DT_LCMTO: 45300 }), mat({ DT_LCMTO: 45301 })], COLS, { origem65: o65 });
    expect(regras(r, "C8").map((a) => a.linha)).toEqual([1]);
  });

  it("C4 acusa só naturezas fora da tabela; 93 está na tabela e 2184 removida acusa todas as linhas dela", () => {
    const linhas = [mat(), mat(), linha({ CD_NG: "3", CD_CA: "5", [COL_NATUREZA_ROA]: "093" })];
    expect(regras(criticasRoa(linhas, COLS, { natureza }), "C4")).toHaveLength(0);
    const sem2184 = { ...natureza, linhas: natureza.linhas.filter((l) => l.valores.CODNTZ_LCT !== "2184") };
    expect(regras(criticasRoa(linhas, COLS, { natureza: sem2184 }), "C4")).toHaveLength(2);
  });

  it("C5 exige campos de material e COD_ITEM no cadastro", () => {
    const materiais = { arquivo: "materiais.xlsx", colunas: ["COD_ITEM"], linhas: [{ COD_ITEM: "M1" }] };
    const r = criticasRoa([mat(), mat({ COD_ITEM: null }), mat({ COD_ITEM: "ZZ" })], COLS, { materiais });
    expect(regras(r, "C5").map((a) => [a.linha, a.coluna])).toEqual([[1, "COD_ITEM"], [2, "COD_ITEM"]]);
  });

  it("C6 acusa campos de material em NG diferente de 1/2", () => {
    const r = criticasRoa([linha({ CD_NG: "3", CD_CA: "5", COD_ITEM: "M1" }), linha({ CD_NG: "4", CD_CA: "1" })], COLS);
    expect(regras(r, "C6").map((a) => [a.linha, a.coluna])).toEqual([[0, "COD_ITEM"]]);
  });

  it("C7 acusa NG 3/4 sem CA e natureza 62 sem NAT.18x quando há coluna de complemento", () => {
    const linhas = [linha({ CD_NG: "3" }), linha({ CD_NG: "3", CD_CA: "5", [COL_NATUREZA_ROA]: "62", COMPL: "" }), linha({ CD_NG: "3", CD_CA: "2", [COL_NATUREZA_ROA]: "62", COMPL: "NAT.182" })];
    const r = criticasRoa(linhas, COLS, { colunaComplemento: "COMPL" });
    expect(regras(r, "C7").map((a) => a.linha)).toEqual([0, 1]);
    expect(criticasRoa(linhas, COLS).naoExecutadas.some((n) => n.codigo === "C7")).toBe(true);
  });

  it("C9 acusa obra sem saldo de NG 1 e C11 saldo negativo por obra e NG", () => {
    const r = criticasRoa([mat({ VL_TOT: 100 }), linha({ CD_SUBODI: "200", CD_NG: "3", CD_CA: "5", VL_TOT: -10 })], COLS);
    expect(regras(r, "C9").map((a) => a.comentario)).toEqual([expect.stringContaining("Obra 200")]);
    expect(regras(r, "C11").map((a) => a.linha)).toEqual([1]);
    const ok = criticasRoa([mat({ VL_TOT: 100 }), mat({ VL_TOT: -40 })], COLS);
    expect(regras(ok, "C9")).toHaveLength(0);
    expect(regras(ok, "C11")).toHaveLength(0);
  });

  it("C10 acusa arquivo ausente e cabeçalho diferente, aceitando arquivo vazio com cabeçalho", () => {
    const esperados = [{ arquivo: "origem-51.xlsx", colunas: ["a", "b"], exato: true }, { arquivo: "origem-86.xlsx", colunas: ["x"] }];
    const ok = criticasRoa([mat()], COLS, { arquivosEsperados: esperados, arquivosRecebidos: [{ arquivo: "origem-51.xlsx", colunas: ["A", "B"] }, { arquivo: "origem-86.xlsx", colunas: ["x", "y"] }] });
    expect(regras(ok, "C10")).toHaveLength(0);
    const r = criticasRoa([mat()], COLS, { arquivosEsperados: esperados, arquivosRecebidos: [{ arquivo: "origem-51.xlsx", colunas: ["a", "c"] }] });
    expect(regras(r, "C10").map((a) => a.comentario)).toEqual([expect.stringContaining("Faltam: b"), expect.stringContaining("ausente: origem-86.xlsx")]);
  });

  it("colunas usadas da configuração saem por arquivo", () => {
    const j = { base: "mov.xlsx › P1", ligacoes: [{ fonte: "o86.xlsx › P1", chavesBase: ["k"], chavesFonte: ["c1", "c2"] }] };
    expect(colunasUsadasPorArquivo(["mov.xlsx", "o86.xlsx"], j, [{ origem: { fonte: "mov.xlsx › P1", coluna: "v" } }])).toEqual([{ arquivo: "mov.xlsx", colunas: ["k", "v"] }, { arquivo: "o86.xlsx", colunas: ["c1", "c2"] }]);
  });
});

describe("valor negativo configurável", () => {
  it("no ROA, crédito negativo não gera achado de negativo", () => {
    const a = checagensAutomaticas([mat({ VL_TOT: -100, QTD: -1 })], COLS);
    expect(a.filter((x) => x.regra_codigo.includes("NEGATIVO") || x.regra_codigo.includes("SINAL"))).toHaveLength(0);
  });
  it("com coluna D/C, só alerta quando o sinal contraria o indicador", () => {
    const cfg = { ...configDaAba(null, "ROA", COLS), colunaDC: "DC" };
    const a = checagensAutomaticas([mat({ VL_TOT: -100, QTD: -1, DC: "C" }), mat({ VL_TOT: -5, DC: "D" })], [...COLS, "DC"], cfg);
    expect(a.filter((x) => x.regra_codigo === "AUTO-SINAL-DC").map((x) => x.linha)).toEqual([1]);
  });
  it("fora do ROA continua alertando negativo", () => {
    expect(checagensAutomaticas([{ VL_X: -1 }], ["VL_X"]).some((x) => x.regra_codigo === "AUTO-NEGATIVO")).toBe(true);
  });
});

describe("vazios esperados na cobertura", () => {
  it("regras do ROA cobrem vazios por campo e condição", () => {
    const regrasVazio = PADRAO_ROA.vaziosEsperados;
    expect(vazioEhEsperado({ CD_NG: "3" }, "COD_ITEM", regrasVazio)).toBe(true);
    expect(vazioEhEsperado({ CD_NG: "1" }, "COD_ITEM", regrasVazio)).toBe(false);
    expect(vazioEhEsperado({ TXT_NF: "" }, "CNPJ_FORN", regrasVazio)).toBe(true);
    expect(vazioEhEsperado({ TXT_NF: "123" }, "CNPJ_FORN", regrasVazio)).toBe(false);
    expect(vazioEhEsperado({}, "CD_PEDIDO", regrasVazio)).toBe(true);
  });
  it("ROA chega a 100% sem justificar colunas inteiras", () => {
    const colunas = ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO", "CD_NG", "COD_ITEM", "CD_PEDIDO", "TXT_NF", "CNPJ_FORN"].map((c) => ({ codigo: c, nome: c }));
    const linhas = [{ IDE_RO_ANALITICO: "1", CD_ODI: "1", VL_TOT: -5, DT_LCMTO: 1, CD_NG: "3", TXT_NF: "5", CNPJ_FORN: "y" }, { IDE_RO_ANALITICO: "2", CD_ODI: "1", VL_TOT: 5, DT_LCMTO: 1, CD_NG: "1", COD_ITEM: "M", TXT_NF: "9", CNPJ_FORN: "x" }];
    const c = medirCobertura({ aba: "ROA", titulo: "ROA", colunas }, linhas);
    expect(c.preenchidas).toBe(c.total);
    expect(c.vaziosEsperados).toBe(3);
    const sem = medirCobertura({ aba: "ROA", titulo: "ROA", colunas }, linhas, undefined, undefined, []);
    expect(sem.preenchidas).toBeLessThan(sem.total);
  });
});
