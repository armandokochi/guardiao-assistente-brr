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
  it("C1 informa D/C misturados e compara o absoluto do líquido, nunca absolutos linha a linha", () => {
    const linhas = [mat({ VL_TOT: 100 }), linha({ CD_NG: "3", CD_CA: "5", VL_TOT: 50 })];
    const o65 = { arquivo: "origem-65.xlsx", colunas: ["codreg_ano", "numobra", "vallct_lct", "codntz_lct", "datlct_lct"], linhas: [
      { codreg_ano: "100", numobra: "1", vallct_lct: 100, codntz_lct: "2184", datlct_lct: 45300 },
      { codreg_ano: "100", numobra: "1", vallct_lct: 50, codntz_lct: "93", datlct_lct: 45300 },
      { codreg_ano: "100", numobra: "1", vallct_lct: -150, codntz_lct: "9", datlct_lct: 45310 },
      { codreg_ano: "", vallct_lct: 999, codntz_lct: "93" },
    ] };
    const r = criticasRoa(linhas, COLS, { origem65: o65 });
    expect(r.obras[0]).toMatchObject({ obra: "100-1", roa: 150, origem: 0, diferenca: 150, saldo: 150, referenciaAssinada: 0, mistoDC: true, fechada: false });
    expect(regras(r, "C1")).toHaveLength(1);
    expect(regras(r, "C1")[0]).toMatchObject({ linha: null, valor_original: null, escopo: "obra" });
    const r2 = criticasRoa([mat({ VL_TOT: 90 })], COLS, { origem65: o65 });
    expect(regras(r2, "C1")).toHaveLength(1);
    expect(r2.obras[0]!.diferenca).toBe(90);
  });

  it("ROA não compara lançamento posterior com natureza 9", () => {
    const o65 = { arquivo: "o65", colunas: ["codreg_ano", "numobra", "vallct_lct", "codntz_lct", "datlct_lct"], linhas: [{ codreg_ano: "100", numobra: "1", vallct_lct: 0, codntz_lct: "9", datlct_lct: 45300 }] };
    const r = criticasRoa([mat({ DT_LCMTO: 45300 }), mat({ DT_LCMTO: 45301 })], COLS, { origem65: o65 });
    expect(regras(r, "C8")).toHaveLength(0);
    expect(r.naoExecutadas.some(n => n.codigo === "C8")).toBe(false);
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

describe("Correção isolada C1/C7/C8/C10", () => {
  const origem = (ls: Record<string, unknown>[]) => ({ arquivo: "origem-65.xlsx", colunas: ["codreg_ano", "numobra", "vallct_lct", "codntz_lct_lct", "dataecr"], linhas: ls });
  const ref = (extra: Record<string, unknown> = {}) => ({ codreg_ano: "100", numobra: "1", vallct_lct: -100, codntz_lct_lct: 9, dataecr: 45310, ...extra });
  it("C1 concilia líquido assinado e separa diferença, referência e saldo", () => {
    const r = criticasRoa([mat()], COLS, { origem65: origem([ref()]) });
    expect(r.obras[0]).toMatchObject({ roa: 100, origem: 100, diferenca: 0, referenciaAssinada: -100, saldo: 0, fechada: true });
    expect(regras(r, "C1")).toHaveLength(0);
    const misto = criticasRoa([mat()], COLS, { origem65: origem([ref({ vallct_lct: -120 }), ref({ vallct_lct: 20 })]) });
    expect(misto.obras[0]).toMatchObject({ origem: 100, referenciaAssinada: -100, mistoDC: true, diferenca: 0, saldo: 0 });
  });
  it("presença unilateral gera achado mesmo com zero; sem linha fictícia", () => {
    const r = criticasRoa([], COLS, { origem65: origem([ref({ vallct_lct: 0 })]) });
    expect(regras(r, "C1")[0]).toMatchObject({ escopo: "obra", identificacao: "100-1", linha: null, valor_original: null, coluna: "" });
    expect(r.obras[0]?.fechada).toBe(false);
    const s = criticasRoa([mat({ VL_TOT: 0 })], COLS, { origem65: origem([]) });
    expect(regras(s, "C1")).toHaveLength(1);
  });
  it("zeros textuais preservados e números integrais não ganham .0; chave vazia/sem hífen não usa CD_ODI", () => {
    const r = criticasRoa([mat({ CD_SUBODI: "001-02" })], COLS, { origem65: origem([ref({ codreg_ano: "001", numobra: "02" })]) });
    expect(r.obras).toHaveLength(1); expect(r.obras[0]?.fechada).toBe(true);
    expect(criticasRoa([mat()], COLS, { origem65: origem([ref({ codreg_ano: 100, numobra: 1 })]) }).obras[0]?.fechada).toBe(true);
    const invalidas = criticasRoa([mat({ CD_SUBODI: "" }), mat({ CD_SUBODI: "ABC" })], COLS, { origem65: origem([]) });
    expect(invalidas.obras.map(o => o.obra)).toEqual(["", "ABC"]);
    expect(invalidas.obras.every(o => o.odi === "Sem ODI identificável")).toBe(true);
  });
  it("C7 associa por chave única e informa ausente/ambígua sem usar posição", () => {
    const ls = [linha({ TXT_DOC: "A", [COL_NATUREZA_ROA]: 62, CD_NG: "3", CD_CA: "5" }), linha({ TXT_DOC: "B", [COL_NATUREZA_ROA]: 62, CD_NG: "3", CD_CA: "2" })];
    const movimento = { arquivo: "mov", colunas: ["chave_primaria", "dsccpm_his_lct"], linhas: [{ chave_primaria: "B", dsccpm_his_lct: "NAT.182" }, { chave_primaria: "A", dsccpm_his_lct: "resíduo" }] };
    expect(regras(criticasRoa(ls, COLS, { movimento }), "C7").map(a => a.linha)).toEqual([0]);
    const amb = criticasRoa(ls, COLS, { movimento: { ...movimento, linhas: [...movimento.linhas, movimento.linhas[1]!] } });
    expect(regras(amb, "C7")).toHaveLength(0); expect(amb.naoExecutadas.some(n => n.motivo.includes("ambígua"))).toBe(true);
    const aus = criticasRoa(ls, COLS, { movimento: { ...movimento, linhas: [] } });
    expect(aus.naoExecutadas.filter(n => n.codigo === "C7")).toHaveLength(2);
  });
  it("ROA ignora referências de data ausentes, compostas ou conflitantes na origem-65", () => {
    const ls = [mat({ DT_LCMTO: 45311 }), mat({ CD_SUBODI: "200-1", DT_LCMTO: 45311 })];
    const r = criticasRoa(ls, COLS, { origem65: origem([ref(), ref({ codreg_ano: 200, dataecr: 45312 })]) });
    expect(regras(r, "C8")).toHaveLength(0);
    const comp = { ...origem([ref({ anoctz_lct: 2024, mesctz_lct: 1, diactz_lct: 1, dataecr: null })]), colunas: ["codreg_ano", "numobra", "vallct_lct", "codntz_lct_lct", "anoctz_lct", "mesctz_lct", "diactz_lct"] };
    expect(regras(criticasRoa([mat({ DT_LCMTO: 45293 })], COLS, { origem65: comp }), "C8")).toHaveLength(0);
    const conflict = { ...comp, colunas: [...comp.colunas, "dataecr"], linhas: [ref({ anoctz_lct: 2024, mesctz_lct: 1, diactz_lct: 1 })] };
    expect(criticasRoa([mat()], COLS, { origem65: conflict }).naoExecutadas.some(n => n.codigo === "C8" && n.motivo.includes("conflitante"))).toBe(false);
    expect(criticasRoa([mat()], COLS, { origem65: origem([ref({ dataecr: "inválida" })]) }).naoExecutadas.some(n => n.codigo === "C8")).toBe(false);
  });
  it("C10 resolve derivadas declaradas por fonte; nome parecido nativo continua obrigatório", () => {
    const j = { base: "mov.xlsx › P", derivadas: [{ fonte: "mov.xlsx › P", nome: "chave", partes: [{ coluna: "a" }, { texto: "-" }, { coluna: "b" }] }], ligacoes: [{ fonte: "outro.xlsx › P", chaveBase: "chave", chaveFonte: "chave" }] };
    const expected = colunasUsadasPorArquivo(["mov.xlsx", "outro.xlsx"], j);
    expect(expected).toEqual([{ arquivo: "mov.xlsx", colunas: ["a", "b"] }, { arquivo: "outro.xlsx", colunas: ["chave"] }]);
    const r = criticasRoa([], COLS, { arquivosEsperados: expected, arquivosRecebidos: [{ arquivo: "mov.xlsx", colunas: ["a"] }, { arquivo: "outro.xlsx", colunas: [] }] });
    expect(regras(r, "C10")).toHaveLength(2); expect(regras(r, "C10").every(a => a.linha === null && a.escopo === "arquivo" && a.valor_original === null)).toBe(true);
  });
  it("referência manual inexistente não vira reconhecimento silencioso", () => {
    const r = criticasRoa([mat()], COLS, { origem65: origem([ref()]), colunas65: { obra: "nao_existe" } });
    expect(r.obras).toHaveLength(0); expect(r.naoExecutadas.some(n => n.codigo === "C1")).toBe(true);
  });
});
