import { describe, expect, it } from "vitest";
import { consolidar, reaproveitarMapa, validarMapa, type Fonte } from "./formatacao";
import { lerEstrutura } from "./layout-aneel";

const destino = { aba: "AIS", titulo: "AIS", colunas: [{ nome: "Nº ODI", codigo: "Cd_ODI" }, { nome: "Valor", codigo: "Vl_VOC" }, { nome: "Descrição", codigo: "txt_Desc" }] };
const a: Fonte = { id: "a.xlsx › bens", arquivo: "a.xlsx", aba: "bens", colunas: ["ODI", "VALOR"], linhas: [{ ODI: "100", VALOR: "1.234,50" }, { ODI: "200", VALOR: 10 }] };
const b: Fonte = { id: "b.xlsx › obras", arquivo: "b.xlsx", aba: "obras", colunas: ["NUM_ODI", "DESC"], linhas: [{ NUM_ODI: 100, DESC: " Rede " }] };

describe("formatação Aneel", () => {
  it("junta pela chave e normaliza valores", () => {
    const mapa = [
      { codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "ODI" } },
      { codigo: "Vl_VOC", origem: { fonte: a.id, coluna: "VALOR" } },
      { codigo: "txt_Desc", origem: { fonte: b.id, coluna: "DESC" } },
    ];
    const r = consolidar([a, b], { base: a.id, ligacoes: [{ fonte: b.id, chaveBase: "ODI", chaveFonte: "NUM_ODI" }] }, mapa, destino);
    expect(r.linhas).toEqual([{ Cd_ODI: 100, Vl_VOC: 1234.5, txt_Desc: "Rede" }, { Cd_ODI: 200, Vl_VOC: 10, txt_Desc: null }]);
    expect(r.semLigacao).toBe(1);
  });
  it("descarta origem inventada pela IA", () => {
    const m = validarMapa([{ codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "NAO_EXISTE" } }], [a], destino);
    expect(m.find((x) => x.codigo === "Cd_ODI")?.origem).toBeNull();
  });
  it("reaproveita mapeamento aprovado com outro nome de arquivo", () => {
    const novo = { ...a, id: "a_dez.xlsx › bens", arquivo: "a_dez.xlsx" };
    const m = reaproveitarMapa([{ codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "ODI" } }], [novo], destino);
    expect(m[0]?.origem).toEqual({ fonte: novo.id, coluna: "ODI" });
  });
  it("lê nomes e códigos técnicos do layout", () => {
    const [aba] = lerEstrutura([{ aba: "AIS", linhas: [["AIS"], [], ["Identificador", "Nº ODI"], ["Ide_AIS", "Cd_ODI"]] }]);
    expect(aba?.colunas).toEqual([{ nome: "Identificador", codigo: "Ide_AIS" }, { nome: "Nº ODI", codigo: "Cd_ODI" }]);
  });
});

import { sugerirAbas } from "./formatacao";
describe("sugestão de abas de destino", () => {
  const abas = [
    { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "Cd_ODI", nome: "ODI" }, { codigo: "Vl_Total", nome: "Valor" }] },
    { aba: "ODC", titulo: "ODC", colunas: [{ codigo: "Nr_Compra", nome: "Compra" }, { codigo: "Dt_Compra", nome: "Data" }, { codigo: "Fornecedor", nome: "Fornecedor" }] },
  ];
  it("ordena por cobertura e ignora acentos/maiúsculas", () => {
    expect(sugerirAbas([{ colunas: ["cd odi", "VL_TOTAL", "Fornecedor"] }], abas as never)).toEqual([{ aba: "AIS", cobertura: 1 }, { aba: "ODC", cobertura: 1 / 3 }]);
  });
  it("descarta abas abaixo do mínimo", () => expect(sugerirAbas([{ colunas: ["x"] }], abas as never)).toEqual([]));
});
