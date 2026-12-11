import { describe, expect, it } from "vitest";
import { resumoEntrega } from "./entregas";

const p = (id: string, aba: string, created_at: string, achados = 0, pendentes = 0) => ({ id, aba, created_at, achados, pendentes });

describe("resumoEntrega", () => {
  it("só libera a final com todas as abas exigidas consolidadas", () => {
    const r = resumoEntrega(["AIS", "ROD", "ROS ODD"], [p("1", "AIS", "2026-12-01")], {});
    expect(r.faltam).toEqual(["ROD", "ROS ODD"]);
    expect(r.completa).toBe(false);
    expect(resumoEntrega(["AIS"], [p("1", "AIS", "2026-12-01")], {}).completa).toBe(true);
  });
  it("vale o mais recente, salvo escolha explícita", () => {
    const procs = [p("a", "AIS", "2026-12-01"), p("b", "AIS", "2026-12-02")];
    expect(resumoEntrega(["AIS"], procs, {}).itens[0]!.proc?.id).toBe("b");
    expect(resumoEntrega(["AIS"], procs, { AIS: "a" }).itens[0]!.proc?.id).toBe("a");
  });
  it("classifica consolidada, analisada e concluída", () => {
    const r = resumoEntrega(["A", "B", "C"], [p("1", "A", "x"), p("2", "B", "x", 3, 1), p("3", "C", "x", 3, 0)], {});
    expect(r.itens.map((i) => i.situacao)).toEqual(["Consolidada", "Analisada", "Concluída"]);
  });
});
