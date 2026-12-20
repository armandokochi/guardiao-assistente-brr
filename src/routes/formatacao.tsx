import { politicaDoMapa } from "@/lib/sem-valor-roa";
import { ResumoConfiguracao } from "@/components/ResumoConfiguracao";
import { rotuloPeriodo } from "@/lib/periodo-entrega";
import { resumirConfiguracao, sugerirTrocaBase } from "@/lib/configuracao-passo3";
import { ProgressoLote } from "@/components/ProgressoLote";
import { ExcluirProcessamento } from "@/components/ExcluirProcessamento";
import { colunasReferenciadas, memoriaParaAplicar, podarFonte, assinaturaArquivo, conferirRetomada, ehUltimoGrupo, fontesDoGrupo, montarMovimentoDoGrupo, temPartesDoGrupo, planejarGrupos, somasC1Anteriores, validarIdeContinuo, validarSomaPartes, type GrupoLote, type PlanoLote } from "@/lib/lote-partes";
import { atualizarGrupoLote, criarLoteFracionado, obterLoteFracionado } from "@/lib/lote-fracionado.functions";
import { partesExportacao } from "@/lib/processamento-compacto";
import { autoVincular, avaliarVolumeLote, verificarChavesLigacoes, type RelatorioVinculo } from "@/lib/auto-vinculo";
import { RelatorioAutoVinculo } from "@/components/RelatorioAutoVinculo";
import { CartaoPerfilReconhecido } from "@/components/CartaoPerfilReconhecido";
import { aplicarPerfil, reconhecer } from "@/lib/perfis";
import { indicacaoSemValorRoa } from "@/lib/sem-valor-roa";
import { listarPerfis } from "@/lib/perfis.functions";
import { descreverItem, statusCampo } from "@/lib/editor-de-para-vista";
import { avisarErro } from "@/lib/erros-ui";
import { mesclarProposta, resumoCustoIA } from "@/lib/validacao-proposta-ia";
import { definirGuardaTroca, lerContexto, mudarContexto, useContextoTrabalho, useEspelharContexto } from "@/lib/contexto-trabalho";
import { filtrarPorContexto } from "@/lib/filtro-contexto";
import { useExibicaoTelas } from "@/components/ExibicaoTelas";
import { confirmarSalvamentoOculto, indicesPassosExibidos, vizinhoExibido, motivoPerfilAutomatico, PASSOS, passoVisivel, passoLiberado, situacoesPassos } from "@/lib/passos-formatacao";
import { PassosFormatacao } from "@/components/PassosFormatacao";
import { useConfirmarIA } from "@/components/ConfirmarIA";
import { ExemploPara } from "@/components/ExemploPara";
import { CriticasRoa } from "@/components/CriticasRoa";
import { ResultadoCriticasRoa as ConsultaCriticasRoa } from "@/components/ResultadoCriticasRoa";
import { somasC1, type OpcoesCriticasRoa, type ResultadoCriticasRoa } from "@/lib/criticas-roa";
import { prepararCriticasFormatacao, type CriticasEnvio } from "@/lib/criticas-formatacao";
import { calcularValidacao, ErroValidacao, validarEmSegundoPlano, type EntradaValidacao } from "@/lib/validacao-formatacao";
import { colunasSaoRoa } from "@/lib/roa";
import { exibirValor, tipoSugerido } from "@/lib/tipos-saida";
import { AlertaSemMapeamento } from "@/components/AlertaSemMapeamento";
import { useTabelasDominio } from "@/components/TabelasDominio";
import { valorCampoPrevia, paresLigacao, type SemMapeamento, type ResumoLigacao } from "@/lib/formatacao";
import { abasPermitidas } from "@/lib/configuracao-administrativa";
import { ESPACO_FORMATACAO, catalogar, fontesAusentes, type EspacoFormatacao } from "@/lib/configuracao-de-para";
import { registrarCatalogo } from "@/lib/configuracao-de-para.functions";
import { nomeAba } from "@/lib/siglas-aneel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, History, Loader2, Sparkles, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { SeletorDocumentos, useDocumentos } from "@/components/SeletorDocumentos";
import { rotuloDist, useDistribuidoras } from "@/lib/store";
import type { Linha } from "@/lib/planilha";
import { ajustarJuncao, baixarAneel, consolidar, reaproveitarMapa, reaproveitarConfiguracoes, sugerirAbas, validarMapa, temPreenchimento, resumirFontes, type Fonte, type ItemMapa, type Juncao } from "@/lib/formatacao";
import { calculoSchema, descreverCalculo, type Calculo } from "@/lib/calculos-formatacao";
import { carregarFontes, type ArquivoLeitura } from "@/lib/carregar-fontes";
import { conferirRgo, ehRgo } from "@/lib/rgo-roa";
import { ConferenciaRgo } from "@/components/ConferenciaRgo";
import { nomeCombina } from "@/lib/perfis";
import { listarEntregas, prepararCopiaEntrega } from "@/lib/entregas.functions";
import { carregarConfiguracoesProcessamento, carregarProcessamentoAntigo, listarFrentesLayout, linkLayout, listarLayouts, listarProcessamentos, prepararEnvioProcessamento, salvarProcessamento, prepararComplementoBlocos, salvarComplementoBlocos, sugerirMapeamentoIA, ultimoMapeamento } from "@/lib/formatacao.functions";

