import type { Perfil } from "@/lib/perfis";
import { mudarContexto } from "@/lib/contexto-trabalho";
import type {EspacoFormatacao} from "@/lib/configuracao-de-para";
import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: undefined })), salvarConfigCriticas: vi.fn() }));
vi.mock("@/lib/dominios.functions", () => ({ listarTabelasDominio: vi.fn(async () => []), listarVersoesDominio: vi.fn(async () => []), salvarTabelaDominio: vi.fn(), importarTabelaDominio: vi.fn(), sugerirLinhasDominio: vi.fn() }));
vi.mock("@/lib/lote-fracionado.functions", () => ({ obterLoteFracionado: vi.fn(async () => null), criarLoteFracionado: vi.fn(), atualizarGrupoLote: vi.fn() }));
vi.mock("@/lib/perfis.functions", () => ({ listarPerfis: vi.fn(async () => []), listarVersoesPerfil: vi.fn(async () => []), salvarPerfil: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: () => null }));
vi.mock("@/lib/configuracao-de-para.functions", () => ({registrarCatalogo:vi.fn(async()=>({ok:true}))}));
vi.mock("@/lib/exclusao-processamento.functions", () => ({ previaExclusaoProcessamento: vi.fn(), excluirProcessamento: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarLayouts: vi.fn(), listarProcessamentos: vi.fn(), carregarConfiguracoesProcessamento: vi.fn(), prepararComplementoBlocos: vi.fn(), salvarComplementoBlocos: vi.fn(), carregarProcessamentoAntigo: vi.fn(), linkLayout: vi.fn(), configurarQuadrosFixos: vi.fn(), listarFrentesLayout: vi.fn(async () => ({})), salvarProcessamento: vi.fn(), prepararEnvioProcessamento: vi.fn(), sugerirMapeamentoIA: vi.fn(), ultimoMapeamento: vi.fn() }));
vi.mock("@/lib/entregas.functions", () => ({ prepararCopiaEntrega: vi.fn(), listarEntregas: vi.fn() }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn() }));
vi.mock("@/lib/store", () => ({ useDistribuidoras: () => [[]], rotuloDist: () => "" }));
vi.mock("@/lib/carregar-fontes", () => ({ carregarFontes: vi.fn() }));
import { sugerirMapeamentoIA, salvarProcessamento } from "@/lib/formatacao.functions";
import { carregarFontes } from "@/lib/carregar-fontes";
import { Route } from "@/routes/formatacao";
const Formatacao = Route.options.component as ComponentType;
const fonte = { id: "novo.txt › bens", arquivo: "novo.txt", aba: "bens", colunas: ["ODI", "VALOR"], linhas: [{ ODI: 1, VALOR: 10 }] };
const destino = { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "COD", nome: "ODI" }, { codigo: "TOTAL", nome: "Total" }, { codigo: "FALTA", nome: "Sem origem" }] };
const proposta = { juncao: { base: fonte.id, ligacoes: [] }, mapa: [{ codigo: "COD", origem: { fonte: fonte.id, coluna: "ODI" }, justificativa: "Arquivo atual" }, { codigo: "FALTA", origem: null, justificativa: "Falta nova extração" }], observacoes: "Revisar" };
let clientAtual: QueryClient | undefined;
let telaAtual: ReturnType<typeof render> | undefined;
function abrir(inicial?: Partial<EspacoFormatacao>, perfil?: Perfil) {
 const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
 client.setQueryData(["layouts-aneel"], [{ id: "00000000-0000-4000-8000-000000000002", atual: true, estrutura: [destino, { ...destino, aba: "ROD" }] }]);
 client.setQueryData(["documentos"], [{ id: "00000000-0000-4000-8000-000000000003", nome: "Manual contábil", tipo: "Manual" }]);
 for (const key of ["processamentos-aneel", "entregas-aneel"]) client.setQueryData([key], []);
 if (inicial) client.setQueryData(["espaco-formatacao"], inicial);
 if (perfil) client.setQueryData(["perfis-configuracao"], [perfil]);
 vi.mocked(carregarFontes).mockResolvedValue([fonte]);
 vi.mocked(sugerirMapeamentoIA).mockResolvedValue(proposta);
 clientAtual=client; telaAtual=render(<QueryClientProvider client={client}><Formatacao /></QueryClientProvider>);
}
function enviar() { fireEvent.change(screen.getByLabelText("Extrações (várias)"), { target: { files: [new File(["dados"], "novo.txt")] } }); }
async function solicitarIA() {
 await waitFor(() => expect(screen.getByText(`Tabela de linhas: ${fonte.id}`,{exact:false})).toBeInTheDocument());
 expect(screen.getByRole("button", {name:"Completar com IA"})).toBeEnabled();
 fireEvent.click(screen.getByRole("button", {name:"Completar com IA"}));
}
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.restoreAllMocks(); });
describe("DE × PARA inicial com IA", () => {
 it("aplica perfil completo e abre a Prévia sem configuração avançada nem IA", async () => {
  mudarContexto({passo:2});
  const perfil: Perfil = {id:"perfil",nome:"Padrão de teste",aba:"AIS",layoutNome:"Modelo",versao:1,atualizadoPor:"Equipe",motivo:"Teste",updatedAt:"2026-12-13",definicao:{layoutNome:"Modelo",aba:"AIS",arquivos:[{chave:"base",padraoNome:"novo",papel:"base",colunas:["ODI","VALOR"],obrigatorio:true}],juncao:{base:"base",ligacoes:[]},campos:destino.colunas.map(c=>({codigo:c.codigo,origem:null,regra:{passos:[{tipo:"constante",valor:"01"}]}})),dominios:[],sinonimos:{}}};
  abrir({fontes:[fonte],selecionadas:["AIS"],abaNome:"AIS",dist:"Distribuidora de teste",juncao:{base:fonte.id,ligacoes:[]},mapa:[],frentePorAba:{},estados:{},estadosFrentes:{}},perfil);
  const aplicar = await screen.findByRole("button",{name:"Aplicar e continuar"});
  fireEvent.click(aplicar);
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 4 · Prévia"})).toBeVisible());
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
  expect(window.confirm).not.toHaveBeenCalled();
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.every(m=>m.regra?.passos[0]?.tipo==="constante")).toBe(true);
  expect(screen.getByRole("button",{name:"Gerar prévia"})).toBeEnabled();
 });
 it("exige aba antes da importação, inclusive no manipulador", () => {
  abrir(); expect(screen.getByLabelText("Extrações (várias)")).toBeDisabled(); enviar(); expect(carregarFontes).not.toHaveBeenCalled();
 });
 it("propõe por ação explícita para cada aba sem documentos por padrão e com resumo, deixando pendências", async () => {
  abrir(); fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" })); fireEvent.click(screen.getByRole("button", { name: "ROD — Razão Analítico de ODD (Ordem de Desativação)" })); enviar(); await solicitarIA();
  await waitFor(() => expect(sugerirMapeamentoIA).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole("button", { name: "Completar com IA" })).toBeEnabled());
  expect(sugerirMapeamentoIA).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({ destino: { ...destino, colunas: destino.colunas.filter(c=>c.codigo!=="COD") }, documentos: [], fontes: [expect.objectContaining({ registros: 1, amostra: fonte.linhas })] }) });
  expect(screen.getByRole("cell", { name: new RegExp(`^${fonte.id.replaceAll(".", "\\.")} · ODI(?: |$)`) })).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: "Pendente" }).length).toBeGreaterThan(0);
  expect(screen.queryByRole("combobox", {name:"Origem de COD"})).not.toBeInTheDocument();
  expect(salvarProcessamento).not.toHaveBeenCalled();
 });
 it("vincula após leitura e pelo botão sem chamada de IA, deixando revisão humana", async () => {
  abrir(); window.sessionStorage.removeItem("guardiao-ia-confirmada");
  fireEvent.click(screen.getByRole("button", {name:"AIS — Ativo Imobilizado em Serviço"})); enviar();
  await waitFor(() => expect(screen.getByText(`Tabela de linhas: ${fonte.id}`,{exact:false})).toBeInTheDocument());
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.find(m=>m.codigo==="COD")).toMatchObject({origem:{fonte:fonte.id,coluna:"ODI"},revisado:false});
  fireEvent.click(screen.getByRole("button", {name:"Vincular automaticamente"}));
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
 });
 it("preserva campo revisado ao adicionar extração e alimenta campo pendente", async () => {
  abrir(); vi.mocked(sugerirMapeamentoIA).mockResolvedValue({...proposta,mapa:[{codigo:"COD",origem:{fonte:fonte.id,coluna:"VALOR"},revisado:true}]}); fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" })); enviar(); await solicitarIA();
  await waitFor(() => expect(screen.getByRole("button", { name: "Completar com IA" })).toBeEnabled());
  await waitFor(() => expect(sugerirMapeamentoIA).toHaveBeenCalledOnce());
  // Manual revisions are exercised in the dedicated editor; here preserve an existing revision.
  const espaco=clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"]); espaco!.mapa=espaco!.mapa.map(m=>({...m,revisado:m.codigo==="COD"})); telaAtual!.unmount(); render(<QueryClientProvider client={clientAtual!}><Formatacao /></QueryClientProvider>);
  vi.mocked(sugerirMapeamentoIA).mockResolvedValue({ ...proposta, mapa: [...proposta.mapa.filter((m) => m.codigo !== "FALTA"), { codigo: "FALTA", origem: { fonte: fonte.id, coluna: "VALOR" }, justificativa: "Nova origem" }] });
  enviar(); await solicitarIA(); await waitFor(() => expect(sugerirMapeamentoIA).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole("button", { name: "Completar com IA" })).toBeEnabled());
  expect(screen.getAllByRole("cell",{name:new RegExp(`^${fonte.id.replaceAll(".", "\\.")} · VALOR(?: |$)`)}).length).toBeGreaterThan(0);
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.find(m=>m.codigo==="COD")?.origem?.coluna).toBe("ODI");
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.find(m=>m.codigo==="FALTA")?.origem?.coluna).toBe("VALOR");
 });
 it("falha de IA mantém fontes e não repete inferência automaticamente", async () => {
  abrir(); vi.mocked(sugerirMapeamentoIA).mockRejectedValue(new Error("Falha de IA"));
  fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" })); enviar(); await solicitarIA();
  await waitFor(() => expect(screen.getByRole("button", { name: "Completar com IA" })).toBeEnabled());
  expect(screen.getByText(`Tabela de linhas: ${fonte.id}`,{exact:false})).toBeInTheDocument();
  expect(sugerirMapeamentoIA).toHaveBeenCalledOnce();
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.find(m=>m.codigo==="COD")?.origem).toEqual({fonte:fonte.id,coluna:"ODI"});
 });
 it("aplica cálculo proposto, permite revisão e calcula na prévia", async () => {
  abrir();
  vi.mocked(sugerirMapeamentoIA).mockResolvedValue({ ...proposta, mapa: [{ codigo: "TOTAL", origem: null, calculo: { operacao: "multiplicacao", operandos: [{ fonte: fonte.id, coluna: "VALOR", agregacao: "soma", escopo: "ligacao", filtros: [] }, { constante: 2 }] }, justificativa: "Cálculo fundamentado" }] });
  fireEvent.click(screen.getByRole("button", { name: "AIS — Ativo Imobilizado em Serviço" })); enviar(); await solicitarIA();
  await waitFor(() => expect(screen.getByRole("button", { name: "Completar com IA" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Gerar prévia" }));
  expect(screen.getByRole("cell", { name: "20" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Aprovar e salvar" })).toBeEnabled();
 });
});

// A confirmação de IA é testada em passos-formatacao.test.tsx; aqui ela já foi aceita nesta sessão.
beforeEach(() => { vi.spyOn(window,"confirm").mockReturnValue(true); window.sessionStorage.setItem("guardiao-ia-confirmada", "1"); });
