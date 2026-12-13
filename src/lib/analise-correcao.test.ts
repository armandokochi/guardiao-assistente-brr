import { beforeEach, describe, expect, it, vi } from "vitest";
const { usuario, from, guardar, rpc } = vi.hoisted(() => ({ usuario: vi.fn(), from: vi.fn(), guardar: vi.fn(), rpc: vi.fn() }));
vi.mock("./auth.server", () => ({ getSessionUser: usuario }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from, rpc } }));
vi.mock("./formatacao.server", () => ({ guardar, guardarLinhas: (p: string, l: unknown) => guardar(`${p}.json`, new TextEncoder().encode(JSON.stringify(l)), "application/json"), lerLinhas: async () => [{ ID: 1, VALOR: 5 }], ler: async () => JSON.stringify([{ ID: 1, VALOR: 5 }]) }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
 let validar: (d: unknown) => unknown = (d) => d;
 const builder = { inputValidator: (v: (d: unknown) => unknown) => { validar = v; return builder; }, handler: (h: (a: { data: unknown }) => Promise<unknown>) => async (a: { data: unknown }) => h({ data: validar(a.data) }) }; return builder;
} }));
import { decidirAchado } from "./analise.functions";
const id = "00000000-0000-4000-8000-000000000001";
beforeEach(() => {
 vi.clearAllMocks(); usuario.mockResolvedValue({ userId: id, displayName: "Equipe" }); rpc.mockResolvedValue({ data: true, error: null }); guardar.mockResolvedValue("novo");
 from.mockImplementation((t: string) => {
  const data = t === "analise_achados" ? { id, processamento_id: id, status: "pendente", linha: 0, coluna: "VALOR", valor_original: 5, valor_sugerido: 10 } : t === "processamentos_aneel" ? { id, dados_path: "processamentos/antigo.json", layout_id: id, aba: "AIS" } : { estrutura: [{ aba: "AIS", titulo: "AIS", colunas: [{ codigo: "ID", nome: "ID" }, { codigo: "VALOR", nome: "Valor" }] }] };
  const q: Record<string, unknown> = {}; for (const m of ["select", "eq"]) q[m] = vi.fn(() => q); q["single"] = q["maybeSingle"] = async () => ({ data, error: null }); return q;
 });
});
describe("correção com arquivo imutável e decisão atômica", () => {
 it("grava uma revisão nova e confirma caminho, cobertura e decisão juntos", async () => {
  await decidirAchado({ data: { id, aceitar: true, valor: null } });
  expect(guardar.mock.calls[0]?.[0]).toMatch(new RegExp(`^processamentos/${id}/.+\\.json$`));
  expect(guardar.mock.calls[0]?.[0]).not.toBe("processamentos/antigo.json");
  expect(rpc).toHaveBeenCalledWith("confirmar_correcao_aneel", expect.objectContaining({ p_path_anterior: "processamentos/antigo.json", p_aceitar: true, p_valor: null, p_cobertura: expect.objectContaining({ total: 2, preenchidas: 1 }), p_user: id }));
 });
 it("recusa conflito sem sobrescrever o arquivo usado por outra revisão ou exportação", async () => {
  rpc.mockResolvedValue({ data: false, error: null }); await expect(decidirAchado({ data: { id, aceitar: true } })).rejects.toThrow("mudou durante a revisão");
  expect(guardar.mock.calls[0]?.[0]).not.toBe("processamentos/antigo.json");
 });
 it("recusar achado não regrava o resultado e mantém decisão protegida", async () => {
  await decidirAchado({ data: { id, aceitar: false } }); expect(guardar).not.toHaveBeenCalled(); expect(rpc).toHaveBeenCalledWith("confirmar_correcao_aneel", expect.objectContaining({ p_aceitar: false, p_user: id }));
 });
 it("não permite corrigir sem identidade verificada", async () => {
  usuario.mockResolvedValue(null); await expect(decidirAchado({ data: { id, aceitar: true } })).rejects.toThrow("Acesso restrito"); expect(from).not.toHaveBeenCalled();
 });
});