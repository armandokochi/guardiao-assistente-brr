import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ gerar: vi.fn(), converter: vi.fn(), baixar: vi.fn(), excel: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), getRouteApi: () => ({ useSearch: () => ({}) }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn() }));
vi.mock("@/lib/analise.functions", () => ({ obterCriticasFormatacao: vi.fn(async () => ({ registrada: false })), listarAchados: vi.fn(), obterProcessamento: vi.fn(), registrarComparacao: vi.fn() }));
vi.mock("@/lib/ai.functions", () => ({ relatorioRiscoIA: mocks.gerar }));
vi.mock("@/lib/relatorio-docx", () => ({ gerarRelatorioDocx: mocks.converter, baixarRelatorioDocx: mocks.baixar }));
vi.mock("@/lib/planilha", () => ({ baixarPlanilha: mocks.excel }));
vi.mock("@/components/ConclusaoManual", () => ({ SituacaoEntregaContexto: () => null }));
import { Route } from "@/routes/relatorios";
const Relatorios = Route.options.component as ComponentType;
const texto = "# Relatório executivo\n\n**Recomendação:** revisar os apontamentos.";
const blob = new Blob(["word"], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
let client: QueryClient;
function abrir() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["processamentos-aneel"], [{ id: "p1", nome: "ROA — 14/12/2026", aba: "ROA", linhas: 2786 }]);
  client.setQueryData(["achados", "p1"], [{ id: "a1", regra_codigo: "RN-01", status: "pendente", linha: 0, coluna: "VL_TOT", valor_original: 0, valor_sugerido: 100, severidade: "Baixa", comentario: "Conferir o valor", origem: "automatica", created_at: "2026-12-14T12:00:00Z" }]);
  client.setQueryData(["processamento", "p1"], { colunas: [{ codigo: "VL_TOT" }] });
  client.setQueryData(["criticas-formatacao", "p1"], { registrada: false });
  render(<QueryClientProvider client={client}><Relatorios /></QueryClientProvider>);
}
beforeEach(() => { vi.clearAllMocks(); mocks.gerar.mockResolvedValue({ texto }); mocks.converter.mockResolvedValue(blob); });
afterEach(() => { cleanup(); client.clear(); });
describe("download Word no Risco de glosa", () => {
  it("inicia os três blocos reduzidos e permite expandir cada um independentemente", async () => {
    abrir();
    client.setQueryData(["criticas-formatacao", "p1"], {
      registrada: true, situacao: "registrada", celulas: 25, conjunto: [], naoExecutadas: [], criadoEm: "2026-12-20T12:00:00Z",
      resolucao: { rodada: "atual", incluidas: 25, repetidas: 0, naoLocalizadas: 0, exemplos: [] },
    });
    client.setQueryData(["processamento", "p1"], { colunas: [{ codigo: "VL_TOT" }], ultimaAplicacao: { rodada: "atual" } });
    const criticas = await screen.findByRole("region", { name: "Críticas da Formatação (Passo 5)" });
    const comparacao = screen.getByRole("region", { name: "Comparar com nova extração" });
    const auditoria = screen.getByRole("region", { name: "Tabela de auditoria das críticas" });
    for (const bloco of [criticas, comparacao, auditoria]) {
      expect(within(bloco).getByRole("button", { name: "Maximizar" })).toHaveAttribute("aria-expanded", "false");
    }
    expect(within(criticas).getByText("Incluídas: 25")).not.toBeVisible();
    fireEvent.click(within(criticas).getByRole("button", { name: "Maximizar" }));
    expect(within(criticas).getByText("Incluídas: 25")).toBeVisible();
    expect(within(comparacao).getByRole("button", { name: "Maximizar" })).toHaveAttribute("aria-expanded", "false");
    expect(within(auditoria).getByRole("button", { name: "Maximizar" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(within(criticas).getByRole("button", { name: "Reduzir" }));
    expect(within(criticas).getByText("Incluídas: 25")).not.toBeVisible();
  });
  it("preserva a coluna e o arquivo selecionados ao reduzir a comparação", () => {
    abrir();
    const comparacao = screen.getByRole("region", { name: "Comparar com nova extração" });
    const auditoria = screen.getByRole("region", { name: "Tabela de auditoria das críticas" });
    expect(within(comparacao).getByRole("button", { name: "Maximizar" })).toHaveAttribute("aria-expanded", "false");
    expect(within(auditoria).getByRole("button", { name: "Maximizar" })).toHaveAttribute("aria-expanded", "false");
    expect(within(auditoria).queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(within(comparacao).getByRole("button", { name: "Maximizar" }));
    const seletor = within(comparacao).getByRole("combobox");
    const arquivo = new File(["dados"], "nova.csv", { type: "text/csv" });
    const input = comparacao.querySelector('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [arquivo] } });
    expect(seletor).toHaveValue("VL_TOT");
    expect(within(comparacao).getByRole("button", { name: /^Comparar$/ })).toBeEnabled();
    fireEvent.click(within(comparacao).getByRole("button", { name: "Reduzir" }));
    fireEvent.click(within(auditoria).getByRole("button", { name: "Maximizar" }));
    expect(within(auditoria).getByRole("table")).toBeVisible();
    expect(within(auditoria).getByText("Conferir o valor")).toBeVisible();
    fireEvent.click(within(comparacao).getByRole("button", { name: "Maximizar" }));
    expect(seletor).toHaveValue("VL_TOT");
    expect((input as HTMLInputElement).files?.[0]).toBe(arquivo);
    expect(within(comparacao).getByRole("button", { name: /^Comparar$/ })).toBeEnabled();
    expect(mocks.gerar).not.toHaveBeenCalled();
    expect(mocks.excel).not.toHaveBeenCalled();
  });
  it("baixa o texto exibido em Word sem chamar novamente a IA", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Gerar relatório executivo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar Word (.docx)" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Baixar Word (.docx)" }));
    expect(mocks.converter).toHaveBeenCalledWith(texto);
    expect(mocks.baixar).toHaveBeenCalledWith(blob, "ROA — 14/12/2026");
    expect(mocks.gerar).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Relatório executivo" })).toBeInTheDocument();
  });
  it("preserva a exportação da auditoria em Excel", () => {
    abrir(); fireEvent.click(screen.getByRole("button", { name: "Exportar auditoria" }));
    expect(mocks.excel).toHaveBeenCalledWith(expect.any(Array), expect.stringMatching(/\.xlsx$/));
    expect(mocks.converter).not.toHaveBeenCalled();
    expect(mocks.gerar).not.toHaveBeenCalled();
  });
  it("mantém o texto após falha de conversão e permite tentar sem nova inferência", async () => {
    mocks.converter.mockRejectedValueOnce(new Error("Falha na conversão"));
    abrir(); fireEvent.click(screen.getByRole("button", { name: "Gerar relatório executivo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Tentar preparar Word novamente" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Baixar Word (.docx)" })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Relatório executivo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar preparar Word novamente" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar Word (.docx)" })).toBeEnabled());
    expect(mocks.gerar).toHaveBeenCalledOnce();
  });
});