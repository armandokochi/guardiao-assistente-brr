import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { usuario, from, chamadas } = vi.hoisted(() => ({ usuario: vi.fn(), from: vi.fn(), chamadas: [] as string[] }));
vi.mock("./auth.server", () => ({ getSessionUser: usuario }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
vi.mock("./formatacao.server", () => ({ link: async (p: string) => `https://example.org/${p}`, lerFrentesModelo: async () => ({ AIS: [{ nome: "Principal", colunas: [{ nome: "ID", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }] }] }) }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validar: (d: unknown) => unknown = (d) => d;
  const builder = { inputValidator: (v: (d: unknown) => unknown) => { validar = v; return builder; }, handler: (h: (a: { data: unknown }) => Promise<unknown>) => async (a: { data: unknown }) => h({ data: validar(a.data) }) };
  return builder;
} }));
import { prepararCopiaEntrega, aprovarNaoAplicavel } from "./entregas.functions";
import { medirCobertura } from "./entregas";
const id = "00000000-0000-4000-8000-000000000001";
const layout = [{ aba: "AIS", titulo: "AIS", colunas: [{ nome: "ID", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }] }];
const justificativa = { aba: "AIS", coluna: "VALOR", justificativa: "Não aplicável conforme referência", aprovado_por: "Equipe", aprovado_em: "2026-12-01" };
let js: typeof justificativa[] = [];
beforeEach(() => {
  usuario.mockResolvedValue({ userId: id, displayName: "Equipe" }); chamadas.length = 0; js = [];
  from.mockImplementation((t: string) => {
    chamadas.push(t);
    const result = () => ({ data: t === "entregas_aneel" ? { layout_id: id, abas: ["AIS"], escolhas: {} } : t === "layouts_aneel" ? { estrutura: layout, arquivo_path: "modelo.xlsx" } : t === "processamentos_aneel" ? [{ id, aba: "AIS", created_at: "2026-12-01", dados_path: "dados.json", layout_id: id, cobertura: medirCobertura(layout[0]!, [{ ID: 1, VALOR: null }], ["Principal"], { Principal: layout[0]!.colunas }) }] : js, error: null });
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "delete", "upsert"]) q[m] = vi.fn(() => q);
    q["single"] = q["maybeSingle"] = async () => result(); q["then"] = (resolve: (v: unknown) => unknown) => Promise.resolve(result()).then(resolve);
    return q;
  });
});
afterEach(() => vi.clearAllMocks());
describe("controle de exportação e justificativas no servidor", () => {
  it("recusa acesso sem identidade antes de consultar dados", async () => {
    usuario.mockResolvedValue(null);
    await expect(prepararCopiaEntrega({ data: { id, final: false } })).rejects.toThrow("Acesso restrito");
    expect(from).not.toHaveBeenCalled();
  });
  it("recusa a final com campo vazio mesmo se chamada diretamente", async () => {
    await expect(prepararCopiaEntrega({ data: { id, final: true } })).rejects.toThrow("campos ou abas pendentes");
  });
  it("libera a final após justificativa e devolve o modelo e o resultado escolhido", async () => {
    js = [justificativa]; const r = await prepararCopiaEntrega({ data: { id, final: true } });
    expect(r).toMatchObject({ url: "https://example.org/modelo.xlsx", fontes: [{ aba: "AIS", url: "https://example.org/dados.json" }] });
  });
  it("permite cópia parcial sem declarar a entrega completa", async () => {
    await expect(prepararCopiaEntrega({ data: { id, final: false } })).resolves.toHaveProperty("fontes");
  });
  it("não aprova coluna fora do layout nem justificativa sem conteúdo suficiente", async () => {
    await expect(aprovarNaoAplicavel({ data: { id, aba: "AIS", coluna: "INVENTADA", justificativa: "Não aplicável conforme referência" } })).rejects.toThrow("Coluna não pertence");
    await expect(aprovarNaoAplicavel({ data: { id, aba: "AIS", coluna: "VALOR", justificativa: "" } })).rejects.toThrow();
  });
});