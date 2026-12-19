vi.mock("@/components/ExibicaoTelas", () => ({ useExibicaoTelas: () => ({ passosOcultos: [] }) }));
import type { ComponentType, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import type { Fonte } from "@/lib/formatacao";
import { mudarContexto } from "@/lib/contexto-trabalho";

vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: undefined })), salvarConfigCriticas: vi.fn() }));
vi.mock("@/lib/dominios.functions", () => ({ obterPartesTabelaDominio: vi.fn(), prepararLeituraTabelaDominio: vi.fn(), iniciarEnvioTabelaDominio: vi.fn(), assinarParteTabelaDominio: vi.fn(), confirmarParteTabelaDominio: vi.fn(), salvarReferenciaTabelaDominio: vi.fn(), listarTabelasDominio: vi.fn(async () => []), listarVersoesDominio: vi.fn(async () => []), salvarTabelaDominio: vi.fn(), importarTabelaDominio: vi.fn(), sugerirLinhasDominio: vi.fn() }));
vi.mock("@/lib/lote-fracionado.functions", () => ({ obterLoteFracionado: vi.fn(async () => null), criarLoteFracionado: vi.fn(), atualizarGrupoLote: vi.fn() }));
vi.mock("@/lib/perfis.functions", () => ({ listarPerfis: vi.fn(async () => []), listarVersoesPerfil: vi.fn(async () => []), salvarPerfil: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => <a href={to} {...props}>{children}</a> }));
const etapaTeste = vi.hoisted(() => ({ ultima: false, previa: false }));
vi.mock("@/lib/passos-formatacao", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/passos-formatacao")>();
  return { ...original, passoVisivel: (...args: Parameters<typeof original.passoVisivel>) => etapaTeste.ultima ? 6 : etapaTeste.previa ? 3 : original.passoVisivel(...args) };
});
vi.mock("@/lib/configuracao-de-para.functions", () => ({registrarCatalogo:vi.fn(async()=>({ok:true}))}));
vi.mock("@/lib/exclusao-processamento.functions", () => ({ previaExclusaoProcessamento: vi.fn(), excluirProcessamento: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarLayouts: vi.fn(async () => []), listarProcessamentos: vi.fn(async () => []), carregarConfiguracoesProcessamento: vi.fn(), prepararComplementoBlocos: vi.fn(), salvarComplementoBlocos: vi.fn(), carregarProcessamentoAntigo: vi.fn(), linkLayout: vi.fn(), configurarQuadrosFixos: vi.fn(), listarFrentesLayout: vi.fn(async () => ({})), salvarProcessamento: vi.fn(), prepararEnvioProcessamento: vi.fn(), sugerirMapeamentoIA: vi.fn(), ultimoMapeamento: vi.fn() }));
vi.mock("@/lib/entregas.functions", () => ({ prepararCopiaEntrega: vi.fn(), listarEntregas: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/store", () => ({ useDistribuidoras: () => [[]], rotuloDist: () => "" }));
vi.mock("@/lib/carregar-fontes", () => ({ carregarFontes: vi.fn() }));

import { carregarFontes } from "@/lib/carregar-fontes";
import { sugerirMapeamentoIA } from "@/lib/formatacao.functions";
import { Route } from "@/routes/formatacao";
const Formatacao = Route.options.component as ComponentType;
const fonte: Fonte = { id: "valido.txt › Sheet1", arquivo: "valido.txt", aba: "Sheet1", colunas: ["ODI", "VALOR"], linhas: [{ ODI: "1", VALOR: "10" }] };
function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  for (const key of ["documentos", "layouts-aneel", "processamentos-aneel", "entregas-aneel"]) client.setQueryData([key], []);
  client.setQueryData(["layouts-aneel"], [{ id: "00000000-0000-4000-8000-000000000002", atual: true, estrutura: [{ aba: "AIS", titulo: "AIS", colunas: [{ codigo: "ODI", nome: "ODI" }] }] }]);
  vi.mocked(sugerirMapeamentoIA).mockResolvedValue({ juncao: { base: fonte.id, ligacoes: [] }, mapa: [], observacoes: "Teste" });
  const tela = render(<QueryClientProvider client={client}><Formatacao /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" }));
  return tela;
}
afterEach(() => { cleanup(); etapaTeste.ultima = false; etapaTeste.previa = false; vi.clearAllMocks(); vi.mocked(carregarFontes).mockReset(); });

describe("carregamento de arquivos na Formatação", () => {
  it("oferece Finalizar formatação no último passo como navegação para a Análise de planilhas", () => {
    etapaTeste.ultima = true;
    abrir();
    expect(screen.getByRole("link", { name: "Finalizar formatação" })).toHaveAttribute("href", "/analise");
    expect(screen.getByRole("button", { name: "Voltar" })).toBeEnabled();
    expect(screen.getByRole("heading", { name: "Passo 7 · Baixar cópia do layout" })).toBeVisible();
  });
  it("Voltar e Avançar movem apenas uma etapa e preservam os arquivos", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const destino = { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "ODI", nome: "ODI" }] };
    client.setQueryData(["layouts-aneel"], [{ id: "00000000-0000-4000-8000-000000000002", atual: true, estrutura: [destino] }]);
    for (const key of ["documentos", "processamentos-aneel", "entregas-aneel", "perfis-configuracao"]) client.setQueryData([key], []);
    client.setQueryData(["espaco-formatacao"], { fontes: [fonte], selecionadas: ["AIS"], abaNome: "AIS", dist: "Teste", juncao: { base: fonte.id, ligacoes: [] }, mapa: [{ codigo: "ODI", origem: { fonte: fonte.id, coluna: "ODI" }, revisado: true }], estados: {}, estadosFrentes: {}, frentePorAba: {} });
    mudarContexto({ passo: 0 });
    render(<QueryClientProvider client={client}><Formatacao /></QueryClientProvider>);
    expect(screen.getByRole("heading", { name: "Passo 1 · Entrega" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Voltar" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Finalizar formatação" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Avançar: Arquivos (DE)" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Passo 2 · Arquivos (DE)" })).toBeVisible());
    fireEvent.click(screen.getByRole("button", { name: "Avançar: Configuração (DE × PARA)" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Passo 3 · Configuração (DE × PARA)" })).toBeVisible());
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Passo 2 · Arquivos (DE)" })).toBeVisible());
    expect(client.getQueryData<{ fontes: Fonte[] }>(["espaco-formatacao"])?.fontes).toEqual([fonte]);
    expect(carregarFontes).not.toHaveBeenCalled();
    expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
  });
  it("bloqueia nova seleção enquanto lê e inclui só arquivos com registros", async () => {
    let concluir!: (fontes: Fonte[]) => void;
    vi.mocked(carregarFontes).mockImplementation((_arquivos, atualizar) => {
      atualizar(0, { situacao: "Ignorado", detalhe: "Sem registros" });
      atualizar(1, { situacao: "Lendo", detalhe: "" });
      return new Promise((resolve) => { concluir = resolve; });
    });
    abrir();
    const campo = screen.getByLabelText("Extrações (várias)");
    fireEvent.change(campo, { target: { files: [new File([""], "vazio.txt"), new File(["ODI;VALOR\n1;10"], "valido.txt")] } });
    expect(campo).toBeDisabled();
    await act(async () => { concluir([fonte]); });
    await waitFor(() => expect(campo).toBeEnabled());
    expect(screen.getByText(`Tabela de linhas: ${fonte.id}`,{exact:false})).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /vazio.txt/ })).not.toBeInTheDocument();
  });
  it("conserva as fontes anteriores se o próximo lote falhar", async () => {
    vi.mocked(carregarFontes).mockResolvedValueOnce([fonte]).mockImplementationOnce(async (_arquivos, atualizar) => {
      atualizar(0, { situacao: "Erro", detalhe: "Arquivo inválido" });
      throw new Error("Arquivo inválido");
    });
    abrir();
    const campo = screen.getByLabelText("Extrações (várias)");
    fireEvent.change(campo, { target: { files: [new File(["dados"], "valido.txt")] } });
    await waitFor(() => expect(screen.getByText(`Tabela de linhas: ${fonte.id}`,{exact:false})).toBeInTheDocument());
    fireEvent.change(campo, { target: { files: [new File(["texto"], "invalido.txt")] } });
    await waitFor(() => expect(campo).toBeEnabled());
    expect(screen.getByText(`Tabela de linhas: ${fonte.id}`,{exact:false})).toBeInTheDocument();
  });
  it("cancela a leitura ao sair da tela", () => {
    let signal: AbortSignal | undefined;
    vi.mocked(carregarFontes).mockImplementation((_arquivos, _atualizar, controle) => { signal = controle; return new Promise(() => {}); });
    const tela = abrir();
    fireEvent.change(screen.getByLabelText("Extrações (várias)"), { target: { files: [new File(["dados"], "valido.txt")] } });
    expect(signal?.aborted).toBe(false);
    tela.unmount();
    expect(signal?.aborted).toBe(true);
  });
});
// A confirmação de IA é testada em passos-formatacao.test.tsx; aqui ela já foi aceita nesta sessão.
beforeEach(() => { window.sessionStorage.setItem("guardiao-ia-confirmada", "1"); });


