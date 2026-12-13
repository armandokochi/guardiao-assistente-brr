import { describe, expect, it } from "vitest";
import { exemplosAntesDepois, normalizarPropostaIA } from "./propostas-ia";
import { anomalias, divergencias, inferirTabela, paraLinhasDominio } from "./inferir-dominios";
import { validarMapa, type Fonte } from "./formatacao";
import { lerEstrutura } from "./layout-aneel";

describe("propostas da IA", () => {
  it("nunca vêm revisadas, descartam regra inválida e normalizam a confiança", () => {
    const r = normalizarPropostaIA([
      { codigo: "A", origem: { fonte: "f", coluna: "x" }, confianca: "Média", revisado: true },
      { codigo: "B", origem: null, regra: { passos: [{ tipo: "eval", codigo: "x" }] }, confianca: "talvez" },
    ]) as Record<string, unknown>[];
    expect(r[0]).toMatchObject({ revisado: false, confianca: "media", propostaIA: true });
    expect(r[1]!["regra"]).toBeUndefined();
    expect(r[1]!["confianca"]).toBeUndefined();
    expect(r[1]!["propostaIA"]).toBeUndefined();
    expect(String(r[1]!["justificativa"])).toContain("descartada");
  });
  it("validarMapa mantém a marca de proposta só quando a origem existe", () => {
    const fontes: Fonte[] = [{ id: "f", arquivo: "f", aba: "f", colunas: ["x"], linhas: [] }];
    const destino = { aba: "ROA", titulo: "", colunas: [{ codigo: "A", nome: "A" }, { codigo: "B", nome: "B" }] };
    const m = validarMapa([{ codigo: "A", origem: { fonte: "f", coluna: "x" }, propostaIA: true, confianca: "alta" }, { codigo: "B", origem: { fonte: "f", coluna: "zz" }, propostaIA: true }], fontes, destino);
    expect(m[0]).toMatchObject({ propostaIA: true, confianca: "alta" });
    expect(m[1]!.propostaIA).toBeUndefined();
  });
  it("exemplos antes → depois vêm do motor, até 3", () => {
    const rastros = [1, 2, 3, 4].map((i) => ({ A: { origem: `0${i}`, valor: i, regra: "" } }));
    expect(exemplosAntesDepois(rastros, "A")).toEqual([{ antes: "01", depois: 1 }, { antes: "02", depois: 2 }, { antes: "03", depois: 3 }]);
    expect(exemplosAntesDepois(undefined, "A")).toEqual([]);
  });
});

describe("inferência de tabelas a partir do PARA de exemplo", () => {
  const ex = [
    { N: "2184", NG: "1", CA: "" }, { N: "2184", NG: "1", CA: "" }, { N: "093", NG: "3", CA: "5" },
    { N: "77", NG: "3", CA: "1" }, { N: "77", NG: "4", CA: "1" }, { N: null, NG: "1", CA: "" },
  ];
  const t = inferirTabela(ex, ["N"], ["NG", "CA"]);
  it("conta ocorrências, separa conflitos e ignora chave vazia", () => {
    expect(t.linhas).toEqual([{ chave: ["93"], saida: ["3", "5"], ocorrencias: 1 }, { chave: ["2184"], saida: ["1", ""], ocorrencias: 2 }]);
    expect(t.conflitos).toEqual([{ chave: ["77"], saidas: [{ saida: ["3", "1"], ocorrencias: 1 }, { saida: ["4", "1"], ocorrencias: 1 }] }]);
    expect(t.ignoradas).toBe(1);
  });
  it("aponta anomalias e divergências", () => {
    expect(anomalias([["2184"], ["11"], ["11"], ["93"]], t)).toEqual([{ chave: ["11"], linhas: 2 }]);
    expect(divergencias({ colunasChave: ["N"], linhas: [{ valores: { N: 93, NG: "2", CA: "5" } }, { valores: { N: "2184", NG: "1", CA: "" } }] }, t)).toEqual([{ chave: ["93"], atual: ["2", "5"], exemplo: ["3", "5"] }]);
  });
  it("gera linhas de domínio como premissa", () => {
    expect(paraLinhasDominio(t, "gab.xlsx")[0]).toMatchObject({ valores: { N: "93", NG: "3", CA: "5" }, status: "premissa" });
  });
});

describe("código oficial do layout", () => {
  it("remove espaços do código interno e preserva o oficial", () => {
    const est = lerEstrutura([{ aba: "ROA", linhas: [["Razão analítico"], ["Natureza do gasto", "Valor", "Data", "Obra"], ["Codigo da Natureza dos Gasto", "VL_TOT", "DT_LCMTO", "CD_ODI"]] }]);
    const c = est[0]!.colunas;
    expect(c[0]).toMatchObject({ codigo: "CodigodaNaturezadosGasto", codigoOficial: "Codigo da Natureza dos Gasto" });
    expect(c[1]!.codigoOficial).toBeUndefined();
  });
});
