import { describe, expect, it } from "vitest";
import { aplicarDerivadas, ajustarJuncao, consolidar, montarDerivada, paresLigacao, juncaoSchema, type ColunaDerivada, type Fonte } from "./formatacao";
import type { AbaLayout } from "./layout-aneel";

const derivada: ColunaDerivada = { fonte: "o86", nome: "chave", partes: [
  { texto: "0" }, { coluna: "anoctz_lct", digitos: 4 }, { texto: "-" }, { coluna: "mesctz_lct", digitos: 5 }, { texto: "-" },
  { coluna: "codorg_lct_lct", digitos: 5 }, { texto: "-" }, { coluna: "numflc_lct", digitos: 10 }, { texto: "-" },
  { coluna: "numfol_lct", digitos: 5 }, { texto: "-" }, { coluna: "numlin_lct", digitos: 5 }] };
const linha86 = (n: number) => ({ anoctz_lct: 2024, mesctz_lct: 3, codorg_lct_lct: "12", numflc_lct: 4567, numfol_lct: 1, numlin_lct: n });
const chaveMov = (n: number) => `02024-00003-00012-0000004567-00001-${String(n).padStart(5, "0")}`;
const destino: AbaLayout = { aba: "ROA", titulo: "ROA", linhaCabecalho: 1, linhaCodigos: 2, colunas: [{ codigo: "IDE", nome: "IDE" }, { codigo: "FLG_INCOR_OE", nome: "Flag" }] } as unknown as AbaLayout;

describe("ligações compostas e coluna derivada", () => {
  it("monta a chave com zeros à esquerda no formato do ROA", () => {
    expect(montarDerivada(linha86(7), derivada)).toBe(chaveMov(7));
  });
  it("deixa a chave vazia quando falta valor ou o valor excede os dígitos", () => {
    expect(montarDerivada({ ...linha86(1), numfol_lct: null }, derivada)).toBeNull();
    expect(montarDerivada({ ...linha86(1), anoctz_lct: 123456 }, derivada)).toBeNull();
  });
  it("configuração salva de chave única continua válida e vira um par", () => {
    const j = juncaoSchema.parse({ base: "a", ligacoes: [{ fonte: "b", chaveBase: "x", chaveFonte: "y" }] });
    expect(paresLigacao(j.ligacoes[0]!)).toEqual([["x", "y"]]);
  });
  it("liga por várias colunas em ordem e conta casadas e não casadas", () => {
    const fontes: Fonte[] = [
      { id: "a", arquivo: "a", aba: "a", colunas: ["c1", "c2", "IDE"], linhas: [{ c1: "1", c2: "A", IDE: "x" }, { c1: "1", c2: "B", IDE: "y" }, { c1: "2", c2: "A", IDE: "z" }] },
      { id: "b", arquivo: "b", aba: "b", colunas: ["k2", "k1", "v"], linhas: [{ k1: "1", k2: "A", v: 10 }, { k1: "2", k2: "A", v: 20 }] },
    ];
    const r = consolidar(fontes, { base: "a", ligacoes: [{ fonte: "b", chaveBase: "c1", chaveFonte: "k1", chavesBase: ["c1", "c2"], chavesFonte: ["k1", "k2"] }] }, [{ codigo: "IDE", origem: { fonte: "b", coluna: "v" } }], destino);
    expect(r.linhas.map((l) => l["IDE"])).toEqual([10, null, 20]);
    expect(r.resumoLigacoes).toEqual([{ fonte: "b", colunasBase: ["c1", "c2"], colunasFonte: ["k1", "k2"], casadas: 2, naoCasadas: 1 }]);
  });
  it("origem-86 → movimento pela chave derivada: todas casam e a existência sai 1", () => {
    const mov: Fonte = { id: "mov", arquivo: "m", aba: "m", colunas: ["chave_primaria"], linhas: Array.from({ length: 67 }, (_, i) => ({ chave_primaria: chaveMov(i + 1) })) };
    const o86: Fonte = { id: "o86", arquivo: "o", aba: "o", colunas: Object.keys(linha86(1)), linhas: Array.from({ length: 67 }, (_, i) => linha86(i + 1)) };
    const juncao = { base: "mov", derivadas: [derivada], ligacoes: [{ fonte: "o86", chaveBase: "chave_primaria", chaveFonte: "chave" }] };
    const r = consolidar([mov, o86], juncao, [{ codigo: "FLG_INCOR_OE", origem: null, regra: { passos: [{ tipo: "existencia", chave: { tipo: "coluna", fonte: "mov", coluna: "chave_primaria" }, em: { fonte: "o86", coluna: "chave" } }] } } as never], destino);
    expect(r.resumoLigacoes[0]).toMatchObject({ casadas: 67, naoCasadas: 0 });
    expect(r.linhas.filter((l) => String(l["FLG_INCOR_OE"]) === "1")).toHaveLength(67);
  });
  it("ajustarJuncao mantém ligação que usa coluna derivada", () => {
    const o86: Fonte = { id: "o86", arquivo: "o", aba: "o", colunas: Object.keys(linha86(1)), linhas: [linha86(1)] };
    const mov: Fonte = { id: "mov", arquivo: "m", aba: "m", colunas: ["chave_primaria"], linhas: [] };
    const j = ajustarJuncao({ base: "mov", derivadas: [derivada], ligacoes: [{ fonte: "o86", chaveBase: "chave_primaria", chaveFonte: "chave" }] }, [mov, o86]);
    expect(j.ligacoes).toHaveLength(1);
    expect(aplicarDerivadas([o86], j.derivadas)[0]!.colunas).toContain("chave");
  });
});
