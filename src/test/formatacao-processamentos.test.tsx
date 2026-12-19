vi.mock("@/components/ExibicaoTelas", () => ({ useExibicaoTelas: () => ({ passosOcultos: [] }) }));
import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: undefined })), salvarConfigCriticas: vi.fn() }));
vi.mock("@/lib/dominios.functions", () => ({ obterPartesTabelaDominio: vi.fn(), prepararLeituraTabelaDominio: vi.fn(), iniciarEnvioTabelaDominio: vi.fn(), assinarParteTabelaDominio: vi.fn(), confirmarParteTabelaDominio: vi.fn(), salvarReferenciaTabelaDominio: vi.fn(), listarTabelasDominio: vi.fn(async () => []), listarVersoesDominio: vi.fn(async () => []), salvarTabelaDominio: vi.fn(), importarTabelaDominio: vi.fn(), sugerirLinhasDominio: vi.fn() }));
vi.mock("@/lib/lote-fracionado.functions", () => ({ obterLoteFracionado: vi.fn(async () => null), criarLoteFracionado: vi.fn(), atualizarGrupoLote: vi.fn() }));
vi.mock("@/lib/perfis.functions", () => ({ listarPerfis: vi.fn(async () => []), listarVersoesPerfil: vi.fn(async () => []), salvarPerfil: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: () => null }));
vi.mock("@/lib/configuracao-de-para.functions", () => ({registrarCatalogo:vi.fn(async()=>({ok:true}))}));
vi.mock("@/lib/exclusao-processamento.functions", () => ({ previaExclusaoProcessamento: vi.fn(), excluirProcessamento: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarLayouts: vi.fn(async () => []), listarProcessamentos: vi.fn(async () => []), carregarConfiguracoesProcessamento: vi.fn(), prepararComplementoBlocos: vi.fn(), salvarComplementoBlocos: vi.fn(), carregarProcessamentoAntigo: vi.fn(), linkLayout: vi.fn(), configurarQuadrosFixos: vi.fn(), listarFrentesLayout: vi.fn(async () => ({})), salvarProcessamento: vi.fn(), prepararEnvioProcessamento: vi.fn(), sugerirMapeamentoIA: vi.fn(), ultimoMapeamento: vi.fn() }));
vi.mock("@/lib/entregas.functions", () => ({ prepararCopiaEntrega: vi.fn(), listarEntregas: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/store", () => ({ useDistribuidoras: () => [[]], rotuloDist: () => "" }));
vi.mock("@/lib/carregar-fontes", () => ({ carregarFontes: vi.fn() }));
import { carregarConfiguracoesProcessamento, carregarProcessamentoAntigo, salvarProcessamento, sugerirMapeamentoIA } from "@/lib/formatacao.functions";
import { carregarFontes } from "@/lib/carregar-fontes";
import { Route } from "@/routes/formatacao";
const Formatacao = Route.options.component as ComponentType;
const destino = { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "Cd_ODI", nome: "ODI" }] };
const antigo = { id: "00000000-0000-4000-8000-000000000001", nome: "Antigo AIS", distribuidora: "Empresa", arquivos: ["origem.xlsx"], created_at: "2026-12-01", layoutNome: "Layout anterior", destino, linhas: [{ Cd_ODI: 100 }], juncao: { base: "origem.xlsx › bens", ligacoes: [] }, mapa: [{ codigo: "Cd_ODI", origem: { fonte: "origem.xlsx › bens", coluna: "ODI" } }] };
function abrir() {
 vi.mocked(sugerirMapeamentoIA).mockResolvedValue({ juncao: { base: "novo.xlsx › bens", ligacoes: [] }, mapa: [{codigo:"Cd_ODI",origem:{fonte:"novo.xlsx › bens",coluna:"ODI"}}], observacoes: "Teste" });
 const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
 client.setQueryData(["layouts-aneel"], [{ id: "layout", atual: true, estrutura: [destino, { ...destino, aba: "ROD" }] }]);
 client.setQueryData(["processamentos-aneel"], [{ ...antigo, aba: "AIS", linhas: 1, criado_por: "Equipe" }]);
 for (const key of ["documentos", "entregas-aneel"]) client.setQueryData([key], []);
 render(<QueryClientProvider client={client}><Formatacao /></QueryClientProvider>);
}
afterEach(() => { cleanup(); vi.resetAllMocks(); });
describe("revisão de processamento antigo", () => {
 it("seção inicia recolhida, sem Carregar processamento, com Carregar só configurações e Excluir processamento", () => {
  abrir();
  const resumo = screen.getByText(/^Processamentos gerados \(1\)$/);
  expect(resumo.closest("details")).not.toHaveAttribute("open");
  expect(screen.queryByRole("button", { name: "Carregar processamento" })).toBeNull();
  expect(screen.getByRole("button", { name: "Carregar só configurações", hidden: true })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Excluir processamento", hidden: true })).toBeInTheDocument();
  expect(carregarProcessamentoAntigo).not.toHaveBeenCalled();
 });
});

async function enviarExtracoes() {
 fireEvent.click(screen.getByRole("button", { name: "ROD — Razão Analítico de ODD (Ordem de Desativação)" }));
 vi.mocked(carregarFontes).mockResolvedValue([{ id: "novo.xlsx › bens", arquivo: "novo.xlsx", aba: "bens", colunas: ["ODI"], linhas: [{ ODI: 200 }] }]);
 fireEvent.change(screen.getByLabelText("Extrações (várias)"), { target: { files: [new File(["dados"], "novo.xlsx")] } });
 await waitFor(() => expect(screen.getByRole("button", { name: "Carregar só configurações" })).toBeEnabled());
}
describe("carregar apenas configurações", () => {
 it("exige extrações antes de carregar", () => {
  abrir();
  expect(screen.getByRole("button", { name: "Carregar só configurações" })).toBeDisabled();
  expect(carregarConfiguracoesProcessamento).not.toHaveBeenCalled();
 });
 it("aplica junção e mapeamento sem carregar resultado ou salvar", async () => {
  vi.mocked(carregarConfiguracoesProcessamento).mockResolvedValue({ ...antigo, aba: "AIS" });
  abrir(); await enviarExtracoes();
  fireEvent.click(screen.getByRole("button", { name: "Carregar só configurações" }));
  await waitFor(() => expect(screen.getByRole("cell", { name: /^novo\.xlsx › bens · ODI(?: |$)/ })).toBeInTheDocument());
  expect(screen.queryByRole("region", { name: "Processamento antigo em revisão" })).not.toBeInTheDocument();
  expect(carregarProcessamentoAntigo).not.toHaveBeenCalled();
  expect(salvarProcessamento).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Aprovar e salvar" })).toBeDisabled();
 });
 it("preserva o trabalho da outra aba, inclusive a prévia", async () => {
  vi.mocked(carregarConfiguracoesProcessamento).mockResolvedValue({ ...antigo, aba: "AIS" });
  abrir(); await enviarExtracoes();
  fireEvent.click(screen.getByRole("button", { name: "Gerar prévia" }));
  expect(screen.getByRole("button", { name: "Aprovar e salvar" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Carregar só configurações" }));
  await waitFor(() => expect(screen.getByRole("tab", { name: "AIS — Ativo Imobilizado em Serviço" })).toHaveAttribute("aria-selected", "true"));
  fireEvent.click(screen.getByRole("tab", { name: "ROD — Razão Analítico de ODD (Ordem de Desativação)" }));
  expect(screen.getByRole("cell", { name: /^novo\.xlsx › bens · ODI(?: |$)/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Aprovar e salvar" })).toBeEnabled();
 });
 it("recusar substituição conserva as configurações e a prévia", async () => {
  const confirmacao = vi.spyOn(window, "confirm").mockReturnValue(false);
  abrir(); await enviarExtracoes();
  fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" }));
  fireEvent.click(screen.getByRole("button", { name: "Gerar prévia" }));
  fireEvent.click(screen.getByRole("button", { name: "Carregar só configurações" }));
  expect(confirmacao).toHaveBeenCalledOnce();
  expect(carregarConfiguracoesProcessamento).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Aprovar e salvar" })).toBeEnabled();
  confirmacao.mockRestore();
 });
 it("aceitar substituição limpa somente a prévia da aba alvo", async () => {
  const confirmacao = vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.mocked(carregarConfiguracoesProcessamento).mockResolvedValue({ ...antigo, aba: "AIS" });
  abrir(); await enviarExtracoes();
  fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" }));
  fireEvent.click(screen.getByRole("button", { name: "Gerar prévia" }));
  fireEvent.click(screen.getByRole("button", { name: "Carregar só configurações" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Aprovar e salvar" })).toBeDisabled());
  expect(confirmacao).toHaveBeenCalledOnce();
  expect(salvarProcessamento).not.toHaveBeenCalled();
  confirmacao.mockRestore();
 });
});

// A confirmação de IA é testada em passos-formatacao.test.tsx; aqui ela já foi aceita nesta sessão.
beforeEach(() => { window.sessionStorage.setItem("guardiao-ia-confirmada", "1"); });
