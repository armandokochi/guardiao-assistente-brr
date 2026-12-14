import { describe, it, expect } from "vitest";
import { planejarGrupos, fontesDoGrupo, ehUltimoGrupo, somasC1Anteriores, type PlanoLote } from "./lote-partes";
import { criticasRoa, somasC1 } from "./criticas-roa";
import type { Fonte } from "./formatacao";

// Movimento em 3 partes; a obra 1-2 tem lançamentos na parte 1 e na parte 3 (grupos diferentes);
// a obra 1-3 aparece nos grupos 1 e 2 e diverge no total acumulado.
const partes: [string, { obra: string; valor: number }[]][] = [
  ["mov 1", [{ obra: "1-2", valor: 100 }, { obra: "1-3", valor: 10 }]],
  ["mov 2", [{ obra: "1-3", valor: 20 }, { obra: "1-4", valor: 5 }]],
  ["mov 3", [{ obra: "1-2", valor: 50 }, { obra: "1-4", valor: 5 }]],
];
const ls = partes.flatMap(([a, l]) => l.map((x, i) => ({ chave_primaria: `${a}-${i}`, CD_SUBODI: x.obra, VL_TOT: x.valor })));
const mov: Fonte = { id: "mov", arquivo: "movimento.xlsx", aba: "m", colunas: ["chave_primaria", "CD_SUBODI", "VL_TOT"], linhas: ls, linhasExcel: ls.map((_, i) => i + 2), partes: partes.map(([arquivo, l]) => ({ arquivo, registros: l.length })) };
const o65 = { arquivo: "o65", colunas: ["codreg_ano", "numobra", "vallct_lct"], linhas: [{ codreg_ano: "1", numobra: "2", vallct_lct: 150 }, { codreg_ano: "1", numobra: "3", vallct_lct: 99 }, { codreg_ano: "1", numobra: "4", vallct_lct: 10 }] };
const c1 = (r: ReturnType<typeof criticasRoa>) => r.achados.filter((a) => a.regra_codigo === "ROA-C1");

describe("C1 entre grupos do lote fracionado", () => {
  it("só conclui no último grupo, somando a obra presente em mais de um grupo", () => {
    const { plano } = planejarGrupos([mov], 2);
    expect(plano!.grupos.map((g) => g.partes)).toEqual([["mov 1"], ["mov 2"], ["mov 3"]]);
    const p: PlanoLote = structuredClone(plano!);
    const resultados = p.grupos.map((g) => {
      const linhas = fontesDoGrupo([mov], p, g.indice)[0]!.linhas.map(({ CD_SUBODI, VL_TOT }) => ({ CD_SUBODI, VL_TOT }));
      const op = ehUltimoGrupo(p, g.indice) ? { somasC1Anteriores: somasC1Anteriores(p, g.indice) } : { c1Pendente: true };
      const r = criticasRoa(linhas, ["CD_SUBODI", "VL_TOT"], { origem65: o65, ...op });
      g.status = "aprovado"; g.somasC1 = somasC1(linhas);
      return r;
    });
    // Grupos 1 e 2: C1 aguardando, sem achado e sem resultado de obra conciliada.
    for (const r of resultados.slice(0, 2)) {
      expect(r.naoExecutadas.find((n) => n.codigo === "C1")?.motivo).toContain("Aguardando demais grupos");
      expect(c1(r)).toHaveLength(0);
    }
    // Isolado, o grupo 1 acusaria a obra 1-2 (100 ≠ 150): prova que a pendência não é um "passou".
    expect(c1(criticasRoa([{ CD_SUBODI: "1-2", VL_TOT: 100 }], ["CD_SUBODI", "VL_TOT"], { origem65: o65 })).length).toBeGreaterThan(0);
    // Último grupo: 1-2 concilia no acumulado (100 + 50 = 150); 1-3 diverge (10 + 20 = 30 ≠ 99).
    const ultimo = resultados[2]!;
    expect(ultimo.naoExecutadas.some((n) => n.codigo === "C1" && n.motivo.includes("Aguardando"))).toBe(false);
    expect(ultimo.obras.length).toBeGreaterThan(0);
    const texto = c1(ultimo).map((a) => JSON.stringify(a)).join(" ");
    expect(texto).toContain("1-3");
    expect(texto).not.toContain("1-2\"");
    expect(texto).not.toContain("1-4");
  });
});
