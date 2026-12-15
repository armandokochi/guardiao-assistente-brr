import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { usuario, from, chamadas } = vi.hoisted(() => ({ usuario: vi.fn(), from: vi.fn(), chamadas: [] as string[] }));
vi.mock("./auth.server", () => ({ getSessionUser: usuario }));
const reg = vi.hoisted(() => ({ conclusoes: [] as unknown[] }));
vi.mock("./conclusao-manual.server", () => ({ lerConclusoes: async () => reg.conclusoes }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
vi.mock("./formatacao.server", () => ({ ler: async () => JSON.stringify([{ ID: 1, VALOR: null }]), lerLinhas: async () => [{ ID: 1, VALOR: null }], linksLinhas: async (p: string) => ({ url: `https://example.org/${p}` }), link: async (p: string) => `https://example.org/${p}`, lerFrentesModelo: async () => ({ AIS: [{ nome: "Principal", colunas: [{ nome: "ID", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }] }] }) }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validar: (d: unknown) => unknown = (d) => d;
  const builder = { inputValidator: (v: (d: unknown) => unknown) => { validar = v; return builder; }, handler: (h: (a: { data: unknown }) => Promise<unknown>) => async (a: { data: unknown }) => h({ data: validar(a.data) }) };
  return builder;
} }));
import { prepararCopiaEntrega, aprovarNaoAplicavel, detalharEntrega, resumirEntregas } from "./entregas.functions";
import { medirCobertura } from "./entregas";
const id = "00000000-0000-4000-8000-000000000001";
const layout = [{ aba: "AIS", titulo: "AIS", colunas: [{ nome: "ID", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }] }];
const justificativa = { aba: "AIS", coluna: "VALOR", justificativa: "Não aplicável conforme referência", aprovado_por: "Equipe", aprovado_em: "2026-12-01" };
let js: typeof justificativa[] = [];
let ativas: string[] = ["AIS"];
const rod = { ...layout[0]!, aba: "ROD" };
beforeEach(() => {
  usuario.mockResolvedValue({ userId: id, displayName: "Equipe" }); chamadas.length = 0; js = []; reg.conclusoes = []; ativas = ["AIS"];
  from.mockImplementation((t: string) => {
    chamadas.push(t);
    const result = () => ({ data: t === "entregas_aneel" ? { id, layout_id: id, distribuidora: "Empresa", referencia: "2026-12", tipo_laudo: "Anual", abas: ["AIS", "ROD"], escolhas: {} } : t === "layouts_aneel" ? { id, estrutura: [...layout, rod], abas_habilitadas: ativas, arquivo_path: "modelo.xlsx" } : t === "processamentos_aneel" ? [{ id, entrega_id: id, aba: "AIS", created_at: "2026-12-01", dados_path: "dados.json", layout_id: id, cobertura: medirCobertura(layout[0]!, [{ ID: 1, VALOR: null }], ["Principal"], { Principal: layout[0]!.colunas }) }, { id: "rod-antigo", entrega_id: id, aba: "ROD", created_at: "2026-12-01", dados_path: "rod.json", layout_id: id, cobertura: null }] : t === "analise_achados" ? [] : js.map(j => ({ ...j, entrega_id: id })), error: null });
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "delete", "upsert", "order", "limit", "in", "is"]) q[m] = vi.fn(() => q);
    q["single"] = q["maybeSingle"] = async () => result(); q["then"] = (resolve: (v: unknown) => unknown) => { const r = result(); return Promise.resolve(t === "entregas_aneel" ? { ...r, data: [r.data] } : r).then(resolve); };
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

describe("abas ativas em entregas existentes", () => {
  it("não cobra a aba desativada na conclusão e preserva seu preenchimento", async () => {
    js = [justificativa];
    const r = await prepararCopiaEntrega({ data: { id, final: true } });
    expect(r.layout.map(a => a.aba)).toEqual(["AIS"]);
    expect(r.fontes.map(f => f.aba)).toEqual(["AIS"]);
    expect(chamadas).not.toContain("delete");
  });
  it("resumo e detalhe usam a mesma seleção atual, não o snapshot antigo", async () => {
    js = [justificativa];
    const resumo = await resumirEntregas({ data: undefined });
    const detalhe = await detalharEntrega({ data: { id } });
    expect(resumo[0]).toMatchObject({ total: 1, feitas: 1, completa: true, percentual: 100 });
    expect(detalhe.entrega.abas).toEqual(["AIS"]);
    expect(detalhe.procs.map(p => p.aba)).toEqual(["AIS"]);
    expect(detalhe.layout.map(a => a.aba)).toEqual(["AIS"]);
  });
  it("reativar uma aba volta a exigir seu preenchimento", async () => {
    js = [justificativa]; ativas = ["AIS", "ROD"];
    const resumo = await resumirEntregas({ data: undefined });
    expect(resumo[0]).toMatchObject({ total: 2, completa: false, faltam: ["ROD"] });
    await expect(prepararCopiaEntrega({ data: { id, final: true } })).rejects.toThrow("campos ou abas pendentes");
  });
  it("sem abas ativas nenhuma entrega fica concluída ou exportável", async () => {
    ativas = []; js = [justificativa];
    const resumo = await resumirEntregas({ data: undefined });
    expect(resumo[0]).toMatchObject({ total: 0, completa: false, percentual: 0 });
    await expect(prepararCopiaEntrega({ data: { id, final: true } })).rejects.toThrow("Habilite pelo menos uma aba");
    await expect(prepararCopiaEntrega({ data: { id, final: false } })).rejects.toThrow("Habilite pelo menos uma aba");
  });
  it("não permite justificar uma aba desativada por chamada direta", async () => {
    await expect(aprovarNaoAplicavel({ data: { id, aba: "ROD", coluna: "", justificativa: "Não aplicável conforme referência" } })).rejects.toThrow("desabilitada");
  });
  it("conclusão manual vigente libera a final; reaberta volta a exigir 100% medido", async () => {
    await expect(prepararCopiaEntrega({ data: { id, final: true } })).rejects.toThrow("pendentes");
    const concluir = { entrega_id: id, acao: "concluir", motivo: "ROA entregue em separado", autor: "Luis", created_at: "2026-12-14T10:00:00Z", percentual_medido: 50, pendencias: { percentual: 50, faltam: ["AIS"], abas: [] } };
    reg.conclusoes = [concluir];
    await expect(prepararCopiaEntrega({ data: { id, final: true } })).resolves.toBeTruthy();
    reg.conclusoes = [{ ...concluir, acao: "reabrir", created_at: "2026-12-14T11:00:00Z" }, concluir];
    await expect(prepararCopiaEntrega({ data: { id, final: true } })).rejects.toThrow("pendentes");
  });
});