export const Route = createFileRoute("/formatacao")({
  validateSearch: (search: Record<string, unknown>): { crBusca?: string; crRegra?: string; crSeveridade?: string; crCampo?: string; crVisao?: string; crPagina?: number } => ({
    ...(typeof search["crBusca"] === "string" ? { crBusca: search["crBusca"] } : {}),
    ...(typeof search["crRegra"] === "string" ? { crRegra: search["crRegra"] } : {}),
    ...(typeof search["crSeveridade"] === "string" ? { crSeveridade: search["crSeveridade"] } : {}),
    ...(typeof search["crCampo"] === "string" ? { crCampo: search["crCampo"] } : {}),
    ...(typeof search["crVisao"] === "string" ? { crVisao: search["crVisao"] } : {}),
    ...(typeof search["crPagina"] === "number" && Number.isFinite(search["crPagina"]) ? { crPagina: search["crPagina"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Formatação Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Preencha uma cópia do layout Aneel com extrações, buscas por chave, cálculos e revisão do DE × PARA." },
      { property: "og:title", content: "Formatação Aneel | Guardião Auxiliar BRR" },
      { property: "og:description", content: "DE × PARA com IA e preenchimento incremental da cópia do layout Aneel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FormatacaoNoContexto,
});

import { baixarBytesLayout } from "@/lib/preencher-layout";
import { formatosDataExportacao, linhasPorArquivoExportacao } from "@/lib/criticas-config";
import { baixarLinhasFonte, enviarBlocos, enviarLinhas, gerarArquivosLayout, gerarArquivosPorFluxo, type Progresso } from "@/lib/envio-processamento";
import { BarraProgresso } from "@/components/BarraProgresso";
import { ConferenciaComplemento, type Conferencia } from "@/components/ConferenciaComplemento";
import { camposGerados, conflitosDecidiveis, mensagemBloqueioComplemento, verificarChaveUnica, type DecisaoComplemento } from "@/lib/formatacao";
import { cabeNoNavegador, composicaoBlocos, conferirEmBlocos, type LinhaBloco } from "@/lib/complemento-blocos";

const SEP = "|||";
const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";

/** Trocar distribuidora/entrega no contexto reinicia a sessão da Formatação (após confirmação na janela de contexto). */
function FormatacaoNoContexto() {
  const ctx = useContextoTrabalho();
  const qc = useQueryClient();
  const chave = `${ctx.distribuidora}|${ctx.entregaId}`;
  const anterior = useRef(chave);
  if (anterior.current !== chave) { anterior.current = chave; qc.removeQueries({ queryKey: ESPACO_FORMATACAO }); }
  return <Formatacao key={chave} />;
}

function Formatacao() {
  const { passosOcultos } = useExibicaoTelas();
  const [motivoAutomatico, setMotivoAutomatico] = useState("");
  const [motivoSalvar, setMotivoSalvar] = useState("");
  const salvandoPorClique = useRef(false);
  const avancarAposSalvar = useRef(false);
  const qc = useQueryClient();
  const inicial = qc.getQueryData<EspacoFormatacao>(ESPACO_FORMATACAO);
  const registrar = useServerFn(registrarCatalogo);
  const registro = useMutation({ mutationFn: (lista: Fonte[]) => registrar({data:catalogar(lista)}), onSuccess:()=>qc.invalidateQueries({queryKey:["catalogo-de-para"]}), onError:()=>avisarErro("Não foi possível atualizar o catálogo histórico. Os arquivos carregados foram preservados.") });
  const listarL = useServerFn(listarLayouts);
  const listarP = useServerFn(listarProcessamentos);
  const sugerir = useServerFn(sugerirMapeamentoIA);
  const { confirmar: confirmarIA, dialogo: dialogoIA } = useConfirmarIA();
  const ultimo = useServerFn(ultimoMapeamento);
  const salvar = useServerFn(salvarProcessamento);
  const prepararBlocos = useServerFn(prepararComplementoBlocos);
  const salvarBlocos = useServerFn(salvarComplementoBlocos);
  const blocos = useRef<{ anteriorId: string | null; nome: string } | null>(null);
  const prepararEnvio = useServerFn(prepararEnvioProcessamento);
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const listarE = useServerFn(listarEntregas);
  const prepararEntrega = useServerFn(prepararCopiaEntrega);
  const obterLayout = useServerFn(linkLayout);
  const [chavesPorAba, setChavesPorAba] = useState<Record<string, string[]>>(inicial?.chavesPorAba ?? {});
  const [copiaPronta, setCopiaPronta] = useState<(() => void) | null>(null);
  // Último processamento salvo nesta sessão: "Finalizar formatação" abre a Análise com ele selecionado.
  const [ultimoSalvo, setUltimoSalvo] = useState<string | null>(null);
  const [conferencia, setConferencia] = useState<Conferencia | null>(null);
  const recuperar = useServerFn(carregarProcessamentoAntigo);
  const recuperarConfiguracoes = useServerFn(carregarConfiguracoesProcessamento);
  const [antigo, setAntigo] = useState<Awaited<ReturnType<typeof carregarProcessamentoAntigo>> | null>(null);
  const [carregandoAntigo, setCarregandoAntigo] = useState(false);
  const entregas = useQuery({ queryKey: ["entregas-aneel"], queryFn: () => listarE(), retry: false });
  const [entregaId, setEntregaId] = useState(inicial?.entregaId ?? "");
  const layouts = useQuery({ queryKey: ["layouts-aneel"], queryFn: () => listarL(), retry: false });
  const ctx = useContextoTrabalho();
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false, select: (l) => filtrarPorContexto(l, ctx) });
  const entregaSelecionada = entregas.data?.find((e) => e.id === entregaId);
  const layout = entregaSelecionada?.layout_id ? layouts.data?.find((l) => l.id === entregaSelecionada.layout_id) : layouts.data?.find((l) => l.atual);
  const obterFrentes = useServerFn(listarFrentesLayout);
  const frentes = useQuery({ queryKey: ["frentes-layout", layout?.id], queryFn: () => obterFrentes({ data: { id: layout!.id } }), enabled: !!layout, retry: false });
  const [frentePorAba, setFrentePorAba] = useState<Record<string, number>>(inicial?.frentePorAba ?? {});
  const abas = layout ? abasPermitidas(layout.estrutura, layout.abas_habilitadas).filter(a => a.colunas.length) : [];
  const [abaNome, setAbaNome] = useState(inicial?.abaNome ?? "");
  const destinoBase = abas.find((a) => a.aba === abaNome);
  const frenteAtual = frentes.data?.[abaNome]?.[frentePorAba[abaNome] ?? 0];
  const destino = destinoBase && frenteAtual ? { ...destinoBase, colunas: frenteAtual.colunas } : destinoBase;
  const estruturaModelo = abas.map((a) => ({ ...a, colunas: frentes.data?.[a.aba]?.[0]?.colunas ?? a.colunas }));
  const [selecionadas, setSelecionadas] = useState<string[]>(inicial?.selecionadas ?? []);

  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState(inicial?.dist ?? "");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) setDist(opcoesDist[0]); }, [opcoesDist.join("|")]);
  // Contexto de trabalho: só preenche o que a tela ainda não tem (nunca troca trabalho em andamento).
  useEffect(() => { if (inicial) return; const c = lerContexto(); if (c.distribuidora && opcoesDist.includes(c.distribuidora)) setDist(c.distribuidora); if (c.entregaId) setEntregaId(c.entregaId); if (c.aba) setAbaNome(c.aba); }, []);
  useEspelharContexto({ distribuidora: dist, entregaId, referencia: entregaSelecionada?.referencia ?? "", tipoLaudo: entregaSelecionada?.tipo_laudo ?? "", periodo: entregaSelecionada ? rotuloPeriodo(entregaSelecionada) : "", aba: abaNome }, !!dist && (!entregaId || !!entregaSelecionada));

  const [fontesLidas, setFontes] = useState<Fonte[]>(inicial?.fontes ?? []);
  // Processar em partes: plano salvo e grupo em processamento nesta tela.
  const [lote, setLote] = useState<{ id: string; revisao: number; plano: PlanoLote } | null>(null);
  const [grupoAtivo, setGrupoAtivo] = useState<number | null>(null);
  // Lote fracionado: só o grupo atual fica em memória; o plano e o volume do lote inteiro ficam congelados aqui.
  const [reduzido, setReduzido] = useState<{ plano: PlanoLote; volume: ReturnType<typeof avaliarVolumeLote> } | null>(null);
  const arquivosSessao = useRef(new Map<string, File>());
  const [assinaturas, setAssinaturas] = useState<{ arquivo: string; tamanho: number; assinatura: string }[]>([]);
  const fontes = useMemo(() => lote && grupoAtivo != null ? fontesDoGrupo(fontesLidas, lote.plano, grupoAtivo) : fontesLidas, [fontesLidas, lote?.plano, grupoAtivo]);
  const [arquivosLeitura, setArquivosLeitura] = useState<ArquivoLeitura[]>(inicial?.arquivosLeitura ?? []);
  const [loteIncompleto, setLoteIncompleto] = useState<Fonte[] | null>(null);
  const [lendo, setLendo] = useState(false);
  const leitura = useRef<AbortController | null>(null);
  useEffect(() => () => { leitura.current?.abort(); }, []);
  const documentosDisponiveis = useDocumentos();
  const [selecaoDocumentos, setDocumentos] = useState<string[] | null>(inicial?.documentos ?? null);
  const documentos = selecaoDocumentos ?? [];
  const [juncao, setJuncao] = useState<Juncao>(inicial?.juncao ?? { base: "", ligacoes: [] });
  const [mapa, setMapa] = useState<ItemMapa[]>(inicial?.mapa ?? []);
  const basesEscolhidas = useRef<Record<string, string>>({});
  const [relatoriosVinculo, setRelatoriosVinculo] = useState<Record<string, RelatorioVinculo>>(() => qc.getQueryData(["relatorios-vinculo"]) ?? {});
  useEffect(() => { qc.setQueryData(["relatorios-vinculo"], relatoriosVinculo); }, [qc, relatoriosVinculo]);
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? "");
  const [progressoIA, setProgressoIA] = useState("");
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const [ocupado, setOcupado] = useState<"" | "ia" | "salvar" | "criticas">("");
  const dominios = useTabelasDominio();
  const [saida, setSaida] = useState<{ linhas: Linha[]; semLigacao: number; avisos?: string[]; filtradas?: number; semMapeamento?: SemMapeamento[]; resumoLigacoes?: ResumoLigacao[]; chavesLigacao?: ReturnType<typeof verificarChavesLigacoes> } | null>(inicial?.saida ?? null);
  const [previaExibida, setPreviaExibida] = useState<typeof saida>(inicial?.saida ?? null);

  type Estado = { juncao: Juncao; mapa: ItemMapa[]; observacoes: string; saida: { linhas: Linha[]; semLigacao: number; avisos?: string[]; filtradas?: number } | null };
  const [estados, setEstados] = useState<Record<string, Estado>>(inicial?.estados ?? {});
  const [estadosFrentes, setEstadosFrentes] = useState<Record<string, Estado>>(inicial?.estadosFrentes ?? {});
  useEffect(() => { qc.setQueryDefaults(ESPACO_FORMATACAO,{gcTime:Infinity}); qc.setQueryData(ESPACO_FORMATACAO, {fontes: fontesLidas, selecionadas, abaNome, frentePorAba, estados, estadosFrentes, dist, entregaId, documentos:selecaoDocumentos, arquivosLeitura, chavesPorAba, layoutId:layout?.id??"", juncao,mapa,observacoes,saida} satisfies EspacoFormatacao); }, [qc,fontes,selecionadas,abaNome,frentePorAba,estados,estadosFrentes,dist,entregaId,selecaoDocumentos,arquivosLeitura,chavesPorAba,layout?.id,juncao,mapa,observacoes,saida]);
  function abrirFrente(indice: number) {
    const guardados = { ...estadosFrentes, [`${abaNome}/${frentePorAba[abaNome] ?? 0}`]: { juncao, mapa, observacoes, saida } };
    setEstadosFrentes(guardados); setFrentePorAba({ ...frentePorAba, [abaNome]: indice });
    const e = guardados[`${abaNome}/${indice}`];
    setJuncao(e ? e.juncao : { base: fontes[0]?.id ?? "", ligacoes: [] });
    const proxima = destinoBase ? { ...destinoBase, colunas: frentes.data?.[abaNome]?.[indice]?.colunas ?? destinoBase.colunas } : null;
    setMapa(proxima ? proxima.colunas.map(c=>e?.mapa.find(m=>m.codigo===c.codigo)??{codigo:c.codigo,origem:null}) : []); setSaida(e?.saida ?? null); setObservacoes(e?.observacoes ?? "Frente diferente: o perfil e o vínculo local serão conferidos. Decida somente os campos restantes."); setCopiaPronta(null); setChavesPorAba({ ...chavesPorAba, [abaNome]: [] });
  }
  useEffect(() => {
    if (!layout) return;
    setSelecionadas(s => s.filter(nome => abas.some(a => a.aba === nome)));
    if (abaNome && !abas.some(a => a.aba === abaNome)) { setAbaNome(""); setSaida(null); setCopiaPronta(null); }
    if (antigo && !abas.some(a => a.aba === antigo.destino.aba)) setAntigo(null);
  }, [layout?.id, layout?.versao_configuracao]);
  const sugestoes = useMemo(() => sugerirAbas(fontes, abas), [fontes, layout?.id, layout?.versao_configuracao, entregaSelecionada?.id]);

  /** Guarda o trabalho da guia atual e abre outra aba de destino. */
  function abrirAba(nova: string, lista = fontes) {
    const guardados = abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : estados;
    if(abaNome) setEstadosFrentes({...estadosFrentes,[`${abaNome}/${frentePorAba[abaNome]??0}`]:{juncao,mapa,observacoes,saida}});
    setEstados(guardados);
    const baseD = abas.find((a) => a.aba === nova);
    const d = baseD ? {...baseD,colunas:frentes.data?.[nova]?.[frentePorAba[nova]??0]?.colunas ?? baseD.colunas}:undefined;
    const e = estadosFrentes[`${nova}/${frentePorAba[nova]??0}`] ?? guardados[nova];
    setAbaNome(nova);
    setJuncao(e ? e.juncao : { base: lista[0]?.id ?? "", ligacoes: [] });
    setMapa(d ? d.colunas.map(c=>e?.mapa.find(m=>m.codigo===c.codigo)??{codigo:c.codigo,origem:null}) : []);
    setObservacoes(e?.observacoes ?? "");
    setSaida(e?.saida ?? null);
  }

  function alternarAba(aba: string) {
    if (!abas.some(a => a.aba === aba)) return;
    if (selecionadas.includes(aba)) {
      const resto = selecionadas.filter((x) => x !== aba);
      setSelecionadas(resto);
      if (aba === abaNome) { setAbaNome(""); if (resto[0]) abrirAba(resto[0]); }
    } else {
      setSelecionadas([...selecionadas, aba]);
      abrirAba(aba);
    }
  }

  function aceitarSugestoes() {
    const novas = sugestoes.map((s) => s.aba).filter((a) => !selecionadas.includes(a));
    if (!novas.length) return;
    setSelecionadas([...selecionadas, ...novas]);
    if (!abaNome) abrirAba(novas[0]!);
  }

  function incluirLido(novas: Fonte[]) {
    setLoteIncompleto(null);
    setArquivosLeitura((lista) => lista.map((item) => item.situacao === "Lido" ? { ...item, situacao: "Carregado", detalhe: item.detalhe.replace(" · Aguardando sua confirmação para incluir (lote incompleto).", "") } : item));
    if (!novas.length) return;
    const todas = [...fontesLidas.filter((f) => !novas.some((n) => n.id === f.id)), ...novas];
    setLote(null); setGrupoAtivo(null); setReduzido(null);
    setFontes(todas);
    registro.mutate(novas);
    setSaida(null);
    // O reconhecimento de perfil precede o vínculo no efeito de preparação local.
  }

  async function escolher(files: FileList | null) {
    if (!files?.length || leitura.current || ocupado) return;
    if (!selecionadas.some(nome => abas.some(a => a.aba === nome))) { avisarErro("Selecione pelo menos uma aba Aneel de destino antes de enviar as extrações."); return; }
    if (selecaoDocumentos === null) setDocumentos(documentos);
    const arquivos = [...files];
    for (const a of arquivos) arquivosSessao.current.set(a.name, a);
    const controle = new AbortController();
    leitura.current = controle;
    setLendo(true);
    setArquivosLeitura(arquivos.map((arquivo) => ({ nome: arquivo.name, tamanho: arquivo.size, situacao: "Aguardando", detalhe: "" })));
    try {
      const situacoes: ArquivoLeitura["situacao"][] = arquivos.map(() => "Aguardando");
      const novas = await carregarFontes(arquivos, (indice, estado) => {
        if (controle.signal.aborted) return;
        situacoes[indice] = estado.situacao;
        setArquivosLeitura((lista) => lista.map((item, i) => i === indice ? { ...item, ...estado } : item));
      }, controle.signal);
      if (controle.signal.aborted) return;
      void Promise.all(arquivos.map(async (a) => ({ arquivo: a.name, tamanho: a.size, assinatura: await assinaturaArquivo(a) }))).then((ass) => setAssinaturas((x) => [...x.filter((y) => !ass.some((z) => z.arquivo === y.arquivo)), ...ass])).catch(() => { /* assinatura só é exigida no Processar em partes */ });
      const falhas = situacoes.filter((x) => x === "Erro").length;
      if (falhas) {
        // Lote incompleto: os arquivos lidos só entram com confirmação explícita.
        setLoteIncompleto(novas.length ? novas : null);
        setArquivosLeitura((lista) => lista.map((item) => item.situacao === "Lido" ? { ...item, detalhe: `${item.detalhe} · Aguardando sua confirmação para incluir (lote incompleto).` } : item));
        avisarErro(`${falhas} arquivo(s) com erro. ${novas.length ? "Os demais foram lidos; confirme se deseja incluí-los mesmo com o lote incompleto." : "Nenhum arquivo foi lido."}`);
        return;
      }
      incluirLido(novas);
    } catch (e) {
      if (controle.signal.aborted) return;
      avisarErro(e instanceof Error ? e.message : "Não foi possível ler um dos arquivos.");
    } finally {
      leitura.current = null;
      if (!controle.signal.aborted) setLendo(false);
    }
  }

  async function carregarAntigo(id: string) {
    if ((fontes.length || saida || selecionadas.length || antigo) && !window.confirm("Carregar este processamento para revisão? O resultado em revisão será substituído; suas extrações atuais serão preservadas.")) return;
    setCarregandoAntigo(true);
    try { setAntigo(await recuperar({ data: { id } })); }
    catch (erro) { avisarErro(erro instanceof Error ? erro.message : "Não foi possível recuperar o processamento."); }
    finally { setCarregandoAntigo(false); }
  }

  async function carregarSoConfiguracoes(id: string, aba: string) {
    const atual = abas.find((a) => a.aba === aba);
    if (!atual) { avisarErro("Esta aba não existe no layout atual. Confira o Layout Aneel antes de continuar."); return; }
    if (!fontes.length) { avisarErro("Envie as extrações antes de carregar as configurações."); return; }
    const existente = aba === abaNome ? { mapa, juncao, saida } : estados[aba];
    if (existente && (existente.mapa.some(temPreenchimento) || existente.juncao.ligacoes.length || existente.saida) && !window.confirm(`Substituir as configurações da aba "${nomeAba(aba)}"? A prévia desta aba será limpa; as outras abas e o processamento antigo serão preservados.`)) return;
    setCarregandoAntigo(true);
    try {
      const anterior = await recuperarConfiguracoes({ data: { id } });
      if (anterior.aba !== aba) throw new Error("As configurações recuperadas não correspondem à aba escolhida.");
      const config = reaproveitarConfiguracoes(anterior, fontes, atual);
      setEstados(abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : estados);
      setEstadosFrentes(prev=>({...prev,...(abaNome?{[`${abaNome}/${frentePorAba[abaNome]??0}`]:{juncao,mapa,observacoes,saida}}:{}),[`${aba}/${frentePorAba[aba]??0}`]:{...config,mapa:config.mapa.map(m=>({...m,revisado:true})),observacoes:`Configurações de ${anterior.nome}`,saida:null}}));
      setSelecionadas((lista) => lista.includes(aba) ? lista : [...lista, aba]);
      setAbaNome(aba); setJuncao(config.juncao); setMapa(config.mapa.map((m) => ({ ...m, revisado: true }))); setSaida(null);
      setObservacoes(`Configurações reaproveitadas de "${anterior.nome}". Revise todas as origens e ligações antes de aprovar.`);
      toast.success("Configurações carregadas na aba atual. Revise e gere uma nova prévia.");
    } catch (erro) { avisarErro(erro instanceof Error ? erro.message : "Não foi possível carregar as configurações."); }
    finally { setCarregandoAntigo(false); }
  }

  function reaproveitarAntigo() {
    if (!antigo) return;
    const atual = abas.find((a) => a.aba === antigo.destino.aba);
    if (!atual) { avisarErro("Esta aba não existe no layout atual. Confira o Layout Aneel antes de continuar."); return; }
    if ((mapa.some(temPreenchimento) || saida || selecionadas.length) && !window.confirm("Substituir o trabalho atual da Formatação pelas configurações deste processamento? O registro antigo não será alterado.")) return;
    try {
      const config = reaproveitarConfiguracoes(antigo, fontes, atual);
      setSelecionadas([atual.aba]); setAbaNome(atual.aba); setEstados({});
      setJuncao(config.juncao); setMapa(config.mapa.map((m) => ({ ...m, revisado: true }))); setSaida(null);
      setObservacoes(`Configurações reaproveitadas de "${antigo.nome}". Revise todas as origens e ligações antes de aprovar.`);
      toast.success("Configurações reaproveitadas. Revise o mapeamento e gere uma nova prévia.");
    } catch (erro) { avisarErro(erro instanceof Error ? erro.message : "Falha ao reaproveitar configurações."); }
  }

  function vincularAbas(lista: Fonte[]) {
    const guardados = abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : { ...estados };
    const porFrente = { ...estadosFrentes }, relatorios = { ...relatoriosVinculo };
    for (const nome of selecionadas) {
      const dBase = abas.find(a => a.aba === nome); if (!dBase) continue;
      const indice = frentePorAba[nome] ?? 0, chave = `${nome}/${indice}`;
      const d = { ...dBase, colunas: frentes.data?.[nome]?.[indice]?.colunas ?? dBase.colunas };
      const anterior = nome === abaNome ? { juncao, mapa, saida, observacoes } : porFrente[chave] ?? guardados[nome];
      const r = autoVincular(lista, d, anterior, 0.9, basesEscolhidas.current[chave]);
      const mudou = JSON.stringify({juncao:r.juncao,mapa:r.mapa}) !== JSON.stringify({juncao:anterior?.juncao,mapa:anterior?.mapa});
      const e = { ...r, observacoes: mudou ? "Vínculo automático concluído sem IA. Revise evidências e pendências antes de aprovar." : anterior?.observacoes ?? "Configuração preservada.", saida: mudou ? null : anterior?.saida ?? null };
      guardados[nome] = e; porFrente[chave] = e; relatorios[chave] = r.relatorio;
      if (nome === abaNome) { setJuncao(r.juncao); setMapa(r.mapa); setObservacoes(e.observacoes); setSaida(e.saida); if (mudou) setCopiaPronta(null); }
    }
    setEstados(guardados); setEstadosFrentes(porFrente); setRelatoriosVinculo(relatorios);
    setProgressoIA("Leitura concluída. Vínculos determinísticos prontos; nenhuma chamada de IA foi realizada.");
  }

  async function proporAbas(lista: Fonte[], automatico: boolean) {
    if (!lista.length || !selecionadas.length) return;
    const anteriores: Record<string, Estado> = abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : { ...estados };
    const guardados: Record<string, Estado> = Object.fromEntries(Object.entries(anteriores).map(([nome, e]) => {
      const d = abas.find((a) => a.aba === nome);
      return [nome, { ...e, juncao: e.mapa.some(m=>m.revisado) ? e.juncao : ajustarJuncao(e.juncao, lista), mapa: d ? validarMapa(e.mapa, lista, d, e.juncao.derivadas).map(v=>e.mapa.find(a=>a.codigo===v.codigo&&a.revisado)??v) : e.mapa, saida: automatico ? null : e.saida }];
    }));
    const pendencias = new Map(selecionadas.map(nome => {
      const dBase = abas.find(a => a.aba === nome);
      const d = dBase ? { ...dBase, colunas: frentes.data?.[nome]?.[frentePorAba[nome] ?? 0]?.colunas ?? dBase.colunas } : null;
      const e = anteriores[nome];
      return [nome, d ? resumirConfiguracao(d, lista, e?.juncao ?? {base:"",ligacoes:[]}, e?.mapa ?? []).faltam.map(c=>c.codigo) : []] as const;
    }));
    const quantidade = [...pendencias.values()].reduce((n,c)=>n+c.length,0);
    if (!quantidade) return;
    if (!(await confirmarIA(resumoCustoIA(quantidade,documentos.length)))) {
      if (automatico) { setEstados(guardados); setProgressoIA("Leitura concluída. A proposta da IA não foi solicitada; use Completar com IA apenas para as pendências."); }
      return;
    }
    if (automatico) setEstados(guardados);
    setOcupado("ia");
    try {
      const resumo = resumirFontes(lista);
      for (const [indice, nome] of selecionadas.entries()) {
        const baseDestino = abas.find((a) => a.aba === nome);
        const infoFrente = frentes.data?.[nome]?.[frentePorAba[nome] ?? 0];
        const d = baseDestino && infoFrente ? { ...baseDestino, colunas: infoFrente.colunas } : baseDestino;
        const codigosPendentes = pendencias.get(nome) ?? [];
        if (!d || !codigosPendentes.length) continue;
        const destinoIA = { ...d, colunas: d.colunas.filter(c=>codigosPendentes.includes(c.codigo)) };
        setProgressoIA(`Propondo DE × PARA: ${indice + 1} de ${selecionadas.length} · ${nomeAba(nome)}`);
        try {
          const r = await sugerir({ data: { destino: infoFrente && infoFrente.nome !== "Principal" ? { ...destinoIA, titulo: `${d.titulo} — ${infoFrente.nome}` } : destinoIA, documentos, fontes: resumo, ...(layout ? { layoutId: layout.id } : {}), distribuidora: dist, frente:frentePorAba[nome]??0, ...(entregaId ? {entregaId} : {}) } });
          if (!montado.current) return;
          const anterior = guardados[nome];
          const revisados = (anterior?.mapa ?? []).filter((m) => m.revisado&&d.colunas.some(c=>c.codigo===m.codigo));
          const recuperados = mesclarProposta(anterior?.mapa??[], validarMapa(r.mapa, lista, d, r.juncao?.derivadas).map(m=>({...m,revisado:false})));
          const novoMapa = d.colunas.map(c => {
            const antigo = anteriores[nome]?.mapa.find(m=>m.codigo===c.codigo);
            return !codigosPendentes.includes(c.codigo) && antigo ? antigo : recuperados.find(m=>m.codigo===c.codigo) ?? {codigo:c.codigo,origem:null};
          });
          let novaJuncao: Juncao = anterior?.juncao.base ? anterior.juncao : r.juncao.base ? ajustarJuncao(r.juncao, lista) : { base: "", ligacoes: [] };
          if (!r.diagnostico?.erros.length && !r.diagnostico?.falha && anterior && novaJuncao.base === r.juncao.base) {
            const novasLigacoes = ajustarJuncao(r.juncao, lista).ligacoes.filter((l) => !novaJuncao.ligacoes.some((a) => a.fonte === l.fonte));
            novaJuncao = { ...novaJuncao, ligacoes: [...novaJuncao.ligacoes, ...novasLigacoes] };
          }
          guardados[nome] = { juncao: novaJuncao, mapa: novoMapa, observacoes: `${r.observacoes}${revisados.length ? " Campos revisados preservados; confira a ligação com as novas fontes." : ""}`, saida: null };
          if (r.diagnostico && (r.diagnostico.erros.length || r.diagnostico.falha)) avisarErro(r.observacoes, undefined, `Tamanho dos prompts (caracteres): ${r.diagnostico.tamanhosPrompt.join(', ')}\n${r.diagnostico.erros.join('\n')}`);
          setEstados({ ...guardados });
          setEstadosFrentes(prev=>({...prev,[`${nome}/${frentePorAba[nome]??0}`]:guardados[nome]!}));
          if (nome === abaNome) { setJuncao(novaJuncao); setMapa(novoMapa); setObservacoes(guardados[nome]!.observacoes); setSaida(null); }
          if (r.diagnostico?.falha) { setProgressoIA(r.observacoes); return; }
        } catch (e) {
          if (!montado.current) return;
          avisarErro(`${nomeAba(nome)}: ${e instanceof Error ? e.message : "Falha na sugestão."} Os arquivos e vínculos anteriores foram preservados. Revise os pendentes antes de solicitar Completar com IA novamente.`);
          // Do not replay inference or keep spending after a failed/unknown outcome.
          setProgressoIA("Sugestão interrompida. Arquivos e propostas anteriores preservados; abas restantes aguardam sugestão.");
          return;
        }
      }
      setProgressoIA("DE × PARA proposto para as abas selecionadas. Revise origens, cálculos e pendências antes de aprovar.");
      toast.success("Propostas prontas. Revise antes de aprovar.");
    } finally { if (montado.current) setOcupado(""); }
  }

  async function sugerirIA() { await proporAbas(fontes, false); }

  async function usarUltimo() {
    if (!destino) return;
    try {
      const r = await ultimo({ data: { aba: destino.aba, ...(layout ? { layoutId: layout.id } : {}) } });
      if (!r) { toast.info("Ainda não há mapeamento aprovado para esta aba."); return; }
      setMapa(reaproveitarMapa(r.mapa, fontes, destino, r.juncao?.derivadas).map((m) => ({ ...m, revisado: true })));
      setJuncao(ajustarJuncao(r.juncao, fontes));
      setObservacoes(`Mapeamento reaproveitado de "${r.nome}" (${new Date(r.created_at).toLocaleDateString("pt-BR")}).`);
      setSaida(null);
    } catch {
      avisarErro("Não foi possível ler o último mapeamento.");
    }
  }

  function gerar() {
    if (!destino) return;
    try { const { rastros: _r, ...r } = consolidar(fontes, juncao, mapa, destino, { dominios: dominios.data ?? [] }); const nova = { ...r, chavesLigacao: verificarChavesLigacoes(fontes, juncao) }; setSaida(nova); setPreviaExibida(nova); } catch (e) { avisarErro(e instanceof Error ? e.message : "Falha na junção."); }
  }

  async function aprovar() {
    if (!destino || !saida || ocupado || lendo || duplicidadeChave || (ehRoa && (!resultadoRoa || (resultadoRoa.achados.some(a => a.severidade === "Alta") && !ciente)))) return;
    setCopiaPronta(null); setConferencia(null);
    setOcupado("salvar");
    const nome = `${destino.aba} - ${dist} - ${new Date().toLocaleDateString("pt-BR")}`;
    try {
      blocos.current = null;
      if (await conferirBlocos(nome)) return;
      const inicioEnvio = Date.now();
      const envio = await enviarLinhas(saida.linhas as never, (partes) => prepararEnvio({ data: { partes } }), (feitas, total) => setProgresso({ etapa: "Enviando linhas compactadas", feitas, total, inicio: inicioEnvio }));
      setProgresso({ etapa: "Conferindo a complementação", feitas: 0, total: 1, inicio: Date.now() });
      const previa = await salvar({ data: { ...dadosSalvar(nome), envio, simular: true } });
      if (previa.bloqueio) { const decidivel = !!previa.resumo && conflitosDecidiveis(previa.resumo); setConferencia({ resumo: previa.resumo, bloqueio: previa.bloqueio, envio: decidivel ? envio : null, nome, decidivel }); avisarErro(previa.bloqueio); return; }
      if (previa.resumo && !confirmarSalvamentoOculto({ oculto: passosOcultos.includes(6), porClique: avancarAposSalvar.current, bloqueio: previa.bloqueio, conflitos: previa.resumo.conflitos })) { setConferencia({ resumo: previa.resumo, bloqueio: "", envio, nome, decidivel: false }); return; }
      await concluirSalvar(envio, nome);
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha ao salvar.");
      if (avancarAposSalvar.current) { setMotivoSalvar("O salvamento não terminou. Confira o Passo 6 antes de tentar novamente."); avancarAposSalvar.current = false; setPasso(5); }
      if (lote && grupoAtivo != null) void marcarGrupo(grupoAtivo, { status: "erro", erro: e instanceof Error ? e.message : "Falha ao salvar." }).catch(() => {});
    } finally {
      setOcupado(""); setProgresso(null);
    }
  }

  function contextoBlocos() {
    const chaves = chavesPorAba[destino!.aba] ?? [];
    return lote && grupoAtivo != null && entregaId && layout?.id ? { layoutId: layout.id, entregaId, aba: destino!.aba, frente: frentePorAba[destino!.aba] ?? 0, distribuidora: dist, chaves } : null;
  }

  /** Lê as partes aprovadas uma a uma e confere a complementação no navegador (chave + impressão digital). */
  async function conferirLocal(ctx: NonNullable<ReturnType<typeof contextoBlocos>>, decisoes: DecisaoComplemento[]) {
    const prep = await prepararBlocos({ data: ctx });
    if (!prep.usar) return null;
    const inicio = Date.now();
    const { lerParte } = await import("@/lib/processamento-compacto");
    const r = await conferirEmBlocos({
      totalPartes: prep.urls.length, frente: prep.frente, frentePadrao: prep.frentePadrao, chaves: ctx.chaves, gerados: camposGerados(mapa), decisoes, novas: saida!.linhas as LinhaBloco[],
      lerParte: async (i) => { setProgresso({ etapa: "Conferindo as partes aprovadas", feitas: i + 1, total: prep.urls.length, inicio }); const resp = await fetch(prep.urls[i]!); if (!resp.ok) throw new Error(`A parte ${i + 1} do processamento aprovado está indisponível. Nada foi salvo.`); return lerParte(new Uint8Array(await resp.arrayBuffer())) as LinhaBloco[]; },
    });
    return r.outrasFrentes ? null : { prep, r };
  }

  async function conferirBlocos(nome: string): Promise<boolean> {
    const ctx = contextoBlocos();
    if (!ctx) return false;
    const local = await conferirLocal(ctx, []);
    if (!local) return false;
    blocos.current = { anteriorId: local.prep.anteriorId, nome };
    const bloqueio = mensagemBloqueioComplemento(local.r.resumo);
    const decidivel = !!bloqueio && conflitosDecidiveis(local.r.resumo);
    // Primeiro grupo ou aprovação pelo Passo 5 sem conflitos: mantém a reconferência e o salvamento em blocos.
    if ((!local.prep.anteriorId && !bloqueio) || confirmarSalvamentoOculto({ oculto: passosOcultos.includes(6), porClique: avancarAposSalvar.current, bloqueio, conflitos: local.r.resumo.conflitos })) { await concluirBlocos(nome, []); return true; }
    setConferencia({ resumo: local.r.resumo, bloqueio, envio: !bloqueio || decidivel ? { id: local.prep.anteriorId ?? "", partes: 0 } : null, nome, decidivel });
    if (bloqueio) avisarErro(bloqueio);
    return true;
  }

  async function concluirBlocos(nome: string, decisoes: DecisaoComplemento[]) {
    const ctx = contextoBlocos(); const atual = blocos.current;
    if (!ctx || !atual) throw new Error("Refaça a conferência antes de salvar.");
    const local = await conferirLocal(ctx, decisoes);
    if (!local || local.prep.anteriorId !== atual.anteriorId) throw new Error("A entrega mudou durante a conferência. Refaça a conferência; nenhum preenchimento anterior foi substituído.");
    const bloqueio = mensagemBloqueioComplemento(local.r.resumo);
    if (bloqueio || !local.r.novas) throw new Error(bloqueio || "Complementação bloqueada.");
    const { composicao, blocos: partes } = composicaoBlocos(local.prep.urls.length, local.r);
    const inicio = Date.now();
    const envio = await enviarBlocos(partes as never, (n) => prepararEnvio({ data: { partes: n } }), (feitas, total) => setProgresso({ etapa: "Enviando as partes novas", feitas, total, inicio }));
    setProgresso({ etapa: "Salvando o processamento", feitas: 0, total: 1, inicio: Date.now() });
    const { linhas: _l, ...base } = dadosSalvar(nome);
    const criticas = await enviarCriticas();
    setProgresso({ etapa: "Salvando o processamento", feitas: 0, total: 1, inicio: Date.now() });
    const salvo = await salvarBlocos({ data: { ...base, ...ctx, anteriorId: atual.anteriorId, envio, composicao, decisoes, ...(criticas ? { criticas } : {}) } });
    blocos.current = null;
    await aposSalvar(salvo.id, nome);
  }

  /** Envia as críticas aprovadas do Passo 5 para serem guardadas com o processamento (ROA); falha impede o salvamento. */
  async function enviarCriticas(): Promise<CriticasEnvio | undefined> {
    if (!ehRoa || !resultadoRoa || !saida || !destino) return undefined;
    const p = prepararCriticasFormatacao(resultadoRoa, saida.linhas, chavesPorAba[destino.aba] ?? []);
    const inicio = Date.now();
    const envio = p.registros.length ? await enviarLinhas(p.registros as never, (partes) => prepararEnvio({ data: { partes } }), (feitas, total) => setProgresso({ etapa: "Enviando as críticas da Formatação", feitas, total, inicio })) : null;
    return { envio, celulas: p.celulas.length, conjunto: p.conjunto.length, naoExecutadas: p.naoExecutadas, resumo: p.resumo };
  }

  function dadosSalvar(nome: string) {
    return { layoutId: layout?.id ?? null, entregaId: entregaId || null, aba: destino!.aba, frente: frentePorAba[destino!.aba] ?? 0, distribuidora: dist, nome, arquivos: [...new Set(fontes.map((f) => f.arquivo))], juncao, mapa, chaves: chavesPorAba[destino!.aba] ?? [], linhas: saida!.linhas.length };
  }

  async function confirmarConferencia(decisoes: DecisaoComplemento[]) {
    if (!conferencia?.envio) return;
    const { envio, nome } = conferencia;
    setOcupado("salvar");
    try { if (blocos.current) await concluirBlocos(nome, decisoes); else await concluirSalvar(envio, nome, decisoes); setConferencia(null); }
    catch (e) { avisarErro(e instanceof Error ? e.message : "Falha ao salvar."); setConferencia(null); if (lote && grupoAtivo != null) void marcarGrupo(grupoAtivo, { status: "erro", erro: e instanceof Error ? e.message : "Falha ao salvar." }).catch(() => {}); }
    finally { setOcupado(""); setProgresso(null); }
  }

  async function concluirSalvar(envio: { id: string; partes: number }, nome: string, decisoes: DecisaoComplemento[] = []) {
    if (!destino) return;
    {
      const criticas = await enviarCriticas();
      setProgresso({ etapa: "Salvando o processamento", feitas: 0, total: 1, inicio: Date.now() });
      const salvo = await salvar({ data: { ...dadosSalvar(nome), envio, decisoes, ...(criticas ? { criticas } : {}) } });
      if (!salvo.id) throw new Error("O processamento não foi salvo.");
      await aposSalvar(salvo.id, nome);
    }
  }

  async function aposSalvar(salvoId: string, nome: string) {
    if (!destino) return;
    {
      const salvo = { id: salvoId };
      setUltimoSalvo(salvoId);
      if (lote && grupoAtivo != null) await marcarGrupo(grupoAtivo, { status: "aprovado", processamentoId: salvo.id, erro: null, somasC1: /^ROA$/i.test(destino.aba) ? somasC1(saida!.linhas) : null });
      qc.invalidateQueries({ queryKey: ["processamentos-aneel"] });
      qc.invalidateQueries({ queryKey: ["entrega"] });
      qc.invalidateQueries({ queryKey: ["entregas-aneel"] });
      // Prepare the cumulative delivery, not a freshly rebuilt single-tab workbook.
      const preparado = entregaId ? await prepararEntrega({ data: { id: entregaId, final: false } }) : null;
      const original = preparado ? { url: preparado.url } : await obterLayout({ data: { id: layout!.id } });
      const respostaModelo = await fetch(original.url);
      if (!respostaModelo.ok) throw new Error("O preenchimento foi salvo, mas não foi possível abrir o modelo para download.");
      const modelo = new Uint8Array(await respostaModelo.arrayBuffer());
      const dados: Record<string, Record<string, unknown>[]> = {};
      const fluxo = !!lote && /^ROA$/i.test(destino.aba) && !!preparado;
      if (preparado && !fluxo) for (const fonte of preparado.fontes) {
        try { dados[fonte.aba] = await baixarLinhasFonte(fonte); } catch { throw new Error("O preenchimento foi salvo, mas um resultado da entrega não pôde ser baixado."); }
      } else if (!preparado) {
        const resultado = await recuperar({ data: { id: salvo.id } });
        dados[destino.aba] = resultado.linhas;
      }
      const inicioGeracao = Date.now();
      const nomeBase = /^ROA$/i.test(destino.aba) ? "razao-analitico" : `${nome.replace(/[^\w-]+/g, "_")}_ANEEL`;
      const fracionado = !!lote && /^ROA$/i.test(destino.aba);
      if (fracionado && !preparado) { const ls = dados[destino.aba] ?? []; const partes = partesExportacao(ls, nomeBase, linhasPorArquivoExportacao(layout?.criticas_config ?? null, destino.aba)); let vl = 0; for (const l of ls) { const n = Number(l["VL_TOT"]); if (Number.isFinite(n)) vl += n; } const erroIde = validarIdeContinuo(partes) ?? validarSomaPartes(partes, { linhas: ls.length, vlTot: vl }); if (erroIde) throw new Error(`O grupo foi salvo, mas ${erroIde} O download não foi liberado.`); }
      const arquivos = fracionado && preparado ? await gerarArquivosPorFluxo(modelo, preparado.layout, preparado.fontes, nomeBase, preparado.quadrosFixos ?? layout?.quadros_fixos ?? ["5A"], { progresso: (feitas, total) => setProgresso({ etapa: "Gerando a cópia do layout (parte a parte)", feitas, total, inicio: inicioGeracao }), porArquivo: linhasPorArquivoExportacao(layout?.criticas_config ?? null, destino.aba), formatosData: formatosDataExportacao(layout?.criticas_config ?? null, preparado.layout), validar: { aba: destino.aba } }) : await gerarArquivosLayout(modelo, preparado?.layout ?? estruturaModelo, dados, nomeBase, preparado?.quadrosFixos ?? layout?.quadros_fixos ?? ["5A"], (feitas, total) => setProgresso({ etapa: "Gerando a cópia do layout", feitas, total, inicio: inicioGeracao }), fracionado ? linhasPorArquivoExportacao(layout?.criticas_config ?? null, destino.aba) : undefined, formatosDataExportacao(layout?.criticas_config ?? null, preparado?.layout ?? estruturaModelo), preparado ? Object.fromEntries(preparado.fontes.map(f => [f.aba, f.politicaSemValor])) : { [destino.aba]: politicaDoMapa(mapa) });
      const baixar = () => { for (const a of arquivos) baixarBytesLayout(a.bytes, a.nome); };
      setCopiaPronta(() => baixar);
      if (avancarAposSalvar.current) { avancarAposSalvar.current = false; setPasso(6); }
      qc.invalidateQueries({ queryKey: ["processamentos-aneel"] });
      qc.invalidateQueries({ queryKey: ["entrega"] });
      qc.invalidateQueries({ queryKey: ["entregas-aneel"] });
      toast.success("Preenchimento aprovado e salvo. A cópia do layout está pronta para baixar e a entrega foi atualizada.");
    }
  }

  useEffect(() => { setConferencia(null); }, [saida]);
  const duplicidadeChave = useMemo(() => {
    const chaves = destino ? chavesPorAba[destino.aba] ?? [] : [];
    return saida && entregaId && chaves.length ? verificarChaveUnica(saida.linhas, chaves) : "";
  }, [saida, entregaId, destino, chavesPorAba]);

  const usadas = useMemo(() => new Set(mapa.flatMap((m) => m.calculo ? m.calculo.operandos.flatMap((o) => "fonte" in o ? [o.fonte] : []) : m.origem ? [m.origem.fonte] : [])), [mapa]);
  const outras = fontes.filter((f) => f.id !== juncao.base);
  const base = fontes.find((f) => f.id === juncao.base);
  const conferenciaRgo = useMemo(() => {
    const rgo = fontes.find(ehRgo), mov = fontes.find((f) => nomeCombina(f.arquivo, "movimento-obra-odi"));
    return rgo && mov ? conferirRgo(mov, rgo) : null;
  }, [fontes]);
  const obterPerfis = useServerFn(listarPerfis);
  const perfis = useQuery({ queryKey: ["perfis-configuracao"], queryFn: () => obterPerfis(), retry: false });
  // Reconhecimento por assinatura (nome + colunas) dos perfis da aba; só propõe, nunca aplica sozinho.
  const colunasManter = useRef<Set<string> | null>(null), podando = useRef(false);
  const perfilReconhecido = useMemo(() => {
    if (!destino || !fontes.length) return null;
    const vazios = arquivosLeitura.filter((a) => a.situacao === "Ignorado").map((a) => a.nome);
    const refs = (dominios.data ?? []).map((d) => ({ id: d.id, nome: d.nome }));
    const opcoes = (perfis.data ?? []).filter((p) => p.aba === destino.aba).map((perfil) => {
      const rec = reconhecer(perfil.definicao, fontes.map((f) => f.colunasOriginais ? { ...f, colunas: f.colunasOriginais } : f), vazios);
      return { perfil, rec, previa: aplicarPerfil(`${perfil.nome} v${perfil.versao}`, perfil.definicao, rec, fontes, destino, refs) };
    }).filter((o) => o.rec.arquivos.some((a) => a.papel === "base" && a.fonte));
    return opcoes.sort((a, b) => Number(b.rec.reconhecido) - Number(a.rec.reconhecido) || b.previa.configurados - a.previa.configurados)[0] ?? null;
  }, [destino, fontes, arquivosLeitura, perfis.data, dominios.data]);
  function aplicarPerfilReconhecido(automatico = false) {
    if (!perfilReconhecido || !destino) return false;
    if (automatico && motivoPerfil) return false;
    if (!automatico && mapa.some((m) => m.revisado || (temPreenchimento(m) && !m.justificativa?.startsWith("Vínculo automático:"))) && !window.confirm(`Substituir a configuração atual da aba "${nomeAba(destino.aba)}" pelo perfil ${perfilReconhecido.perfil.nome}? Campos revisados também serão substituídos por propostas do perfil.`)) return;
    const { previa, perfil } = perfilReconhecido;
    const chave = `${abaNome}/${frentePorAba[abaNome] ?? 0}`;
    const obs = `Perfil ${perfil.nome} v${perfil.versao} aplicado: ${previa.configurados} de ${previa.total} campos como "Proposta do perfil". Confirme cada campo antes de aprovar.${previa.faltas.length ? ` Pendências: ${previa.faltas.slice(0, 5).join("; ")}.` : ""}`;
    const limite = (performance as Performance & { memory?: { jsHeapSizeLimit: number; usedJSHeapSize: number } }).memory;
    const base = fontes.find((f) => f.id === previa.juncao.base);
    const mem = memoriaParaAplicar(base?.linhas.length ?? 0, limite?.usedJSHeapSize ?? null, limite?.jsHeapSizeLimit ?? null);
    if (!automatico && !mem.cabe && !window.confirm(`A página já usa ${mem.usadoMB?.toLocaleString("pt-BR")} MB de ${mem.limiteMB?.toLocaleString("pt-BR")} MB de memória do navegador. Aplicar agora pode fechar a página. Feche outras abas antes de continuar. Aplicar mesmo assim?`)) return;
    // Reaproveita o vínculo já calculado ao avançar (sem refazer as listas de chaves de todas as linhas).
    const local = autoVincular(fontes, destino, previa, 0.9, undefined, relatorioAtual);
    const e: Estado = { juncao: local.juncao, mapa: local.mapa, observacoes: obs, saida: null };
    const resumo = resumirConfiguracao(destino, fontes, e.juncao, e.mapa);
    setJuncao(e.juncao); setMapa(e.mapa); setObservacoes(obs); setSaida(e.saida); setCopiaPronta(null);
    setRelatoriosVinculo(x=>({...x,[chave]:local.relatorio}));
    setEstados((x) => ({ ...x, [abaNome]: e })); setEstadosFrentes((x) => ({ ...x, [chave]: e }));
    toast.success(`Perfil ${perfil.nome} aplicado. ${resumo.pronto ? (passosOcultos.includes(4) ? "Continue para as Críticas; nenhuma prévia foi gerada." : "Continue com a geração da Prévia.") : "Confira as decisões restantes."}`);
    if (!automatico) setPasso(resumo.pronto ? (passosOcultos.includes(4) ? 4 : 3) : 2);
    // Lote em partes: guarda na memória só as colunas que a configuração usa (movimento e RGO); os arquivos não mudam.
    if (lote || reduzido) {
      const manter = colunasReferenciadas(e.juncao, e.mapa, layout?.criticas_config ?? null, perfil.definicao);
      colunasManter.current = manter; podando.current = true;
      setFontes((x) => x.map((f) => f.id === (lote?.plano ?? reduzido?.plano)?.movimento || ehRgo(f) ? podarFonte(f, manter) : f));
    }
    return resumo.pronto;
  }
  const preenchidas = mapa.filter(m=>temPreenchimento(m)&&!fontesAusentes(m,fontes).length).length;

  const ehRoa = !!destino && colunasSaoRoa(destino.colunas.map((c) => c.codigo));
  const [passo, setPasso] = useState(() => (inicial ? lerContexto().passo ?? 0 : 0));
  const [opRoa, setOpRoa] = useState<OpcoesCriticasRoa>({});
  const [validacaoRoa, setValidacaoRoa] = useState<{ saida: NonNullable<typeof saida>; resultado: ResultadoCriticasRoa | null } | null>(null);
  const resultadoRoa = validacaoRoa?.saida === saida ? validacaoRoa.resultado : null;
  const validacao = useRef<AbortController | null>(null);
  const [etapaValidacao, setEtapaValidacao] = useState("");
  const [erroValidacao, setErroValidacao] = useState("");
  /** Só depois de falta de memória no segundo plano: oferece rodar nesta página, apenas por clique. */
  const [faltouMemoria, setFaltouMemoria] = useState(false);
  const [paginaArriscada, setPaginaArriscada] = useState(false);
  const [ciente, setCiente] = useState(false);
  const [baixado, setBaixado] = useState(false);
  const [baixandoEntrega, setBaixandoEntrega] = useState(false);
  useEffect(() => {
    validacao.current?.abort(); validacao.current = null;
    setValidacaoRoa(null); setCiente(false); setEtapaValidacao(""); setErroValidacao(""); setFaltouMemoria(false);
    setOcupado(atual => atual === "criticas" ? "" : atual);
  }, [fontes, juncao, mapa, abaNome, frenteAtual, opRoa, dominios.data, lote, grupoAtivo]);
  useEffect(() => { setCiente(false); }, [saida]);
  useEffect(() => () => { validacao.current?.abort(); }, []);
  useEffect(() => { setBaixado(false); }, [copiaPronta]);
  // Aviso ao atualizar/fechar com arquivos carregados (eles ficam só na memória do navegador).
  useEffect(() => {
    if (!fontes.length) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "Os arquivos carregados serão perdidos."; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [fontes.length]);
  const entradaValidacao = (): EntradaValidacao | null => destino ? { fontes, juncao, mapa, destino, dominios: dominios.data, roa: ehRoa, opcoes: { ...opRoa, ...opcoesC1Lote() } } : null;
  /** Aplica o resultado validado (segundo plano ou página) sem aprovar nem salvar. */
  function usarValidacao(r: Awaited<ReturnType<typeof validarEmSegundoPlano>>) {
    if (saida && saida === previaExibida) setPreviaExibida(r.saida);
    setSaida(r.saida); setValidacaoRoa(r);
    setEtapaValidacao("Validação concluída. Nenhum processamento foi salvo.");
  }
  async function executarCriticas() {
    const entrada = entradaValidacao();
    if (!entrada || !juncao.base || lendo || ocupado || validacao.current) return;
    const controle = new AbortController(); validacao.current = controle;
    setOcupado("criticas"); setValidacaoRoa(null); setCiente(false); setErroValidacao(""); setFaltouMemoria(false);
    setEtapaValidacao("Preparando os dados para validação…");
    try {
      const r = await validarEmSegundoPlano(entrada, setEtapaValidacao, controle.signal);
      if (controle.signal.aborted || !montado.current) return;
      usarValidacao(r);
    } catch (erro) {
      if (!controle.signal.aborted && montado.current) {
        setFaltouMemoria(erro instanceof ErroValidacao && erro.memoria);
        setPaginaArriscada(erro instanceof ErroValidacao && erro.paginaArriscada);
        setErroValidacao(erro instanceof Error ? erro.message : "Não foi possível executar as críticas. Tente novamente.");
      }
    } finally {
      if (validacao.current === controle) { validacao.current = null; if (montado.current) setOcupado(""); }
    }
  }
  /** Caminho explícito após falta de memória: mesmo cálculo da prévia, na página (pode deixá-la parada). */
  async function executarCriticasNaPagina() {
    const entrada = entradaValidacao();
    if (!entrada || !juncao.base || lendo || ocupado || validacao.current) return;
    const controle = new AbortController(); validacao.current = controle;
    setOcupado("criticas"); setValidacaoRoa(null); setCiente(false); setErroValidacao("");
    setEtapaValidacao("Executando nesta página. A tela pode ficar parada até terminar…");
    try {
      await new Promise((r) => setTimeout(r, 60)); // deixa o aviso aparecer antes do cálculo
      if (controle.signal.aborted || !montado.current) return;
      usarValidacao(calcularValidacao(entrada));
      setFaltouMemoria(false);
    } catch (erro) {
      if (!controle.signal.aborted && montado.current) setErroValidacao(erro instanceof RangeError ? "Faltou memória também nesta página. Feche outras abas ou use “Processar em partes”." : erro instanceof Error ? erro.message : "Não foi possível executar as críticas. Tente novamente.");
    } finally {
      if (validacao.current === controle) { validacao.current = null; if (montado.current) setOcupado(""); }
    }
  }
  async function baixarEntrega(final: boolean) {
    if (!entregaId || !entregaSelecionada) return;
    setBaixandoEntrega(true);
    try {
      const copia = await prepararEntrega({ data: { id: entregaId, final } });
      const resposta = await fetch(copia.url);
      if (!resposta.ok) throw new Error("Não foi possível baixar o arquivo de layout original.");
      const modelo = new Uint8Array(await resposta.arrayBuffer());
      const base = `${entregaSelecionada.distribuidora}_${entregaSelecionada.referencia}_${entregaSelecionada.tipo_laudo}`.replace(/[^\w-]+/g, "_");
      const inicio = Date.now();
      // A aba grande é lida parte a parte; a divisão e os nomes dos arquivos não mudam.
      const arquivos = await gerarArquivosPorFluxo(modelo, copia.layout, copia.fontes, `${base}_ANEEL_${final ? "FINAL" : "PARCIAL"}`, copia.quadrosFixos ?? ["5A"], { progresso: (feitas, total) => setProgresso({ etapa: "Gerando a planilha Aneel", feitas, total, inicio }), ...(copia.formatosData ? { formatosData: copia.formatosData } : {}) }).catch((e: unknown) => { throw e instanceof Error && /preenchimento salvo/.test(e.message) ? new Error("Não foi possível ler um preenchimento da entrega.") : e; });
      for (const a of arquivos) baixarBytesLayout(a.bytes, a.nome);
      setBaixado(true);
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha ao gerar a planilha.");
    } finally { setBaixandoEntrega(false); setProgresso(null); }
  }

  const relatorioAtual = relatoriosVinculo[`${abaNome}/${frentePorAba[abaNome] ?? 0}`];
  const resumoPasso3 = destino ? resumirConfiguracao(destino, fontes, juncao, mapa, relatorioAtual) : null;
  const trocaBase = sugerirTrocaBase(relatorioAtual, juncao.base);
  function decidirCampo(item: ItemMapa) {
    const proximo = mapa.map(m=>m.codigo===item.codigo ? item : m);
    if (!proximo.some(m=>m.codigo===item.codigo)) proximo.push(item);
    const e = {juncao,mapa:proximo,observacoes,saida:null};
    setMapa(proximo); setSaida(null); setCopiaPronta(null);
    setEstados(x=>({...x,[abaNome]:e})); setEstadosFrentes(x=>({...x,[`${abaNome}/${frentePorAba[abaNome]??0}`]:e}));
  }
  function trocarBase(id: string) {
    if (!destino) return;
    const chave = `${abaNome}/${frentePorAba[abaNome]??0}`;
    basesEscolhidas.current[chave] = id;
    const r = autoVincular(fontes,destino,{juncao:{...juncao,base:id,ligacoes:[]},mapa},0.9,id);
    const e = {juncao:r.juncao,mapa:r.mapa,observacoes:`Base trocada para ${id}. Confira as ligações e o efeito na Prévia.`,saida:null};
    setJuncao(e.juncao); setMapa(e.mapa); setObservacoes(e.observacoes); setSaida(null); setCopiaPronta(null);
    setEstados(x=>({...x,[abaNome]:e})); setEstadosFrentes(x=>({...x,[chave]:e})); setRelatoriosVinculo(x=>({...x,[chave]:r.relatorio}));
  }
  // O memo acima reconhece os perfis antes deste vínculo. Espera os perfis para não inverter a ordem.
  const volumeLote = useMemo(() => avaliarVolumeLote(fontes), [fontes]);
  const volumeBruto = useMemo(() => reduzido?.volume ?? avaliarVolumeLote(fontesLidas), [fontesLidas, reduzido]);
  const frenteLote = destino ? frentePorAba[destino.aba] ?? 0 : 0;
  const chaveLote = { entregaId: entregaId || null, layoutId: layout?.id ?? null, aba: destino?.aba ?? "", frente: frenteLote };
  const loteSalvo = useQuery({ queryKey: ["lote-fracionado", chaveLote], queryFn: () => obterLoteFracionado({ data: chaveLote }), enabled: volumeBruto.excede && !!destino, retry: false });
  const planoNovo = useMemo(() => reduzido ? { plano: reduzido.plano, erro: null } : volumeBruto.excede ? planejarGrupos(fontesLidas) : { plano: null, erro: null }, [volumeBruto.excede, fontesLidas, reduzido]);
  // Retomada: um plano salvo só vale se as mesmas partes voltaram com nome, tamanho e assinatura iguais.
  const planoSalvo = loteSalvo.data && planoNovo.plano && loteSalvo.data.plano.movimento === planoNovo.plano.movimento && loteSalvo.data.plano.grupos.some((g) => g.status !== "aprovado") ? loteSalvo.data : null;
  const planoExibido = lote?.plano ?? (planoSalvo?.plano as PlanoLote | undefined) ?? planoNovo.plano;
  const problemasRetomada = planoSalvo && !lote ? conferirRetomada(planoSalvo.plano as PlanoLote, assinaturas) : [];
  async function marcarGrupo(indice: number, mudanca: Partial<GrupoLote>) {
    if (!lote) return;
    const g = { ...lote.plano.grupos[indice]!, ...mudanca };
    const r = await atualizarGrupoLote({ data: { id: lote.id, revisao: lote.revisao, grupo: g } });
    setLote({ id: lote.id, revisao: r.revisao, plano: { ...lote.plano, grupos: lote.plano.grupos.map((x) => x.indice === indice ? g : x) } });
  }
  function opcoesC1Lote() {
    if (!lote || grupoAtivo == null) return {};
    return ehUltimoGrupo(lote.plano, grupoAtivo) ? { somasC1Anteriores: somasC1Anteriores(lote.plano, grupoAtivo) } : { c1Pendente: true };
  }
  /** Deixa em memória só as partes do movimento deste grupo (recorta ou relê os arquivos da sessão). */
  async function carregarSoOGrupo(plano: PlanoLote, indice: number) {
    const mov = fontesLidas.find((f) => f.id === plano.movimento);
    if (!mov) throw new Error("O movimento do plano não está carregado. Envie os arquivos de novo.");
    const congelado = reduzido ?? { plano: planoNovo.plano ?? plano, volume: volumeBruto };
    let novo: Fonte;
    if (temPartesDoGrupo(fontesLidas, plano, indice)) novo = fontesDoGrupo([mov], plano, indice)[0]!;
    else {
      const g = plano.grupos[indice]!;
      const arquivos = g.partes.map((n) => arquivosSessao.current.get(n));
      const faltam = g.partes.filter((_, i) => !arquivos[i]);
      if (faltam.length) throw new Error(`Para ler o grupo ${indice + 1}, envie de novo: ${faltam.join(", ")}. Nada foi processado.`);
      const lista = arquivos as File[];
      for (const a of lista) {
        const p = plano.partes.find((x) => x.arquivo === a.name);
        if (p?.tamanho != null && p.tamanho !== a.size) throw new Error(`${a.name}: o arquivo mudou (tamanho diferente do plano). Nada foi processado.`);
        if (p?.assinatura && p.assinatura !== await assinaturaArquivo(a)) throw new Error(`${a.name}: o arquivo mudou (conteúdo diferente do plano). Nada foi processado.`);
      }
      // Solta as partes do grupo anterior antes de ler as do novo.
      setFontes((x) => x.map((f) => f.id === mov.id ? { ...mov, linhas: [], linhasExcel: [], partes: [] } : f));
      setLendo(true);
      const controle = new AbortController(); leitura.current = controle;
      try {
        const lidas = await carregarFontes(lista, (i, estado) => { const nome = lista[i]!.name; setArquivosLeitura((l) => l.map((item) => item.nome === nome ? { ...item, ...estado } : item)); }, controle.signal);
        novo = montarMovimentoDoGrupo(mov, lidas, plano, indice);
      } finally { leitura.current = null; setLendo(false); }
    }
    setReduzido(congelado);
    if (colunasManter.current) novo = podarFonte(novo, colunasManter.current);
    setFontes((x) => x.map((f) => f.id === mov.id ? novo : f));
  }
  async function processarGrupo(indice: number) {
    try {
      const pl = (lote?.plano ?? (planoSalvo?.plano as PlanoLote | undefined) ?? planoNovo.plano);
      if (pl) {
        const g = pl.grupos[indice]; const aprovadas = pl.grupos.filter((x) => x.indice < indice).reduce((t, x) => t + x.linhas, 0);
        const limite = (performance as Performance & { memory?: { jsHeapSizeLimit: number } }).memory?.jsHeapSizeLimit ?? null;
        const m = cabeNoNavegador((g?.linhas ?? 0) + pl.fixas, aprovadas, limite);
        if (!m.cabe) throw new Error(`O grupo ${indice + 1} precisa de cerca de ${m.estimadoMB.toLocaleString("pt-BR")} MB e o navegador permite ${m.limiteMB?.toLocaleString("pt-BR")} MB. Feche outras abas ou use um computador com mais memória; nada foi processado.`);
      }
      let atual = lote;
      if (!atual) {
        if (planoSalvo) atual = { id: planoSalvo.id, revisao: planoSalvo.revisao, plano: planoSalvo.plano as PlanoLote };
        else if (planoNovo.plano) {
          const sem = planoNovo.plano.partes.filter((p) => !assinaturas.some((a) => a.arquivo === p.arquivo));
          if (sem.length) throw new Error(`Não foi possível assinar: ${sem.map((p) => p.arquivo).join(", ")}. Envie os arquivos de novo.`);
          const plano: PlanoLote = { ...planoNovo.plano, partes: planoNovo.plano.partes.map((p) => { const a = assinaturas.find((x) => x.arquivo === p.arquivo)!; return { ...p, tamanho: a.tamanho, assinatura: a.assinatura }; }) };
          const r = await criarLoteFracionado({ data: { ...chaveLote, plano } });
          atual = { id: r.id, revisao: r.revisao, plano };
        } else return;
      }
      await carregarSoOGrupo(atual.plano, indice);
      const g = { ...atual.plano.grupos[indice]!, status: "processando" as const, erro: null };
      const r = await atualizarGrupoLote({ data: { id: atual.id, revisao: atual.revisao, grupo: g } });
      setLote({ id: atual.id, revisao: r.revisao, plano: { ...atual.plano, grupos: atual.plano.grupos.map((x) => x.indice === indice ? g : x) } });
      setGrupoAtivo(indice); setSaida(null); setCopiaPronta(null); setBaixado(false); setPasso(1);
      qc.invalidateQueries({ queryKey: ["lote-fracionado"] });
    } catch (e) { avisarErro(e instanceof Error ? e.message : "Não foi possível iniciar o grupo."); }
  }
  const assinaturaPerfis = (perfis.data ?? []).map((p) => `${p.id}:${p.versao}`).join('|');
  // Uma vez por lote: só refaz quando mudam os arquivos, a aba/frente ou a versão dos perfis (não a cada passo ou nova busca).
  const preparacaoLocal = useRef<{fontes:Fonte[]; assinatura:string; perfis:string} | null>(null);
  useEffect(()=>{
    if (!fontes.length || !selecionadas.length || !destino || perfis.isPending || lendo || volumeLote.excede) return;
    const assinatura = `${layout?.id}/${selecionadas.join('|')}/${abaNome}/${JSON.stringify(frentePorAba)}/${destino.colunas.map(c=>c.codigo).join('|')}`;
    const anterior = preparacaoLocal.current;
    if (anterior?.fontes===fontes && anterior.assinatura===assinatura && anterior.perfis===assinaturaPerfis) return;
    // Só tirou colunas não usadas da memória: o vínculo aplicado continua valendo.
    if (podando.current && anterior?.assinatura===assinatura && anterior.perfis===assinaturaPerfis) { podando.current = false; preparacaoLocal.current = {fontes,assinatura,perfis:assinaturaPerfis}; return; }
    preparacaoLocal.current = {fontes,assinatura,perfis:assinaturaPerfis};
    if (!passosOcultos.includes(3)) vincularAbas(fontes);
  },[fontes,selecionadas,abaNome,frentePorAba,layout?.id,destino?.colunas,perfis.isPending,assinaturaPerfis,lendo,volumeLote.excede,passosOcultos.join("|")]);
  const situacoes = situacoesPassos({
    destino: !!destino && !!dist, lendo, arquivos: fontes.length, falhaLeitura: !lendo && arquivosLeitura.some((a) => a.situacao === "Erro" || a.situacao === "Não lido"),
    configuracaoPronta: resumoPasso3?.pronto ?? false, configurados: preenchidas, totalCampos: destino?.colunas.length ?? 0, iaEmAndamento: ocupado === "ia", previa: !!saida && saida === previaExibida,
    resultadoPreparado: !!saida, validando: ocupado === "criticas",
    avisosPrevia: saida ? (saida.semLigacao ? 1 : 0) + (saida.avisos?.length ?? 0) + (saida.semMapeamento?.length ?? 0) : 0,
    criticasExecutadas: !!resultadoRoa, criticasAplicaveis: ehRoa, criticasAlta: resultadoRoa?.achados.filter((a) => a.severidade === "Alta").length ?? 0,
    criticasOutras: (resultadoRoa?.achados.filter((a) => a.severidade !== "Alta").length ?? 0) + (resultadoRoa?.naoExecutadas.length ?? 0), ciente,
    salvando: ocupado === "salvar", aprovado: !!copiaPronta, baixado,
  });
  const limiteMemoria = typeof performance === "undefined" ? undefined : (performance as Performance & { memory?: { jsHeapSizeLimit: number; usedJSHeapSize: number } }).memory;
  const memoriaPerfil = memoriaParaAplicar(fontes.find(f => f.id === perfilReconhecido?.previa.juncao.base)?.linhas.length ?? 0, limiteMemoria?.usedJSHeapSize ?? null, limiteMemoria?.jsHeapSizeLimit ?? null);
  const motivoPerfil = motivoPerfilAutomatico({ roa: destino?.aba === "ROA" && perfilReconhecido?.perfil.nome === "ROA · padrão", reconhecido: perfilReconhecido?.rec.reconhecido ?? false, configurados: perfilReconhecido?.previa.configurados ?? 0, total: perfilReconhecido?.previa.total ?? 0, faltas: perfilReconhecido?.previa.faltas.length ?? 0,
    substitui: !!antigo || mapa.some(m => m.revisado || (temPreenchimento(m) && !m.propostaPerfil && !m.justificativa?.startsWith("Vínculo automático:"))), memoria: memoriaPerfil.cabe });
  const perfilAplicadoAuto = useRef<{ fontes: Fonte[]; assinatura: string } | null>(null);
  useEffect(() => { setMotivoAutomatico(""); }, [fontes, abaNome, frentePorAba]);
  useEffect(() => {
    if (!passosOcultos.includes(3) || !fontes.length || !destino || lendo || ocupado || perfis.isPending || dominios.isPending || volumeLote.excede || motivoPerfil) return;
    const assinatura = `${layout?.id}/${abaNome}/${frentePorAba[abaNome] ?? 0}/${assinaturaPerfis}`;
    const anterior = perfilAplicadoAuto.current;
    if (anterior?.fontes === fontes && anterior.assinatura === assinatura) return;
    if (podando.current && anterior?.assinatura === assinatura) { perfilAplicadoAuto.current = { fontes, assinatura }; return; }
    perfilAplicadoAuto.current = { fontes, assinatura };
    try { if (!aplicarPerfilReconhecido(true)) setMotivoAutomatico("O perfil aplicado deixou decisões pendentes. Confira o Passo 3."); }
    catch { setMotivoAutomatico("Não foi possível aplicar o padrão automaticamente. Confira o Passo 3; arquivos preservados."); }
  }, [passosOcultos.join("|"), fontes, destino, lendo, ocupado, perfis.isPending, dominios.isPending, volumeLote.excede, motivoPerfil, assinaturaPerfis]);
  // Só completa o destino vazio; não substitui uma escolha ou um processamento recuperado.
  useEffect(() => {
    if (!passosOcultos.includes(1) || fontes.length || antigo || !layout || !ctx.distribuidora || !ctx.entregaId || !entregaSelecionada || (abaNome && abaNome !== "ROA")) return;
    if (abas.some(a => a.aba === "ROA") && !selecionadas.includes("ROA")) { setSelecionadas(["ROA"]); abrirAba("ROA"); }
  }, [passosOcultos.join("|"), layout?.id, ctx.distribuidora, ctx.entregaId, entregaSelecionada?.id, fontes.length, abaNome, selecionadas.join("|")]);
  const motivos: Record<number, string> = {};
  if (passosOcultos.includes(1) && (!ctx.distribuidora || !ctx.entregaId || !entregaSelecionada || !destino || destino.aba !== "ROA" || !selecionadas.includes("ROA"))) motivos[1] = "O contexto precisa de empresa, entrega e ROA habilitada e selecionada. Confira o Passo 1.";
  if (passosOcultos.includes(3) && fontes.length && !lendo && !perfis.isPending && !dominios.isPending && (motivoPerfil || motivoAutomatico || volumeLote.excede)) motivos[3] = motivoAutomatico || (volumeLote.excede ? "O volume exige Processar em partes antes de aplicar o perfil." : motivoPerfil);
  if (passosOcultos.includes(6)) {
    if (destino && !destino.colunas.some(c => c.codigo === "TXT_DOC")) motivos[6] = "A aba não possui TXT_DOC. Escolha as chaves no Passo 6.";
    else if ((chavesPorAba[abaNome] ?? []).some(c => c !== "TXT_DOC")) motivos[6] = "Há chaves diferentes já escolhidas. Confira o Passo 6 antes de substituir.";
    else if (motivoSalvar) motivos[6] = motivoSalvar;
    else if (duplicidadeChave || conferencia) motivos[6] = duplicidadeChave || "A complementação exige sua decisão no Passo 6. Nada foi substituído automaticamente.";
  }
  useEffect(() => {
    if (!passosOcultos.includes(6) || !destino?.colunas.some(c => c.codigo === "TXT_DOC") || (chavesPorAba[abaNome] ?? []).length) return;
    setChavesPorAba(x => ({ ...x, [abaNome]: ["TXT_DOC"] }));
  }, [passosOcultos.join("|"), abaNome, destino?.colunas, chavesPorAba]);
  useEffect(() => { if (conferencia && avancarAposSalvar.current) setPasso(5); }, [conferencia]);
  useEffect(() => { setMotivoSalvar(""); }, [saida]);
  const exibidos = indicesPassosExibidos(passosOcultos, Object.keys(motivos).map(Number));
  const permitido = passoVisivel(situacoes, passo);
  const visivel = exibidos.includes(permitido) ? permitido : exibidos.find(i => i >= permitido) ?? exibidos[exibidos.length - 1] ?? 0;
  useEffect(() => { if (passo !== visivel) setPasso(visivel); }, [passo, visivel]);
  useEffect(() => { mudarContexto({ passo: visivel }); }, [visivel]);
  const proximo = vizinhoExibido(exibidos, visivel, 1), anteriorExibido = vizinhoExibido(exibidos, visivel, -1);
  const salvarAoAvancar = visivel === 4 && passosOcultos.includes(6) && !motivos[6];
  const podeAvancar = !ocupado && !lendo && proximo !== undefined && passoLiberado(situacoes, salvarAoAvancar ? 5 : proximo) && !(visivel === 1 && volumeLote.excede);
  async function avancar() {
    if (!podeAvancar || proximo === undefined) return;
    if (salvarAoAvancar) {
      if (salvandoPorClique.current) return;
      salvandoPorClique.current = true; avancarAposSalvar.current = true;
      try { await aprovar(); } finally { salvandoPorClique.current = false; }
    }
    else setPasso(proximo);
  }
  const titulo = (n: number, texto: string) => <div className="mb-3"><h2 className="text-sm font-semibold">Passo {n + 1} · {PASSOS[n]}</h2><p className="mt-1 text-xs text-muted-foreground">{texto}</p><p className="mt-1 text-xs">Situação: <strong>{situacoes[n]}</strong></p></div>;

  const pendenteSessao = fontes.length > 0 || (!!saida && !copiaPronta);
  // Trocar o contexto com arquivos ou alterações não salvas pede confirmação antes de descartar a sessão.
  useEffect(() => {
    definirGuardaTroca((novo) => pendenteSessao && (novo.distribuidora !== ctx.distribuidora || novo.entregaId !== ctx.entregaId) ? `Há ${fontes.length ? `${fontes.length} arquivo(s) carregado(s)` : "alterações"}${saida && !copiaPronta ? " e uma prévia não aprovada" : ""} na Formatação. Trocar o contexto descarta esse trabalho da sessão (nada salvo é alterado). Continuar?` : null);
    return () => definirGuardaTroca(null);
  }, [pendenteSessao, fontes.length, !!saida, !!copiaPronta, ctx.distribuidora, ctx.entregaId]);

  return (
    <div className="workspace-page">
      {dialogoIA}
      <Cabecalho titulo="Formatação para o modelo Aneel" subtitulo="Assistente em 7 passos: escolha a entrega, envie as extrações, revise o DE × PARA, confira a prévia e as críticas, aprove e baixe a cópia do layout." />
      {(fontes.length > 0 || (!!saida && !copiaPronta)) && <div className="mt-2 flex justify-end text-xs"><span role="status" className="ml-auto inline-flex items-center gap-1 rounded-full border border-warning px-2 py-0.5 font-medium text-foreground">● Alterações não salvas{saida && !copiaPronta ? " · prévia não aprovada" : " · arquivos só nesta sessão"}</span></div>}
      {layouts.isError && <p className="text-sm text-destructive">Não foi possível carregar o layout Aneel.</p>}
      {layouts.data && !layout && <p className="text-sm">Nenhum layout atual. Cadastre em <Link to="/layout-aneel" className="underline">Layout Aneel</Link>.</p>}
      {layout && <p className="mt-4 text-xs text-muted-foreground">{entregaSelecionada ? `${abas.length} abas ativas nesta entrega; a seleção administrativa também atualiza suas pendências e conclusão.` : `${abas.length} abas habilitadas para novos preenchimentos.`} <Link to="/configuracao-administrativa" className="text-primary underline">Configuração administrativa</Link></p>}
      {layout && !abas.length && <p role="alert" className="mt-2 text-sm text-destructive">Nenhuma aba habilitada. Habilite uma aba no painel administrativo.</p>}
      <div className="sticky top-0 z-10 mt-4 rounded-md border border-border bg-card p-3 shadow-xs">
        <p className="mb-2 truncate text-xs"><span className="text-muted-foreground">Contexto: </span>{[dist, entregaSelecionada ? `${entregaSelecionada.referencia.split("-").reverse().join("/")} · ${entregaSelecionada.tipo_laudo}` : "Sem entrega", abaNome ? nomeAba(abaNome) : "Aba não escolhida"].filter(Boolean).join(" · ")}</p>
        <PassosFormatacao situacoes={situacoes} atual={visivel} exibidos={exibidos} />
        {Object.entries(motivos).map(([n, motivo]) => <p role="status" key={n} className="mt-2 text-xs text-warning">Passo {n} reexibido · {motivo}</p>)}
      </div>
      {frentes.isError && <p className="mt-3 text-sm text-destructive">Não foi possível conferir as frentes do modelo original. Reabra a Formatação em uma sessão autenticada antes de enviar extrações.</p>}
      {selecionadas.length > 0 && (
        <div role="tablist" aria-label="Aba em edição" className="mt-6 flex flex-wrap gap-1 border-b border-border">
          {selecionadas.map((a) => <button key={a} type="button" role="tab" disabled={lendo || !!ocupado} aria-selected={a === abaNome} onClick={() => a !== abaNome && abrirAba(a)} className={`-mb-px rounded-t-md border px-3 py-1.5 text-xs ${a === abaNome ? "border-border border-b-background bg-background font-medium text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{nomeAba(a)}</button>)}
        </div>
      )}

      <Card className="mt-4 p-4" role="region" aria-label={`Passo ${visivel + 1}: ${PASSOS[visivel]}`}>
      <div className={visivel === 0 ? "" : "hidden"}>
        {titulo(0, "Escolha a distribuidora, a entrega Aneel e as abas de destino. A aba em edição fica nas guias acima.")}
        <div className="flex flex-wrap items-start gap-4">
        {ctx.distribuidora ? <div className="w-full space-y-1.5 text-xs sm:w-64"><span className="block font-medium text-muted-foreground">Distribuidora</span><p aria-label="Distribuidora do contexto" className="flex h-9 items-center rounded-md border border-input bg-muted px-2 text-sm">{dist || ctx.distribuidora}</p></div> : <Selecao label="Distribuidora" valor={dist} onChange={(v) => { setDist(v); setEntregaId(""); setCopiaPronta(null); }} opcoes={opcoesDist} />}
        <label className="w-full space-y-1.5 sm:w-64">
          <span className="block text-xs font-medium text-muted-foreground">Entrega Aneel</span>
          <select aria-label="Entrega Aneel" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={entregaId} disabled={!!ctx.entregaId} title={ctx.entregaId ? "Definida pelo contexto de trabalho; use Trocar no topo." : undefined} onChange={(e) => setEntregaId(e.target.value)}>
            <option value="">Sem entrega</option>
            {entregas.data?.filter((e) => e.distribuidora === dist).map((e) => <option key={e.id} value={e.id}>{rotuloPeriodo(e)}</option>)}
          </select>
        </label>
        </div>
      <Card className="mt-6 p-4">
        <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0">Abas Aneel de destino ({selecionadas.length} selecionadas)</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
        <p className="mb-3 text-xs text-muted-foreground">Selecione pelo menos uma aba antes de enviar os arquivos. O vínculo automático preenche as origens de confiança alta em cada aba selecionada, sem IA. Use Completar com IA somente para os campos ainda pendentes. Cada aba tem seu DE × PARA e sua aprovação. A entrega acumula o preenchimento numa cópia do layout original, sem alterar o modelo.</p>
        {fontes.length > 0 && (
          <div className="mb-3 rounded-md border border-primary/30 bg-primary/5 p-3">
            <p className="text-xs font-medium">Sugestão pelas colunas das planilhas carregadas</p>
            {sugestoes.length ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {sugestoes.map((s) => <span key={s.aba} className="rounded bg-background px-2 py-1 text-xs">{nomeAba(s.aba)} · {Math.round(s.cobertura * 100)}% das colunas</span>)}
                <Button size="sm" variant="outline" onClick={aceitarSugestoes}>Selecionar sugeridas</Button>
              </div>
            ) : <p className="mt-1 text-xs text-muted-foreground">Nenhuma aba com pelo menos 30% das colunas encontradas. Selecione manualmente.</p>}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {abas.map((a) => {
            const on = selecionadas.includes(a.aba);
            return <button key={a.aba} type="button" disabled={lendo || !!ocupado} aria-pressed={on} onClick={() => alternarAba(a.aba)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/50"}`}>{nomeAba(a.aba)}</button>;
          })}
        </div>
      </details></Card>
      </div>
      <div className={visivel === 1 ? "" : "hidden"}>
        {titulo(1, "Envie as extrações. A leitura acontece no navegador; ao terminar, a IA pode propor o DE × PARA após sua confirmação.")}
        <div className="w-full min-w-0 space-y-1.5 sm:w-72">
          <label htmlFor="extracoes-formatacao" className="block text-xs font-medium text-muted-foreground">Extrações (várias)</label>
          <Input id="extracoes-formatacao" aria-describedby="orientacao-txt" type="file" multiple disabled={!selecionadas.some(nome => abas.some(a => a.aba === nome)) || documentosDisponiveis.isPending || documentosDisponiveis.isError || frentes.isPending || frentes.isError || lendo || !!ocupado} accept=".xlsx,.xls,.xlsb,.csv,.txt" className="w-full" onChange={(e) => { escolher(e.target.files); e.target.value = ""; }} />
          <p id="orientacao-txt" className="text-xs text-muted-foreground">{!selecionadas.length && "Selecione ao menos uma aba Aneel antes de enviar arquivos. "}Ao concluir a leitura, a IA propõe o DE × PARA (consome créditos). TXT: cabeçalhos na primeira linha; colunas separadas por tabulação, ponto e vírgula ou vírgula.</p>
        </div>
      {arquivosLeitura.length > 0 && (
        <Card role="region" className="mt-6 p-4" aria-label="Arquivos selecionados" aria-busy={lendo}>
          <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0">Arquivos selecionados ({arquivosLeitura.length})</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
          <p role="status" className="my-2 flex items-center gap-2 text-xs text-muted-foreground">
            {lendo && <Loader2 className="h-4 w-4 animate-spin" />}
            {lendo ? `Lendo arquivos: ${arquivosLeitura.filter((a) => ["Lido", "Ignorado", "Erro"].includes(a.situacao)).length} de ${arquivosLeitura.length} finalizados.` : `Leitura finalizada: ${["Carregado", "Lido", "Ignorado", "Erro", "Não lido"].map((sit) => [sit, arquivosLeitura.filter((a) => a.situacao === sit).length] as const).filter(([, n]) => n > 0).map(([sit, n]) => `${n} ${({ Carregado: "carregado(s)", Lido: "lido(s), aguardando confirmação", Ignorado: "sem registros", Erro: "com erro", "Não lido": "não lido(s)" } as Record<string, string>)[sit]}`).join(", ")}.`}
                      {lendo && <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => { leitura.current?.abort(); leitura.current = null; setLendo(false); setArquivosLeitura((l) => l.map((it) => ["Aguardando", "Lendo", "Lido"].includes(it.situacao) ? { ...it, situacao: "Não lido", detalhe: "Leitura cancelada: nada deste lote foi incluído." } : it)); toast.info("Leitura cancelada. Os arquivos já carregados foram mantidos; envie o lote de novo quando quiser."); }}>Cancelar leitura</Button>}
          </p>
          <ul className="max-h-72 space-y-2 overflow-y-auto" aria-label="Lista de arquivos selecionados">
            {arquivosLeitura.map((arquivo, i) => (
              <li key={`${i}-${arquivo.nome}`} className="rounded-md border border-border p-2 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="min-w-0 break-all font-medium">{arquivo.nome}</span>
                  <span className={arquivo.situacao === "Erro" ? "text-destructive" : "text-muted-foreground"}>{arquivo.situacao} · {(arquivo.tamanho / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB</span>
                </div>
                {arquivo.detalhe && <p className="mt-1 break-words text-muted-foreground">{arquivo.detalhe}</p>}
              </li>
            ))}
          </ul>
          {conferenciaRgo && <ConferenciaRgo conf={conferenciaRgo} />}
          {!lendo && loteIncompleto && <div className="mt-2 grid gap-2 rounded-md border border-destructive/40 p-2 text-xs sm:flex sm:items-center"><p className="min-w-0 text-destructive">Lote incompleto: {arquivosLeitura.filter((a) => a.situacao === "Erro").length} arquivo(s) com erro. Os {loteIncompleto.length} arquivo(s)/origem(ns) lidos ainda não foram incluídos.</p><Button type="button" size="sm" variant="outline" className="shrink-0 sm:ml-auto" onClick={() => { if (window.confirm("Incluir somente os arquivos lidos? O lote está incompleto: os arquivos com erro ficam de fora.")) incluirLido(loteIncompleto); }}>Incluir arquivos lidos</Button></div>}
          {!lendo && !loteIncompleto && arquivosLeitura.some((a) => a.situacao === "Erro" || a.situacao === "Não lido") && <p className="mt-2 text-xs text-destructive">Arquivos com erro não foram incluídos. Corrija-os e envie novamente; as extrações anteriores foram preservadas.</p>}
        </details></Card>
      )}
      </div>
      <div className={visivel === 2 ? "" : "hidden"}>
        {titulo(2, "Revise o que cada campo da cópia do layout recebe. Campos pendentes permanecem vazios.")}
        <div className="mb-3"><SeletorDocumentos processo="formatacao" selecionados={documentos} onChange={setDocumentos} /></div>
        {!destino || !fontes.length ? <p className="text-sm text-muted-foreground">Escolha a aba e envie as extrações nos passos anteriores.</p> : <>
          <p className="text-xs text-muted-foreground">Destino: {nomeAba(destino.aba)} · modelo {layout?.nome}.</p>
          {perfis.isPending ? <Card role="status" className="my-3 border-primary/40 p-4"><p className="text-sm font-semibold text-primary">Carregando a proposta do perfil…</p><p className="mt-1 text-xs text-muted-foreground">Aguarde para conferir o padrão e usar Aplicar e continuar.</p></Card>
            : perfis.isError ? <Card role="region" aria-label="Proposta do perfil indisponível" className="my-3 border-primary/40 p-4"><p role="alert" className="text-sm">Não foi possível carregar a proposta do perfil. Suas extrações e configurações foram preservadas.</p><Button size="sm" variant="outline" className="mt-3" onClick={() => void perfis.refetch()} disabled={perfis.isFetching}>Tentar carregar perfil novamente</Button></Card>
            : perfilReconhecido ? <CartaoPerfilReconhecido perfil={perfilReconhecido.perfil} reconhecimento={perfilReconhecido.rec} previa={perfilReconhecido.previa} onAplicar={() => aplicarPerfilReconhecido()} desabilitado={lendo || !!ocupado || perfis.isFetching} />
            : <Card role="region" aria-label="Proposta do perfil não reconhecida" className="my-3 border-primary/40 p-4"><p className="text-sm font-semibold text-primary">Proposta do perfil</p><p className="mt-1 text-xs text-muted-foreground">{(perfis.data ?? []).some(p => p.aba === destino.aba) ? "O arquivo base de nenhum perfil desta aba foi reconhecido. Confira os nomes das extrações abaixo; nenhum perfil foi aplicado." : "Nenhum perfil disponível para esta aba. Você pode conferir as configurações manualmente ou tentar carregar os perfis novamente."}</p>
              {(perfis.data ?? []).filter(p => p.aba === destino.aba).map(p => <p key={p.id} className="mt-2 text-xs">{p.nome} v{p.versao} · Base esperada: {p.definicao.arquivos.filter(a => a.papel === "base").map(a => a.padraoNome).join(", ")}</p>)}
              <Button size="sm" variant="outline" className="mt-3" onClick={() => void perfis.refetch()} disabled={perfis.isFetching}>Tentar carregar perfil novamente</Button>
            </Card>}
          {(frentes.data?.[destino.aba]?.length ?? 0) > 1 && <label className="my-3 block space-y-2 text-xs"><span>Frente de destino dentro da aba</span><select aria-label="Frente de destino" className={sel} disabled={lendo || !!ocupado} value={frentePorAba[destino.aba] ?? 0} onChange={(e) => abrirFrente(Number(e.target.value))}>{frentes.data?.[destino.aba]?.map((f, i) => <option key={f.nome} value={i}>{f.nome}</option>)}</select><p className="text-muted-foreground">Cada frente tem seu DE × PARA. Aprovar complementa a mesma aba, preservando as outras frentes; contas fixas são localizadas por chave, não pela posição do arquivo.</p></label>}
          <div className="my-3 flex flex-wrap gap-2">{fontes.map((f) => <span key={f.id} className={`rounded px-2 py-1 text-xs ${usadas.has(f.id) ? "bg-primary/10 text-primary" : "bg-muted"}`}>{f.id} · {f.linhas.length} linhas</span>)}</div>
          {resumoPasso3 && <ResumoConfiguracao resumo={resumoPasso3} fontes={fontes} onDecidir={decidirCampo}/>}
          {trocaBase && <Card role="region" aria-label="Conferir base escolhida" className="my-3 space-y-2 p-3"><p className="text-xs">A base atual tem menos registros e uma chave menos completa que {trocaBase.melhor.fonte}. Trocar muda as linhas de origem de {trocaBase.atual.registros.toLocaleString('pt-BR')} para {trocaBase.melhor.registros.toLocaleString('pt-BR')}; filtros e ligações podem reduzir o resultado na Prévia.</p><Button variant="outline" onClick={()=>trocarBase(trocaBase.melhor.fonte)}>Usar {trocaBase.melhor.fonte} como base</Button></Card>}
          <p className="mb-3 text-xs text-muted-foreground">Tabela de linhas: {juncao.base || "Pendente"} · {juncao.ligacoes.length} buscas por chave. Decida as pendências aqui; regras complexas continuam disponíveis no modo avançado.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => vincularAbas(fontes)} disabled={!destino || !fontes.length || lendo || !!ocupado}>Vincular automaticamente</Button>
            <Button variant="outline" onClick={usarUltimo} disabled={!destino || !fontes.length || lendo || !!ocupado}><History className="h-4 w-4" /> Usar último aprovado</Button>
            <Button asChild disabled={lendo || !!ocupado}><Link to="/configuracao-de-para" onClick={() => mudarContexto({ passo: 2 })}>Configurar DE × PARA · modo avançado</Link></Button>
            {!!resumoPasso3?.faltam.length && <Button aria-label="Completar com IA" variant="outline" onClick={sugerirIA} disabled={!destino || !fontes.length || lendo || !!ocupado || documentosDisponiveis.isPending || documentosDisponiveis.isError}>
              {ocupado === "ia" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} <span>Completar com IA</span><span aria-hidden className="text-xs">· {documentos.length} documentos</span>
            </Button>}
          </div>
          {!!resumoPasso3?.faltam.length && <p className="mt-2 text-xs text-muted-foreground">{resumoCustoIA(resumoPasso3.faltam.length,documentos.length)}</p>}
          {relatorioAtual && <details className="mt-3"><summary className="cursor-pointer text-xs text-primary">Ver relatório do vínculo automático</summary><RelatorioAutoVinculo relatorio={{...relatorioAtual,base:juncao.base}} onTrocar={trocarBase} onAceitar={(codigo,fonte,coluna)=>decidirCampo({codigo,origem:{fonte,coluna},revisado:true,justificativa:"Vínculo aceito na conferência do passo 3."})}/></details>}
          {observacoes && <p className="my-3 text-xs text-muted-foreground">{observacoes}</p>}
          <details className="mt-3"><summary className="cursor-pointer text-xs text-primary">Ver configuração completa</summary><div className="overflow-x-auto">
          <Table><TableHeader><TableRow><TableHead>Campo Aneel</TableHead><TableHead>Preenchimento configurado</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader><TableBody>{destino.colunas.map(c=>{const m=mapa.find(x=>x.codigo===c.codigo);return <TableRow key={c.codigo}><TableCell>{c.codigo} · {c.nome}</TableCell><TableCell>{m?.origem ? `${m.origem.fonte} · ${m.origem.coluna}` : descreverItem(m)}{m?.justificativa&&<p className="mt-1 text-xs text-muted-foreground">{m.justificativa}</p>}</TableCell><TableCell>{statusCampo(m,m ? fontesAusentes(m,fontes).length : 0)}</TableCell></TableRow>})}</TableBody></Table>
          </div></details>
        </>}
      </div>
      {progressoIA && visivel <= 2 && <p role="status" className="mt-3 text-sm text-primary">{ocupado === "ia" && <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />}{progressoIA}</p>}
      <div className={visivel === 3 ? "" : "hidden"}>
        {titulo(3, "Gere a prévia se desejar conferir contagens, avisos ou comparar com um PARA esperado. Você pode avançar para Críticas sem gerá-la agora.")}
        <Button variant="outline" onClick={gerar} disabled={!destino || !juncao.base || lendo || !!ocupado}><Table2 className="h-4 w-4" /> Gerar prévia</Button>
        {perfilReconhecido?.perfil.versao === 4 && indicacaoSemValorRoa(`${perfilReconhecido.perfil.nome} v4`, destino?.aba ?? "", "CD_ODI") && <Button className="ml-2" variant="outline" disabled={lendo || !!ocupado} onClick={() => setMapa(atual => atual.map(m => {
          const semValorPrevia = indicacaoSemValorRoa(`${perfilReconhecido.perfil.nome} v4`, destino?.aba ?? "", m.codigo);
          return semValorPrevia ? { ...m, semValorPrevia } : m;
        }))}>Aplicar N/A/Vazio na prévia</Button>}
      {saida && saida === previaExibida && destino && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm text-muted-foreground">
            Prévia: {Math.min(20, saida.linhas.length)} de {saida.linhas.length} linhas.
            {mapa.some(m=>m.semValorSaida)&&<span className="block text-primary">Política N/A/Vazio do perfil · aplicada à prévia e aos novos downloads. Cálculos e críticas usam os valores originais.</span>}
            {mapa.some(m=>m.semValorPrevia)&&<span className="block text-primary">Proposta N/A/Vazio baseada na v4 · somente prévia. Cálculos, críticas, downloads e versões salvas permanecem com os valores originais.</span>}
            {saida.semLigacao > 0 && <span className="text-destructive"> {saida.semLigacao} linhas sem correspondência em alguma planilha ligada.</span>}
            {!!saida.filtradas && <span className="text-muted-foreground"> {saida.filtradas} linhas da base excluídas pelos filtros.</span>}
          </p>
          {saida.resumoLigacoes?.map((r) => <p key={r.fonte} className={`px-3 pb-1 text-xs ${r.naoCasadas ? "text-destructive" : "text-muted-foreground"}`}>Ligação {r.fonte} ({r.colunasFonte.join(" + ")} → {r.colunasBase.join(" + ")}): {r.casadas} casaram, {r.naoCasadas} não casaram.</p>)}
          {saida.chavesLigacao?.map((c) => <p key={`chave-${c.fonte}`} className={`px-3 pb-1 text-xs ${c.repetidas || c.vazias ? "text-destructive" : "text-muted-foreground"}`}>Verificação completa da chave {c.chave} em {c.fonte} ({c.linhas.toLocaleString("pt-BR")} linhas): {c.repetidas || c.vazias ? `${c.repetidas} repetição(ões)${c.exemplos.length ? `, ex.: ${c.exemplos.join("; ")}` : ""}; ${c.vazias} vazia(s)` : "única em todas as linhas"}.</p>)}
          {saida.avisos?.map((aviso) => <p key={aviso} className="px-3 pb-2 text-xs text-destructive">{aviso}</p>)}
          {!!saida.semMapeamento?.length && <div className="px-3 pb-3"><AlertaSemMapeamento itens={saida.semMapeamento} tabelas={dominios.data ?? []} /></div>}
          <Table aria-label="Prévia do resultado">
            <TableHeader><TableRow>{destino.colunas.map((c) => <TableHead key={c.codigo} title={c.nome}>{c.codigo}{(mapa.find(m=>m.codigo===c.codigo)?.semValorSaida ?? mapa.find(m=>m.codigo===c.codigo)?.semValorPrevia)&&<span className="block text-xs font-normal">Sem dado: {(mapa.find(m=>m.codigo===c.codigo)?.semValorSaida ?? mapa.find(m=>m.codigo===c.codigo)?.semValorPrevia)}</span>}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {saida.linhas.slice(0, 20).map((l, i) => <TableRow key={i}>{destino.colunas.map((c) => <TableCell key={c.codigo}>{exibirValor(valorCampoPrevia(destino.aba, mapa.find((m) => m.codigo === c.codigo), l[c.codigo]), mapa.find((m) => m.codigo === c.codigo)?.tipoSaida ?? tipoSugerido(c))}</TableCell>)}</TableRow>)}
            </TableBody>
          </Table>
        </Card>
      )}
        {destino && fontes.length > 0 && <Card className="mt-6 p-4"><h3 className="mb-3 text-sm font-semibold">Comparação com gabarito · acerto por campo</h3><ExemploPara destino={destino} atuais={fontes} mapa={mapa} juncao={juncao} dominios={dominios.data ?? []} /></Card>}
      </div>
      <div className={visivel === 4 ? "" : "hidden"}>
        {titulo(4, ehRoa ? "Execute as críticas sobre todas as linhas em segundo plano, sem gerar a prévia visual. Os arquivos auxiliares ficam no navegador." : "Esta aba não tem críticas determinísticas próprias aqui. Prepare os dados em segundo plano para aprovação; as conferências completas rodam na Análise após aprovar.")}
        {ehRoa && destino && <>
          <CriticasRoa layoutId={layout?.id ?? null} aba={destino.aba} colunas={destino.colunas.map((c) => c.codigo)} resultado={resultadoRoa} mostrarConciliacao={false} fontes={fontes} arquivosIgnorados={arquivosLeitura.filter(a => a.situacao === "Ignorado" && !fontes.some(f => f.arquivo === a.nome)).map(a => a.nome)} onChange={(op) => setOpRoa(op)} />
          {resultadoRoa && saida && <div className="mt-3 space-y-2 text-xs">
            <ConsultaCriticasRoa resultado={resultadoRoa} contexto={{ contexto: `${dist} · ${entregaSelecionada?.referencia ?? "Sem entrega"} · ${destino.aba}`, linhas: saida.linhas }} />
            {resultadoRoa.achados.some((a) => a.severidade === "Alta") && !ciente && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs"><p><strong>Bloqueado · Causa:</strong> {resultadoRoa.achados.filter((a) => a.severidade === "Alta").length} crítica(s) de severidade alta no resultado.</p><p><strong>O que fazer:</strong> corrija a configuração (passo 3) e execute as críticas novamente, ou revise as críticas e marque a confirmação abaixo para prosseguir. O resultado e os arquivos foram mantidos.</p></div>}
            {resultadoRoa.achados.some((a) => a.severidade === "Alta") && <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} /> Revisei as críticas de severidade alta e quero prosseguir para a aprovação</label>}
          </div>}
        </>}
        <div className="mt-3 space-y-3">
          <p className="text-sm text-muted-foreground">A prévia visual é opcional. Esta ação prepara os dados e valida em segundo plano, sem aprovar nem salvar automaticamente.</p>
          <Button onClick={executarCriticas} disabled={!destino || !juncao.base || lendo || !!ocupado}>{ocupado === "criticas" && <Loader2 className="h-4 w-4 animate-spin" />}{ehRoa ? "Executar críticas" : "Preparar dados para aprovação"}</Button>
          {etapaValidacao && !erroValidacao && <p role="status" aria-live="polite" className="text-sm text-primary">{etapaValidacao}</p>}
          {erroValidacao && !faltouMemoria && <p role="alert" className="text-sm text-destructive">{erroValidacao} Os arquivos e configurações foram preservados; tente novamente pelo botão acima.</p>}
          {faltouMemoria && <div role="alert" aria-label="Memória insuficiente para as críticas" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            {erroValidacao && <p className="text-destructive">{erroValidacao}</p>}
            <p>Os arquivos e configurações foram preservados. Você pode executar nesta página: o cálculo e o resultado são os mesmos, mas <strong>a tela pode ficar parada até terminar</strong>. Nada é aprovado nem salvo automaticamente.</p>
            {paginaArriscada && <p className="font-medium text-destructive">Atenção: pela estimativa, também pode faltar memória nesta página e a aba pode fechar, perdendo os arquivos carregados. Para este volume, prefira “Processar em partes”.</p>}
            <Button variant="outline" onClick={executarCriticasNaPagina} disabled={!destino || !juncao.base || lendo || !!ocupado}>{ehRoa ? "Executar críticas nesta página" : "Preparar dados nesta página"}</Button>
          </div>}
        </div>
      </div>
      <div className={visivel === 5 ? "" : "hidden"}>
        {titulo(5, "Confira o resumo e aprove. O processamento é salvo com histórico e a cópia do layout é preparada.")}
        {destino && <div className="space-y-3">
          {!saida && <p className="text-sm text-muted-foreground">Prepare o resultado no passo 5 antes de aprovar. A prévia visual é opcional.</p>}
          {saida && <ul className="space-y-1 text-xs">
            <li>Aba: {nomeAba(destino.aba)} · Distribuidora: {dist} · Entrega: {entregaSelecionada ? `${entregaSelecionada.referencia} · ${entregaSelecionada.tipo_laudo}` : "Sem entrega"}</li>
            <li>Linhas: {saida.linhas.length} · Campos configurados: {preenchidas} de {destino.colunas.length} · Arquivos: {fontes.length}</li>
            <li>Avisos da prévia: {(saida.avisos?.length ?? 0) + (saida.semLigacao ? 1 : 0)} · Valores sem mapeamento: {saida.semMapeamento?.length ?? 0}{resultadoRoa ? ` · Críticas: ${resultadoRoa.achados.length}` : ""}</li>
          </ul>}
          {entregaId && <label className="m-3 block space-y-2 text-xs"><span>Chaves Aneel para complementar a aba (combinação única)</span><select aria-label="Chaves Aneel para complementar" multiple className={sel} value={chavesPorAba[destino.aba] ?? []} onChange={(e) => setChavesPorAba({ ...chavesPorAba, [destino.aba]: [...e.target.selectedOptions].map((o) => o.value) })}>{destino.colunas.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nome}</option>)}</select><p className="text-muted-foreground">Ao complementar uma aba já aprovada, use as mesmas chaves. Valores existentes e linhas anteriores são preservados; conflitos impedem o salvamento.</p></label>}
          {saida && entregaId && duplicidadeChave && <p role="alert" className="mx-3 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs">{duplicidadeChave}</p>}
          {conferencia && <ConferenciaComplemento conferencia={conferencia} ocupado={!!ocupado} onConfirmar={confirmarConferencia} onCancelar={() => setConferencia(null)} />}
          <Button onClick={aprovar} disabled={!saida || lendo || !!ocupado || (ehRoa && (!resultadoRoa || (resultadoRoa.achados.some(a => a.severidade === "Alta") && !ciente))) || !!duplicidadeChave || !!conferencia?.envio}>
            {ocupado === "salvar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Aprovar e salvar
          </Button>
        </div>}
      </div>
      <div className={visivel === 6 ? "" : "hidden"}>
        {titulo(6, "Baixe a cópia do layout: parcial (o que já foi aprovado) ou final (exige cobertura completa ou justificativas aprovadas).")}
        <div className="flex flex-wrap gap-2">
          {copiaPronta && <Button onClick={() => { copiaPronta(); setBaixado(true); }}>Baixar cópia do layout</Button>}
          {entregaId && <Button variant="outline" disabled={baixandoEntrega} onClick={() => baixarEntrega(false)}>Baixar entrega parcial</Button>}
          {entregaId && <Button variant="outline" disabled={baixandoEntrega} onClick={() => baixarEntrega(true)}>Baixar entrega final</Button>}
        </div>
        {layout && <p className="mt-3 text-xs"><Link to="/configuracao-administrativa" search={{ layout: layout.id }} className="text-muted-foreground underline hover:text-primary">Configurar linhas fixas do modelo</Link></p>}
      </div>
      {progresso && <div className="mt-3"><BarraProgresso p={progresso} /></div>}
      {volumeBruto.excede && (visivel === 1 || visivel === PASSOS.length - 1 || grupoAtivo != null) && <ProgressoLote plano={planoExibido} salvo={!!lote || !!planoSalvo} ativo={grupoAtivo} problemas={problemasRetomada} erroPlano={planoNovo.erro} ocupado={!!ocupado || lendo || (grupoAtivo != null && !copiaPronta && lote?.plano.grupos[grupoAtivo]?.status !== "erro")} onProcessar={processarGrupo} />}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button variant="outline" disabled={anteriorExibido === undefined || !!ocupado} onClick={() => { if (anteriorExibido !== undefined) setPasso(anteriorExibido); }}>Voltar</Button>
        {visivel === PASSOS.length - 1 && <Button asChild><Link to="/analise" search={ultimoSalvo ? { processamento: ultimoSalvo } : {}} title="Abrir a Análise de planilhas sem concluir a entrega automaticamente">Finalizar formatação</Link></Button>}
        {proximo !== undefined && <Button disabled={!podeAvancar} onClick={() => void avancar()} title={podeAvancar ? undefined : "Conclua este passo para liberar o seguinte"}>{salvarAoAvancar ? "Aprovar, salvar e avançar" : visivel===2 && proximo===3 ? "Continuar para a Prévia" : `Avançar: ${PASSOS[proximo]}`}</Button>}
        {visivel===1 && volumeLote.excede && <p role="alert" className="max-w-xl text-xs text-destructive">{volumeLote.mensagem}{planoNovo.plano ? " Use Processar em partes abaixo." : ""}</p>}
        {visivel===2 && !resumoPasso3?.pronto && <p role="status" className="max-w-xl text-xs text-muted-foreground">{!resumoPasso3?.baseValida ? "Falta selecionar uma base com registros. " : ""}{!!resumoPasso3?.faltam.length && `Vincule ou justifique o vazio de: ${resumoPasso3.faltam.map(c=>c.codigo).join(', ')}.`}</p>}
      </div>
      </Card>


      <Card className="mt-6 overflow-x-auto p-2">
        <details className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary p-3"><span className="min-w-0">Processamentos gerados ({processamentos.data?.length ?? 0})</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
        {processamentos.isError && <p className="p-3 text-sm text-destructive">Não foi possível carregar os processamentos.</p>}
        {processamentos.data && !processamentos.data.length && <p className="p-3 text-sm text-muted-foreground">Nenhum processamento ainda.</p>}
        {!!processamentos.data?.length && (
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Aba</TableHead><TableHead>Linhas</TableHead><TableHead>Arquivos</TableHead><TableHead>Por</TableHead><TableHead>Data</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {processamentos.data.map((p) => (
                <TableRow key={p.id}><TableCell>{p.nome}</TableCell><TableCell>{nomeAba(p.aba)}</TableCell><TableCell>{p.linhas}</TableCell><TableCell className="text-xs">{p.arquivos.join(", ")}</TableCell><TableCell>{p.criado_por ?? "—"}</TableCell><TableCell>{new Date(p.created_at).toLocaleString("pt-BR")}</TableCell><TableCell><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={carregandoAntigo || lendo || !!ocupado || !fontes.length || !layout} onClick={() => carregarSoConfiguracoes(p.id, p.aba)}>Carregar só configurações</Button><ExcluirProcessamento id={p.id} nome={p.nome} disabled={carregandoAntigo || lendo || !!ocupado} /></div></TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </details></Card>
      {antigo && (
        <Card className="mt-6 overflow-x-auto p-4" role="region" aria-label="Processamento antigo em revisão">
          <p className="text-sm font-medium">Processamento antigo · {antigo.nome}</p>
          <p className="my-2 text-xs text-muted-foreground">{nomeAba(antigo.destino.aba)} · {antigo.layoutNome} · {antigo.linhas.length} linhas. Resultado salvo; arquivos originais precisam ser reenviados. Nenhum registro será sobrescrito.</p>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => baixarAneel(antigo.destino, antigo.linhas, `Processamento_${antigo.id}_ANEEL.xlsx`, politicaDoMapa(antigo.mapa))}>Baixar resultado salvo</Button>
            <Button disabled={!fontes.length || lendo || !!ocupado} onClick={reaproveitarAntigo}>Reaproveitar configurações</Button>
            <Button variant="ghost" onClick={() => setAntigo(null)}>Fechar revisão</Button>
          </div>
          <p className="text-xs">Base: {antigo.juncao.base || "Sem junção registrada"}</p>
          {antigo.juncao.ligacoes.map((l, i) => <p key={i} className="text-xs">{l.fonte}: {paresLigacao(l).map(p=>p[1]).join(" + ")} → {paresLigacao(l).map(p=>p[0]).join(" + ")}</p>)}
          <details className="my-3"><summary className="cursor-pointer text-sm">Mapeamento salvo ({antigo.mapa.length} colunas)</summary>
            {antigo.mapa.map((m) => <p key={m.codigo} className="text-xs">{m.codigo}: {m.calculo ? descreverCalculo(m.calculo) : m.origem ? `${m.origem.fonte} · ${m.origem.coluna}` : "Sem origem"}</p>)}
          </details>
          <p className="my-2 text-xs text-muted-foreground">Prévia do resultado salvo: {Math.min(20, antigo.linhas.length)} de {antigo.linhas.length} linhas.</p>
          <Table><TableHeader><TableRow>{antigo.destino.colunas.map((c) => <TableHead key={c.codigo} title={c.nome}>{c.codigo}{antigo.mapa.find(m=>m.codigo===c.codigo)?.semValorSaida&&<span className="block text-xs font-normal">Sem dado: {antigo.mapa.find(m=>m.codigo===c.codigo)?.semValorSaida}</span>}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{antigo.linhas.slice(0, 20).map((linha, i) => <TableRow key={i}>{antigo.destino.colunas.map((c) => <TableCell key={c.codigo}>{exibirValor(valorCampoPrevia(antigo.destino.aba, antigo.mapa.find(m=>m.codigo===c.codigo), linha[c.codigo]), tipoSugerido(c))}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

