import { describe, expect, it } from "vitest";
import { checagensAutomaticas, validarAchadosIA } from "./analise-aneel";

describe("análise célula a célula", () => {
  const linhas = [
    ...Array.from({ length: 9 }, (_, i) => ({ Cd_ODI: `O${i}`, Vl_VOC: 10 })),
    { Cd_ODI: null, Vl_VOC: -5 },
    { Cd_ODI: "O0", Vl_VOC: 10 },
  ];
  const auto = checagensAutomaticas(linhas, ["Cd_ODI", "Vl_VOC"]);
  it("aponta vazio em coluna quase sempre preenchida", () => expect(auto.some((a) => a.regra_codigo === "AUTO-VAZIO" && a.linha === 9)).toBe(true));
  it("aponta valor negativo com sugestão positiva", () => expect(auto.find((a) => a.regra_codigo === "AUTO-NEGATIVO")).toMatchObject({ linha: 9, valor_sugerido: 5 }));
  it("aponta linha duplicada", () => expect(auto.find((a) => a.regra_codigo === "AUTO-DUPLICADA")?.linha).toBe(10));
  it("descarta achado da IA em célula inexistente e usa o valor real", () => {
    const r = validarAchadosIA([{ regra: "RN-01", linha: 0, coluna: "Vl_VOC", comentario: "x", sugestao: 1, severidade: "Alta" }, { regra: "RN-02", linha: 99, coluna: "Vl_VOC", comentario: "y" }, { regra: "RN-03", linha: 0, coluna: "NAO", comentario: "z" }], linhas, ["Cd_ODI", "Vl_VOC"]);
    expect(r).toHaveLength(1);
    expect(r[0]?.valor_original).toBe(10);
  });
});

import { compararExtracao } from "./analise-aneel";
describe("comparação com nova extração", () => {
  const ant = [{ ID: "A", V: 1 }, { ID: "B", V: 2 }, { ID: "C", V: 3 }];
  const nova = [{ ID: "A", V: 10 }, { ID: "B", V: 2 }, { ID: "D", V: 4 }, { ID: "C", V: 7 }];
  const r = compararExtracao(ant, nova, ["ID", "V"], "ID", [
    { id: "1", linha: 0, coluna: "V", status: "aceito", valor_original: 1, valor_final: 10 },
    { id: "2", linha: 1, coluna: "V", status: "aceito", valor_original: 2, valor_final: 20 },
    { id: "3", linha: 2, coluna: "V", status: "recusado", valor_original: 3, valor_final: 3 },
  ]);
  it("classifica cada crítica pela base", () => expect(r.atualizacoes.map((a) => a.situacao_posterior)).toEqual(["Corrigido na base", "Correção não refletida na base", "Alterado na base"]));
  it("conta linhas novas e removidas", () => expect([r.linhasNovas, r.linhasRemovidas]).toEqual([1, 0]));
});

import { agregarDecisoes, revisarRegra } from "./analise-aneel";
describe("aprendizado por decisões", () => {
  const r = (status: string) => ({ regra_codigo: "RN-01", coluna: "X", status, valor_original: 1, valor_final: 2, comentario: null });
  it("agrega e ignora pendentes", () => {
    const [a] = agregarDecisoes([r("aceito"), r("recusado"), r("pendente")]);
    expect([a!.aceitos, a!.recusados]).toEqual([1, 1]);
  });
  it("sinaliza recusas repetidas", () => {
    expect(revisarRegra(agregarDecisoes([r("recusado"), r("recusado"), r("recusado"), r("aceito")])[0]!)).toBe(true);
    expect(revisarRegra(agregarDecisoes([r("recusado"), r("recusado")])[0]!)).toBe(false);
  });
});
