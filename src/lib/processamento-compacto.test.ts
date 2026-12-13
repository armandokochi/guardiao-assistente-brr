import { describe, expect, it } from "vitest";
import { strToU8 } from "fflate";
import { compactar, expandir, lerProcessamentoSalvo, partesCompactadas, partesExportacao, lerParte } from "./processamento-compacto";

const linhas = Array.from({ length: 120_001 }, (_, i) => ({ TXT_DOC: `D${i}`, NR_A1: i % 2 ? "01" : "00", VL_TOT: i * 0.5, DT_LCMTO: 45357, FLG: i % 3 === 0 ? null : true }));

describe("processamento compacto", () => {
  it("compactar e expandir preserva valores, nulos e textos com zero à esquerda", () => {
    const amostra = [{ A: "007", B: null, C: 1.5 }, { A: "00", D: false }];
    expect(expandir(compactar(amostra))).toEqual([{ A: "007", B: null, C: 1.5, D: null }, { A: "00", B: null, D: false }].map((l, i) => i === 0 ? { A: "007", B: null, C: 1.5, D: null } : { A: "00", B: null, C: null, D: false }));
  });
  it("divide em partes de 50 mil linhas e a ida e volta é íntegra", async () => {
    const partes = partesCompactadas(linhas);
    expect(partes).toHaveLength(3);
    const caminhos = partes.map((_, i) => `p${i}`);
    const manifesto = strToU8(JSON.stringify({ formato: "partes-v1", linhas: linhas.length, partes: caminhos }));
    const lidas = await lerProcessamentoSalvo(manifesto, async (p) => partes[caminhos.indexOf(p)]!);
    expect(lidas).toHaveLength(linhas.length);
    expect(lidas[1]).toEqual(linhas[1]);
    expect(lidas[120_000]).toEqual(linhas[120_000]);
    expect(lidas.filter((l) => l["NR_A1"] === "00")).toHaveLength(60_001);
  });
  it("é bem menor que o JSON antigo", () => {
    const antigo = JSON.stringify(linhas.slice(0, 50_000)).length;
    expect(partesCompactadas(linhas.slice(0, 50_000))[0]!.length).toBeLessThan(antigo / 5);
  });
  it("continua lendo processamentos antigos (lista JSON)", async () => {
    expect(await lerProcessamentoSalvo(strToU8(JSON.stringify([{ A: 1 }])), async () => new Uint8Array())).toEqual([{ A: 1 }]);
  });
  it("acusa manifesto com contagem divergente e formato desconhecido", async () => {
    const partes = partesCompactadas([{ A: 1 }]);
    await expect(lerProcessamentoSalvo(strToU8(JSON.stringify({ formato: "partes-v1", linhas: 2, partes: ["x"] })), async () => partes[0]!)).rejects.toThrow("incompleto");
    await expect(lerProcessamentoSalvo(strToU8(JSON.stringify({ x: 1 })), async () => new Uint8Array())).rejects.toThrow("formato desconhecido");
    expect(lerParte(partes[0]!)).toEqual([{ A: 1 }]);
  });
  it("exporta em arquivos de 400 mil linhas: razao-analitico-ptN", () => {
    const idx = Array.from({ length: 900_000 }, (_, i) => i);
    const p = partesExportacao(idx, "razao-analitico");
    expect(p.map((x) => [x.nome, x.linhas.length])).toEqual([["razao-analitico-pt1.xlsx", 400_000], ["razao-analitico-pt2.xlsx", 400_000], ["razao-analitico-pt3.xlsx", 100_000]]);
    expect(partesExportacao([1, 2], "x").map((x) => x.nome)).toEqual(["x.xlsx"]);
  });
});
