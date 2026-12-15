import { describe, expect, it } from "vitest";
import { bloqueioRestauracao, dependenciasExclusao, impactoNaEntrega, validarMotivo, type ProcResumo } from "@/lib/exclusao-processamento";

const cob = { linhas: 1, colunas: 1, total: 1, preenchidas: 1, porColuna: { A: 1 }, linhasCompletas: 1, padroesVazios: { "[]": 1 } };
const proc = (id: string, extra: Partial<ProcResumo> = {}): ProcResumo => ({ id, nome: `P-${id}`, aba: "ROA", created_at: `2026-12-0${id.length}T00:00:00Z`, entrega_id: "E", processamento_anterior_id: null, excluido_em: null, cobertura: cob, ...extra });

describe("Exclusão de processamento", () => {
  it("exclusão simples: sem dependências, motivo válido e a aba volta a pendente", () => {
    expect(dependenciasExclusao("a", [proc("a")], [], {})).toEqual([]);
    expect(validarMotivo("curto")).not.toBeNull();
    expect(validarMotivo("Processamento duplicado por engano")).toBeNull();
    const imp = impactoNaEntrega("a", ["ROA"], [proc("a")], {}, []);
    expect(imp).toMatchObject({ voltaPendente: true, percentualAntes: 100, percentualDepois: 0, mudaProgresso: true });
  });
  it("bloqueia quando outro processamento ativo usa este como base e cita o dependente", () => {
    const deps = dependenciasExclusao("a", [proc("bb", { processamento_anterior_id: "a", nome: "ROA complemento g2" })], [], {});
    expect(deps).toHaveLength(1);
    expect(deps[0]!.tipo).toBe("complementacao");
    expect(deps[0]!.descricao).toContain("ROA complemento g2");
  });
  it("dependente já excluído não bloqueia; lote em andamento e escolha da entrega bloqueiam", () => {
    expect(dependenciasExclusao("a", [proc("bb", { processamento_anterior_id: "a", excluido_em: "2026-12-15" })], [], {})).toEqual([]);
    const lote = { id: "L", aba: "ROA", grupos: [{ indice: 0, status: "aprovado", processamentoId: "a" }, { indice: 1, status: "pendente" }] };
    expect(dependenciasExclusao("a", [], [lote], {}).map((d) => d.tipo)).toEqual(["lote"]);
    expect(dependenciasExclusao("a", [], [{ ...lote, grupos: lote.grupos.map((g) => ({ ...g, status: "aprovado" })) }], {})).toEqual([]);
    expect(dependenciasExclusao("a", [], [], { ROA: "a" }).map((d) => d.tipo)).toEqual(["entrega"]);
  });
  it("com outro processamento da aba, a entrega não volta a pendente", () => {
    const imp = impactoNaEntrega("bb", ["ROA"], [proc("a"), proc("bb")], {}, []);
    expect(imp.voltaPendente).toBe(false);
    expect(imp.substituto).toBe("a");
  });
  it("restauração exige base ativa", () => {
    const filho = proc("bb", { processamento_anterior_id: "a", excluido_em: "x" });
    expect(bloqueioRestauracao(filho, [proc("a", { excluido_em: "x" })])).toContain("Restaure a base");
    expect(bloqueioRestauracao(filho, [proc("a")])).toBeNull();
    expect(bloqueioRestauracao(filho, [])).toContain("não foi encontrada");
  });
});
