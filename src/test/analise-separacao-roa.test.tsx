import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AchadoNovo } from "@/lib/analise-aneel";

const chamadas = vi.hoisted(() => ({
  executar: vi.fn<(e: { data: { id: string; regras: string; documentos: string[]; automaticos: AchadoNovo[] } }) => Promise<unknown>>(),
  obter: vi.fn<(e: { data: { id: string } }) => Promise<unknown>>(),
  config: vi.fn<(e: { data: { layoutId: string; aba: string; colunas: string[] } }) => Promise<unknown>>(),
}));

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: () => null, getRouteApi: () => ({ useSearch: () => ({}) }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: chamadas.config, salvarConfigCriticas: vi.fn() }));
vi.mock("@/lib/criticas-roa", () => ({ criticasRoa: vi.fn(() => { throw new Error("Não executar críticas DE na Análise"); }) }));
vi.mock("@/lib/analise.functions", () => ({ obterCriticasFormatacao: vi.fn(async () => ({ registrada: false })), decidirAchado: vi.fn(), executarAnalise: chamadas.executar, historicoAprendizado: vi.fn(async () => []), listarAchados: vi.fn(async () => []), obterProcessamento: chamadas.obter, prepararCopiaAnalise: vi.fn() }));
vi.mock("@/lib/store", () => ({ useRegras: () => [[]], regrasParaTexto: () => "Regra de negócio aprovada" }));
vi.mock("@/lib/contexto-trabalho", () => ({ lerContexto: () => ({}), useContextoTrabalho: () => ({ distribuidora: "", entregaId: "", referencia: "", tipoLaudo: "", aba: "" }) }));
vi.mock("@/components/ConfirmarIA", () => ({ useConfirmarIA: () => ({ confirmar: vi.fn(async () => true), dialogo: null }) }));

import { Route } from "@/routes/analise";
import { executarAnalise, decidirAchado } from "@/lib/analise.functions";
import { obterConfigCriticas, salvarConfigCriticas } from "@/lib/criticas.functions";
import { criticasRoa } from "@/lib/criticas-roa";
import { checagensAutomaticas } from "@/lib/analise-aneel";

const Analise = Route.options.component as ComponentType;
const layout = "11111111-1111-4111-8111-111111111111";
const colunas = ["IDE_RO_ANALITICO", "CD_ODI", "CD_CLS_CUSTO", "VL_TOT", "QTD", "DT_LCMTO", "TXT_DOC"].map(codigo => ({ codigo, nome: codigo }));
const linhas = [{ IDE_RO_ANALITICO: 1, CD_ODI: null, CD_CLS_CUSTO: 1, VL_TOT: -10, QTD: -1, DT_LCMTO: 46000, TXT_DOC: "DOC-1" }];
const proc = (id: string, aba = "ROA") => ({ id, aba, layout_id: layout, nome: `Resultado ${aba}`, linhas: 1, entrega_id: "entrega-local" });
const config = { negativosPermitidos: ["VL_TOT", "QTD"] };
const dados = (id: string, aba = "ROA") => ({ proc: proc(id, aba), linhas, colunas, ultimaAplicacao: { rodada: "rodada-antiga", status: "concluida", total: 1 } });
const historico = { id: "antigo", rodada: "rodada-antiga", status: "pendente", regra_codigo: "ROA-C7", linha: 0, coluna: "VL_TOT", valor_original: -10, valor_sugerido: null, comentario: "Achado ROA histórico preservado", severidade: "Média", origem: "automatica", created_at: "2026-12-14T00:00:00Z" };

function abrir(todaEntrega = false, layoutId: string | null = layout) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["processamentos-aneel"], todaEntrega ? [proc("p1"), proc("p2", "ROA ODS")] : [proc("p1")]);
  const d = dados("p1");
  client.setQueryData(["processamento", "p1"], { ...d, proc: { ...d.proc, layout_id: layoutId } });
  client.setQueryData(["documentos"], [{ id: "doc-1", nome: "Documento aprovado", tipo: "Manual", padroes_processos: ["analise"] }]);
  client.setQueryData(["achados", "p1"], [historico]);
  render(<QueryClientProvider client={client}><Analise /></QueryClientProvider>);
}

