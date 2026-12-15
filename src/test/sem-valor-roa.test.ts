import { describe, expect, it } from "vitest";
import { CAMPOS_SEM_VALOR_ROA, indicacaoSemValorRoa, valorSemDadoPrevia } from "@/lib/sem-valor-roa";
import { consolidar, itemMapaSchema, valorCampoPrevia, type ItemMapa } from "@/lib/formatacao";
import { aplicarPerfil, perfilDaConfiguracao, reconhecer, type DefinicaoPerfil } from "@/lib/perfis";

const na = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "CD_CLS_CUSTO", "CD_NG", "QTD", "VL_TOT", "DT_LCMTO", "TXT_DOC", "NR_TI", "DESCRICAO", "CodigodaNaturezadosGasto"];
const vazios = ["COD_ITEM", "CD_CA", "FLG_PLPT", "UNIDADE", "CD_PEDIDO", "NR_TUC", "NR_A1", "NR_A2", "NR_A3", "NR_A4", "NR_A5", "NR_A6", "Cod_UAR"];
describe("N/A/Vazio da imagem: apenas prévia da proposta v4", () => {
  it.each(na)("%s sem dado mostra N/A", codigo => {
    const indicacao = indicacaoSemValorRoa("ROA · padrão v4", "ROA", codigo);
    expect(indicacao).toBe("N/A");
    for (const valor of [null, undefined, "", "  "]) expect(valorSemDadoPrevia("ROA", valor, indicacao)).toBe("N/A");
  });
  it.each(vazios)("%s sem dado permanece em branco", codigo => {
    const indicacao = indicacaoSemValorRoa("ROA · padrão v4", "ROA", codigo);
    expect(indicacao).toBe("Vazio");
    for (const valor of [null, undefined, "", "  "]) expect(valorSemDadoPrevia("ROA", valor, indicacao)).toBeNull();
  });
  it("cobre apenas os 25 campos e aceita códigos oficiais sem espaços", () => {
    expect(Object.keys(CAMPOS_SEM_VALOR_ROA).sort()).toEqual([...na, ...vazios].sort());
    expect(indicacaoSemValorRoa("ROA · padrão v4", "ROA", "Codigo da Natureza dos Gasto")).toBe("N/A");
    for (const c of ["TXT_NOM_FORN", "TXT_NF", "TXT_ITEMNF", "NR_SERIENF", "CNPJ_FORN", "FLG_DOA_OE", "FLG_INCOR_OE"]) expect(indicacaoSemValorRoa("ROA · padrão v4", "ROA", c)).toBeUndefined();
  });
  it.each([0, 5, 1, "00", "00123", "M", false, 46000])("preserva exatamente o valor existente %s", valor => {
    for (const indicacao of ["N/A", "Vazio"] as const) expect(valorSemDadoPrevia("ROA", valor, indicacao)).toBe(valor);
  });
  it("não se aplica a outros perfis/versões/abas nem a mapas antigos", () => {
    for (const nome of ["ROA · padrão v1", "ROA · padrão v3", "ROA · padrão v40", "Outro v4"]) expect(indicacaoSemValorRoa(nome, "ROA", "QTD")).toBeUndefined();
    expect(indicacaoSemValorRoa("ROA · padrão v4", "AIS", "QTD")).toBeUndefined();
    expect(valorCampoPrevia("ROA", { codigo: "QTD", origem: null }, null)).toBeNull();
    expect(valorSemDadoPrevia("AIS", null, "N/A")).toBeNull();
  });
  it("não injeta N/A nas dependências, nos cálculos ou nos dados de saída", () => {
    const mapa: ItemMapa[] = [
      { codigo: "CD_NG", origem: null, regra: { passos: [{ tipo: "constante", valor: null }] }, semValorPrevia: "N/A" },
      { codigo: "QTD", origem: null, regra: { passos: [{ tipo: "valor", de: { tipo: "coluna", fonte: "Campo Aneel", coluna: "CD_NG" } }] }, semValorPrevia: "N/A" },
      { codigo: "CD_CA", origem: null, regra: { passos: [{ tipo: "constante", valor: 5 }] }, semValorPrevia: "Vazio" },
      { codigo: "IDE_RO_ANALITICO", origem: null, regra: { passos: [{ tipo: "sequencia" }] }, semValorPrevia: "N/A" },
    ];
    const fonte = { id: "mov", arquivo: "mov.csv", aba: "mov", colunas: ["id"], linhas: [{ id: 1 }] };
    const destino = { aba: "ROA", titulo: "ROA", colunas: mapa.map(m => ({ codigo: m.codigo, nome: m.codigo })) };
    const r = consolidar([fonte], { base: fonte.id, ligacoes: [] }, mapa, destino);
    expect(r.linhas[0]).toEqual({ CD_NG: null, QTD: null, CD_CA: "5", IDE_RO_ANALITICO: 1 });
    expect(valorCampoPrevia("ROA", mapa[0], r.linhas[0]?.["CD_NG"])).toBe("N/A");
    expect(r.linhas[0]?.["QTD"]).toBeNull();
    expect(valorCampoPrevia("ROA", mapa[2], r.linhas[0]?.["CD_CA"])).toBe("5");
  });
  it("deriva indicação da v4 sem modificar sua definição e sem serializar a prévia", () => {
    const fonte = { id: "mov.csv › mov", arquivo: "mov.csv", aba: "mov", colunas: ["odi"], linhas: [{ odi: null }] };
    const d: DefinicaoPerfil = { aba: "ROA", layoutNome: "ROA", arquivos: [{ chave: "mov", padraoNome: "mov", papel: "base", obrigatorio: true, colunas: ["odi"] }], juncao: { base: "mov", ligacoes: [] }, campos: [{ codigo: "CD_ODI", origem: { fonte: "mov", coluna: "odi" } }], dominios: [], sinonimos: {} };
    const antes = JSON.stringify(d);
    const destino = { aba: "ROA", titulo: "ROA", colunas: [{ codigo: "CD_ODI", nome: "ODI" }] };
    const r = aplicarPerfil("ROA · padrão v4", d, reconhecer(d, [fonte]), [fonte], destino, []);
    expect(r.mapa[0]?.semValorPrevia).toBe("N/A");
    expect(JSON.stringify(d)).toBe(antes);
    expect(itemMapaSchema.parse(r.mapa[0])).not.toHaveProperty("semValorPrevia");
    const salvo = perfilDaConfiguracao("ROA", "ROA", [fonte], r.juncao, r.mapa, []);
    expect(salvo.campos[0]).not.toHaveProperty("semValorPrevia");
  });
});