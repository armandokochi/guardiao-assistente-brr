import { beforeEach, describe, expect, it, vi } from "vitest";

const { usuario, from, link, linksLinhas, frentes, ativas } = vi.hoisted(() => ({
  usuario: vi.fn(), from: vi.fn(), link: vi.fn(), linksLinhas: vi.fn(), frentes: vi.fn(), ativas: vi.fn(),
}));
vi.mock("./auth.server", () => ({ getSessionUser: usuario }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
vi.mock("./configuracao-administrativa.server", () => ({ lerAbasAtivas: ativas }));
vi.mock("./formatacao.server", () => ({ link, linksLinhas, lerFrentesModelo: frentes }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validar = (d: unknown): unknown => d;
  const builder = {
    inputValidator: (v: (d: unknown) => unknown) => { validar = v; return builder; },
    handler: (h: (a: { data: unknown }) => Promise<unknown>) => async (a: { data: unknown }) => h({ data: validar(a.data) }),
  };
  return builder;
} }));
import { prepararCopiaAnalise } from "./analise.functions";

const id = "00000000-0000-4000-8000-000000000001";
const aba = { aba: "AIS", titulo: "AIS", colunas: [{ nome: "Identificador", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }] };
let rodada: { rodada: string; status: string; total: number } | null;
let pendentes: number | null;
let erroPendentes: { message: string } | null;
let proc: { id: string; nome: string; aba: string; layout_id: string | null; dados_path: string } | null;
let modelo: { arquivo_path: string; quadros_fixos: string[] | null } | null;
let filtros: [string, unknown][];

beforeEach(() => {
  vi.clearAllMocks();
  usuario.mockResolvedValue({ userId: id });
  rodada = { rodada: "ultima-rodada", status: "concluida", total: 2 }; pendentes = 0; erroPendentes = null; filtros = [];
  proc = { id, nome: "Resultado revisado", aba: "AIS", layout_id: id, dados_path: "processamentos/revisao-aceita.manifest.json" };
  modelo = { arquivo_path: "layout-vinculado.xlsx", quadros_fixos: ["5A"] };
  ativas.mockResolvedValue([aba, { ...aba, aba: "ROD" }]);
  frentes.mockResolvedValue({ AIS: [{ nome: "Principal", colunas: aba.colunas }] });
  link.mockResolvedValue("https://example.org/modelo");
  linksLinhas.mockResolvedValue({ url: "https://example.org/manifest", partes: ["https://example.org/parte1"] });
  from.mockImplementation((tabela: string) => {
    let head = false;
    const q: Record<string, unknown> = {};
    q["select"] = vi.fn((_cols: string, options?: { head?: boolean }) => { head = !!options?.head; return q; });
    q["eq"] = vi.fn((key: string, value: unknown) => { filtros.push([key, value]); return q; });
    for (const method of ["order", "limit"]) q[method] = vi.fn(() => q);
    const resultado = () => tabela === "analise_rodadas" ? { data: rodada, error: null } : tabela === "analise_achados" ? head ? { data: null, count: pendentes, error: erroPendentes } : { data: rodada, error: null } : { data: tabela === "processamentos_aneel" ? proc : modelo, error: null };
    q["single"] = q["maybeSingle"] = async () => resultado();
    q["then"] = (resolve: (v: unknown) => unknown) => Promise.resolve(resultado()).then(resolve);
    return q;
  });
});

describe("download parcial da Análise protegido e somente leitura", () => {
  it("verifica a identidade antes de consultar dados", async () => {
    usuario.mockResolvedValue(null);
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("Acesso restrito");
    expect(from).not.toHaveBeenCalled();
  });
  it("bloqueia antes da aplicação das regras", async () => {
    rodada = null;
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("Aplique as regras");
    expect(link).not.toHaveBeenCalled();
  });
  it("libera aplicação concluída com zero críticas sem usar achados antigos", async () => {
    rodada = { rodada: "limpa", status: "concluida", total: 0 };
    await prepararCopiaAnalise({ data: { id } });
    expect(filtros).toContainEqual(["rodada", "limpa"]);
    expect(link).toHaveBeenCalledWith("layout-vinculado.xlsx");
  });
  it("bloqueia uma aplicação cuja gravação não foi concluída", async () => {
    rodada!.status = "em_andamento";
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("não foi concluída");
    expect(link).not.toHaveBeenCalled();
  });
  it("bloqueia uma única crítica pendente, mesmo fora da lista exibida", async () => {
    pendentes = 1;
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("Trate todas as críticas");
    expect(filtros).toContainEqual(["rodada", "ultima-rodada"]);
    expect(filtros).toContainEqual(["status", "pendente"]);
    expect(link).not.toHaveBeenCalled();
  });
  it("falha fechada quando a contagem não é conhecida", async () => {
    pendentes = null;
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("conferir as críticas pendentes");
  });
  it("falha fechada quando a consulta de pendências falha", async () => {
    erroPendentes = { message: "indisponível" };
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("conferir as críticas pendentes");
  });
  it("libera com todas as decisões e usa os dados corrigidos, sem consultar escolhas da entrega", async () => {
    const r = await prepararCopiaAnalise({ data: { id } });
    expect(r).toMatchObject({ layout: [aba], fonte: { aba: "AIS", partes: ["https://example.org/parte1"] }, quadrosFixos: ["5A"] });
    expect(linksLinhas).toHaveBeenCalledWith("processamentos/revisao-aceita.manifest.json");
    expect(link).toHaveBeenCalledWith("layout-vinculado.xlsx");
    expect(from.mock.calls.every(([tabela]) => ["analise_rodadas", "analise_achados", "processamentos_aneel", "layouts_aneel"].includes(tabela))).toBe(true);
    expect(frentes).toHaveBeenCalledWith("layout-vinculado.xlsx", [aba]);
  });
  it("mantém compatibilidade com arquivos JSON antigos", async () => {
    proc!.dados_path = "processamentos/antigo.json";
    linksLinhas.mockResolvedValue({ url: "https://example.org/antigo.json" });
    await prepararCopiaAnalise({ data: { id } });
    expect(linksLinhas).toHaveBeenCalledWith("processamentos/antigo.json");
  });
  it("não exporta processamento sem layout vinculado", async () => {
    proc!.layout_id = null;
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("layout original vinculado");
  });
  it("não exporta aba desativada", async () => {
    ativas.mockResolvedValue([]);
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("Aba desabilitada");
  });
  it("não usa outro modelo quando o original está ausente", async () => {
    modelo = null;
    await expect(prepararCopiaAnalise({ data: { id } })).rejects.toThrow("layout original não está disponível");
  });
});