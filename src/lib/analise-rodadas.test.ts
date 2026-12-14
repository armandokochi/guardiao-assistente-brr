import { beforeEach, describe, expect, it, vi } from "vitest";
const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
import { registrarAplicacaoAnalise, ultimaAplicacaoAnalise } from "./analise-rodadas.server";
const achado = { regra_codigo: "RN-01", regra_texto: null, linha: 0, coluna: "ID", valor_original: null, valor_sugerido: "1", comentario: "Preencher", severidade: "Baixa" as const, origem: "automatica" as const };
let erroLote: boolean, erroInicio: boolean, erroFim: boolean, erroLeitura: boolean;
let registro: { rodada: string; status: string; total: number } | null;
let eventos: string[];
let filtros: [string, unknown][];
beforeEach(() => {
  vi.clearAllMocks(); erroLote = erroInicio = erroFim = erroLeitura = false;
  registro = { rodada: "limpa", status: "concluida", total: 0 }; eventos = []; filtros = [];
  from.mockImplementation((tabela: string) => {
    let operacao = "leitura";
    const q = {
      insert: vi.fn(() => { operacao = "inicio"; eventos.push(tabela === "analise_rodadas" ? "inicio" : "lote"); return q; }),
      update: vi.fn(() => { operacao = "fim"; eventos.push("fim"); return q; }),
      eq: vi.fn((key: string, val: unknown) => { filtros.push([key, val]); return q; }),
      order: vi.fn((key: string, val: unknown) => { filtros.push([key, val]); return q; }),
      limit: vi.fn(() => q), select: vi.fn(() => q),
      single: vi.fn(async () => resultado()), maybeSingle: vi.fn(async () => resultado()),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(resultado()).then(resolve),
    };
    function resultado() {
      const falha = tabela === "analise_achados" ? erroLote : operacao === "inicio" ? erroInicio : operacao === "fim" ? erroFim : erroLeitura;
      return { data: falha ? null : registro, error: falha ? { message: "falha" } : null };
    }
    return q;
  });
});
describe("registro de aplicações independente dos achados", () => {
  it("grava e conclui zero achados sem criar crítica fictícia", async () => {
    await registrarAplicacaoAnalise("p1", "limpa", "Luis", []);
    expect(eventos).toEqual(["inicio", "fim"]);
    expect(from.mock.calls.map(([t]) => t)).toEqual(["analise_rodadas", "analise_rodadas"]);
    expect(filtros).toContainEqual(["status", "em_andamento"]);
  });
  it("conclui somente depois de todos os lotes", async () => {
    await registrarAplicacaoAnalise("p1", "nova", "Luis", Array.from({ length: 501 }, () => achado));
    expect(eventos).toEqual(["inicio", "lote", "lote", "fim"]);
  });
  it("não conclui se um lote falhar", async () => {
    erroLote = true;
    await expect(registrarAplicacaoAnalise("p1", "nova", "Luis", [achado])).rejects.toThrow("Falha ao salvar");
    expect(eventos).toEqual(["inicio", "lote"]);
  });
  it("não salva achados quando não consegue registrar a aplicação", async () => {
    erroInicio = true;
    await expect(registrarAplicacaoAnalise("p1", "nova", "Luis", [achado])).rejects.toThrow("Falha ao registrar");
    expect(eventos).toEqual(["inicio"]);
  });
  it("não informa conclusão quando sua gravação falha", async () => {
    erroFim = true;
    await expect(registrarAplicacaoAnalise("p1", "nova", "Luis", [])).rejects.toThrow("Falha ao concluir");
  });
  it("lê a última aplicação por ordem persistente e não por achados", async () => {
    expect(await ultimaAplicacaoAnalise("p1")).toEqual(registro);
    expect(filtros).toContainEqual(["processamento_id", "p1"]);
    expect(filtros).toContainEqual(["ordem", { ascending: false }]);
    expect(from).toHaveBeenCalledExactlyOnceWith("analise_rodadas");
  });
  it("não inventa aplicação antes da primeira execução", async () => {
    registro = null;
    expect(await ultimaAplicacaoAnalise("p1")).toBeNull();
  });
  it("falha fechada na leitura da aplicação", async () => {
    erroLeitura = true;
    await expect(ultimaAplicacaoAnalise("p1")).rejects.toThrow("conferir a última aplicação");
  });
});
