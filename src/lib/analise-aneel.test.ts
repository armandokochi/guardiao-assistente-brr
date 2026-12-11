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
