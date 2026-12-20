const { exibicaoTeste } = vi.hoisted(() => ({ exibicaoTeste: { passosOcultos: [] as number[] } }));
vi.mock("@/components/ExibicaoTelas", () => ({ useExibicaoTelas: () => exibicaoTeste }));
import type { Perfil } from "@/lib/perfis";
import { mudarContexto } from "@/lib/contexto-trabalho";
import type {EspacoFormatacao} from "@/lib/configuracao-de-para";
import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("@/lib/envio-processamento", async (orig) => ({ ...await orig<typeof import("@/lib/envio-processamento")>(), enviarLinhas: vi.fn(async () => ({id:"envio",partes:1})), gerarArquivosLayout: vi.fn(async () => [{bytes:new Uint8Array([1]),nome:"teste.xlsx"}]) }));
vi.mock("@/lib/validacao-formatacao", async (importOriginal) => { const o = await importOriginal<typeof import("@/lib/validacao-formatacao")>(); return { ...o, validarEmSegundoPlano: vi.fn(), calcularValidacao: vi.fn(o.calcularValidacao) }; });
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: undefined })), salvarConfigCriticas: vi.fn() }));
vi.mock("@/lib/dominios.functions", () => ({ obterPartesTabelaDominio: vi.fn(), prepararLeituraTabelaDominio: vi.fn(), iniciarEnvioTabelaDominio: vi.fn(), assinarParteTabelaDominio: vi.fn(), confirmarParteTabelaDominio: vi.fn(), salvarReferenciaTabelaDominio: vi.fn(), listarTabelasDominio: vi.fn(async () => []), listarVersoesDominio: vi.fn(async () => []), salvarTabelaDominio: vi.fn(), importarTabelaDominio: vi.fn(), sugerirLinhasDominio: vi.fn() }));
vi.mock("@/lib/lote-fracionado.functions", () => ({ obterLoteFracionado: vi.fn(async () => null), criarLoteFracionado: vi.fn(), atualizarGrupoLote: vi.fn() }));
vi.mock("@/lib/perfis.functions", () => ({ listarPerfis: vi.fn(async () => []), listarVersoesPerfil: vi.fn(async () => []), salvarPerfil: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: () => null, getRouteApi: () => ({ useSearch: () => ({}), useNavigate: () => vi.fn() }) }));
vi.mock("@/lib/configuracao-de-para.functions", () => ({registrarCatalogo:vi.fn(async()=>({ok:true}))}));
vi.mock("@/lib/exclusao-processamento.functions", () => ({ previaExclusaoProcessamento: vi.fn(), excluirProcessamento: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarLayouts: vi.fn(), listarProcessamentos: vi.fn(), carregarConfiguracoesProcessamento: vi.fn(), prepararComplementoBlocos: vi.fn(), salvarComplementoBlocos: vi.fn(), carregarProcessamentoAntigo: vi.fn(), linkLayout: vi.fn(), configurarQuadrosFixos: vi.fn(), listarFrentesLayout: vi.fn(async () => ({})), salvarProcessamento: vi.fn(), prepararEnvioProcessamento: vi.fn(), sugerirMapeamentoIA: vi.fn(), ultimoMapeamento: vi.fn() }));
vi.mock("@/lib/entregas.functions", () => ({ prepararCopiaEntrega: vi.fn(), listarEntregas: vi.fn() }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn() }));
vi.mock("@/lib/store", () => ({ useDistribuidoras: () => [[]], rotuloDist: () => "" }));
vi.mock("@/lib/carregar-fontes", () => ({ carregarFontes: vi.fn() }));
import { sugerirMapeamentoIA, salvarProcessamento } from "@/lib/formatacao.functions";
import { prepararCopiaEntrega } from "@/lib/entregas.functions";
import { carregarFontes } from "@/lib/carregar-fontes";
import { listarPerfis } from "@/lib/perfis.functions";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analisarComplemento, lerFontes } from "@/lib/formatacao";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { definicaoPerfilSchema } from "@/lib/perfis";
import { acrescentarPoliticaSemValor } from "@/lib/sem-valor-roa";
import origemV4 from "./fixtures/roa-v4-sem-valor-origem.json";
import { calcularValidacao, validarEmSegundoPlano, ErroValidacao, MENSAGEM_SEM_MEMORIA } from "@/lib/validacao-formatacao";
import { Route } from "@/routes/formatacao";
const Formatacao = Route.options.component as ComponentType;
const fonte = { id: "novo.txt › bens", arquivo: "novo.txt", aba: "bens", colunas: ["ODI", "VALOR"], linhas: [{ ODI: 1, VALOR: 10 }] };
const destino = { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "COD", nome: "ODI" }, { codigo: "TOTAL", nome: "Total" }, { codigo: "FALTA", nome: "Sem origem" }] };
const proposta = { juncao: { base: fonte.id, ligacoes: [] }, mapa: [{ codigo: "COD", origem: { fonte: fonte.id, coluna: "ODI" }, justificativa: "Arquivo atual" }, { codigo: "FALTA", origem: null, justificativa: "Falta nova extração" }], observacoes: "Revisar" };
const perfilVigente: Perfil = {id:"perfil",nome:"Padrão de teste",aba:"AIS",layoutNome:"Modelo",versao:5,atualizadoPor:"Equipe",motivo:"Teste",updatedAt:"2026-12-15",definicao:{layoutNome:"Modelo",aba:"AIS",arquivos:[{chave:"base",padraoNome:"novo",papel:"base",colunas:["ODI","VALOR"],obrigatorio:true}],juncao:{base:"base",ligacoes:[]},campos:destino.colunas.map(c=>({codigo:c.codigo,origem:null,semValorSaida:"N/A",regra:{passos:[{tipo:"constante",valor:"01"}]}})),dominios:[],sinonimos:{}}};
const espacoInicial = {fontes:[fonte],selecionadas:["AIS"],abaNome:"AIS",dist:"Distribuidora de teste",juncao:{base:fonte.id,ligacoes:[]},mapa:[],frentePorAba:{},estados:{},estadosFrentes:{}};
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
// Os fluxos com os arquivos reais do pacote levam alguns segundos; sob carga passam dos 5 s padrão.
vi.setConfig({ testTimeout: 20_000 });
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.restoreAllMocks(); });
describe("DE × PARA inicial com IA", () => {
 it.each(["1 - ENERGISAMR","27 - ENERGISAPB"])("oferece os 32 campos do mesmo perfil v5 em %s com movimento 1 e 2", async (empresa) => {
  const arquivo = (p:string) => ({name:p.split("/").pop()!,arrayBuffer:async()=>Uint8Array.from(readFileSync(join(__dirname,"fixtures",p))).buffer}) as File;
  const fontes = (await Promise.all(["movimento-obra-odi","materiais","origem-65","origem-86"].map(n=>lerFontes(arquivo(`pacote/DE/${n}.xlsx`))))).flat().map(f=>f.arquivo==="movimento-obra-odi.xlsx"?{...f,id:`movimento-obra-odi 1 e 2.xlsx › ${f.aba}`,arquivo:"movimento-obra-odi 1 e 2.xlsx"}:f);
  const def = acrescentarPoliticaSemValor(definicaoPerfilSchema.parse(origemV4));
  const perfil:Perfil = {...perfilVigente,nome:"ROA · padrão",aba:"ROA",definicao:def};
  const layout = await lerLayoutArquivo(arquivo("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
  mudarContexto({passo:2});
  const client = new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
  client.setQueryData(["layouts-aneel"],[{id:"modelo",nome:"Modelo ROA",atual:true,estrutura:layout}]);
  for(const key of ["documentos","processamentos-aneel","entregas-aneel"])client.setQueryData([key],[]);
  client.setQueryData(["perfis-configuracao"],[perfil]);
  // Domínio por nome é necessário à proposta; dados financeiros não entram neste teste de aplicação.
  client.setQueryData(["tabelas-dominio"],[{id:"nat",nome:"Natureza x NG/CA",colunasChave:["CODNTZ_LCT"],colunasResultado:["CD_NG","CD_CA"],linhas:[]},{id:"um",nome:"Unidade de Medida",colunasChave:["TUC","TB","A2"],colunasResultado:["UNIDADE"],linhas:[]}]);
  client.setQueryData(["espaco-formatacao"],{fontes,selecionadas:["ROA"],abaNome:"ROA",dist:empresa,juncao:{base:fontes.find(f=>f.arquivo.startsWith("movimento"))!.id,ligacoes:[]},mapa:[],frentePorAba:{},estados:{},estadosFrentes:{}});
  render(<QueryClientProvider client={client}><Formatacao/></QueryClientProvider>);
  await waitFor(()=>expect(screen.getByRole("heading",{name:/Padrão reconhecido: ROA · padrão v5.*32 de 32 campos/})).toBeVisible());
  expect(salvarProcessamento).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Aplicar e continuar"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 4 · Prévia"})).toBeVisible());
  const salvo=client.getQueryData<EspacoFormatacao>(["espaco-formatacao"]);
  expect(salvo?.dist).toBe(empresa);
  expect(salvo?.mapa).toHaveLength(32);
  expect(salvo?.mapa.every(m=>m.propostaPerfil&&!m.revisado)).toBe(true);
  expect(salvo?.mapa.filter(m=>m.semValorSaida)).toHaveLength(25);
  expect(salvarProcessamento).not.toHaveBeenCalled();
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Avançar: Críticas"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 5 · Críticas"})).toBeVisible());
  expect(client.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.saida).toBeFalsy();
  expect(screen.getByRole("button",{name:"Executar críticas"})).toBeEnabled();
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"Executar críticas"}));
  await waitFor(()=>expect(screen.getByText("Validação concluída. Nenhum processamento foi salvo.")).toBeVisible());
  expect(validarEmSegundoPlano).toHaveBeenCalledOnce();
  expect(screen.queryByRole("table",{name:"Prévia do resultado"})).not.toBeInTheDocument();
  expect(client.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.saida?.linhas.length).toBeGreaterThan(0);
  expect(screen.getByRole("heading",{name:"Passo 5 · Críticas"})).toBeVisible();
  expect(screen.getByRole("region",{name:"Resultado das críticas"})).toBeVisible();
  const confirmarAlta = screen.queryByLabelText("Revisei as críticas de severidade alta e quero prosseguir para a aprovação");
  if (confirmarAlta) {
   expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeDisabled();
   fireEvent.click(confirmarAlta);
  }
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeEnabled();
  fireEvent.click(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 6 · Aprovar e salvar"})).toBeVisible());
  expect(screen.getByRole("button",{name:"Aprovar e salvar"})).toBeEnabled();
  fireEvent.click(screen.getByRole("button",{name:"Voltar"}));
  fireEvent.change(screen.getByLabelText("Tabela de natureza"), { target: { value: "um" } });
  await waitFor(()=>expect(screen.queryByRole("region",{name:"Resultado das críticas"})).not.toBeInTheDocument());
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeDisabled();
  vi.mocked(validarEmSegundoPlano).mockRejectedValueOnce(new Error("Falha simulada na validação"));
  fireEvent.click(screen.getByRole("button",{name:"Executar críticas"}));
  await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent("Falha simulada na validação"));
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeDisabled();
  expect(screen.queryByRole("region",{name:"Resultado das críticas"})).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Aprovar e salvar"})).toBeDisabled();
  expect(salvarProcessamento).not.toHaveBeenCalled();
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Voltar"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 4 · Prévia"})).toBeVisible());
  expect(screen.queryByRole("table",{name:"Prévia do resultado"})).not.toBeInTheDocument();
 });
 it("falta de memória no segundo plano oferece executar nesta página só por clique, com confirmação das críticas altas", async () => {
  const arquivo = (p:string) => ({name:p.split("/").pop()!,arrayBuffer:async()=>Uint8Array.from(readFileSync(join(__dirname,"fixtures",p))).buffer}) as File;
  const fontes = (await Promise.all(["movimento-obra-odi","materiais","origem-65","origem-86"].map(n=>lerFontes(arquivo(`pacote/DE/${n}.xlsx`))))).flat().map(f=>f.arquivo==="movimento-obra-odi.xlsx"?{...f,id:`movimento-obra-odi 1 e 2.xlsx › ${f.aba}`,arquivo:"movimento-obra-odi 1 e 2.xlsx"}:f);
  const perfil:Perfil = {...perfilVigente,nome:"ROA · padrão",aba:"ROA",definicao:acrescentarPoliticaSemValor(definicaoPerfilSchema.parse(origemV4))};
  const layout = await lerLayoutArquivo(arquivo("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
  mudarContexto({passo:2});
  const client = new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
  client.setQueryData(["layouts-aneel"],[{id:"modelo",nome:"Modelo ROA",atual:true,estrutura:layout}]);
  for(const key of ["documentos","processamentos-aneel","entregas-aneel"])client.setQueryData([key],[]);
  client.setQueryData(["perfis-configuracao"],[perfil]);
  client.setQueryData(["tabelas-dominio"],[{id:"nat",nome:"Natureza x NG/CA",colunasChave:["CODNTZ_LCT"],colunasResultado:["CD_NG","CD_CA"],linhas:[]},{id:"um",nome:"Unidade de Medida",colunasChave:["TUC","TB","A2"],colunasResultado:["UNIDADE"],linhas:[]}]);
  client.setQueryData(["espaco-formatacao"],{fontes,selecionadas:["ROA"],abaNome:"ROA",dist:"27 - ENERGISAPB",juncao:{base:fontes.find(f=>f.arquivo.startsWith("movimento"))!.id,ligacoes:[]},mapa:[],frentePorAba:{},estados:{},estadosFrentes:{}});
  render(<QueryClientProvider client={client}><Formatacao/></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button",{name:"Aplicar e continuar"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 4 · Prévia"})).toBeVisible());
  fireEvent.click(screen.getByRole("button",{name:"Avançar: Críticas"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 5 · Críticas"})).toBeVisible());
  vi.mocked(validarEmSegundoPlano).mockRejectedValueOnce(new ErroValidacao(MENSAGEM_SEM_MEMORIA, true));
  vi.mocked(calcularValidacao).mockClear();
  fireEvent.click(screen.getByRole("button",{name:"Executar críticas"}));
  const aviso = await screen.findByRole("alert",{name:"Memória insuficiente para as críticas"});
  expect(aviso).toHaveTextContent(MENSAGEM_SEM_MEMORIA);
  expect(aviso).toHaveTextContent("a tela pode ficar parada até terminar");
  expect(aviso).not.toHaveTextContent("a aba pode fechar");
  // Sem execução automática na página.
  expect(calcularValidacao).not.toHaveBeenCalled();
  expect(screen.queryByRole("region",{name:"Resultado das críticas"})).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeDisabled();
  // Uma crítica alta simulada garante a exigência de confirmação no caminho da página.
  const real = (await vi.importActual<typeof import("@/lib/validacao-formatacao")>("@/lib/validacao-formatacao")).calcularValidacao;
  vi.mocked(calcularValidacao).mockImplementationOnce((e, p) => { const r = real(e, p); return { ...r, resultado: { ...r.resultado!, achados: [...r.resultado!.achados, { regra_codigo: "ROA-C1", linha: null, coluna: "", valor_original: null, valor_sugerido: null, comentario: "Sub-obra simulada sem conciliação.", severidade: "Alta", origem: "automatica", escopo: "obra", identificacao: "1-1" }] } }; });
  fireEvent.click(screen.getByRole("button",{name:"Executar críticas nesta página"}));
  await waitFor(()=>expect(screen.getByText("Validação concluída. Nenhum processamento foi salvo.")).toBeVisible());
  expect(calcularValidacao).toHaveBeenCalledOnce();
  expect(validarEmSegundoPlano).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alert",{name:"Memória insuficiente para as críticas"})).not.toBeInTheDocument();
  expect(screen.getByRole("region",{name:"Resultado das críticas"})).toBeVisible();
  expect(screen.queryByRole("table",{name:"Prévia do resultado"})).not.toBeInTheDocument();
  const avancar = screen.getByRole("button",{name:"Avançar: Aprovar e salvar"});
  expect(avancar).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Revisei as críticas de severidade alta e quero prosseguir para a aprovação"));
  expect(avancar).toBeEnabled();
  expect(salvarProcessamento).not.toHaveBeenCalled();
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
 });
 it("recupera a proposta vigente após falha de carregamento por tentativa explícita", async () => {
  mudarContexto({passo:2});
  vi.mocked(listarPerfis).mockRejectedValueOnce(new Error("Indisponível")).mockResolvedValue([perfilVigente]);
  abrir(espacoInicial);
  const aviso = await screen.findByRole("region",{name:"Proposta do perfil indisponível"});
  expect(aviso).toBeVisible();
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.fontes).toEqual([fonte]);
  expect(listarPerfis).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button",{name:"Tentar carregar perfil novamente"}));
  const aplicar = await screen.findByRole("button",{name:"Aplicar e continuar"});
  expect(screen.getByRole("heading",{name:/Padrão reconhecido: Padrão de teste v5/})).toBeVisible();
  fireEvent.click(aplicar);
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 4 · Prévia"})).toBeVisible());
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.every(m=>m.semValorSaida==="N/A")).toBe(true);
  expect(salvarProcessamento).not.toHaveBeenCalled();
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
 });
 it("não aplica um perfil sem base reconhecida e informa a base esperada", async () => {
  mudarContexto({passo:2});
  abrir(espacoInicial,{...perfilVigente,definicao:{...perfilVigente.definicao,arquivos:[{...perfilVigente.definicao.arquivos[0]!,padraoNome:"movimento-obra-odi"}]}});
  expect(await screen.findByRole("region",{name:"Proposta do perfil não reconhecida"})).toBeVisible();
  expect(screen.getByText("Padrão de teste v5 · Base esperada: movimento-obra-odi")).toBeVisible();
  expect(screen.queryByRole("button",{name:"Aplicar e continuar"})).not.toBeInTheDocument();
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.fontes).toEqual([fonte]);
  expect(salvarProcessamento).not.toHaveBeenCalled();
 });
 it("mantém a proposta em carregamento até receber o perfil sem aplicá-lo sozinho", async () => {
  mudarContexto({passo:2});
  let resolver!: (p: Perfil[]) => void;
  vi.mocked(listarPerfis).mockReturnValue(new Promise(r=>{resolver=r;}));
  abrir(espacoInicial);
  expect(screen.getByText("Carregando a proposta do perfil…")).toBeVisible();
  resolver([perfilVigente]);
  expect(await screen.findByRole("button",{name:"Aplicar e continuar"})).toBeVisible();
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa.some(m=>m.semValorSaida==="N/A")).toBe(false);
 });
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
  fireEvent.click(screen.getByRole("button",{name:"Avançar: Críticas"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 5 · Críticas"})).toBeVisible());
  expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.saida).toBeFalsy();
  expect(screen.queryByRole("table",{name:"Prévia do resultado"})).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeDisabled();
  expect(salvarProcessamento).not.toHaveBeenCalled();
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Preparar dados para aprovação"}));
  await waitFor(()=>expect(clientAtual!.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.saida).toBeTruthy());
  expect(screen.getByRole("heading",{name:"Passo 5 · Críticas"})).toBeVisible();
  expect(screen.getByRole("button",{name:"Avançar: Aprovar e salvar"})).toBeEnabled();
  expect(salvarProcessamento).not.toHaveBeenCalled();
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
beforeEach(() => { exibicaoTeste.passosOcultos = []; vi.mocked(validarEmSegundoPlano).mockImplementation(async (e, progresso) => calcularValidacao(e, progresso)); vi.spyOn(window,"confirm").mockReturnValue(true); window.sessionStorage.setItem("guardiao-ia-confirmada", "1"); });


describe("ROA com passos ocultos", () => {
 async function preparar(ocultos:number[], revisado=false) {
  exibicaoTeste.passosOcultos=ocultos;
  const arquivo=(p:string)=>({name:p.split("/").pop()!,arrayBuffer:async()=>Uint8Array.from(readFileSync(join(__dirname,"fixtures",p))).buffer}) as File;
  const fontes=(await Promise.all(["movimento-obra-odi","materiais","origem-65","origem-86"].map(n=>lerFontes(arquivo(`pacote/DE/${n}.xlsx`))))).flat();
  const def=acrescentarPoliticaSemValor(definicaoPerfilSchema.parse(origemV4));
  const layout=await lerLayoutArquivo(arquivo("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
  const perfil:Perfil={...perfilVigente,nome:"ROA · padrão",aba:"ROA",definicao:def};
  const client=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
  client.setQueryData(["layouts-aneel"],[{id:"modelo",atual:true,estrutura:layout}]);
  client.setQueryData(["entregas-aneel"],[{id:"entrega",layout_id:"modelo",referencia:"2026-12",tipo_laudo:"Mensal",distribuidora:"Empresa"}]);
  for(const key of ["documentos","processamentos-aneel"]) client.setQueryData([key],[]);
  client.setQueryData(["perfis-configuracao"],[perfil]);
  client.setQueryData(["tabelas-dominio"],[{id:"nat",nome:"Natureza x NG/CA",colunasChave:["CODNTZ_LCT"],colunasResultado:["CD_NG","CD_CA"],linhas:[]},{id:"um",nome:"Unidade de Medida",colunasChave:["TUC","TB","A2"],colunasResultado:["UNIDADE"],linhas:[]}]);
  mudarContexto({distribuidora:"Empresa",entregaId:"entrega",aba:"ROA",passo:1});
  client.setQueryData(["espaco-formatacao"],{fontes,selecionadas:["ROA"],abaNome:"ROA",dist:"Empresa",entregaId:"entrega",juncao:{base:fontes[0]!.id,ligacoes:[]},mapa:revisado?[{codigo:"TXT_DOC",origem:null,revisado:true,regra:{passos:[{tipo:"constante",valor:"preservar"}]}}]:[],frentePorAba:{},estados:{},estadosFrentes:{}});
  render(<QueryClientProvider client={client}><Formatacao/></QueryClientProvider>);
  return client;
 }
 it("aplica 32/32, passa de 2 para 5 sem prévia e só salva por clique após revisar altas", async () => {
  const client=await preparar([1,3,4,6]);
  await waitFor(()=>expect(client.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa).toHaveLength(32));
  expect(screen.getByRole("navigation",{name:"Passos da formatação"}).querySelectorAll("li")).toHaveLength(3);
  expect(client.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.chavesPorAba?.["ROA"]).toEqual(["TXT_DOC"]);
  expect(salvarProcessamento).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Avançar: Críticas"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 5 · Críticas"})).toBeVisible());
  expect(client.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.saida).toBeFalsy();
  fireEvent.click(screen.getByRole("button",{name:"Executar críticas"}));
  await waitFor(()=>expect(screen.getByText("Validação concluída. Nenhum processamento foi salvo.")).toBeVisible());
  expect(screen.queryByRole("table",{name:"Prévia do resultado"})).not.toBeInTheDocument();
  expect(salvarProcessamento).not.toHaveBeenCalled();
  const confirmar=screen.queryByLabelText("Revisei as críticas de severidade alta e quero prosseguir para a aprovação");
  if(confirmar) { expect(screen.getByRole("button",{name:"Aprovar, salvar e avançar"})).toBeDisabled(); fireEvent.click(confirmar); }
  vi.mocked(salvarProcessamento).mockResolvedValueOnce({bloqueio:"Conflito simulado",resumo:null} as never);
  fireEvent.click(screen.getByRole("button",{name:"Aprovar, salvar e avançar"}));
  await waitFor(()=>expect(salvarProcessamento).toHaveBeenCalledOnce());
  expect(vi.mocked(salvarProcessamento).mock.calls[0]?.[0]?.data).toMatchObject({chaves:["TXT_DOC"],simular:true,aba:"ROA",entregaId:"entrega"});
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 6 · Aprovar e salvar"})).toBeVisible());
  expect(sugerirMapeamentoIA).not.toHaveBeenCalled();
 });
 it.each([false, true])("salvamento sem conflitos avança ao Passo 7 sem segunda confirmação (complementação: %s)", async (complementacao) => {
  await preparar([1,3,4,6]);
  await waitFor(()=>expect(screen.getByRole("button",{name:"Avançar: Críticas"})).toBeEnabled());
  fireEvent.click(screen.getByRole("button",{name:"Avançar: Críticas"}));
  fireEvent.click(screen.getByRole("button",{name:"Executar críticas"}));
  await waitFor(()=>expect(screen.getByText("Validação concluída. Nenhum processamento foi salvo.")).toBeVisible());
  const confirmar=screen.queryByLabelText("Revisei as críticas de severidade alta e quero prosseguir para a aprovação"); if(confirmar) fireEvent.click(confirmar);
  expect(salvarProcessamento).not.toHaveBeenCalled();
  const resumo = analisarComplemento([{ TXT_DOC: "APROVADO", IDE_RO_ANALITICO: 9 }], [{ TXT_DOC: "NOVO" }], ["TXT_DOC"], ["IDE_RO_ANALITICO"]).resumo;
  vi.mocked(salvarProcessamento).mockResolvedValueOnce({id:null,bloqueio:null,resumo:complementacao ? resumo : null} as never).mockResolvedValueOnce({id:"novo-processamento"} as never);
  vi.mocked(prepararCopiaEntrega).mockResolvedValue({url:"http://modelo.local/teste.xlsx",layout:[],fontes:[]} as never);
  vi.spyOn(globalThis,"fetch").mockResolvedValue(new Response(new Uint8Array([1])));
  fireEvent.click(screen.getByRole("button",{name:"Aprovar, salvar e avançar"}));
  await waitFor(()=>expect(screen.getByRole("heading",{name:"Passo 7 · Baixar cópia do layout"})).toBeVisible());
  expect(salvarProcessamento).toHaveBeenCalledTimes(2); // simulação + gravação, não duas aprovações
  expect(vi.mocked(salvarProcessamento).mock.calls[1]?.[0]?.data).toMatchObject({chaves:["TXT_DOC"],aba:"ROA",entregaId:"entrega"});
  expect(screen.getByRole("button",{name:"Baixar cópia do layout"})).toBeVisible();
  expect(screen.queryByText(/Passo 6 reexibido/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Confirmar e salvar"})).not.toBeInTheDocument();
 });
 it("reexibe configuração revisada em vez de substituir", async () => {
  const client=await preparar([1,3,4,6],true);
  await waitFor(()=>expect(screen.getByText(/Passo 3 reexibido/)).toBeVisible());
  expect(client.getQueryData<EspacoFormatacao>(["espaco-formatacao"])?.mapa[0]?.regra?.passos).toEqual([{tipo:"constante",valor:"preservar"}]);
  expect(window.confirm).not.toHaveBeenCalled(); expect(salvarProcessamento).not.toHaveBeenCalled();
 });
});
