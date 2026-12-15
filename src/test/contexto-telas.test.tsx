import type { ComponentType } from "react";
import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: ({ children }: { children?: unknown }) => children ?? null }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn(async () => []) }));
vi.mock("@/lib/processamentos.functions", () => ({ detalharProcessamento: vi.fn(() => new Promise(() => {})) }));
import { Route } from "@/routes/processamentos";
import { CONTEXTO_VAZIO, mudarContexto } from "@/lib/contexto-trabalho";

const procs = [
  { id: "a1", nome: "ROA EMR jan", aba: "ROA", distribuidora: "EMR", entrega_id: "E1", created_at: "2026-12-01", linhas: 1, arquivos: [], criado_por: "x", layout_id: null },
  { id: "a2", nome: "AIS EMR jan", aba: "AIS", distribuidora: "EMR", entrega_id: "E1", created_at: "2026-12-02", linhas: 1, arquivos: [], criado_por: "x", layout_id: null },
  { id: "b1", nome: "ROA EPB fev", aba: "ROA", distribuidora: "EPB", entrega_id: "E2", created_at: "2026-12-03", linhas: 1, arquivos: [], criado_por: "x", layout_id: null },
];
const Tela = Route.options.component as ComponentType;
function abrir() {
  const q = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  q.setQueryData(["processamentos-aneel"], procs);
  render(<QueryClientProvider client={q}><Tela /></QueryClientProvider>);
}
const opcoes = () => within(screen.getByRole("combobox", { name: "Processamento" })).getAllByRole("option").map((o) => o.textContent ?? "");
beforeEach(() => { window.localStorage.clear(); mudarContexto(CONTEXTO_VAZIO); });
afterEach(() => cleanup());

describe("Processamentos com o contexto de trabalho", () => {
  it("abre filtrada pela entrega e aba do contexto", () => {
    mudarContexto({ distribuidora: "EMR", entregaId: "E1", referencia: "2026-01", tipoLaudo: "Anual", aba: "ROA" });
    abrir();
    expect(opcoes()).toHaveLength(1);
    expect(opcoes()[0]).toContain("ROA EMR jan");
  });
  it("trocar o contexto atualiza a lista", () => {
    mudarContexto({ distribuidora: "EMR", entregaId: "E1", aba: "ROA" });
    abrir();
    act(() => mudarContexto({ distribuidora: "EPB", entregaId: "E2", aba: "ROA" }));
    expect(opcoes()).toHaveLength(1);
    expect(opcoes()[0]).toContain("ROA EPB fev");
  });
  it("sem contexto mostra todos", () => {
    abrir();
    expect(opcoes()).toHaveLength(3);
  });
});
