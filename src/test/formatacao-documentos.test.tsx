vi.mock("@/components/ExibicaoTelas", () => ({ useExibicaoTelas: () => ({ passosOcultos: [] }) }));
import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: undefined })), salvarConfigCriticas: vi.fn() }));
vi.mock("@/lib/dominios.functions", () => ({ obterPartesTabelaDominio: vi.fn(), prepararLeituraTabelaDominio: vi.fn(), iniciarEnvioTabelaDominio: vi.fn(), assinarParteTabelaDominio: vi.fn(), confirmarParteTabelaDominio: vi.fn(), salvarReferenciaTabelaDominio: vi.fn(), listarTabelasDominio: vi.fn(async () => []), listarVersoesDominio: vi.fn(async () => []), salvarTabelaDominio: vi.fn(), importarTabelaDominio: vi.fn(), sugerirLinhasDominio: vi.fn() }));
vi.mock("@/lib/lote-fracionado.functions", () => ({ obterLoteFracionado: vi.fn(async () => null), criarLoteFracionado: vi.fn(), atualizarGrupoLote: vi.fn() }));
vi.mock("@/lib/perfis.functions", () => ({ listarPerfis: vi.fn(async () => []), listarVersoesPerfil: vi.fn(async () => []), salvarPerfil: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }), Link: () => null,
}));
vi.mock("@/lib/configuracao-de-para.functions", () => ({registrarCatalogo:vi.fn(async()=>({ok:true}))}));
vi.mock("@/lib/exclusao-processamento.functions", () => ({ previaExclusaoProcessamento: vi.fn(), excluirProcessamento: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({
  listarLayouts: vi.fn(async () => []), listarProcessamentos: vi.fn(async () => []),
  carregarConfiguracoesProcessamento: vi.fn(), prepararComplementoBlocos: vi.fn(), salvarComplementoBlocos: vi.fn(), carregarProcessamentoAntigo: vi.fn(), linkLayout: vi.fn(), configurarQuadrosFixos: vi.fn(), listarFrentesLayout: vi.fn(async () => ({})), salvarProcessamento: vi.fn(), prepararEnvioProcessamento: vi.fn(), sugerirMapeamentoIA: vi.fn(), ultimoMapeamento: vi.fn(),
}));
vi.mock("@/lib/entregas.functions", () => ({ prepararCopiaEntrega: vi.fn(), listarEntregas: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/store", () => ({ useDistribuidoras: () => [[]], rotuloDist: () => "" }));

import { Route } from "@/routes/formatacao";
const Formatacao = Route.options.component as ComponentType;
const docs = [
  { id: "doc-1", nome: "Documento A", tipo: "Manual" },
  { id: "doc-2", nome: "Documento B", tipo: "Manual" },
];
afterEach(cleanup);

function abrir(documentos = docs) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["documentos"], documentos);
  for (const key of ["layouts-aneel", "processamentos-aneel", "entregas-aneel"]) client.setQueryData([key], []);
  render(<QueryClientProvider client={client}><Formatacao /></QueryClientProvider>);
  return client;
}

describe("Documentos na Formatação", () => {
  it("começa sem documentos e permite aplicar os padrões explicitamente", () => {
    const personalizados = docs.map((d, i) => ({ ...d, padroes_processos: i === 0 ? ["formatacao"] : ["assistente"] }));
    abrir(personalizados);
    fireEvent.click(screen.getByRole("button", { name: "Documentos (0)" }));
    fireEvent.click(screen.getByRole("button", { name: "Usar documentos padrão" }));
    expect(screen.getAllByRole("checkbox")[0]).toBeChecked();
    expect(screen.getAllByRole("checkbox")[1]).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Nenhum" }));
    expect(screen.getByRole("button", { name: "Documentos (0)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Usar documentos padrão" }));
    expect(screen.getByRole("button", { name: "Documentos (1)" })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")[0]).toBeChecked();
  });
  it("começa sem documentos quando nenhum padrão está marcado", () => {
    const personalizados = docs.map(d => ({ ...d, padroes_processos: [] }));
    abrir(personalizados);
    expect(screen.getByRole("button", { name: "Documentos (0)" })).toBeInTheDocument();
  });
  it("não seleciona todos automaticamente, mas permite seleção explícita", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Documentos (0)" }));
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    for (const checkbox of screen.getAllByRole("checkbox")) expect(checkbox).toBeChecked();
  });
  it("não seleciona documentos que chegam depois da abertura", async () => {
    const client = abrir([]);
    await act(async () => { client.setQueryData(["documentos"], docs); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Documentos (0)" })).toBeInTheDocument());
  });
  it("conserva a desmarcação individual ao atualizar a lista", async () => {
    const client = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Documentos (0)" }));
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    await act(async () => { client.setQueryData(["documentos"], [...docs]); });
    expect(screen.getByRole("button", { name: "Documentos (1)" })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")[0]).not.toBeChecked();
  });
  it("respeita Nenhum mesmo quando aparece um novo documento", async () => {
    const client = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Documentos (0)" }));
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    fireEvent.click(screen.getByRole("button", { name: "Nenhum" }));
    await act(async () => { client.setQueryData(["documentos"], [...docs, { id: "doc-3", nome: "Documento C", tipo: "Manual" }]); });
    expect(screen.getByRole("button", { name: "Documentos (0)" })).toBeInTheDocument();
    for (const checkbox of screen.getAllByRole("checkbox")) expect(checkbox).not.toBeChecked();
  });
});
// A confirmação de IA é testada em passos-formatacao.test.tsx; aqui ela já foi aceita nesta sessão.
beforeEach(() => { window.sessionStorage.setItem("guardiao-ia-confirmada", "1"); });
