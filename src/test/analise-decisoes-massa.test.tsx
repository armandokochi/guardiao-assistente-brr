import type { ComponentType, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const chamadas = vi.hoisted(() => ({ busca: { value: {} as Record<string, string> }, executar: vi.fn(), criticas: vi.fn(), decidir: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  getRouteApi: () => ({ useSearch: () => chamadas.busca.value }),
  Link: ({ to, search, children, ...props }: { to: string; search?: { processamento?: string }; children?: ReactNode }) => <a href={search?.processamento ? `${to}?processamento=${search.processamento}` : to} {...props}>{children}</a>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn() }));
vi.mock("@/lib/analise.functions", () => ({ obterCriticasFormatacao: chamadas.criticas, prepararCopiaAnalise: vi.fn(), decidirAchado: chamadas.decidir, executarAnalise: chamadas.executar, historicoAprendizado: vi.fn(async () => []), listarAchados: vi.fn(async () => []), obterProcessamento: vi.fn() }));
vi.mock("@/lib/store", () => ({ useRegras: () => [[]], regrasParaTexto: () => "" }));
vi.mock("@/lib/contexto-trabalho", () => ({ lerContexto: () => ({}), useContextoTrabalho: () => ({ distribuidora: "", entregaId: "", referencia: "", tipoLaudo: "", aba: "" }) }));
vi.mock("@/components/ConfirmarIA", () => ({ useConfirmarIA: () => ({ confirmar: vi.fn(async () => false), dialogo: null }) }));
import { Route } from "@/routes/analise";

const Analise = Route.options.component as ComponentType;
const colunas = [{ nome: "Código", codigo: "COD_ITEM" }];
const proc = (id: string) => ({ id, aba: "AIS", layout_id: "layout-1", nome: `Resultado ${id}`, linhas: 1 });
const critica = (id: string, status: string, origem = "automatica") => ({ id, rodada: "atual", status, linha: 0, coluna: "COD_ITEM", regra_codigo: `REGRA-${id}`, comentario: `Crítica ${id}`, severidade: "Média", valor_original: "X", valor_sugerido: null, valor_final: null, origem, created_at: "2026-12-19T12:00:00Z" });
const registrada = { registrada: true, situacao: "registrada", total: 3, celulas: 2, conjunto: [{ codigo: "ROA-C1", texto: null, sev: "Alta", escopo: "obra", identificacao: "926-399", com: "Diferença de R$ 10,00" }], naoExecutadas: [], resumo: null, herdadoDe: null, criadoEm: "2026-12-19T12:00:00Z", resolucao: { rodada: "atual", em: "2026-12-19T12:00:00Z", incluidas: 1, repetidas: 0, naoLocalizadas: 1, exemplos: [{ codigo: "ROA-C5", sev: "Média", coluna: "COD_ITEM", chave: null, linhaFormatacao: 4, vo: "Y", com: "Sem cadastro", motivo: "valor_alterado" }] } };
let client: QueryClient;
function abrir(achados: unknown[], ids = ["p1"], aplicacao: unknown = { rodada: "atual", status: "concluida", total: achados.length }) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["processamentos-aneel"], ids.map(proc));
  for (const id of ids) {
    client.setQueryData(["processamento", id], { proc: proc(id), colunas, linhas: [{ COD_ITEM: "X" }], ultimaAplicacao: aplicacao });
    client.setQueryData(["achados", id], achados);
  }
  client.setQueryData(["documentos"], []);
  render(<QueryClientProvider client={client}><Analise /></QueryClientProvider>);
}
beforeEach(() => { chamadas.busca.value = {}; chamadas.criticas.mockResolvedValue(registrada); chamadas.decidir.mockResolvedValue({ ok: true }); });
afterEach(() => { cleanup(); client.clear(); vi.clearAllMocks(); });


