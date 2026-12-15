import { describe, expect, it } from "vitest";
import { autoVincular } from "./auto-vinculo";
import { colunasReferenciadas, memoriaParaAplicar, montarMovimentoDoGrupo, podarFonte } from "./lote-partes";
import type { Fonte } from "./formatacao";
import type { AbaLayout } from "./layout-aneel";

const fonte = (id: string, linhas: Fonte["linhas"]): Fonte => ({ id, arquivo: `${id}.xlsx`, aba: id, colunas: [...new Set(linhas.flatMap((l) => Object.keys(l)))], linhas });
const destino: AbaLayout = { aba: "ROA", titulo: "ROA", colunas: [{ codigo: "QTD", nome: "QTD" }, { codigo: "DESCRICAO", nome: "DESCRICAO" }] };

describe("Aplicar perfil com volume", () => {
  it("reaproveita o vínculo calculado: mesmas ligações e bases, sem refazer a detecção", () => {
    const mov = fonte("movimento", Array.from({ length: 3000 }, (_, i) => ({ chave_primaria: `K${i}`, cod_material: i % 50, QTD: 1 })));
    const mat = fonte("materiais", Array.from({ length: 50 }, (_, i) => ({ cod_material: i, DESCRICAO: `M${i}` })));
    const primeiro = autoVincular([mov, mat], destino);
    const segundo = autoVincular([mov, mat], destino, { juncao: primeiro.juncao, mapa: [] }, 0.9, undefined, primeiro.relatorio);
    expect(segundo.relatorio.bases).toBe(primeiro.relatorio.bases);
    expect(segundo.relatorio.ligacoes).toBe(primeiro.relatorio.ligacoes);
    expect(segundo.juncao.ligacoes).toEqual(primeiro.juncao.ligacoes);
  });
  it("guarda só as colunas usadas e a releitura do grupo confere o cabeçalho completo", () => {
    const mov = { ...fonte("mov", [{ a: 1, b: 2, chave_primaria: "K1" }]), partes: [{ arquivo: "p1.xlsx", registros: 1 }] };
    const manter = colunasReferenciadas({ juncao: { base: "mov" }, mapa: [{ origem: { fonte: "mov", coluna: "a" } }] });
    const podada = podarFonte(mov, manter);
    expect(podada.colunas).toEqual(["a", "chave_primaria"]);
    expect(podada.linhas[0]).toEqual({ a: 1, chave_primaria: "K1" });
    expect(podada.colunasOriginais).toEqual(["a", "b", "chave_primaria"]);
    expect(mov.linhas[0]).toEqual({ a: 1, b: 2, chave_primaria: "K1" }); // original intacto
    const relida = { ...fonte("mov", [{ a: 3, b: 4, chave_primaria: "K2" }]), arquivo: "p2.xlsx" };
    const plano = { movimento: "mov", fixas: 0, partes: [{ arquivo: "p2.xlsx", registros: 1 }], grupos: [{ indice: 0, partes: ["p2.xlsx"], linhas: 1, status: "pendente" as const }] };
    expect(montarMovimentoDoGrupo(podada, [relida], plano as never, 0).linhas).toHaveLength(1);
    expect(() => montarMovimentoDoGrupo(podada, [{ ...relida, colunas: ["a", "chave_primaria"] }], plano as never, 0)).toThrow(/cabeçalho diferente/);
  });
  it("avisa antes de aplicar quando a memória não cabe", () => {
    const G = 1024 ** 3;
    expect(memoriaParaAplicar(607_205, 3.5 * G, 4 * G).cabe).toBe(false);
    expect(memoriaParaAplicar(607_205, 1 * G, 4 * G).cabe).toBe(true);
    expect(memoriaParaAplicar(607_205, null, null).cabe).toBe(true);
  });
});
