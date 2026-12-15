import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ registros: [] as Record<string, unknown>[], medido: { percentual: 94.42, completa: false, faltam: ["ROA"], itens: [{ aba: "AIS", percentual: 100 }, { aba: "ROA", percentual: 88.84 }] } }));
vi.mock("./auth.server", () => ({ getSessionUser: async () => ({ userId: "u1", displayName: "Luis" }) }));
vi.mock("./conclusao-manual.server", () => ({ lerConclusoes: async () => [...h.registros].reverse(), medirAgora: async () => h.medido }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: async (r: Record<string, unknown>) => { h.registros.push({ ...r, created_at: new Date(Date.now() + h.registros.length * 1000).toISOString() }); return { error: null }; } }) } }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validar: (d: unknown) => unknown = (d) => d;
  const b = { inputValidator: (v: (d: unknown) => unknown) => { validar = v; return b; }, handler: (fn: (a: { data: unknown }) => Promise<unknown>) => async (a: { data: unknown }) => fn({ data: validar(a.data) }) };
  return b;
} }));
import { concluirEntregaManual, reabrirEntrega } from "./conclusao-manual.functions";
import { conclusaoVigente, finalLiberado, situacaoEntrega, termoPendencias, type RegistroConclusao } from "./conclusao-manual";
const id = "00000000-0000-4000-8000-000000000001";
const regs = () => [...h.registros].reverse() as unknown as RegistroConclusao[];
beforeEach(() => { h.registros = []; });

describe("conclusão manual da entrega", () => {
  it("concluir manual registra autor, motivo e pendências e mantém o progresso medido", async () => {
    await concluirEntregaManual({ data: { id, motivo: "ROA será enviado em separado à Aneel" } });
    const r = regs()[0]!;
    expect(r).toMatchObject({ acao: "concluir", autor: "Luis", percentual_medido: 94.42, pendencias: { percentual: 94.42, faltam: ["ROA"] } });
    expect(situacaoEntrega(false, regs())).toBe("Concluída (manual)");
    expect(finalLiberado(false, regs())).toBe(true);
    expect(h.medido.percentual).toBe(94.42);
    expect(termoPendencias({ distribuidora: "EMR", referencia: "2026-12", tipo_laudo: "Anual" }, r)).toContain("ROA: 88.84%");
  });
  it("exige motivo e não conclui de novo nem com 100% medido", async () => {
    await expect(concluirEntregaManual({ data: { id, motivo: "curto" } })).rejects.toThrow();
    await concluirEntregaManual({ data: { id, motivo: "ROA será enviado em separado" } });
    await expect(concluirEntregaManual({ data: { id, motivo: "ROA será enviado em separado" } })).rejects.toThrow("já está concluída");
    expect(situacaoEntrega(true, [])).toBe("Concluída");
  });
  it("reabrir registra a reabertura, preserva o histórico e volta à regra de 100%", async () => {
    await expect(reabrirEntrega({ data: { id, motivo: "Nada para reabrir aqui" } })).rejects.toThrow("não está concluída");
    await concluirEntregaManual({ data: { id, motivo: "ROA será enviado em separado" } });
    await reabrirEntrega({ data: { id, motivo: "Chegou a extração do ROA" } });
    expect(h.registros.map((r) => r["acao"])).toEqual(["concluir", "reabrir"]);
    expect(conclusaoVigente(regs())).toBeNull();
    expect(situacaoEntrega(false, regs())).toBe("Em andamento");
    expect(finalLiberado(false, regs())).toBe(false);
    expect(h.registros[1]!["percentual_medido"]).toBe(94.42);
  });
});
