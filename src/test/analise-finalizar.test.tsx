import type { ComponentType, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const chamadas = vi.hoisted(() => ({ busca: { value: {} as Record<string, string> }, executar: vi.fn(), criticas: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  getRouteApi: () => ({ useSearch: () => chamadas.busca.value }),
  Link: ({ to, search, children, ...props }: { to: string; search?: { processamento?: string }; children?: ReactNode }) => <a href={search?.processamento ? `${to}?processamento=${search.processamento}` : to} {...props}>{children}</a>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn() }));
vi.mock("@/lib/analise.functions", () => ({ obterCriticasFormatacao: chamadas.criticas, prepararCopiaAnalise: vi.fn(), decidirAchado: vi.fn(), executarAnalise: chamadas.executar, historicoAprendizado: vi.fn(async () => []), listarAchados: vi.fn(async () => []), obterProcessamento: vi.fn() }));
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
beforeEach(() => { chamadas.busca.value = {}; chamadas.criticas.mockResolvedValue(registrada); });
afterEach(() => { cleanup(); client.clear(); vi.clearAllMocks(); });

describe("Análise recebe as críticas da Formatação e leva ao Risco de glosa", () => {
  it("abre o processamento indicado ao finalizar a Formatação", () => {
    chamadas.busca.value = { processamento: "p2" };
    abrir([], ["p1", "p2"]);
    expect(screen.getByRole("combobox", { name: "Processamento" })).toHaveValue("p2");
  });
  it("mostra críticas de conjunto e sem célula só para consulta, e a origem Formatação na lista", async () => {
    abrir([critica("1", "pendente", "formatacao")]);
    expect(await screen.findByText("Críticas de conjunto (1) · somente consulta")).toBeInTheDocument();
    expect(screen.getByText("Sem célula correspondente (1) · somente consulta")).toBeInTheDocument();
    expect(screen.getByText(/Incluídas: 1/)).toBeInTheDocument();
    expect(screen.getByText("Linha 1 · COD_ITEM · Formatação")).toBeInTheDocument();
    expect(chamadas.executar).not.toHaveBeenCalled();
  });
  it("só libera Finalizar análise com a última aplicação concluída e nenhuma crítica pendente", () => {
    abrir([critica("1", "pendente")]);
    expect(screen.getAllByRole("button", { name: "Finalizar análise e ir para Risco de glosa" })).toHaveLength(2);
    for (const botao of screen.getAllByRole("button", { name: "Finalizar análise e ir para Risco de glosa" })) expect(botao).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Finalizar análise e ir para Risco de glosa" })).not.toBeInTheDocument();
    cleanup(); client.clear();
    abrir([], ["p1"], null);
    expect(screen.getAllByRole("button", { name: "Finalizar análise e ir para Risco de glosa" })).toHaveLength(2);
    for (const botao of screen.getAllByRole("button", { name: "Finalizar análise e ir para Risco de glosa" })) expect(botao).toBeDisabled();
    cleanup(); client.clear();
    abrir([], ["p1"], { rodada: "atual", status: "em_andamento", total: 0 });
    expect(screen.getAllByRole("button", { name: "Finalizar análise e ir para Risco de glosa" })).toHaveLength(2);
    for (const botao of screen.getAllByRole("button", { name: "Finalizar análise e ir para Risco de glosa" })) expect(botao).toBeDisabled();
  });
  it("Finalizar análise apenas navega para o Risco de glosa com o mesmo processamento", () => {
    abrir([critica("1", "aceito"), critica("2", "recusado")]);
    const links = screen.getAllByRole("link", { name: "Finalizar análise e ir para Risco de glosa" });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute("href", "/relatorios?processamento=p1");
    expect(within(screen.getByRole("region", { name: "Conclusão da análise" })).getByRole("link")).toHaveAttribute("href", "/relatorios?processamento=p1");
    expect(chamadas.executar).not.toHaveBeenCalled();
  });
  it("avisa quando o processamento não tem críticas da Formatação registradas", async () => {
    chamadas.criticas.mockResolvedValue({ registrada: false });
    abrir([]);
    const aviso = await screen.findByText(/Nenhuma crítica da Formatação registrada/);
    expect(within(aviso.parentElement!).getByText("Críticas da Formatação (Passo 5)")).toBeInTheDocument();
  });
});
