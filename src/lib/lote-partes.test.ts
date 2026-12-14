import { describe, it, expect } from "vitest";
import { validarSomaPartes, planejarGrupos, fontesDoGrupo, conferirRetomada, ehUltimoGrupo, somasC1Anteriores, validarIdeContinuo, proximoGrupo, assinaturaArquivo, LINHAS_POR_ARQUIVO_FRACIONADO, type PlanoLote } from "./lote-partes";
import { partesExportacao } from "./processamento-compacto";
import { criticasRoa, somasC1 } from "./criticas-roa";
import type { Fonte } from "./formatacao";

const linhas = (n: number, tag: string) => Array.from({ length: n }, (_, i) => ({ chave_primaria: `${tag}-${i}` }));
function movimento(partes: [string, number][]): Fonte {
  const ls = partes.flatMap(([a, n]) => linhas(n, a));
  return { id: "mov", arquivo: "movimento.xlsx", aba: "m", colunas: ["chave_primaria"], linhas: ls, linhasExcel: ls.map((_, i) => i + 2), partes: partes.map(([arquivo, registros]) => ({ arquivo, registros })) };
}
const fixa = (id: string, n: number): Fonte => ({ id, arquivo: `${id}.xlsx`, aba: id, colunas: ["x"], linhas: linhas(n, id) });

describe("Processar em partes", () => {
  it("agrupa em ordem sem dividir parte e com as fixas dentro do limite", () => {
    const { plano } = planejarGrupos([movimento([["m 1", 400], ["m 2", 300], ["m 3", 500], ["m 4", 100]]), fixa("o65", 200)], 1000);
    expect(plano!.fixas).toBe(200);
    expect(plano!.grupos.map((g) => g.partes)).toEqual([["m 1", "m 2"], ["m 3", "m 4"]]);
    expect(plano!.grupos.every((g) => g.linhas + plano!.fixas <= 1000)).toBe(true);
  });
  it("avisa antes de iniciar quando uma parte não cabe sozinha", () => {
    const r = planejarGrupos([movimento([["m 1", 900], ["m 2", 100]]), fixa("rgo", 200)], 1000);
    expect(r.plano).toBeNull();
    expect(r.erro).toContain("m 1");
  });
  it("recorta só o movimento e mantém as fixas iguais em todos os grupos", () => {
    const fs = [movimento([["m 1", 3], ["m 2", 2]]), fixa("o65", 4)];
    const { plano } = planejarGrupos(fs, 8);
    const g2 = fontesDoGrupo(fs, plano!, 1);
    expect(g2[0]!.linhas.map((l) => l["chave_primaria"])).toEqual(["m 2-0", "m 2-1"]);
    expect(g2[0]!.linhasExcel).toEqual([5, 6]);
    expect(g2[1]).toBe(fs[1]);
  });
  it("retomada bloqueia arquivo mudado ou ausente e continua do primeiro não aprovado", () => {
    const plano: PlanoLote = { movimento: "mov", fixas: 0, partes: [{ arquivo: "a", registros: 1, tamanho: 10, assinatura: "x" }, { arquivo: "b", registros: 1, tamanho: 20, assinatura: "y" }], grupos: [{ indice: 0, partes: ["a"], linhas: 1, status: "aprovado" }, { indice: 1, partes: ["b"], linhas: 1, status: "erro" }] };
    expect(conferirRetomada(plano, [{ arquivo: "a", tamanho: 10, assinatura: "x" }, { arquivo: "b", tamanho: 20, assinatura: "y" }])).toEqual([]);
    expect(conferirRetomada(plano, [{ arquivo: "a", tamanho: 10, assinatura: "z" }])).toHaveLength(2);
    expect(proximoGrupo(plano)).toBe(1);
  });
  it("a assinatura muda quando o conteúdo muda", async () => {
    const { Blob } = await import("node:buffer");
    const a = await assinaturaArquivo(new Blob(["abc"]) as never), b = await assinaturaArquivo(new Blob(["abd"]) as never);
    expect(a).not.toBe(b);
  });
  it("C1 fica aguardando antes do último grupo e concilia o total acumulado no último", () => {
    const o65 = { arquivo: "o65", colunas: ["codreg_ano", "numobra", "vallct_lct"], linhas: [{ codreg_ano: "1", numobra: "2", vallct_lct: 150 }] };
    const g1 = [{ CD_SUBODI: "1-2", VL_TOT: 100 }], g2 = [{ CD_SUBODI: "1-2", VL_TOT: 50 }];
    const pend = criticasRoa(g1, ["CD_SUBODI", "VL_TOT"], { origem65: o65, c1Pendente: true });
    expect(pend.naoExecutadas.find((n) => n.codigo === "C1")?.motivo).toContain("Aguardando demais grupos");
    expect(pend.achados.some((a) => a.regra_codigo === "ROA-C1")).toBe(false);
    const plano: PlanoLote = { movimento: "m", fixas: 0, partes: [], grupos: [{ indice: 0, partes: ["a"], linhas: 1, status: "aprovado", somasC1: somasC1(g1) }, { indice: 1, partes: ["b"], linhas: 1, status: "processando" }] };
    expect(ehUltimoGrupo(plano, 1)).toBe(true);
    expect(ehUltimoGrupo(plano, 0)).toBe(false);
    const sozinho = criticasRoa(g2, ["CD_SUBODI", "VL_TOT"], { origem65: o65 });
    expect(sozinho.achados.some((a) => a.regra_codigo === "ROA-C1")).toBe(true);
    const total = criticasRoa(g2, ["CD_SUBODI", "VL_TOT"], { origem65: o65, somasC1Anteriores: somasC1Anteriores(plano, 1) });
    expect(total.achados.some((a) => a.regra_codigo === "ROA-C1")).toBe(false);
  });
  it("saída em partes de até 1.000.000 com IDE contínuo validado", () => {
    const ls = Array.from({ length: 2_500_000 }, (_, i) => ({ IDE_RO_ANALITICO: i + 1 }));
    const partes = partesExportacao(ls, "razao-analitico", LINHAS_POR_ARQUIVO_FRACIONADO);
    expect(partes.map((p) => [p.nome, p.linhas.length])).toEqual([["razao-analitico-pt1.xlsx", 1_000_000], ["razao-analitico-pt2.xlsx", 1_000_000], ["razao-analitico-pt3.xlsx", 500_000]]);
    expect(validarIdeContinuo(partes)).toBeNull();
    ls[1_200_000] = { IDE_RO_ANALITICO: 5 };
    expect(validarIdeContinuo(partesExportacao(ls, "r", LINHAS_POR_ARQUIVO_FRACIONADO))).toContain("parte 2");
  });
  it("download só é liberado com linhas e VL_TOT das partes iguais ao total", () => {
    const ls = Array.from({ length: 2_500 }, (_, i) => ({ IDE_RO_ANALITICO: i + 1, VL_TOT: 1.25 }));
    const partes = partesExportacao(ls, "razao-analitico", 1_000);
    expect(validarSomaPartes(partes, { linhas: 2_500, vlTot: 3_125 })).toBeNull();
    expect(validarSomaPartes(partes.slice(0, 2), { linhas: 2_500, vlTot: 3_125 })).toContain("linhas");
    expect(validarSomaPartes(partes, { linhas: 2_500, vlTot: 3_000 })).toContain("VL_TOT");
  });
});