describe("proposta N/A/Vazio na prévia", () => {
  it("aplica a indicação da referência v4 por clique sem mudar resultado ou versão", async () => {
    etapaTeste.previa = true;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const campos = ["IDE_RO_ANALITICO", "CD_ODI", "COD_ITEM", "CD_NG", "CD_CA", "QTD", "VL_TOT", "DT_LCMTO"];
    const destino = { aba: "ROA", titulo: "ROA", colunas: campos.map(codigo => ({ codigo, nome: codigo })) };
    const mov: Fonte = { id: "mov.csv › mov", arquivo: "mov.csv", aba: "mov", colunas: ["odi"], linhas: [{ odi: null }] };
    const mapa = campos.map(codigo => ({ codigo, origem: null, regra: { passos: [{ tipo: "constante" as const, valor: null }] } }));
    const definicao = { aba: "ROA", layoutNome: "ROA", arquivos: [{ chave: "mov", padraoNome: "mov", papel: "base", obrigatorio: true, colunas: ["odi"] }], juncao: { base: "mov", ligacoes: [] }, campos: mapa, dominios: [], sinonimos: {} };
    const antes = JSON.stringify(definicao);
    const linha = { IDE_RO_ANALITICO: 1, CD_ODI: null, COD_ITEM: null, CD_NG: null, CD_CA: "5", QTD: 0, VL_TOT: null, DT_LCMTO: null };
    client.setQueryData(["layouts-aneel"], [{ id: "00000000-0000-4000-8000-000000000002", atual: true, estrutura: [destino] }]);
    client.setQueryData(["perfis-configuracao"], [{ id: "perfil", nome: "ROA · padrão", aba: "ROA", versao: 4, definicao }]);
    for (const key of ["documentos", "processamentos-aneel", "entregas-aneel"]) client.setQueryData([key], []);
    client.setQueryData(["espaco-formatacao"], { fontes: [mov], selecionadas: ["ROA"], abaNome: "ROA", dist: "Teste", juncao: { base: mov.id, ligacoes: [] }, mapa, saida: { linhas: [linha], semLigacao: 0 }, estados: {}, estadosFrentes: {}, frentePorAba: {} });
    mudarContexto({ passo: 3 });
    render(<QueryClientProvider client={client}><Formatacao /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar N/A/Vazio na prévia", hidden: true }));
    const tabela = screen.getByRole("table", { name: "Prévia do resultado" });
    await waitFor(() => expect(within(tabela).getAllByRole("cell").map(c => c.textContent)).toEqual(["1", "N/A", "", "N/A", "5", "0", "N/A", "N/A"]));
    expect(client.getQueryData<{ saida: { linhas: unknown[] } }>(["espaco-formatacao"])?.saida.linhas).toEqual([linha]);
    expect(JSON.stringify(definicao)).toBe(antes);
    expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
  });
});
