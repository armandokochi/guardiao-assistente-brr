import { describe, expect, it } from "vitest";
import { exemplosAntesDepois, GUIA_REGRAS_IA, normalizarPropostaIA } from "./propostas-ia";
import { anomalias, divergencias, inferirTabela, paraLinhasDominio } from "./inferir-dominios";
import { consolidar, itemMapaSchema, reaproveitarMapa, validarMapa, type Fonte, type ItemMapa } from "./formatacao";
import { PERFIL_ROA_PADRAO } from "./perfil-roa-padrao";
import { lerEstrutura } from "./layout-aneel";

describe("propostas da IA", () => {
  it.each([
    ["COD_ITEM", "texto", "cod_material", "0090283", "0090283"],
    ["NR_TUC", "texto", "tuc", 190, "190"],
    ["CD_NG", "texto", "ng", "2", "2"],
    ["CD_CA", "texto", "ca", "3", "3"],
  ] as const)("preserva o contrato aprovado de %s na validação, no reaproveitamento e na saída", (codigo, tipoSaida, coluna, entrada, esperado) => {
    expect(PERFIL_ROA_PADRAO.campos.find(m => m.codigo === codigo)?.tipoSaida).toBe(tipoSaida);
    const fontes: Fonte[] = [{ id: "mov", arquivo: "mov.xlsx", aba: "DE", colunas: [coluna], linhas: [{ [coluna]: entrada }, { [coluna]: null }] }];
    // O layout sugere o tipo oposto: a escolha explícita deve prevalecer.
    const destino = { aba: "ROA", titulo: "ROA", colunas: [{ codigo, nome: codigo, tipo: tipoSaida === "texto" ? "inteiro" as const : "texto" as const }] };
    const proposta = itemMapaSchema.parse({ codigo, origem: null, regra: { passos: [{ tipo: "valor", de: { tipo: "coluna", fonte: "mov", coluna } }] }, tipoSaida, propostaIA: true, revisado: false });
    for (const mapa of [validarMapa([proposta], fontes, destino), reaproveitarMapa([proposta], fontes, destino)]) {
      expect(mapa[0]).toMatchObject({ tipoSaida, revisado: false });
      expect(consolidar(fontes, { base: "mov", ligacoes: [] }, mapa, destino).linhas).toEqual([{ [codigo]: esperado }, { [codigo]: null }]);
    }
    const antiga: ItemMapa = { codigo, origem: { fonte: "mov", coluna } };
    expect(itemMapaSchema.safeParse(antiga).success).toBe(true);
    expect(validarMapa([antiga], fontes, destino)[0]?.tipoSaida).toBeUndefined();
  });
  it("o guia explica a conversão opcional e os exemplos aprovados C1/C11 sem aplicar propostas", () => {
    expect(GUIA_REGRAS_IA).toContain('"tipoSaida" é opcional no item do mapa, fora de "regra"');
    expect(GUIA_REGRAS_IA).toContain('COD_ITEM e NR_TUC têm tipoSaida:"texto"');
    expect(GUIA_REGRAS_IA).toContain('CD_NG e CD_CA têm tipoSaida:"inteiro"');
    expect(GUIA_REGRAS_IA).toContain('Exemplo aprovado C1');
    expect(GUIA_REGRAS_IA).toContain('Exemplo aprovado C11');
    const exemplo = GUIA_REGRAS_IA.match(/Item JSON para NR_TUC: (\{.*\})\./)?.[1];
    expect(exemplo).toBeDefined();
    expect(itemMapaSchema.safeParse(JSON.parse(exemplo!)).success).toBe(true);
    expect(GUIA_REGRAS_IA).toContain('vazio permanece vazio, nunca vira zero');
    expect(GUIA_REGRAS_IA).toContain('A proposta é revisada pelo usuário');
  });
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

describe('T10 — suporte no prompt/contrato, não acerto do modelo',()=>{
  it('documenta prioridade, curinga, não aplicação e exemplos C10/C12 parseáveis',()=>{
    expect(GUIA_REGRAS_IA).toContain('a linha com mais chaves exatas tem prioridade');
    expect(GUIA_REGRAS_IA).toContain('Não transforma fallback em premissa');
    expect(GUIA_REGRAS_IA).toContain('Exemplo T10 aprovado C12');
    const json=GUIA_REGRAS_IA.match(/JSON T10 C10: (\{.*\})\./)?.[1];expect(json).toBeDefined();
    const p=itemMapaSchema.parse(JSON.parse(json!));
    expect(p.regra?.passos[0]).toMatchObject({tipo:'dominio',rastrearPremissa:true});
    expect(p.revisado).not.toBe(true);
  });
  it('valida e reaproveita a opção T10 sem convertê-la em revisão humana',()=>{
    const fontes:Fonte[]=[{id:'mov',arquivo:'mov.xlsx',aba:'DE',colunas:['tuc','tb','a2'],linhas:[]}];
    const destino={aba:'ROA',titulo:'ROA',colunas:[{codigo:'UNIDADE',nome:'UNIDADE'}]};
    const m:ItemMapa={codigo:'UNIDADE',origem:null,revisado:false,regra:{passos:[{tipo:'dominio',tabelaId:'um',tabelaNome:'Unidade de Medida',colunaResultado:'UNIDADE',chaves:[{tipo:'coluna',fonte:'mov',coluna:'tuc'}],rastrearPremissa:true}]}};
    for(const r of [validarMapa([m],fontes,destino),reaproveitarMapa([m],fontes,destino)])expect(r[0]).toMatchObject({revisado:false,regra:{passos:[{rastrearPremissa:true}]}});
  });
});