describe("decisões de todas as pendentes", () => {
  const comValor = (id: string, valor: unknown = 10) => ({ ...critica(id, "pendente"), valor_sugerido: valor });
  async function clicar(nome: string) { const botao = screen.getByRole("button", { name: nome }); await waitFor(() => expect(botao).toBeEnabled()); fireEvent.click(botao); }
  it("recusa todas incluindo ocultas, preserva decisões anteriores e rodadas antigas, após confirmar", async () => {
    abrir([comValor("1"), comValor("2"), critica("3", "aceito"), { ...comValor("4"), rodada: "antiga" }]);
    fireEvent.click(screen.getByRole("button", { name: "REGRA-1 (1)" }));
    await clicar("Recusar todas as pendentes");
    expect(screen.getByRole("heading", { name: "Recusar 2 críticas pendentes da última aplicação?" })).toBeInTheDocument();
    expect(chamadas.decidir).not.toHaveBeenCalled();
    await clicar("Confirmar");
    await waitFor(() => expect(chamadas.decidir).toHaveBeenCalledTimes(2));
    expect(chamadas.decidir.mock.calls.map(c => c[0].data)).toEqual([{ id: "1", aceitar: false }, { id: "2", aceitar: false }]);
  });
  it("aceita com valor editado e sugestão zero, sem tocar nas críticas somente de consulta", async () => {
    abrir([comValor("1"), comValor("2", 0)]);
    fireEvent.change(screen.getAllByRole("textbox", { name: "Valor a aplicar" })[0]!, { target: { value: "12,50" } });
    await clicar("Aceitar todas as pendentes"); await clicar("Confirmar");
    await waitFor(() => expect(chamadas.decidir).toHaveBeenCalledTimes(2));
    expect(chamadas.decidir.mock.calls.map(c => c[0].data)).toEqual([{ id: "1", aceitar: true, valor: 12.5 }, { id: "2", aceitar: true, valor: 0 }]);
  });
  it.each([null, "", "   "])("bloqueia aceitar o conjunto sem valor (%s), mas permite recusar", async valor => {
    abrir([comValor("1", valor)]); await clicar("Aceitar todas as pendentes");
    expect(screen.getByRole("alert")).toHaveTextContent("1 crítica(s) sem valor");
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await clicar("Recusar todas as pendentes"); await clicar("Confirmar");
    await waitFor(() => expect(chamadas.decidir).toHaveBeenCalledWith({ data: { id: "1", aceitar: false } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("edição vazia bloqueia mesmo quando há sugestão", async () => {
    abrir([comValor("1")]); fireEvent.change(screen.getByRole("textbox", { name: "Valor a aplicar" }), { target: { value: "" } });
    await clicar("Aceitar todas as pendentes"); expect(screen.getByRole("button", { name: "Confirmar" })).toBeDisabled(); expect(chamadas.decidir).not.toHaveBeenCalled();
  });
  it("cancelar não decide", async () => {
    abrir([comValor("1")]); await clicar("Recusar todas as pendentes"); fireEvent.click(screen.getByRole("button", { name: "Cancelar" })); expect(chamadas.decidir).not.toHaveBeenCalled();
  });
  it("interrompe na primeira falha e atualiza a lista sem repetir decisões", async () => {
    chamadas.decidir.mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(new Error("Conflito"));
    abrir([comValor("1"), comValor("2"), comValor("3")]); await clicar("Recusar todas as pendentes"); await clicar("Confirmar");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument()); expect(chamadas.decidir).toHaveBeenCalledTimes(2);
  });
  it("desabilita sem pendentes ou com aplicação incompleta", async () => {
    abrir([critica("1", "aceito")]); expect(screen.getByRole("button", { name: "Aceitar todas as pendentes" })).toBeDisabled(); cleanup(); client.clear();
    abrir([comValor("1")], ["p1"], { rodada: "atual", status: "em_andamento" }); expect(screen.getByRole("button", { name: "Recusar todas as pendentes" })).toBeDisabled();
  });
});
