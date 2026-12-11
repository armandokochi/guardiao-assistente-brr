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
import { listarEntregas, prepararCopiaEntrega } from "@/lib/entregas.functions";
import { carregarConfiguracoesProcessamento, carregarProcessamentoAntigo, configurarQuadrosFixos, listarFrentesLayout, linkLayout, listarLayouts, listarProcessamentos, salvarProcessamento, sugerirMapeamentoIA, ultimoMapeamento } from "@/lib/formatacao.functions";

export const Route = createFileRoute("/formatacao")({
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
  component: Formatacao,
});

import { preencherLayout, baixarBytesLayout } from "@/lib/preencher-layout";

const SEP = "|||";
const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";

function Formatacao() {
  const qc = useQueryClient();
  const listarL = useServerFn(listarLayouts);
  const listarP = useServerFn(listarProcessamentos);
  const sugerir = useServerFn(sugerirMapeamentoIA);
  const ultimo = useServerFn(ultimoMapeamento);
  const salvar = useServerFn(salvarProcessamento);
  const listarE = useServerFn(listarEntregas);
  const prepararEntrega = useServerFn(prepararCopiaEntrega);
  const obterLayout = useServerFn(linkLayout);
  const [chavesPorAba, setChavesPorAba] = useState<Record<string, string[]>>({});
  const [copiaPronta, setCopiaPronta] = useState<(() => void) | null>(null);
  const recuperar = useServerFn(carregarProcessamentoAntigo);
  const recuperarConfiguracoes = useServerFn(carregarConfiguracoesProcessamento);
  const [antigo, setAntigo] = useState<Awaited<ReturnType<typeof carregarProcessamentoAntigo>> | null>(null);
  const [carregandoAntigo, setCarregandoAntigo] = useState(false);
  const entregas = useQuery({ queryKey: ["entregas-aneel"], queryFn: () => listarE(), retry: false });
  const [entregaId, setEntregaId] = useState("");
  const layouts = useQuery({ queryKey: ["layouts-aneel"], queryFn: () => listarL(), retry: false });
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false });
  const entregaSelecionada = entregas.data?.find((e) => e.id === entregaId);
  const layout = entregaSelecionada?.layout_id ? layouts.data?.find((l) => l.id === entregaSelecionada.layout_id) : layouts.data?.find((l) => l.atual);
  const configurarFixos = useServerFn(configurarQuadrosFixos);
  const obterFrentes = useServerFn(listarFrentesLayout);
  const frentes = useQuery({ queryKey: ["frentes-layout", layout?.id], queryFn: () => obterFrentes({ data: { id: layout!.id } }), enabled: !!layout, retry: false });
  const [frentePorAba, setFrentePorAba] = useState<Record<string, number>>({});
  const fixos = useMutation({ mutationFn: (quadros: string[]) => configurarFixos({ data: { id: layout!.id, quadros } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["layouts-aneel"] }); setCopiaPronta(null); toast.success("Linhas fixas do modelo atualizadas."); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Falha ao salvar linhas fixas.") });
  const abas = layout?.estrutura.filter((a) => a.colunas.length) ?? [];
  const [abaNome, setAbaNome] = useState("");
  const destinoBase = abas.find((a) => a.aba === abaNome);
  const frenteAtual = frentes.data?.[abaNome]?.[frentePorAba[abaNome] ?? 0];
  const destino = destinoBase && frenteAtual ? { ...destinoBase, colunas: frenteAtual.colunas } : destinoBase;
  const estruturaModelo = layout?.estrutura.map((a) => ({ ...a, colunas: frentes.data?.[a.aba]?.[0]?.colunas ?? a.colunas })) ?? [];
  const [selecionadas, setSelecionadas] = useState<string[]>([]);

  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState("");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) setDist(opcoesDist[0]); }, [opcoesDist.join("|")]);

  const [fontes, setFontes] = useState<Fonte[]>([]);
  const [arquivosLeitura, setArquivosLeitura] = useState<ArquivoLeitura[]>([]);
  const [lendo, setLendo] = useState(false);
  const leitura = useRef<AbortController | null>(null);
  useEffect(() => () => { leitura.current?.abort(); }, []);
  const documentosDisponiveis = useDocumentos();
  const [selecaoDocumentos, setDocumentos] = useState<string[] | null>(null);
  const documentos = selecaoDocumentos ?? (documentosDisponiveis.data ?? []).map((d) => d.id);
  const [juncao, setJuncao] = useState<Juncao>({ base: "", ligacoes: [] });
  const [mapa, setMapa] = useState<ItemMapa[]>([]);
  const [observacoes, setObservacoes] = useState("");
  const [progressoIA, setProgressoIA] = useState("");
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const [ocupado, setOcupado] = useState<"" | "ia" | "salvar">("");
  const [saida, setSaida] = useState<{ linhas: Linha[]; semLigacao: number; avisos?: string[] } | null>(null);

  type Estado = { juncao: Juncao; mapa: ItemMapa[]; observacoes: string; saida: { linhas: Linha[]; semLigacao: number; avisos?: string[] } | null };
  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const [estadosFrentes, setEstadosFrentes] = useState<Record<string, Estado>>({});
  function abrirFrente(indice: number) {
    const guardados = { ...estadosFrentes, [`${abaNome}/${frentePorAba[abaNome] ?? 0}`]: { juncao, mapa, observacoes, saida } };
    setEstadosFrentes(guardados); setFrentePorAba({ ...frentePorAba, [abaNome]: indice });
    const e = guardados[`${abaNome}/${indice}`];
    setJuncao(e ? ajustarJuncao(e.juncao, fontes) : { base: fontes[0]?.id ?? "", ligacoes: [] });
    const proxima = destinoBase ? { ...destinoBase, colunas: frentes.data?.[abaNome]?.[indice]?.colunas ?? destinoBase.colunas } : null;
    setMapa(proxima ? validarMapa(e?.mapa ?? [], fontes, proxima) : []); setSaida(e?.saida ?? null); setObservacoes(e?.observacoes ?? "Frente diferente: use Sugerir com IA para propor seu DE × PARA com os documentos."); setCopiaPronta(null); setChavesPorAba({ ...chavesPorAba, [abaNome]: [] });
  }
  const sugestoes = useMemo(() => sugerirAbas(fontes, abas), [fontes, layout?.id]);

  /** Guarda o trabalho da guia atual e abre outra aba de destino. */
  function abrirAba(nova: string, lista = fontes) {
    const guardados = abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : estados;
    setEstados(guardados);
    const d = abas.find((a) => a.aba === nova);
    const e = guardados[nova];
    setAbaNome(nova);
    setJuncao(e ? ajustarJuncao(e.juncao, lista) : { base: lista[0]?.id ?? "", ligacoes: [] });
    setMapa(d ? validarMapa(e?.mapa ?? [], lista, d) : []);
    setObservacoes(e?.observacoes ?? "");
    setSaida(e?.saida ?? null);
  }

  function alternarAba(aba: string) {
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

  async function escolher(files: FileList | null) {
    if (!files?.length || leitura.current || ocupado) return;
    if (!selecionadas.length) { toast.error("Selecione pelo menos uma aba Aneel de destino antes de enviar as extrações."); return; }
    const arquivos = [...files];
    const controle = new AbortController();
    leitura.current = controle;
    setLendo(true);
    setArquivosLeitura(arquivos.map((arquivo) => ({ nome: arquivo.name, tamanho: arquivo.size, situacao: "Aguardando", detalhe: "" })));
    try {
      const novas = await carregarFontes(arquivos, (indice, estado) => {
        if (controle.signal.aborted) return;
        setArquivosLeitura((lista) => lista.map((item, i) => i === indice ? { ...item, ...estado } : item));
        if (estado.situacao === "Ignorado") toast.info(`Arquivo "${arquivos[indice]?.name}" ignorado: sem registros de dados (vazio ou só com cabeçalho).`);
      }, controle.signal);
      if (controle.signal.aborted) return;
      setArquivosLeitura((lista) => lista.map((item) => item.situacao === "Lido" ? { ...item, situacao: "Carregado" } : item));
      if (!novas.length) return;
      const todas = [...fontes.filter((f) => !novas.some((n) => n.id === f.id)), ...novas];
      setFontes(todas);
      setJuncao((j) => ({ ...j, base: j.base || todas[0]?.id || "" }));
      if (destino) setMapa((m) => validarMapa(m, todas, destino));
      setSaida(null);
      await proporAbas(todas, true);
    } catch (e) {
      if (controle.signal.aborted) return;
      setArquivosLeitura((lista) => lista.map((item) => item.situacao === "Aguardando" || item.situacao === "Lendo"
        ? { ...item, situacao: "Não lido", detalhe: "Lote interrompido por falha de leitura." }
        : item.situacao === "Lido" ? { ...item, detalhe: `${item.detalhe} · Não incluído: corrija o erro e reenvie o lote.` } : item));
      toast.error(e instanceof Error ? e.message : "Não foi possível ler um dos arquivos.");
    } finally {
      leitura.current = null;
      if (!controle.signal.aborted) setLendo(false);
    }
  }

  async function carregarAntigo(id: string) {
    if ((fontes.length || saida || selecionadas.length || antigo) && !window.confirm("Carregar este processamento para revisão? O resultado em revisão será substituído; suas extrações atuais serão preservadas.")) return;
    setCarregandoAntigo(true);
    try { setAntigo(await recuperar({ data: { id } })); }
    catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível recuperar o processamento."); }
    finally { setCarregandoAntigo(false); }
  }

  async function carregarSoConfiguracoes(id: string, aba: string) {
    const atual = abas.find((a) => a.aba === aba);
    if (!atual) { toast.error("Esta aba não existe no layout atual. Confira o Layout Aneel antes de continuar."); return; }
    if (!fontes.length) { toast.error("Envie as extrações antes de carregar as configurações."); return; }
    const existente = aba === abaNome ? { mapa, juncao, saida } : estados[aba];
    if (existente && (existente.mapa.some(temPreenchimento) || existente.juncao.ligacoes.length || existente.saida) && !window.confirm(`Substituir as configurações da aba "${nomeAba(aba)}"? A prévia desta aba será limpa; as outras abas e o processamento antigo serão preservados.`)) return;
    setCarregandoAntigo(true);
    try {
      const anterior = await recuperarConfiguracoes({ data: { id } });
      if (anterior.aba !== aba) throw new Error("As configurações recuperadas não correspondem à aba escolhida.");
      const config = reaproveitarConfiguracoes(anterior, fontes, atual);
      setEstados(abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : estados);
      setSelecionadas((lista) => lista.includes(aba) ? lista : [...lista, aba]);
      setAbaNome(aba); setJuncao(config.juncao); setMapa(config.mapa.map((m) => ({ ...m, revisado: true }))); setSaida(null);
      setObservacoes(`Configurações reaproveitadas de "${anterior.nome}". Revise todas as origens e ligações antes de aprovar.`);
      toast.success("Configurações carregadas na aba atual. Revise e gere uma nova prévia.");
    } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível carregar as configurações."); }
    finally { setCarregandoAntigo(false); }
  }

  function reaproveitarAntigo() {
    if (!antigo) return;
    const atual = abas.find((a) => a.aba === antigo.destino.aba);
    if (!atual) { toast.error("Esta aba não existe no layout atual. Confira o Layout Aneel antes de continuar."); return; }
    if ((mapa.some(temPreenchimento) || saida || selecionadas.length) && !window.confirm("Substituir o trabalho atual da Formatação pelas configurações deste processamento? O registro antigo não será alterado.")) return;
    try {
      const config = reaproveitarConfiguracoes(antigo, fontes, atual);
      setSelecionadas([atual.aba]); setAbaNome(atual.aba); setEstados({});
      setJuncao(config.juncao); setMapa(config.mapa.map((m) => ({ ...m, revisado: true }))); setSaida(null);
      setObservacoes(`Configurações reaproveitadas de "${antigo.nome}". Revise todas as origens e ligações antes de aprovar.`);
      toast.success("Configurações reaproveitadas. Revise o mapeamento e gere uma nova prévia.");
    } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Falha ao reaproveitar configurações."); }
  }

  async function proporAbas(lista: Fonte[], automatico: boolean) {
    if (!lista.length || !selecionadas.length) return;
    const anteriores: Record<string, Estado> = abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : { ...estados };
    const guardados: Record<string, Estado> = Object.fromEntries(Object.entries(anteriores).map(([nome, e]) => {
      const d = abas.find((a) => a.aba === nome);
      return [nome, { ...e, juncao: ajustarJuncao(e.juncao, lista), mapa: d ? validarMapa(e.mapa, lista, d) : e.mapa, saida: automatico ? null : e.saida }];
    }));
    if (!automatico && Object.values(guardados).some((e) => e.mapa.some((m) => m.revisado)) && !window.confirm("Gerar novas propostas para as abas selecionadas? Campos revisados serão preservados. As prévias serão limpas.")) return;
    if (automatico) setEstados(guardados);
    setOcupado("ia");
    try {
      const resumo = resumirFontes(lista);
      for (const [indice, nome] of selecionadas.entries()) {
        const baseDestino = abas.find((a) => a.aba === nome);
        const infoFrente = frentes.data?.[nome]?.[frentePorAba[nome] ?? 0];
        const d = baseDestino && infoFrente ? { ...baseDestino, colunas: infoFrente.colunas } : baseDestino;
        if (!d) continue;
        setProgressoIA(`Propondo DE × PARA: ${indice + 1} de ${selecionadas.length} · ${nomeAba(nome)}`);
        try {
          const r = await sugerir({ data: { destino: infoFrente && infoFrente.nome !== "Principal" ? { ...d, titulo: `${d.titulo} — ${infoFrente.nome}` } : d, documentos, fontes: resumo, ...(layout ? { layoutId: layout.id } : {}), distribuidora: dist } });
          if (!montado.current) return;
          const anterior = guardados[nome];
          const revisados = validarMapa(anterior?.mapa ?? [], lista, d).filter((m) => m.revisado);
          const novoMapa = validarMapa(r.mapa, lista, d).map((m) => revisados.find((a) => a.codigo === m.codigo) ?? { ...m, revisado: false });
          let novaJuncao: Juncao = revisados.length && anterior ? ajustarJuncao(anterior.juncao, lista) : r.juncao.base ? ajustarJuncao(r.juncao, lista) : { base: "", ligacoes: [] };
          if (revisados.length && anterior && novaJuncao.base === r.juncao.base) {
            const novasLigacoes = ajustarJuncao(r.juncao, lista).ligacoes.filter((l) => !novaJuncao.ligacoes.some((a) => a.fonte === l.fonte));
            novaJuncao = { ...novaJuncao, ligacoes: [...novaJuncao.ligacoes, ...novasLigacoes] };
          }
          guardados[nome] = { juncao: novaJuncao, mapa: novoMapa, observacoes: `${r.observacoes}${revisados.length ? " Campos revisados preservados; confira a ligação com as novas fontes." : ""}`, saida: null };
          setEstados({ ...guardados });
          if (nome === abaNome) { setJuncao(novaJuncao); setMapa(novoMapa); setObservacoes(guardados[nome]!.observacoes); setSaida(null); }
        } catch (e) {
          if (!montado.current) return;
          toast.error(`${nomeAba(nome)}: ${e instanceof Error ? e.message : "Falha na sugestão."} Os arquivos foram preservados. Use Sugerir com IA para tentar novamente.`);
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
      const r = await ultimo({ data: { aba: destino.aba } });
      if (!r) { toast.info("Ainda não há mapeamento aprovado para esta aba."); return; }
      setMapa(reaproveitarMapa(r.mapa, fontes, destino).map((m) => ({ ...m, revisado: true })));
      setJuncao(ajustarJuncao(r.juncao, fontes));
      setObservacoes(`Mapeamento reaproveitado de "${r.nome}" (${new Date(r.created_at).toLocaleDateString("pt-BR")}).`);
      setSaida(null);
    } catch {
      toast.error("Não foi possível ler o último mapeamento.");
    }
  }

  function gerar() {
    if (!destino) return;
    try { setSaida(consolidar(fontes, juncao, mapa, destino)); } catch (e) { toast.error(e instanceof Error ? e.message : "Falha na junção."); }
  }

  async function aprovar() {
    if (!destino || !saida) return;
    setCopiaPronta(null);
    setOcupado("salvar");
    const nome = `${destino.aba} - ${dist} - ${new Date().toLocaleDateString("pt-BR")}`;
    try {
      const salvo = await salvar({ data: { layoutId: layout?.id ?? null, entregaId: entregaId || null, aba: destino.aba, frente: frentePorAba[destino.aba] ?? 0, distribuidora: dist, nome, arquivos: [...new Set(fontes.map((f) => f.arquivo))], juncao, mapa, chaves: chavesPorAba[destino.aba] ?? [], linhas: saida.linhas.length, dados: JSON.stringify(saida.linhas) } });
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
      if (preparado) for (const fonte of preparado.fontes) {
        const resposta = await fetch(fonte.url);
        if (!resposta.ok) throw new Error("O preenchimento foi salvo, mas um resultado da entrega não pôde ser baixado.");
        dados[fonte.aba] = await resposta.json();
      } else {
        const resultado = await recuperar({ data: { id: salvo.id } });
        dados[destino.aba] = resultado.linhas;
      }
      const bytes = preencherLayout(modelo, preparado?.layout ?? estruturaModelo, dados, preparado?.quadrosFixos ?? layout?.quadros_fixos ?? ["5A"]);
      const baixar = () => baixarBytesLayout(bytes, `${nome.replace(/[^\w-]+/g, "_")}_ANEEL.xlsx`);
      setCopiaPronta(() => baixar);
      qc.invalidateQueries({ queryKey: ["processamentos-aneel"] });
      qc.invalidateQueries({ queryKey: ["entrega"] });
      qc.invalidateQueries({ queryKey: ["entregas-aneel"] });
      toast.success("Preenchimento aprovado e salvo. A cópia do layout está pronta para baixar e a entrega foi atualizada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setOcupado("");
    }
  }

  const usadas = useMemo(() => new Set(mapa.flatMap((m) => m.calculo ? m.calculo.operandos.flatMap((o) => "fonte" in o ? [o.fonte] : []) : m.origem ? [m.origem.fonte] : [])), [mapa]);
  const outras = fontes.filter((f) => f.id !== juncao.base);
  const base = fontes.find((f) => f.id === juncao.base);
  const preenchidas = mapa.filter(temPreenchimento).length;

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Formatação para o modelo Aneel" subtitulo="Selecione as abas Aneel, envie as extrações e revise o DE × PARA proposto pela IA com documentos e histórico aprovado. Gere a prévia e aprove." />
      {layouts.isError && <p className="text-sm text-destructive">Não foi possível carregar o layout Aneel.</p>}
      {layouts.data && !layout && <p className="text-sm">Nenhum layout atual. Cadastre em <Link to="/layout-aneel" className="underline">Layout Aneel</Link>.</p>}

      <Card className="mt-6 p-4">
        <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0">Abas Aneel de destino ({selecionadas.length} selecionadas)</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
        <p className="mb-3 text-xs text-muted-foreground">Selecione pelo menos uma aba antes de enviar os arquivos. A IA propõe o preenchimento de cada aba selecionada. Cada aba tem seu DE × PARA e sua aprovação. A entrega acumula o preenchimento numa cópia do layout original, sem alterar o modelo.</p>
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

      <section className="work-toolbar flex-col items-stretch">
        <div className="flex w-full flex-wrap items-start gap-4">
        <Selecao label="Distribuidora" valor={dist} onChange={(v) => { setDist(v); setEntregaId(""); setCopiaPronta(null); }} opcoes={opcoesDist} />
        <label className="w-full space-y-1.5 sm:w-64">
          <span className="block text-xs font-medium text-muted-foreground">Entrega Aneel</span>
          <select aria-label="Entrega Aneel" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={entregaId} onChange={(e) => setEntregaId(e.target.value)}>
            <option value="">Sem entrega</option>
            {entregas.data?.filter((e) => e.distribuidora === dist).map((e) => <option key={e.id} value={e.id}>{e.referencia.split("-").reverse().join("/")} · {e.tipo_laudo}</option>)}
          </select>
        </label>
        <div className="w-full min-w-0 space-y-1.5 sm:w-72">
          <label htmlFor="extracoes-formatacao" className="block text-xs font-medium text-muted-foreground">Extrações (várias)</label>
          <Input id="extracoes-formatacao" aria-describedby="orientacao-txt" type="file" multiple disabled={!selecionadas.length || documentosDisponiveis.isPending || frentes.isPending || frentes.isError || lendo || !!ocupado} accept=".xlsx,.xls,.xlsb,.csv,.txt" className="w-full" onChange={(e) => { escolher(e.target.files); e.target.value = ""; }} />
          <p id="orientacao-txt" className="text-xs text-muted-foreground">{!selecionadas.length && "Selecione ao menos uma aba Aneel antes de enviar arquivos. "}Ao concluir a leitura, a IA propõe o DE × PARA (consome créditos). TXT: cabeçalhos na primeira linha; colunas separadas por tabulação, ponto e vírgula ou vírgula.</p>
        </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-4">
        <SeletorDocumentos selecionados={documentos} onChange={setDocumentos} />
        <Button onClick={sugerirIA} disabled={!destino || !fontes.length || lendo || !!ocupado || documentosDisponiveis.isPending}>
          {ocupado === "ia" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Sugerir com IA
        </Button>
        <Button variant="outline" onClick={usarUltimo} disabled={!destino || !fontes.length || lendo || !!ocupado}><History className="h-4 w-4" /> Usar último aprovado</Button>
        </div>
      </section>
      {progressoIA && <p role="status" className="mt-3 text-sm text-primary">{ocupado === "ia" && <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />}{progressoIA}</p>}
      {frentes.isError && <p className="mt-3 text-sm text-destructive">Não foi possível conferir as frentes do modelo original. Reabra a Formatação em uma sessão autenticada antes de enviar extrações.</p>}
      {layout && <details className="mt-4 rounded-md border border-border bg-card p-3"><summary className="cursor-pointer text-sm font-medium text-primary">Linhas fixas do modelo · configuração</summary><p className="my-3 text-xs text-muted-foreground">Inicialmente apenas 5A preserva contas e atividades. Quadros desmarcados têm seus registros de exemplo removidos da cópia, sem alterar cabeçalhos, fórmulas ou o original. A mudança vale para as próximas cópias deste layout.</p><div className="flex flex-wrap gap-4">{layout.estrutura.map((a) => <label key={a.aba} className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label={`Preservar linhas fixas de ${a.aba}`} checked={(layout.quadros_fixos ?? ["5A"]).includes(a.aba)} disabled={fixos.isPending || !!ocupado} onChange={(e) => { const atuais = layout.quadros_fixos ?? ["5A"]; fixos.mutate(e.target.checked ? [...atuais, a.aba] : atuais.filter((q) => q !== a.aba)); }} />{nomeAba(a.aba)}</label>)}</div></details>}

      {arquivosLeitura.length > 0 && (
        <Card role="region" className="mt-6 p-4" aria-label="Arquivos selecionados" aria-busy={lendo}>
          <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0">Arquivos selecionados ({arquivosLeitura.length})</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
          <p role="status" className="my-2 flex items-center gap-2 text-xs text-muted-foreground">
            {lendo && <Loader2 className="h-4 w-4 animate-spin" />}
            {lendo ? `Lendo arquivos: ${arquivosLeitura.filter((a) => ["Lido", "Ignorado", "Erro"].includes(a.situacao)).length} de ${arquivosLeitura.length} finalizados.` : `Leitura finalizada: ${arquivosLeitura.filter((a) => a.situacao === "Carregado").length} arquivo(s) carregado(s), ${arquivosLeitura.filter((a) => a.situacao === "Ignorado").length} ignorado(s).`}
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
          {!lendo && arquivosLeitura.some((a) => a.situacao === "Erro" || a.situacao === "Não lido") && <p className="mt-2 text-xs text-destructive">O lote não foi incluído. Corrija a falha e selecione os arquivos novamente; as extrações anteriores foram preservadas.</p>}
        </details></Card>
      )}

      {selecionadas.length > 0 && (
        <div role="tablist" aria-label="Aba em edição" className="mt-6 flex flex-wrap gap-1 border-b border-border">
          {selecionadas.map((a) => <button key={a} type="button" role="tab" disabled={lendo || !!ocupado} aria-selected={a === abaNome} onClick={() => a !== abaNome && abrirAba(a)} className={`-mb-px rounded-t-md border px-3 py-1.5 text-xs ${a === abaNome ? "border-border border-b-background bg-background font-medium text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{nomeAba(a)}</button>)}
        </div>
      )}

      {destino && fontes.length > 0 && (
        <Card className="mt-6 overflow-x-auto p-4">
          <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm font-medium"><span>Planilhas carregadas ({fontes.length} abas) · DE × PARA</span><span className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
          <p className="mt-3 text-xs text-muted-foreground">Destino: {nomeAba(destino.aba)} · modelo {layout?.nome}. A revisão abaixo determina como cada campo da cópia do layout será preenchido. Campos pendentes permanecem vazios.</p>
          {(frentes.data?.[destino.aba]?.length ?? 0) > 1 && <label className="my-3 block space-y-2 text-xs"><span>Frente de destino dentro da aba</span><select aria-label="Frente de destino" className={sel} disabled={lendo || !!ocupado} value={frentePorAba[destino.aba] ?? 0} onChange={(e) => abrirFrente(Number(e.target.value))}>{frentes.data?.[destino.aba]?.map((f, i) => <option key={f.nome} value={i}>{f.nome}</option>)}</select><p className="text-muted-foreground">Cada frente tem seu DE × PARA. Aprovar complementa a mesma aba, preservando as outras frentes; contas fixas são localizadas por chave, não pela posição do arquivo.</p></label>}
          <div className="my-3 flex flex-wrap gap-2">{fontes.map((f) => <span key={f.id} className={`rounded px-2 py-1 text-xs ${usadas.has(f.id) ? "bg-primary/10 text-primary" : "bg-muted"}`}>{f.id} · {f.linhas.length} linhas</span>)}</div>
          <div className="flex justify-end"><Button size="sm" variant="ghost" disabled={lendo || !!ocupado} onClick={() => { setFontes([]); setArquivosLeitura([]); setJuncao({ base: "", ligacoes: [] }); setSaida(null); setEstados({}); }}>Limpar</Button></div>
          <p className="p-3 text-sm font-medium">DE × PARA · {preenchidas} de {destino.colunas.length} com proposta · {destino.colunas.length - preenchidas} pendentes</p>
          {observacoes && <p className="px-3 pb-3 text-xs text-muted-foreground">{observacoes}</p>}
          <Table>
            <TableHeader><TableRow><TableHead>Coluna Aneel</TableHead><TableHead className="w-[40%]">Origem ou cálculo</TableHead><TableHead>Justificativa</TableHead></TableRow></TableHeader>
            <TableBody>
              {destino.colunas.map((c) => {
                const m = mapa.find((x) => x.codigo === c.codigo);
                const valor = m?.calculo ? "__calculo__" : m?.origem ? `${m.origem.fonte}${SEP}${m.origem.coluna}` : "";
                return (
                  <TableRow key={c.codigo}>
                    <TableCell><span className="font-medium">{c.codigo}</span><span className="block text-xs text-muted-foreground">{c.nome}</span></TableCell>
                    <TableCell>
                      <select disabled={lendo || !!ocupado} aria-label={`Origem de ${c.codigo}`} className={sel} value={valor} onChange={(e) => {
                        if (e.target.value === "__calculo__") return;
                        const [fonte, coluna] = e.target.value.split(SEP);
                        const item: ItemMapa = { codigo: c.codigo, origem: fonte && coluna ? { fonte, coluna } : null, justificativa: "Definido manualmente.", revisado: true };
                        setMapa([...mapa.filter((x) => x.codigo !== c.codigo), item]);
                        setSaida(null);
                      }}>
                        {m?.calculo && <option value="__calculo__">Preencher por cálculo / somatório</option>}
                        <option value="">— deixar em branco —</option>
                        {fontes.map((f) => <optgroup key={f.id} label={f.id}>{f.colunas.map((col) => <option key={col} value={`${f.id}${SEP}${col}`}>{col}</option>)}</optgroup>)}
                      </select>
                      {m?.origem && <p className="mt-2 break-words text-xs text-primary">{m.origem.fonte} · {m.origem.coluna}{m.origem.fonte !== juncao.base ? (() => { const l = juncao.ligacoes.find((x) => x.fonte === m.origem?.fonte); return l ? ` · Busca exata: ${l.chaveBase} → ${l.chaveFonte}` : " · Pendente: chave de busca não definida"; })() : " · Origem direta"}</p>}
                      {m?.calculo && <p className="mt-2 text-xs text-primary">{descreverCalculo(m.calculo)}</p>}
                      <details className="mt-2"><summary className="cursor-pointer text-xs text-primary">Cálculo de {c.codigo}</summary>
                        <EditorCalculo codigo={c.codigo} calculo={m?.calculo ?? null} fontes={fontes} disabled={lendo || !!ocupado} onChange={(calculo) => {
                          setMapa([...mapa.filter((x) => x.codigo !== c.codigo), { codigo: c.codigo, origem: null, calculo, justificativa: "Cálculo revisado manualmente. Confira a fundamentação e a ligação.", revisado: true }]); setSaida(null);
                        }} />
                      </details>
                      {!temPreenchimento(m ?? { codigo: c.codigo, origem: null }) && <p className="mt-1 text-xs text-muted-foreground">Pendente · poderá receber nova extração.</p>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m?.justificativa ?? "Pendente: aguardando dados de origem."}
                      <label className="mt-2 flex items-center gap-2"><input type="checkbox" aria-label={`Revisado ${c.codigo}`} checked={m?.revisado ?? false} disabled={lendo || !!ocupado} onChange={(e) => { setMapa([...mapa.filter((x) => x.codigo !== c.codigo), { ...m, codigo: c.codigo, origem: m?.origem ?? null, revisado: e.target.checked }]); }} />Revisado · preservar nas próximas sugestões</label>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <details className="m-3 rounded-md border border-border p-3"><summary className="cursor-pointer text-xs font-medium text-primary">Configuração de apoio · buscas por chave e agrupamento</summary>
          <p className="mb-2 mt-5 text-sm font-medium">Buscas por chave{destino ? ` · ${nomeAba(destino.aba)}` : ""}</p>
          {!juncao.base && <p className="mb-2 text-xs text-destructive">Sem base fundamentada. Revise a proposta ou envie a extração necessária antes de gerar.</p>}
          {base && <label className="mb-3 block text-xs">Agrupar linhas da base (opcional; uma linha por grupo)
            <select aria-label="Agrupar linhas da base" multiple disabled={lendo || !!ocupado} className={sel} value={juncao.agrupamento ?? []} onChange={(e) => { setJuncao({ ...juncao, agrupamento: [...e.target.selectedOptions].map((o) => o.value) }); setSaida(null); }}>
              {base.colunas.map((c) => <option key={c} value={c}>{c}</option>)}
            </select></label>}
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Planilha base (uma linha de saída por linha dela)</span>
              <select disabled={lendo || !!ocupado} className={sel} value={juncao.base} onChange={(e) => { setJuncao({ base: e.target.value, ligacoes: [] }); setSaida(null); }}>
                <option value="">— escolha uma base fundamentada —</option>
                {fontes.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
              </select>
            </label>
            <div className="space-y-2">
              {outras.map((f) => {
                const lig = juncao.ligacoes.find((l) => l.fonte === f.id);
                const set = (chaveBase: string, chaveFonte: string) => { setJuncao({ ...juncao, ligacoes: [...juncao.ligacoes.filter((l) => l.fonte !== f.id), ...(chaveBase && chaveFonte ? [{ fonte: f.id, chaveBase, chaveFonte }] : [])] }); setSaida(null); };
                return (
                  <div key={f.id} className="grid grid-cols-1 items-end gap-2 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <span className="truncate pb-2" title={f.id}>{f.id}</span>
                    <select disabled={lendo || !!ocupado} aria-label={`Chave da base para ${f.id}`} className={sel} value={lig?.chaveBase ?? ""} onChange={(e) => set(e.target.value, lig?.chaveFonte ?? e.target.value)}>
                      <option value="">— sem ligação —</option>
                      {base?.colunas.map((c) => <option key={c} value={c}>base: {c}</option>)}
                    </select>
                    <select disabled={lendo || !!ocupado} aria-label={`Chave em ${f.id}`} className={sel} value={lig?.chaveFonte ?? ""} onChange={(e) => set(lig?.chaveBase ?? "", e.target.value)}>
                      <option value="">— coluna —</option>
                      {f.colunas.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                );
              })}
              {!outras.length && <p className="text-xs text-muted-foreground">Uma origem: os campos podem usar valores diretos, cálculos ou somatórios.</p>}
            </div>
          </div>
          </details>
          {entregaId && <label className="m-3 block space-y-2 text-xs"><span>Chaves Aneel para complementar a aba (combinação única)</span><select aria-label="Chaves Aneel para complementar" multiple className={sel} value={chavesPorAba[destino.aba] ?? []} onChange={(e) => setChavesPorAba({ ...chavesPorAba, [destino.aba]: [...e.target.selectedOptions].map((o) => o.value) })}>{destino.colunas.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nome}</option>)}</select><p className="text-muted-foreground">Ao complementar uma aba já aprovada, use as mesmas chaves. Valores existentes e linhas anteriores são preservados; conflitos impedem o salvamento.</p></label>}
          <div className="flex flex-wrap gap-2 p-3">
            <Button variant="outline" onClick={gerar} disabled={!juncao.base || lendo || !!ocupado}><Table2 className="h-4 w-4" /> Gerar prévia</Button>
            <Button onClick={aprovar} disabled={!saida || lendo || !!ocupado}>
              {ocupado === "salvar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Aprovar, salvar e preparar cópia
            </Button>
            {copiaPronta && <Button variant="outline" onClick={copiaPronta}>Baixar cópia do layout preenchida</Button>}
          </div>
          </details>
        </Card>
      )}

      {saida && destino && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm text-muted-foreground">
            Prévia: {Math.min(20, saida.linhas.length)} de {saida.linhas.length} linhas.
            {saida.semLigacao > 0 && <span className="text-destructive"> {saida.semLigacao} linhas sem correspondência em alguma planilha ligada.</span>}
          </p>
          {saida.avisos?.map((aviso) => <p key={aviso} className="px-3 pb-2 text-xs text-destructive">{aviso}</p>)}
          <Table>
            <TableHeader><TableRow>{destino.colunas.map((c) => <TableHead key={c.codigo} title={c.nome}>{c.codigo}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {saida.linhas.slice(0, 20).map((l, i) => <TableRow key={i}>{destino.colunas.map((c) => <TableCell key={c.codigo}>{String(l[c.codigo] ?? "")}</TableCell>)}</TableRow>)}
            </TableBody>
          </Table>
        </Card>
      )}

      <Card className="mt-6 overflow-x-auto p-2">
        <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary p-3"><span className="min-w-0">Processamentos gerados ({processamentos.data?.length ?? 0})</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
        {processamentos.isError && <p className="p-3 text-sm text-destructive">Não foi possível carregar os processamentos.</p>}
        {processamentos.data && !processamentos.data.length && <p className="p-3 text-sm text-muted-foreground">Nenhum processamento ainda.</p>}
        {!!processamentos.data?.length && (
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Aba</TableHead><TableHead>Linhas</TableHead><TableHead>Arquivos</TableHead><TableHead>Por</TableHead><TableHead>Data</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {processamentos.data.map((p) => (
                <TableRow key={p.id}><TableCell>{p.nome}</TableCell><TableCell>{nomeAba(p.aba)}</TableCell><TableCell>{p.linhas}</TableCell><TableCell className="text-xs">{p.arquivos.join(", ")}</TableCell><TableCell>{p.criado_por ?? "—"}</TableCell><TableCell>{new Date(p.created_at).toLocaleString("pt-BR")}</TableCell><TableCell><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={carregandoAntigo || lendo || !!ocupado} onClick={() => carregarAntigo(p.id)}>Carregar processamento</Button><Button size="sm" variant="outline" disabled={carregandoAntigo || lendo || !!ocupado || !fontes.length || !layout} onClick={() => carregarSoConfiguracoes(p.id, p.aba)}>Carregar só configurações</Button></div></TableCell></TableRow>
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
            <Button variant="outline" onClick={() => baixarAneel(antigo.destino, antigo.linhas, `Processamento_${antigo.id}_ANEEL.xlsx`)}>Baixar resultado salvo</Button>
            <Button disabled={!fontes.length || lendo || !!ocupado} onClick={reaproveitarAntigo}>Reaproveitar configurações</Button>
            <Button variant="ghost" onClick={() => setAntigo(null)}>Fechar revisão</Button>
          </div>
          <p className="text-xs">Base: {antigo.juncao.base || "Sem junção registrada"}</p>
          {antigo.juncao.ligacoes.map((l, i) => <p key={i} className="text-xs">{l.fonte}: {l.chaveFonte} → {l.chaveBase}</p>)}
          <details className="my-3"><summary className="cursor-pointer text-sm">Mapeamento salvo ({antigo.mapa.length} colunas)</summary>
            {antigo.mapa.map((m) => <p key={m.codigo} className="text-xs">{m.codigo}: {m.calculo ? descreverCalculo(m.calculo) : m.origem ? `${m.origem.fonte} · ${m.origem.coluna}` : "Sem origem"}</p>)}
          </details>
          <p className="my-2 text-xs text-muted-foreground">Prévia do resultado salvo: {Math.min(20, antigo.linhas.length)} de {antigo.linhas.length} linhas.</p>
          <Table><TableHeader><TableRow>{antigo.destino.colunas.map((c) => <TableHead key={c.codigo} title={c.nome}>{c.codigo}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{antigo.linhas.slice(0, 20).map((linha, i) => <TableRow key={i}>{antigo.destino.colunas.map((c) => <TableCell key={c.codigo}>{String(linha[c.codigo] ?? "")}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

function EditorCalculo({ codigo, calculo, fontes, disabled, onChange }: { codigo: string; calculo: Calculo | null; fontes: Fonte[]; disabled: boolean; onChange: (c: Calculo | null) => void }) {
  const referencia = () => ({ fonte: fontes[0]?.id ?? "", coluna: fontes[0]?.colunas[0] ?? "", agregacao: "soma" as const, escopo: "ligacao" as const, filtros: [] });
  const atual: Calculo = calculo ?? { operacao: "soma", operandos: [referencia()] };
  const alterar = (indice: number, operando: Calculo["operandos"][number]) => onChange({ ...atual, operandos: atual.operandos.map((o, i) => i === indice ? operando : o) });
  return <fieldset disabled={disabled} className="mt-2 space-y-2 rounded-md border border-border p-2 text-xs">
    <p>Use apenas operações fundamentadas. Ausência de dados não equivale a zero.</p>
    <label>Operação<select aria-label={`Operação de ${codigo}`} className={sel} value={atual.operacao} onChange={(e) => { const operacao = calculoSchema.shape.operacao.parse(e.target.value); onChange({ ...atual, operacao }); }}>
      <option value="soma">Soma</option><option value="subtracao">Subtração</option><option value="multiplicacao">Multiplicação</option><option value="divisao">Divisão</option>
    </select></label>
    {atual.operandos.map((o, i) => <div key={i} className="space-y-1 rounded border border-border p-2">
      <label>Operando {i + 1}<select aria-label={`Tipo do operando ${i + 1} de ${codigo}`} className={sel} value={"constante" in o ? "constante" : "fonte"} onChange={(e) => alterar(i, e.target.value === "constante" ? { constante: 1 } : referencia())}><option value="fonte">Arquivo e coluna</option><option value="constante">Constante fundamentada</option></select></label>
      {"constante" in o ? <Input type="number" step="any" aria-label={`Constante ${i + 1} de ${codigo}`} value={o.constante} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) alterar(i, { constante: n }); }} /> : <>
        <select aria-label={`Fonte do operando ${i + 1} de ${codigo}`} className={sel} value={o.fonte} onChange={(e) => alterar(i, { ...o, fonte: e.target.value, coluna: fontes.find((f) => f.id === e.target.value)?.colunas[0] ?? "", filtros: [] })}>{fontes.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}</select>
        <select aria-label={`Coluna do operando ${i + 1} de ${codigo}`} className={sel} value={o.coluna} onChange={(e) => alterar(i, { ...o, coluna: e.target.value })}>{fontes.find((f) => f.id === o.fonte)?.colunas.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <select aria-label={`Agregação do operando ${i + 1} de ${codigo}`} className={sel} value={o.agregacao} onChange={(e) => alterar(i, { ...o, agregacao: e.target.value === "soma" ? "soma" : "valor" })}><option value="valor">Valor único (sem escolha arbitrária)</option><option value="soma">Somar todos os registros correspondentes</option></select>
        <select aria-label={`Escopo do operando ${i + 1} de ${codigo}`} className={sel} value={o.escopo} onChange={(e) => alterar(i, { ...o, escopo: e.target.value === "total" ? "total" : "ligacao" })}><option value="ligacao">Por chave de ligação / grupo da base</option><option value="total">Total da fonte (repete por linha de saída)</option></select>
        <label>Filtro de igualdade (opcional)<select aria-label={`Filtro do operando ${i + 1} de ${codigo}`} className={sel} value={o.filtros[0]?.coluna ?? ""} onChange={(e) => alterar(i, { ...o, filtros: e.target.value ? [{ coluna: e.target.value, valor: o.filtros[0]?.valor ?? "" }] : [] })}><option value="">Sem filtro</option>{fontes.find((f) => f.id === o.fonte)?.colunas.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        {o.filtros.map((f, n) => <Input key={n} aria-label={`Valor do filtro ${n + 1} do operando ${i + 1} de ${codigo}`} value={f.valor} onChange={(e) => alterar(i, { ...o, filtros: o.filtros.map((x, j) => j === n ? { ...x, valor: e.target.value } : x) })} />)}
      </>}
      {atual.operandos.length > 1 && <Button size="sm" variant="ghost" onClick={() => onChange({ ...atual, operandos: atual.operandos.filter((_, n) => n !== i) })}>Remover operando {i + 1}</Button>}
    </div>)}
    <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={atual.operandos.length >= 12} onClick={() => onChange({ ...atual, operandos: [...atual.operandos, referencia()] })}>Adicionar operando</Button>
      {!calculo && <Button size="sm" variant="outline" onClick={() => onChange(atual)}>Usar este cálculo</Button>}
      {calculo && <Button size="sm" variant="ghost" onClick={() => onChange(null)}>Remover cálculo</Button>}
    </div>
  </fieldset>;
}
