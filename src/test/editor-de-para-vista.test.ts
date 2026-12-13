import { describe, expect, it } from "vitest";
import { agruparCampos, blocoDoCampo, copiarRegra, diferencasMapa, passaFiltro, statusCampo, tipoRegra } from "@/lib/editor-de-para-vista";
import type { ItemMapa } from "@/lib/formatacao";

const ROA = ["IDE_RO_ANALITICO", "CD_ODI", "CD_NG", "NR_A1", "VL_TOT", "DT_LCMTO", "TXT_NOM_FORN", "FLG_INCOR_OE"].map((codigo) => ({ codigo, nome: codigo }));

describe("Blocos do editor", () => {
  it("agrupa os campos do ROA", () => {
    expect(blocoDoCampo("VL_TOT", true)).toBe("Valores");
    expect(blocoDoCampo("NR_A1", true)).toBe("Material");
    expect(blocoDoCampo("FLG_INCOR_OE", true)).toBe("Flags");
    expect(blocoDoCampo("TXT_NOM_FORN", true)).toBe("Fornecedor");
    expect(blocoDoCampo("CD_NG", true)).toBe("Classificação");
    expect(agruparCampos(ROA).map((g) => g.bloco)).toEqual(["Identificação", "Classificação", "Material", "Valores", "Fornecedor", "Flags"]);
  });
  it("outras abas ficam num bloco único", () => {
    expect(agruparCampos([{ codigo: "C", nome: "x" }]).map((g) => g.bloco)).toEqual(["Campos"]);
  });
});

describe("Filtros", () => {
  const direto: ItemMapa = { codigo: "A", origem: { fonte: "f", coluna: "x" }, revisado: true };
  const vazio: ItemMapa = { codigo: "B", origem: null, justificativa: "ainda não" };
  it("Pendentes mostra só campos sem regra", () => {
    expect(passaFiltro("Pendentes", vazio, 0, [])).toBe(true);
    expect(passaFiltro("Pendentes", undefined, 0, [])).toBe(true);
    expect(passaFiltro("Pendentes", direto, 0, [])).toBe(false);
    expect(passaFiltro("Pendentes", { codigo: "C", origem: null, regra: { passos: [{ tipo: "constante", valor: 1 }] } } as ItemMapa, 0, [])).toBe(false);
  });
  it("status, alerta e tipo", () => {
    expect(statusCampo(direto, 1)).toBe("Fonte ausente");
    expect(passaFiltro("Com alerta", direto, 1, [])).toBe(true);
    expect(passaFiltro("Revisados", direto, 0, [])).toBe(true);
    expect(tipoRegra(direto)).toBe("Direto");
    expect(tipoRegra(vazio)).toBe("Pendente");
  });
});

describe("Comparação com a versão anterior", () => {
  it("lista exatamente os campos alterados", () => {
    const antes: ItemMapa[] = [{ codigo: "A", origem: { fonte: "f", coluna: "x" } }, { codigo: "B", origem: null }, { codigo: "C", origem: null, justificativa: "j" }];
    const depois: ItemMapa[] = [{ codigo: "A", origem: { fonte: "f", coluna: "x" }, tipoSaida: undefined }, { codigo: "B", origem: { fonte: "f", coluna: "y" } }, { codigo: "C", origem: null, justificativa: "k" }];
    const d = diferencasMapa(antes, depois, ["A", "B", "C", "D"]);
    expect(d.map((x) => x.codigo)).toEqual(["B", "C"]);
    expect(d[0]!.mudou).toEqual(["Regra"]);
    expect(d[1]!.mudou).toEqual(["Justificativa"]);
  });
});

describe("Copiar regra", () => {
  it("copia a regra sem a revisão nem a proposta da IA", () => {
    const de: ItemMapa = { codigo: "A", origem: { fonte: "f", coluna: "x" }, revisado: true, propostaIA: true, confianca: "alta", tipoSaida: "texto" };
    const r = copiarRegra(de, undefined, "B");
    expect(r).toMatchObject({ codigo: "B", origem: { fonte: "f", coluna: "x" }, tipoSaida: "texto", revisado: false });
    expect(r.propostaIA).toBeUndefined();
    expect(r.justificativa).toContain("copiada de A");
  });
});
