import { describe, expect, it } from "vitest";
import { conflitosPeriodo, idsDuplicados, periodoDe, periodoPadrao, referenciaDoPeriodo, rotuloPeriodo, validarPeriodo } from "./periodo-entrega";

describe("período da entrega", () => {
  it("Mensal usa o mês; Anual e Final o ano inteiro; Prévio é livre", () => {
    expect(periodoPadrao("Mensal", "2026-02", 2026)).toEqual({ inicio: "2026-02-01", fim: "2026-02-28" });
    expect(periodoPadrao("Anual", "2026-12", 2025)).toEqual({ inicio: "2025-01-01", fim: "2025-12-31" });
    expect(periodoPadrao("Final", "2026-12", 2026)).toEqual({ inicio: "2026-01-01", fim: "2026-12-31" });
    expect(periodoPadrao("Prévio", "2026-12", 2026)).toEqual({ inicio: "", fim: "" });
  });
  it("valida datas preenchidas, válidas e fim >= início", () => {
    expect(validarPeriodo({ inicio: "", fim: "2026-12-31" })).toMatch(/Informe/);
    expect(validarPeriodo({ inicio: "2026-02-30", fim: "2026-12-31" })).toMatch(/inválida/);
    expect(validarPeriodo({ inicio: "2026-09-25", fim: "2026-03-10" })).toMatch(/posterior/);
    expect(validarPeriodo({ inicio: "2026-03-10", fim: "2026-09-25" })).toBeNull();
    expect(referenciaDoPeriodo({ inicio: "2026-03-10", fim: "2026-09-25" })).toBe("2026-09");
  });
  it("rótulos legíveis, inclusive de entregas antigas sem datas", () => {
    expect(rotuloPeriodo({ distribuidora: "D", referencia: "2026-12", tipo_laudo: "Mensal", periodo_inicio: "2026-12-01", periodo_fim: "2026-12-31" })).toBe("12/2026 · Mensal");
    expect(rotuloPeriodo({ distribuidora: "D", referencia: "2026-12", tipo_laudo: "Anual", periodo_inicio: "2026-03-01", periodo_fim: "2026-12-31" })).toBe("01/03/2026 a 31/12/2026 · Anual");
    expect(rotuloPeriodo({ distribuidora: "D", referencia: "2026-09", tipo_laudo: "Prévio", periodo_inicio: "2026-03-10", periodo_fim: "2026-09-25" })).toBe("10/03/2026 a 25/09/2026 · Prévio");
    expect(rotuloPeriodo({ distribuidora: "D", referencia: "2026-11", tipo_laudo: "Final" })).toBe("01/01/2026 a 31/12/2026 · Final");
    expect(rotuloPeriodo({ distribuidora: "D", referencia: "2026-11", tipo_laudo: "Prévio" })).toBe("11/2026 · Prévio");
    expect(periodoDe({ distribuidora: "D", referencia: "2026-12", tipo_laudo: "Anual" })).toEqual({ inicio: "2026-01-01", fim: "2026-12-31" });
  });
  it("bloqueia duplicada, avisa sobreposição só do mesmo tipo e sinaliza duplicatas existentes", () => {
    const ex = [{ id: "a", distribuidora: "D", referencia: "2026-12", tipo_laudo: "Anual" }, { id: "b", distribuidora: "D", referencia: "2026-12", tipo_laudo: "Anual" }, { id: "c", distribuidora: "D", referencia: "2026-06", tipo_laudo: "Prévio", periodo_inicio: "2026-03-01", periodo_fim: "2026-06-30" }];
    expect(conflitosPeriodo({ distribuidora: "D", tipo_laudo: "Anual", inicio: "2026-01-01", fim: "2026-12-31" }, ex).duplicada).toHaveLength(2);
    const s = conflitosPeriodo({ distribuidora: "D", tipo_laudo: "Prévio", inicio: "2026-06-01", fim: "2026-08-31" }, ex);
    expect(s.duplicada).toHaveLength(0); expect(s.sobrepostas.map((e) => e.id)).toEqual(["c"]);
    expect(conflitosPeriodo({ distribuidora: "Outra", tipo_laudo: "Anual", inicio: "2026-01-01", fim: "2026-12-31" }, ex).duplicada).toHaveLength(0);
    expect([...idsDuplicados(ex)].sort()).toEqual(["a", "b"]);
  });
});