beforeEach(() => {
  chamadas.config.mockResolvedValue({ config, salva: true });
  chamadas.obter.mockImplementation(async ({ data }) => dados(data.id, data.id === "p2" ? "ROA ODS" : "ROA"));
  chamadas.executar.mockResolvedValue({ total: 1, ia: 0, linhasVistasIA: 0, totalLinhas: 1 });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("Análise do arquivo pronto separada das críticas DE do ROA", () => {
  it("aplica regras na aba com checagens gerais e configuração salva, sem reexecutar críticas DE", async () => {
    const antes = JSON.stringify(linhas);
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar regras nesta aba" }));
    await waitFor(() => expect(executarAnalise).toHaveBeenCalledOnce());
    expect(obterConfigCriticas).toHaveBeenCalledWith({ data: { layoutId: layout, aba: "ROA", colunas: colunas.map(c => c.codigo) } });
    const entrada = chamadas.executar.mock.calls[0]![0].data;
    expect(entrada).toMatchObject({ id: "p1", regras: "Regra de negócio aprovada", documentos: ["doc-1"] });
    expect(entrada.automaticos).toEqual(checagensAutomaticas(linhas, colunas.map(c => c.codigo), config));
    expect(entrada.automaticos.some(a => a.regra_codigo === "ROA-OBRIGATORIO")).toBe(true);
    expect(entrada.automaticos.some(a => a.regra_codigo === "AUTO-NEGATIVO")).toBe(false);
    expect(criticasRoa).not.toHaveBeenCalled();
    expect(salvarConfigCriticas).not.toHaveBeenCalled();
    expect(decidirAchado).not.toHaveBeenCalled();
    expect(JSON.stringify(linhas)).toBe(antes);
  });
  it("aplica em toda a entrega com configuração por aba e sem críticas DE", async () => {
    abrir(true);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar em toda a entrega (2 abas)" }));
    await waitFor(() => expect(executarAnalise).toHaveBeenCalledTimes(2));
    expect(new Set(chamadas.executar.mock.calls.map(([e]) => e.data.id))).toEqual(new Set(["p1", "p2"]));
    expect(new Set(chamadas.config.mock.calls.map(([e]) => e.data.aba))).toEqual(new Set(["ROA", "ROA ODS"]));
    for (const [e] of chamadas.executar.mock.calls) expect(e.data.automaticos).toEqual(checagensAutomaticas(linhas, colunas.map(c => c.codigo), config));
    expect(criticasRoa).not.toHaveBeenCalled();
    expect(salvarConfigCriticas).not.toHaveBeenCalled();
    expect(decidirAchado).not.toHaveBeenCalled();
  });
  it("não prossegue com configuração desconhecida, sem substituir pelas regras padrão em silêncio", async () => {
    chamadas.config.mockRejectedValue(new Error("Falha de leitura da configuração"));
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar regras nesta aba" }));
    await waitFor(() => expect(obterConfigCriticas).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar regras nesta aba" })).toBeEnabled());
    expect(executarAnalise).not.toHaveBeenCalled();
    expect(criticasRoa).not.toHaveBeenCalled();
  });
  it("mantém o histórico anterior disponível para decisão sem executar nem gravar nada ao abrir", () => {
    abrir();
    expect(screen.getByText("Achado ROA histórico preservado")).toBeInTheDocument();
    expect(screen.queryByText("Críticas do ROA", { exact: true })).not.toBeInTheDocument();
    expect(executarAnalise).not.toHaveBeenCalled();
    expect(obterConfigCriticas).not.toHaveBeenCalled();
    expect(criticasRoa).not.toHaveBeenCalled();
    expect(decidirAchado).not.toHaveBeenCalled();
    expect(salvarConfigCriticas).not.toHaveBeenCalled();
  });
  it("processamento legado sem layout mantém as checagens padrão, sem consulta inválida", async () => {
    abrir(false, null);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar regras nesta aba" }));
    await waitFor(() => expect(executarAnalise).toHaveBeenCalledOnce());
    expect(chamadas.executar.mock.calls[0]![0].data.automaticos).toEqual(checagensAutomaticas(linhas, colunas.map(c => c.codigo)));
    expect(obterConfigCriticas).not.toHaveBeenCalled();
    expect(criticasRoa).not.toHaveBeenCalled();
  });
});