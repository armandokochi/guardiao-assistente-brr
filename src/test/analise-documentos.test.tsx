import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: () => null,
  getRouteApi: () => ({ useSearch: () => ({}) }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn() }));
vi.mock("@/lib/analise.functions", () => ({ obterCriticasFormatacao: vi.fn(async () => ({ registrada: false })),
  decidirAchado: vi.fn(), executarAnalise: vi.fn(), historicoAprendizado: vi.fn(),
  listarAchados: vi.fn(), obterProcessamento: vi.fn(), prepararCopiaAnalise: vi.fn(),
}));
vi.mock("@/lib/store", () => ({ useRegras: () => [[]], regrasParaTexto: () => "" }));

import { Route } from "@/routes/analise";

const Analise = Route.options.component as ComponentType;
const docs = [
  { id: "doc-1", nome: "Documento A", tipo: "Manual" },
  { id: "doc-2", nome: "Documento B", tipo: "Manual" },
];
afterEach(cleanup);

function abrir(documentos = docs) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["documentos"], documentos);
  client.setQueryData(["processamentos-aneel"], []);
  render(<QueryClientProvider client={client}><Analise /></QueryClientProvider>);
  return client;
}

describe("Documentos na Análise", () => {
  it("seleciona apenas os padrões desse processo e permite reaplicá-los após escolha manual", () => {
    const personalizados = docs.map((d, i) => ({ ...d, padroes_processos: i === 0 ? ["analise"] : ["assistente"] }));
    abrir(personalizados);
    fireEvent.click(screen.getByRole("button", { name: "Documentos (1)" }));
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
  it("seleciona os documentos quando a lista chega depois da abertura", async () => {
    const client = abrir([]);
    expect(screen.getByRole("button", { name: "Documentos (0)" })).toBeInTheDocument();
    await act(async () => { client.setQueryData(["documentos"], docs); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Documentos (2)" })).toBeInTheDocument());
  });

  it("seleciona todos os documentos disponíveis por padrão", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Documentos (2)" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    for (const checkbox of screen.getAllByRole("checkbox")) expect(checkbox).toBeChecked();
  });

  it("respeita a desmarcação individual quando a lista é atualizada", async () => {
    const client = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Documentos (2)" }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    await act(async () => { client.setQueryData(["documentos"], [...docs]); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Documentos (1)" })).toBeInTheDocument());
    expect(screen.getAllByRole("checkbox")[0]).not.toBeChecked();
    expect(screen.getAllByRole("checkbox")[1]).toBeChecked();
  });

  it("mantém nenhum selecionado após escolha explícita, mesmo com novos documentos", async () => {
    const client = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Documentos (2)" }));
    fireEvent.click(screen.getByRole("button", { name: "Nenhum" }));
    await act(async () => { client.setQueryData(["documentos"], [...docs, { id: "doc-3", nome: "Documento C", tipo: "Manual" }]); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Documentos (0)" })).toBeInTheDocument());
    for (const checkbox of screen.getAllByRole("checkbox")) expect(checkbox).not.toBeChecked();
  });
});