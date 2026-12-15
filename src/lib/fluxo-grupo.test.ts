import { describe, expect, it, vi } from "vitest";
const capturas: Record<string, unknown[]>[] = [];
vi.mock("./preencher-layout", () => ({ preencherLayoutAsync: vi.fn(async (_m: unknown, _l: unknown, parte: Record<string, unknown[]>) => { capturas.push(parte); return new Uint8Array([1]); }) }));
import { gerarArquivosPorFluxo } from "./envio-processamento";
import { partesCompactadas } from "./processamento-compacto";
import { montarMovimentoDoGrupo, planejarGrupos } from "./lote-partes";
import type { Fonte } from "./formatacao";

const roa = (n: number, ide = (i: number) => i + 1) => Array.from({ length: n }, (_, i) => ({ IDE_RO_ANALITICO: ide(i), VL_TOT: 1.5 }));
function servir(linhas: Record<string, unknown>[], porParte: number) {
  const blocos = partesCompactadas(linhas as never, porParte);
  const buscar = (async (u: string) => new Response(blocos[Number(u.slice(1))] as BodyInit)) as typeof fetch;
  return { fonte: { aba: "ROA", url: "m", partes: blocos.map((_, i) => `p${i}`) }, buscar };
}

describe("download parte a parte", () => {
  it("divide em arquivos de até N linhas, com nomes -ptN e todas as linhas, uma vez cada", async () => {
    capturas.length = 0;
    const { fonte, buscar } = servir(roa(25), 4);
    const arqs = await gerarArquivosPorFluxo(new Uint8Array(), [], [fonte], "razao-analitico", [], { porArquivo: 10, validar: { aba: "ROA" }, buscar });
    expect(arqs.map((a) => a.nome)).toEqual(["razao-analitico-pt1.xlsx", "razao-analitico-pt2.xlsx", "razao-analitico-pt3.xlsx"]);
    expect(capturas.map((c) => c["ROA"]!.length)).toEqual([10, 10, 5]);
    expect(capturas.flatMap((c) => c["ROA"]!.map((l) => (l as { IDE_RO_ANALITICO: number }).IDE_RO_ANALITICO))).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
  });
  it("bloqueia o download quando o IDE tem lacuna", async () => {
    const { fonte, buscar } = servir(roa(12, (i) => (i < 6 ? i + 1 : i + 2)), 5);
    await expect(gerarArquivosPorFluxo(new Uint8Array(), [], [fonte], "r", [], { porArquivo: 10, validar: { aba: "ROA" }, buscar })).rejects.toThrow(/não é contínuo.*Download bloqueado/);
  });
});

describe("só o grupo atual em memória", () => {
  const parte = (arquivo: string, n: number): Fonte => ({ id: arquivo, arquivo, aba: "P", colunas: ["a"], linhas: Array.from({ length: n }, (_, i) => ({ a: `${arquivo}-${i}` })) });
  const mov: Fonte = { id: "mov", arquivo: "mov.xlsx", aba: "P", colunas: ["a"], linhas: [], partes: [{ arquivo: "mov 1.xlsx", registros: 3 }, { arquivo: "mov 2.xlsx", registros: 4 }, { arquivo: "mov 3.xlsx", registros: 2 }] };
  const plano = planejarGrupos([{ ...mov, linhas: Array.from({ length: 9 }, () => ({})) }], 7).plano!;
  it("monta o movimento só com as partes do grupo", () => {
    const g = plano.grupos.findIndex((x) => x.partes.includes("mov 3.xlsx"));
    const m = montarMovimentoDoGrupo(mov, [parte("mov 3.xlsx", 2)], plano, g);
    expect(m.id).toBe("mov"); expect(m.linhas.map((l) => l["a"])).toEqual(["mov 3.xlsx-0", "mov 3.xlsx-1"]);
  });
  it("bloqueia quando a parte relida tem outra quantidade de registros", () => {
    const g = plano.grupos.findIndex((x) => x.partes.includes("mov 3.xlsx"));
    expect(() => montarMovimentoDoGrupo(mov, [parte("mov 3.xlsx", 5)], plano, g)).toThrow(/O arquivo mudou/);
  });
});
