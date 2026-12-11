import { nomeAba } from "@/lib/siglas-aneel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { ajustarJuncao, baixarAneel, consolidar, reaproveitarMapa, reaproveitarConfiguracoes, sugerirAbas, validarMapa, type Fonte, type ItemMapa, type Juncao } from "@/lib/formatacao";
import { carregarFontes, type ArquivoLeitura } from "@/lib/carregar-fontes";
import { listarEntregas } from "@/lib/entregas.functions";
import { carregarConfiguracoesProcessamento, carregarProcessamentoAntigo, listarLayouts, listarProcessamentos, salvarProcessamento, sugerirMapeamentoIA, ultimoMapeamento } from "@/lib/formatacao.functions";

export const Route = createFileRoute("/formatacao")({
  head: () => ({
    meta: [
      { title: "Formatação Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Junte várias extrações e gere a planilha no layout oficial Aneel." },
      { property: "og:title", content: "Formatação Aneel | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Junção de extrações e mapeamento de colunas com apoio da IA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Formatacao,
});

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
  const recuperar = useServerFn(carregarProcessamentoAntigo);
  const recuperarConfiguracoes = useServerFn(carregarConfiguracoesProcessamento);
  const [antigo, setAntigo] = useState<Awaited<ReturnType<typeof carregarProcessamentoAntigo>> | null>(null);
  const [carregandoAntigo, setCarregandoAntigo] = useState(false);
  const entregas = useQuery({ queryKey: ["entregas-aneel"], queryFn: () => listarE(), retry: false });
  const [entregaId, setEntregaId] = useState("");
  const layouts = useQuery({ queryKey: ["layouts-aneel"], queryFn: () => listarL(), retry: false });
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false });
  const layout = layouts.data?.find((l) => l.atual);
  const abas = layout?.estrutura.filter((a) => a.colunas.length) ?? [];
  const [abaNome, setAbaNome] = useState("");
  const destino = abas.find((a) => a.aba === abaNome);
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
  const [ocupado, setOcupado] = useState<"" | "ia" | "salvar">("");
  const [saida, setSaida] = useState<{ linhas: Linha[]; semLigacao: number } | null>(null);

  type Estado = { juncao: Juncao; mapa: ItemMapa[]; observacoes: string; saida: { linhas: Linha[]; semLigacao: number } | null };
  const [estados, setEstados] = useState<Record<string, Estado>>({});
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
    if (!files?.length || leitura.current) return;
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
      setJuncao((j) => ({ base: j.base || todas[0]?.id || "", ligacoes: j.ligacoes }));
      if (destino) setMapa((m) => validarMapa(m, todas, destino));
      setSaida(null);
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
    if (existente && (existente.mapa.some((m) => m.origem) || existente.juncao.ligacoes.length || existente.saida) && !window.confirm(`Substituir as configurações da aba "${nomeAba(aba)}"? A prévia desta aba será limpa; as outras abas e o processamento antigo serão preservados.`)) return;
    setCarregandoAntigo(true);
    try {
      const anterior = await recuperarConfiguracoes({ data: { id } });
      if (anterior.aba !== aba) throw new Error("As configurações recuperadas não correspondem à aba escolhida.");
      const config = reaproveitarConfiguracoes(anterior, fontes, atual);
      setEstados(abaNome ? { ...estados, [abaNome]: { juncao, mapa, observacoes, saida } } : estados);
      setSelecionadas((lista) => lista.includes(aba) ? lista : [...lista, aba]);
      setAbaNome(aba); setJuncao(config.juncao); setMapa(config.mapa); setSaida(null);
      setObservacoes(`Configurações reaproveitadas de "${anterior.nome}". Revise todas as origens e ligações antes de aprovar.`);
      toast.success("Configurações carregadas na aba atual. Revise e gere uma nova prévia.");
    } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível carregar as configurações."); }
    finally { setCarregandoAntigo(false); }
  }

  function reaproveitarAntigo() {
    if (!antigo) return;
    const atual = abas.find((a) => a.aba === antigo.destino.aba);
    if (!atual) { toast.error("Esta aba não existe no layout atual. Confira o Layout Aneel antes de continuar."); return; }
    if ((mapa.some((m) => m.origem) || saida || selecionadas.length) && !window.confirm("Substituir o trabalho atual da Formatação pelas configurações deste processamento? O registro antigo não será alterado.")) return;
    try {
      const config = reaproveitarConfiguracoes(antigo, fontes, atual);
      setSelecionadas([atual.aba]); setAbaNome(atual.aba); setEstados({});
      setJuncao(config.juncao); setMapa(config.mapa); setSaida(null);
      setObservacoes(`Configurações reaproveitadas de "${antigo.nome}". Revise todas as origens e ligações antes de aprovar.`);
      toast.success("Configurações reaproveitadas. Revise o mapeamento e gere uma nova prévia.");
    } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Falha ao reaproveitar configurações."); }
  }

  async function sugerirIA() {
    if (!destino || !fontes.length) return;
    setOcupado("ia");
    try {
      const r = await sugerir({ data: { destino, documentos, fontes: fontes.map((f) => ({ id: f.id, colunas: f.colunas.slice(0, 400), amostra: f.linhas.slice(0, 3).map((l) => JSON.parse(JSON.stringify(l))) })) } });
      setMapa(validarMapa(r.mapa, fontes, destino));
      setJuncao(ajustarJuncao(r.juncao, fontes));
      setObservacoes(r.observacoes);
      setSaida(null);
      toast.success("Sugestão pronta. Revise antes de aprovar.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha na sugestão.");
    } finally {
      setOcupado("");
    }
  }

  async function usarUltimo() {
    if (!destino) return;
    try {
      const r = await ultimo({ data: { aba: destino.aba } });
      if (!r) { toast.info("Ainda não há mapeamento aprovado para esta aba."); return; }
      setMapa(reaproveitarMapa(r.mapa, fontes, destino));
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
    setOcupado("salvar");
    const nome = `${destino.aba} - ${dist} - ${new Date().toLocaleDateString("pt-BR")}`;
    try {
      await salvar({ data: { layoutId: layout?.id ?? null, entregaId: entregaId || null, aba: destino.aba, distribuidora: dist, nome, arquivos: [...new Set(fontes.map((f) => f.arquivo))], juncao, mapa, linhas: saida.linhas.length, dados: JSON.stringify(saida.linhas) } });
      baixarAneel(destino, saida.linhas, `${nome.replace(/[^\w-]+/g, "_")}_ANEEL.xlsx`);
      qc.invalidateQueries({ queryKey: ["processamentos-aneel"] });
      qc.invalidateQueries({ queryKey: ["entrega"] });
      qc.invalidateQueries({ queryKey: ["entregas-aneel"] });
      toast.success("Processamento salvo. Ele ficará disponível para a Análise.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setOcupado("");
    }
  }

  const usadas = useMemo(() => new Set(mapa.map((m) => m.origem?.fonte).filter(Boolean)), [mapa]);
  const outras = fontes.filter((f) => f.id !== juncao.base);
  const base = fontes.find((f) => f.id === juncao.base);
  const preenchidas = mapa.filter((m) => m.origem).length;

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Formatação para o modelo Aneel" subtitulo="Envie as extrações, escolha uma ou mais abas Aneel de destino, revise a junção e o mapeamento de colunas (a IA pode sugerir) e aprove para gerar o processamento." />
      {layouts.isError && <p className="text-sm text-destructive">Não foi possível carregar o layout Aneel.</p>}
      {layouts.data && !layout && <p className="text-sm">Nenhum layout atual. Cadastre em <Link to="/layout-aneel" className="underline">Layout Aneel</Link>.</p>}

      <section className="work-toolbar flex-col items-stretch">
        <div className="flex w-full flex-wrap items-start gap-4">
        <Selecao label="Distribuidora" valor={dist} onChange={setDist} opcoes={opcoesDist} />
        <label className="w-full space-y-1.5 sm:w-64">
          <span className="block text-xs font-medium text-muted-foreground">Entrega Aneel</span>
          <select aria-label="Entrega Aneel" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={entregaId} onChange={(e) => setEntregaId(e.target.value)}>
            <option value="">Sem entrega</option>
            {entregas.data?.filter((e) => e.distribuidora === dist).map((e) => <option key={e.id} value={e.id}>{e.referencia.split("-").reverse().join("/")} · {e.tipo_laudo}</option>)}
          </select>
        </label>
        <div className="w-full min-w-0 space-y-1.5 sm:w-72">
          <label htmlFor="extracoes-formatacao" className="block text-xs font-medium text-muted-foreground">Extrações (várias)</label>
          <Input id="extracoes-formatacao" aria-describedby="orientacao-txt" type="file" multiple disabled={lendo || !!ocupado} accept=".xlsx,.xls,.xlsb,.csv,.txt" className="w-full" onChange={(e) => { escolher(e.target.files); e.target.value = ""; }} />
          <p id="orientacao-txt" className="text-xs text-muted-foreground">TXT: cabeçalhos na primeira linha; colunas separadas por tabulação, ponto e vírgula ou vírgula.</p>
        </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-4">
        <SeletorDocumentos selecionados={documentos} onChange={setDocumentos} />
        <Button onClick={sugerirIA} disabled={!destino || !fontes.length || lendo || !!ocupado || documentosDisponiveis.isPending}>
          {ocupado === "ia" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Sugerir com IA
        </Button>
        <Button variant="outline" onClick={usarUltimo} disabled={!destino || !fontes.length || lendo}><History className="h-4 w-4" /> Usar último aprovado</Button>
        </div>
      </section>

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

      <Card className="mt-6 p-4">
        <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0">Abas Aneel de destino ({selecionadas.length} selecionadas)</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
        <p className="mb-3 text-xs text-muted-foreground">Selecione uma ou mais. Cada aba tem a sua junção, o seu mapeamento e a sua aprovação, e gera um processamento separado.</p>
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
            return <button key={a.aba} type="button" aria-pressed={on} onClick={() => alternarAba(a.aba)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/50"}`}>{nomeAba(a.aba)}</button>;
          })}
        </div>
      </details></Card>

      {selecionadas.length > 0 && (
        <div role="tablist" aria-label="Aba em edição" className="mt-6 flex flex-wrap gap-1 border-b border-border">
          {selecionadas.map((a) => <button key={a} type="button" role="tab" aria-selected={a === abaNome} onClick={() => a !== abaNome && abrirAba(a)} className={`-mb-px rounded-t-md border px-3 py-1.5 text-xs ${a === abaNome ? "border-border border-b-background bg-background font-medium text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{nomeAba(a)}</button>)}
        </div>
      )}

      {fontes.length > 0 && (
        <Card className="mt-6 p-4">
          <details open className="group/area"><summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0">Planilhas carregadas ({fontes.length} abas)</span><span className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary"><span className="group-open/area:hidden">Expandir</span><span className="hidden group-open/area:inline">Recolher</span></span></summary>
          <div className="my-3 flex justify-end">
            <Button size="sm" variant="ghost" disabled={lendo} onClick={() => { setFontes([]); setArquivosLeitura([]); setJuncao({ base: "", ligacoes: [] }); setSaida(null); setEstados({}); }}>Limpar</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {fontes.map((f) => <span key={f.id} className={`rounded px-2 py-1 text-xs ${usadas.has(f.id) ? "bg-primary/10 text-primary" : "bg-muted"}`}>{f.id} · {f.linhas.length} linhas</span>)}
          </div>

          <p className="mb-2 mt-5 text-sm font-medium">Junção{destino ? ` · ${nomeAba(destino.aba)}` : ""}</p>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Planilha base (uma linha de saída por linha dela)</span>
              <select className={sel} value={juncao.base} onChange={(e) => setJuncao({ base: e.target.value, ligacoes: juncao.ligacoes.filter((l) => l.fonte !== e.target.value) })}>
                {fontes.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
              </select>
            </label>
            <div className="space-y-2">
              {outras.map((f) => {
                const lig = juncao.ligacoes.find((l) => l.fonte === f.id);
                const set = (chaveBase: string, chaveFonte: string) => setJuncao({ ...juncao, ligacoes: [...juncao.ligacoes.filter((l) => l.fonte !== f.id), ...(chaveBase && chaveFonte ? [{ fonte: f.id, chaveBase, chaveFonte }] : [])] });
                return (
                  <div key={f.id} className="grid grid-cols-1 items-end gap-2 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <span className="truncate pb-2" title={f.id}>{f.id}</span>
                    <select aria-label={`Chave da base para ${f.id}`} className={sel} value={lig?.chaveBase ?? ""} onChange={(e) => set(e.target.value, lig?.chaveFonte ?? e.target.value)}>
                      <option value="">— sem ligação —</option>
                      {base?.colunas.map((c) => <option key={c} value={c}>base: {c}</option>)}
                    </select>
                    <select aria-label={`Chave em ${f.id}`} className={sel} value={lig?.chaveFonte ?? ""} onChange={(e) => set(lig?.chaveBase ?? "", e.target.value)}>
                      <option value="">— coluna —</option>
                      {f.colunas.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                );
              })}
              {!outras.length && <p className="text-xs text-muted-foreground">Só uma planilha: não há junção.</p>}
            </div>
          </div>
        </details></Card>
      )}

      {destino && fontes.length > 0 && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm font-medium">Mapeamento de colunas · {preenchidas} de {destino.colunas.length} preenchidas</p>
          {observacoes && <p className="px-3 pb-3 text-xs text-muted-foreground">{observacoes}</p>}
          <Table>
            <TableHeader><TableRow><TableHead>Coluna Aneel</TableHead><TableHead className="w-[40%]">Origem</TableHead><TableHead>Justificativa</TableHead></TableRow></TableHeader>
            <TableBody>
              {destino.colunas.map((c) => {
                const m = mapa.find((x) => x.codigo === c.codigo);
                const valor = m?.origem ? `${m.origem.fonte}${SEP}${m.origem.coluna}` : "";
                return (
                  <TableRow key={c.codigo}>
                    <TableCell><span className="font-medium">{c.codigo}</span><span className="block text-xs text-muted-foreground">{c.nome}</span></TableCell>
                    <TableCell>
                      <select aria-label={`Origem de ${c.codigo}`} className={sel} value={valor} onChange={(e) => {
                        const [fonte, coluna] = e.target.value.split(SEP);
                        const item: ItemMapa = { codigo: c.codigo, origem: fonte && coluna ? { fonte, coluna } : null, justificativa: "Definido manualmente." };
                        setMapa([...mapa.filter((x) => x.codigo !== c.codigo), item]);
                        setSaida(null);
                      }}>
                        <option value="">— deixar em branco —</option>
                        {fontes.map((f) => <optgroup key={f.id} label={f.id}>{f.colunas.map((col) => <option key={col} value={`${f.id}${SEP}${col}`}>{col}</option>)}</optgroup>)}
                      </select>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m?.justificativa ?? ""}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <div className="flex flex-wrap gap-2 p-3">
            <Button variant="outline" onClick={gerar} disabled={!juncao.base || lendo}><Table2 className="h-4 w-4" /> Gerar prévia</Button>
            <Button onClick={aprovar} disabled={!saida || lendo || !!ocupado}>
              {ocupado === "salvar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Aprovar, salvar e baixar
            </Button>
          </div>
        </Card>
      )}

      {saida && destino && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm text-muted-foreground">
            Prévia: {Math.min(20, saida.linhas.length)} de {saida.linhas.length} linhas.
            {saida.semLigacao > 0 && <span className="text-destructive"> {saida.semLigacao} linhas sem correspondência em alguma planilha ligada.</span>}
          </p>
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
            {antigo.mapa.map((m) => <p key={m.codigo} className="text-xs">{m.codigo}: {m.origem ? `${m.origem.fonte} · ${m.origem.coluna}` : "Sem origem"}</p>)}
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
