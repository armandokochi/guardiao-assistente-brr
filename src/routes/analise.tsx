import { avisarErro } from "@/lib/erros-ui";
import { documentosPadrao } from "@/lib/documentos-padrao";
import { lerContexto, useContextoTrabalho } from "@/lib/contexto-trabalho";
import { filtrarPorContexto } from "@/lib/filtro-contexto";

import { nomeAba } from "@/lib/siglas-aneel";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Download, Loader2, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { SeletorDocumentos, useDocumentos } from "@/components/SeletorDocumentos";
import { TIPOS } from "@/lib/planilha";
import { regrasParaTexto, useRegras } from "@/lib/store";
import { checagensAutomaticas, type Achado } from "@/lib/analise-aneel";
import { listarProcessamentos } from "@/lib/formatacao.functions";
import { decidirAchado, executarAnalise, historicoAprendizado, listarAchados, obterCriticasFormatacao, obterProcessamento, prepararCopiaAnalise } from "@/lib/analise.functions";
import { CriticasFormatacao } from "@/components/CriticasFormatacao";
import { rotuloOrigem } from "@/lib/criticas-formatacao";
import { baixarBytesLayout } from "@/lib/preencher-layout";
import { baixarLinhasFonte, gerarArquivosLayout } from "@/lib/envio-processamento";
import { abrirProcessamento } from "@/lib/carregar-processamento";
import { revisarRegra } from "@/lib/analise-aneel";
import { colunasSaoRoa } from "@/lib/roa";
import { obterConfigCriticas } from "@/lib/criticas.functions";
import { useConfirmarIA } from "@/components/ConfirmarIA";
import { codigosCriticas, padroesRepetidos, resumoSeveridade } from "@/lib/resultados-vista";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/analise")({
  // processamento: aberto ao finalizar a Formatação; só pré-seleciona, nada é executado.
  validateSearch: (s: Record<string, unknown>): { processamento?: string } => (typeof s["processamento"] === "string" ? { processamento: s["processamento"] } : {}),
  head: () => ({
    meta: [
      { title: "Análise de planilhas | Guardião Auxiliar BRR" },
      { name: "description", content: "Aplicação das regras de negócio célula a célula nas planilhas Aneel geradas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Análise de planilhas | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Críticas por célula com aceite ou recusa e correção." },
    ],
  }),
  component: Analise,
});

const rota = getRouteApi("/analise");
const POR_PAGINA = 50;
const cor = { Alta: "bg-destructive/20", Média: "bg-warning/30", Baixa: "bg-primary/10" } as const;
const mostrar = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

function Analise() {
  const qc = useQueryClient();
  const listarP = useServerFn(listarProcessamentos);
  const obter = useServerFn(obterProcessamento);
  const executar = useServerFn(executarAnalise);
  const listarA = useServerFn(listarAchados);
  const decidir = useServerFn(decidirAchado);
  const historico = useServerFn(historicoAprendizado);
  const obterConfig = useServerFn(obterConfigCriticas);
  const preparar = useServerFn(prepararCopiaAnalise);
  const obterCriticas = useServerFn(obterCriticasFormatacao);
  const busca = rota.useSearch();
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false });
  const [procId, setProcId] = useState("");
  const ctx = useContextoTrabalho();
  // Contexto de trabalho: a lista mostra só a entrega/distribuidora e a aba do contexto.
  const visiveis = useMemo(() => processamentos.data ? filtrarPorContexto(processamentos.data, ctx, { porAba: true }) : undefined, [processamentos.data, ctx.distribuidora, ctx.entregaId, ctx.aba]);
  useEffect(() => { if (visiveis && !visiveis.some(p => p.id === procId)) { const c = lerContexto(); const l = visiveis; setProcId((l.find((p) => busca.processamento && p.id === busca.processamento) ?? l.find((p) => c.entregaId && p.entrega_id === c.entregaId && p.aba === c.aba) ?? l.find((p) => c.entregaId && p.entrega_id === c.entregaId) ?? l[0])?.id ?? ""); } }, [visiveis]);
  const escolhido = processamentos.data?.find((p) => p.id === procId);
  // A lista já segue o contexto; escolher um processamento não muda o contexto (evita estreitar a lista sozinho).
  const proc = useQuery({ queryKey: ["processamento", procId], queryFn: async () => abrirProcessamento(await obter({ data: { id: procId } })), enabled: !!procId, retry: false });
  const achados = useQuery({ queryKey: ["achados", procId], queryFn: () => listarA({ data: { id: procId } }), enabled: !!procId, retry: false });
  const criticasFormatacao = useQuery({ queryKey: ["criticas-formatacao", procId], queryFn: () => obterCriticas({ data: { id: procId } }), enabled: !!procId, retry: false });

  const aprendizado = useQuery({ queryKey: ["aprendizado", procId, proc.data?.proc.aba], queryFn: () => historico({ data: { aba: proc.data!.proc.aba, excluir: procId } }), enabled: !!proc.data, retry: false });
  const memoria = new Map((aprendizado.data ?? []).map((a) => [`${a.regra}|${a.coluna}`, a]));
  const [tipo, setTipo] = useState<string>("Obras em Curso");
  const [regras] = useRegras();
  const documentosDisponiveis = useDocumentos();
  const [selecaoDocumentos, setDocumentos] = useState<string[] | null>(null);
  // null mantém o padrão automático; [] representa a escolha explícita de nenhum.
  const documentos = selecaoDocumentos ?? documentosPadrao(documentosDisponiveis.data ?? [], "analise");
  const [rodando, setRodando] = useState(false);
  const ia = useConfirmarIA();
  const [pagina, setPagina] = useState(0);
  const [celula, setCelula] = useState<{ linha: number; coluna: string } | null>(null);
  const [filtro, setFiltro] = useState<"pendente" | "todos">("pendente");
  const [sevFiltro, setSevFiltro] = useState<"" | "Alta" | "Média" | "Baixa">("");
  const [codFiltro, setCodFiltro] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [massa, setMassa] = useState<{ itens: Achado[]; aceitar: boolean; todas?: boolean } | null>(null);
  const [motivoMassa, setMotivoMassa] = useState("");
  const [decidindoMassa, setDecidindoMassa] = useState(false);
  const [edicao, setEdicao] = useState<Record<string, string>>({});
  const [decidindo, setDecidindo] = useState(0);
  const [arquivoPronto, setArquivoPronto] = useState<{ id: string; arquivos: { bytes: Uint8Array; nome: string }[] } | null>(null);
  const revisaoDownload = useRef(0);
  const download = useMutation({
    mutationFn: async (id: string) => {
      const revisao = revisaoDownload.current;
      const copia = await preparar({ data: { id } });
      const resposta = await fetch(copia.url);
      if (!resposta.ok) throw new Error("Não foi possível baixar o arquivo de layout original.");
      const modelo = new Uint8Array(await resposta.arrayBuffer());
      const linhas = await baixarLinhasFonte(copia.fonte);
      const arquivos = await gerarArquivosLayout(modelo, copia.layout, { [copia.fonte.aba]: linhas }, copia.nome, copia.quadrosFixos, undefined, undefined, copia.formatosData);
      return { id, arquivos, revisao };
    },
    onSuccess: (resultado) => { if (resultado.revisao === revisaoDownload.current) setArquivoPronto(resultado); },
    onError: (e) => avisarErro(e, "Não foi possível preparar a cópia da planilha."),
  });
  useEffect(() => { revisaoDownload.current++; setArquivoPronto(null); }, [procId, achados.data, proc.data, rodando, decidindo, decidindoMassa]);
  /** Checks the finished file only; DE-source ROA critiques belong to Formatação. */
  async function automaticas(dp: { proc: { layout_id: string | null; aba: string }; linhas: Record<string, unknown>[]; colunas: { codigo: string }[] }) {
    const cods = dp.colunas.map((c) => c.codigo);
    if (!colunasSaoRoa(cods) || !dp.proc.layout_id) return checagensAutomaticas(dp.linhas, cods);
    // Keep saved sign settings without exposing source uploads or configuration editing here.
    const { config } = await qc.fetchQuery({
      queryKey: ["config-criticas", dp.proc.layout_id, dp.proc.aba],
      queryFn: () => obterConfig({ data: { layoutId: dp.proc.layout_id, aba: dp.proc.aba, colunas: cods } }),
      retry: false,
    });
    return checagensAutomaticas(dp.linhas, cods, config);
  }
  useEffect(() => { setPagina(0); setCelula(null); setEdicao({}); setMassa(null); }, [procId]);

  // Só a rodada mais recente vale para a tela; as anteriores ficam na auditoria.
  const aplicacao = proc.data?.ultimaAplicacao;
  const rodada = aplicacao?.rodada;
  const atuais = useMemo(() => (achados.data ?? []).filter((a) => a.rodada === rodada), [achados.data, rodada]);
  const porCelula = useMemo(() => {
    const m = new Map<string, Achado[]>();
    for (const a of atuais) if (a.status === "pendente") m.set(`${a.linha}|${a.coluna}`, [...(m.get(`${a.linha}|${a.coluna}`) ?? []), a]);
    return m;
  }, [atuais]);
  const lista = atuais.filter((a) => (filtro === "todos" || a.status === "pendente") && (!sevFiltro || a.severidade === sevFiltro) && (!codFiltro || a.regra_codigo === codFiltro) && (!celula || (a.linha === celula.linha && a.coluna === celula.coluna)));

  async function rodar() {
    if (!proc.data) return;
    if (!(await ia.confirmar())) return;
    if (selecaoDocumentos === null) setDocumentos(documentos);
    setRodando(true);
    try {
      const auto = await automaticas(proc.data);
      const r = await executar({ data: { id: procId, tipo, regras: regrasParaTexto(regras, tipo), documentos, automaticos: auto } });
      toast.success(`${r.total} achados (${r.ia} pela IA${r.formatacao ? `, ${r.formatacao.incluidas} da Formatação` : ""}). A IA leu ${r.linhasVistasIA} de ${r.totalLinhas} linhas; as checagens automáticas cobrem todas.`);
      qc.invalidateQueries({ queryKey: ["achados", procId] });
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha na análise.");
    } finally {
      await Promise.all([qc.invalidateQueries({ queryKey: ["processamento", procId] }), qc.invalidateQueries({ queryKey: ["achados", procId] }), qc.invalidateQueries({ queryKey: ["criticas-formatacao", procId] })]);
      setRodando(false);
    }
  }

  // Entrega inteira: aplica as regras em cada aba consolidada da mesma entrega, uma por vez.
  const entregaDoProc = processamentos.data?.find((p) => p.id === procId)?.entrega_id ?? null;
  const daEntrega = (processamentos.data ?? []).filter((p) => entregaDoProc && p.entrega_id === entregaDoProc);
  const ultimaPorAba = [...new Map([...daEntrega].reverse().map((p) => [p.aba, p])).values()];
  async function rodarEntrega() {
    if (!(await ia.confirmar())) return;
    if (selecaoDocumentos === null) setDocumentos(documentos);
    setRodando(true);
    let total = 0;
    try {
      for (const p of ultimaPorAba) {
        const dp = await abrirProcessamento(await obter({ data: { id: p.id } }));
        const auto = await automaticas(dp);
        const r = await executar({ data: { id: p.id, tipo, regras: regrasParaTexto(regras, tipo), documentos, automaticos: auto } });
        total += r.total;
        await Promise.all([qc.invalidateQueries({ queryKey: ["achados", p.id] }), qc.invalidateQueries({ queryKey: ["processamento", p.id] }), qc.invalidateQueries({ queryKey: ["criticas-formatacao", p.id] })]);
      }
      toast.success(`${ultimaPorAba.length} abas analisadas, ${total} achados. Escolha cada aba na lista para decidir.`);
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha na análise da entrega.");
    } finally {
      await Promise.all([qc.invalidateQueries({ queryKey: ["processamento", procId] }), qc.invalidateQueries({ queryKey: ["achados", procId] })]);
      setRodando(false);
    }
  }

  async function decidirUm(a: Achado, aceitar: boolean) {
    setDecidindo(n => n + 1);
    try {
      const txt = edicao[a.id];
      const valor = txt === undefined ? undefined : txt === "" ? null : Number.isFinite(Number(txt.replace(",", "."))) && /^-?[\d.,]+$/.test(txt) ? Number(txt.replace(",", ".")) : txt;
      await decidir({ data: { id: a.id, aceitar, valor } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["achados", procId] }),
        ...(aceitar ? [qc.invalidateQueries({ queryKey: ["processamento", procId] })] : []),
      ]);
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha ao decidir.");
    } finally {
      setDecidindo(n => n - 1);
    }
  }

  const resumo = resumoSeveridade(atuais);
  const codigos = codigosCriticas(atuais);
  const padroes = padroesRepetidos(atuais);
  const pendentes = atuais.filter((a) => a.status === "pendente");
  const ocupado = rodando || !!decidindo || decidindoMassa || proc.isFetching || achados.isFetching || proc.isError || achados.isError || aplicacao?.status !== "concluida";
  const valorEmMassa = (a: Achado) => {
    const txt = edicao[a.id];
    if (txt === undefined) return a.valor_sugerido;
    return txt.trim() === "" ? null : Number.isFinite(Number(txt.replace(",", "."))) && /^-?[\d.,]+$/.test(txt) ? Number(txt.replace(",", ".")) : txt;
  };
  const semValorMassa = massa?.aceitar ? massa.itens.filter(a => { const v = valorEmMassa(a); return v === null || v === undefined || (typeof v === "string" && !v.trim()); }).length ?? 0 : 0;
  async function decidirMassa() {
    if (!massa || ocupado || (massa.todas && semValorMassa > 0)) return;
    setDecidindoMassa(true);
    let ok = 0;
    try {
      // Cada achado é decidido e registrado individualmente, como na decisão unitária.
      for (const a of massa.itens) { await decidir({ data: { id: a.id, aceitar: massa.aceitar, ...(massa.aceitar ? { valor: valorEmMassa(a) } : {}) } }); ok++; }
      toast.success(`${ok} achado(s) ${massa.aceitar ? "aceitos" : "recusados"} e registrados na auditoria. Próximo: revise os pendentes restantes.`);
      setMassa(null); setMotivoMassa("");
    } catch (e) { setMassa(null); avisarErro(e, `${ok} de ${massa.itens.length} foram decididos; confira os pendentes antes de tentar novamente.`); }
    finally { await Promise.all([qc.invalidateQueries({ queryKey: ["achados", procId] }), qc.invalidateQueries({ queryKey: ["processamento", procId] })]); setDecidindoMassa(false); }
  }

  const d = visiveis?.some(p => p.id === procId) ? proc.data : undefined;
  const totalPaginas = d ? Math.max(1, Math.ceil(d.linhas.length / POR_PAGINA)) : 1;
  const pend = atuais.filter((a) => a.status === "pendente").length;
  const podeBaixar = !!d?.proc.layout_id && aplicacao?.status === "concluida" && pend === 0 && !rodando && !decidindo && !decidindoMassa && !proc.isFetching && !achados.isFetching && !achados.isError && !proc.isError && !download.isPending;
  // Finalizar só navega: exige a última aplicação concluída e nenhuma crítica pendente; não conclui a entrega.
  const podeFinalizar = !!d && aplicacao?.status === "concluida" && pend === 0 && !rodando && !decidindo && !decidindoMassa && !proc.isFetching && !achados.isFetching && !achados.isError && !proc.isError;
  const motivoFinalizar = !d ? "Selecione um processamento." : !aplicacao ? "Aplique as regras antes de finalizar." : aplicacao.status !== "concluida" ? "A última aplicação não foi concluída. Reaplique as regras." : pend ? `Trate as ${pend} críticas pendentes antes de finalizar.` : "Aguarde a conclusão das operações.";
  const motivoDownload = !d?.proc.layout_id ? "Selecione um processamento com layout original vinculado." : !aplicacao ? "Aplique as regras e trate as críticas antes de baixar." : aplicacao.status !== "concluida" ? "A última aplicação não foi concluída. Reaplique as regras antes de baixar." : pend ? `Trate as ${pend} críticas pendentes da última aplicação, inclusive as ocultas pelos filtros.` : "Aguarde a conclusão das operações e o carregamento dos dados.";

  const botaoFinalizar = podeFinalizar ? <Button asChild><Link to="/relatorios" search={{ processamento: procId }} title="Abrir o Risco de glosa deste processamento, sem concluir a entrega">Finalizar análise e ir para Risco de glosa</Link></Button> : <Button disabled title={motivoFinalizar}>Finalizar análise e ir para Risco de glosa</Button>;

  return (
    <div className="workspace-page">
      {ia.dialogo}
      <Cabecalho titulo="Análise de planilhas" subtitulo="Escolha um processamento gerado na Formatação Aneel, aplique as regras e decida cada crítica. Aceitar corrige a célula; recusar mantém o valor original. Tudo fica registrado na auditoria." />
      {visiveis && !visiveis.length && <p className="text-sm">Nenhum processamento neste contexto. Gere um em <Link to="/formatacao" className="underline">Formatação Aneel</Link>.</p>}
      {processamentos.isError && <p className="text-sm text-destructive">Não foi possível carregar os processamentos.</p>}
      <section className="work-toolbar flex-col items-stretch">
        <div className="flex w-full flex-wrap items-start gap-4">
        <label className="w-full space-y-1.5 sm:w-80">
          <span className="block text-xs font-medium text-muted-foreground">Processamento</span>
          <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={procId} disabled={decidindoMassa || !!decidindo} onChange={(e) => setProcId(e.target.value)}>
            {visiveis?.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.linhas} linhas)</option>)}
          </select>
        </label>
        <Selecao label="Tipo de extração (regras)" valor={tipo} onChange={setTipo} opcoes={TIPOS} />
        </div>
        <div className="flex w-full flex-wrap items-center gap-4">
        <SeletorDocumentos processo="analise" selecionados={documentos} onChange={setDocumentos} />
        <Button onClick={rodar} disabled={!d || !!massa || !!decidindo || decidindoMassa || rodando || documentosDisponiveis.isPending || documentosDisponiveis.isError}>{rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Aplicar regras nesta aba</Button>
        {ultimaPorAba.length > 1 && <Button variant="outline" onClick={rodarEntrega} disabled={!!massa || !!decidindo || decidindoMassa || rodando || documentosDisponiveis.isPending || documentosDisponiveis.isError}>Aplicar em toda a entrega ({ultimaPorAba.length} abas)</Button>}
        <Button variant="outline" onClick={() => { setArquivoPronto(null); download.mutate(procId); }} disabled={!podeBaixar} title={podeBaixar ? "Preparar uma cópia do layout com a aba selecionada e as correções gravadas." : motivoDownload}>{download.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar parcial</Button>
        {botaoFinalizar}
        {arquivoPronto?.id === procId && podeBaixar && <Button variant="outline" onClick={() => { for (const a of arquivoPronto.arquivos) baixarBytesLayout(a.bytes, a.nome); }}><Download className="h-4 w-4" />{arquivoPronto.arquivos.length > 1 ? `Baixar ${arquivoPronto.arquivos.length} arquivos preparados` : "Baixar arquivo preparado"}</Button>}
        </div>
        {!podeFinalizar && d && <p className="text-xs text-muted-foreground">Finalizar análise: {motivoFinalizar}</p>}
        <p role="status" className="text-xs text-muted-foreground">{arquivoPronto?.id === procId && podeBaixar ? "Cópia pronta. Clique em Baixar arquivo preparado para salvar." : podeBaixar ? (atuais.length ? "Todas as críticas foram tratadas. Baixe uma cópia parcial com a aba selecionada; as demais abas do modelo ficam preservadas." : "Aplicação concluída sem críticas. Baixe uma cópia parcial com a aba selecionada; as demais abas do modelo ficam preservadas.") : motivoDownload}</p>
      </section>

      {procId && visiveis?.some((p) => p.id === procId) && <CriticasFormatacao info={criticasFormatacao.data} carregando={criticasFormatacao.isLoading} erro={criticasFormatacao.isError} rodadaAtual={aplicacao?.rodada} contexto="analise" nomeArquivo="criticas-formatacao.xlsx" />}
      {proc.isLoading && <p className="mt-6 text-sm text-muted-foreground">Carregando planilha…</p>}
      {proc.isError && <p className="mt-6 text-sm text-destructive">Não foi possível abrir o processamento: {proc.error instanceof Error && proc.error.message ? proc.error.message : "motivo não informado"}</p>}

      {d && (
        <Card className="mt-6 p-2">
          <div className="flex flex-wrap items-center gap-2 border-b p-2">
            <span className="rounded-t border border-b-0 bg-background px-3 py-1 text-xs font-medium">Aba {nomeAba(d.proc.aba)}</span>
            <span className="text-xs text-muted-foreground">{d.linhas.length} linhas · {d.colunas.length} colunas · {pend} críticas pendentes</span>
            {celula && <Button size="sm" variant="ghost" onClick={() => setCelula(null)}>Limpar seleção de célula</Button>}
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-max text-xs">
              <thead className="sticky top-0 bg-muted">
                <tr><th className="border px-2 py-1">#</th>{d.colunas.map((c) => <th key={c.codigo} title={c.nome} className="border px-2 py-1 text-left font-medium">{c.codigo}</th>)}</tr>
              </thead>
              <tbody>
                {d.linhas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((l, k) => {
                  const i = pagina * POR_PAGINA + k;
                  return (
                    <tr key={i}>
                      <td className="border px-2 py-1 text-muted-foreground">{i + 1}</td>
                      {d.colunas.map((c) => {
                        const ac = porCelula.get(`${i}|${c.codigo}`);
                        const sev = ac?.some((a) => a.severidade === "Alta") ? "Alta" : ac?.some((a) => a.severidade === "Média") ? "Média" : ac ? "Baixa" : null;
                        const ativa = celula?.linha === i && celula.coluna === c.codigo;
                        return (
                          <td key={c.codigo} className={`border px-2 py-1 ${sev ? `${cor[sev]} cursor-pointer` : ""} ${ativa ? "outline-2 outline-primary" : ""}`} title={ac?.map((a) => `${a.regra_codigo}: ${a.comentario}`).join("\n")} onClick={() => ac && setCelula({ linha: i, coluna: c.codigo })}>
                            {mostrar(l[c.codigo])}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2 p-2 text-xs">
            <Button size="sm" variant="outline" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
            <span>Página {pagina + 1} de {totalPaginas}</span>
            <Button size="sm" variant="outline" disabled={pagina + 1 >= totalPaginas} onClick={() => setPagina(pagina + 1)}>Próxima</Button>
          </div>
        </Card>
      )}

      {d && (
        <Card className="mt-6 p-4">
          {!!atuais.length && <div role="group" aria-label="Resumo por severidade" className="mb-3 grid gap-2 sm:grid-cols-4">
            {(["Alta", "Média", "Baixa"] as const).map((sv) => <button key={sv} type="button" aria-pressed={sevFiltro === sv} onClick={() => setSevFiltro(sevFiltro === sv ? "" : sv)} className={`rounded-md border p-3 text-left focus-visible:outline-2 focus-visible:outline-ring ${sevFiltro === sv ? "border-primary bg-primary/5" : ""}`}><span className="block text-xs text-muted-foreground">Severidade {sv}</span><span className={`text-xl font-semibold ${sv === "Alta" ? "text-destructive" : ""}`}>{resumo[sv]}</span></button>)}
            <div className="rounded-md border p-3"><span className="block text-xs text-muted-foreground">Pendentes de decisão</span><span className="text-xl font-semibold">{resumo.pendentes}</span></div>
          </div>}
          {codigos.length > 1 && <div role="group" aria-label="Filtrar por crítica" className="mb-3 flex flex-wrap gap-1">
            <button type="button" aria-pressed={!codFiltro} onClick={() => setCodFiltro("")} className={`rounded-full border px-2 py-0.5 text-xs ${!codFiltro ? "border-primary bg-primary/10 font-semibold" : ""}`}>Todas</button>
            {codigos.map((c) => <button key={c} type="button" aria-pressed={codFiltro === c} onClick={() => setCodFiltro(codFiltro === c ? "" : c)} className={`rounded-full border px-2 py-0.5 text-xs ${codFiltro === c ? "border-primary bg-primary/10 font-semibold" : ""}`}>{c} ({atuais.filter((a) => a.regra_codigo === c).length})</button>)}
          </div>}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={!pendentes.length || ocupado} onClick={() => setMassa({ itens: pendentes, aceitar: true, todas: true })}>Aceitar todas as pendentes</Button>
            <Button variant="outline" disabled={!pendentes.length || ocupado} onClick={() => setMassa({ itens: pendentes, aceitar: false, todas: true })}>Recusar todas as pendentes</Button>
            <span className="text-xs text-muted-foreground">Inclui pendentes ocultas pelos filtros; preserva decisões anteriores e críticas somente de consulta.</span>
          </div>
          {padroes.size > 0 && <details className="mb-3 rounded-md border p-3 text-xs"><summary className="cursor-pointer font-medium">Achados repetidos do mesmo padrão ({padroes.size})</summary>
            <ul className="mt-2 space-y-2">{[...padroes.values()].map((g) => <li key={g[0]!.id} className="flex flex-wrap items-center gap-2"><span className="min-w-0 grow">{g[0]!.regra_codigo} · {g[0]!.coluna} · sugere <b>{mostrar(g[0]!.valor_sugerido)}</b> · {g.length} pendentes</span>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setMassa({ itens: g, aceitar: true })}>Aceitar todos ({g.length})</Button>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setMassa({ itens: g, aceitar: false })}>Recusar todos ({g.length})</Button></li>)}</ul></details>}
          <Dialog open={!!massa} onOpenChange={(o) => { if (!o && !decidindoMassa) setMassa(null); }}>
            <DialogContent><DialogHeader><DialogTitle>{massa?.aceitar ? "Aceitar" : "Recusar"} {massa?.itens.length} {massa?.todas ? "críticas pendentes da última aplicação" : "achados do mesmo padrão"}?</DialogTitle>
              <DialogDescription>Cada achado é decidido e registrado individualmente na auditoria, com o seu nome. {massa?.aceitar ? "Aceitar aplica os valores preenchidos ou sugeridos às células." : "Recusar mantém os valores originais."}</DialogDescription></DialogHeader>
              {massa?.todas && <p className="text-xs">Inclui todas as pendentes, mesmo as ocultas pelos filtros. Decisões anteriores e críticas somente de consulta não serão alteradas.</p>}
              {massa?.todas && semValorMassa > 0 && <p role="alert" className="text-sm text-destructive">{semValorMassa} crítica(s) sem valor para aplicar. Preencha os valores ou decida essas críticas individualmente antes de aceitar todas.</p>}
              <p className="text-xs">Linhas: {massa?.itens.slice(0, 20).map((a) => a.linha + 1).join(", ")}{(massa?.itens.length ?? 0) > 20 ? "…" : ""}</p>
              <label className="text-xs">Motivo (para sua referência)<Input value={motivoMassa} onChange={(e) => setMotivoMassa(e.target.value)} /></label>
              <DialogFooter><Button variant="outline" disabled={decidindoMassa} onClick={() => setMassa(null)}>Cancelar</Button><Button disabled={ocupado || (!!massa?.todas && semValorMassa > 0)} onClick={decidirMassa}>{decidindoMassa ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Confirmar</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium">Críticas {celula ? `da linha ${celula.linha + 1}, coluna ${celula.coluna}` : "da última aplicação"}</p>
            <select aria-label="Filtrar críticas" className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={filtro} onChange={(e) => setFiltro(e.target.value as "pendente" | "todos")}>
              <option value="pendente">Somente pendentes</option>
              <option value="todos">Todas</option>
            </select>
            <span className="text-xs text-muted-foreground">{lista.length} itens</span>
          </div>
          {!atuais.length && <p className="text-sm text-muted-foreground">{aplicacao?.status === "concluida" ? "Aplicação concluída sem críticas." : "Nenhuma crítica ainda. Clique em Aplicar regras."}</p>}
          <div className="space-y-2">
            {lista.slice(0, 200).map((a) => (
              <div key={a.id} className="grid gap-2 rounded border p-3 text-sm md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{a.regra_codigo}</Badge>
                    <Badge className={a.severidade === "Alta" ? "bg-destructive" : ""}>{a.severidade}</Badge>
                    <span className="text-xs text-muted-foreground">Linha {a.linha + 1} · {a.coluna} · {rotuloOrigem(a.origem)}</span>
                  </div>
                  <p className="mt-1">{a.comentario}</p>
                  {a.regra_texto && <p className="mt-1 text-xs text-muted-foreground">{a.regra_texto}</p>}
                  <button type="button" aria-expanded={aberto === a.id} onClick={() => setAberto(aberto === a.id ? null : a.id)} className="mt-1 text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{aberto === a.id ? "Ocultar detalhes" : "Ver valor, regra e trilha"}</button>
                  {aberto === a.id && <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-md bg-muted/50 p-2 text-xs">
                    <dt className="font-medium">Valor original</dt><dd>{mostrar(a.valor_original)}</dd>
                    <dt className="font-medium">Valor sugerido</dt><dd>{mostrar(a.valor_sugerido)}</dd>
                    <dt className="font-medium">Regra</dt><dd>{a.regra_codigo}{a.regra_texto ? ` — ${a.regra_texto}` : ""}</dd>
                    <dt className="font-medium">Justificativa</dt><dd>{a.comentario}</dd>
                    <dt className="font-medium">Trilha</dt><dd>Linha {a.linha + 1}, coluna {a.coluna} · origem {a.origem === "ia" ? "IA (amostra)" : a.origem === "formatacao" ? "Formatação (Passo 5, aprovada no salvamento)" : "checagem automática"} · criado em {new Date(a.created_at).toLocaleString("pt-BR")}{a.decidido_em ? ` · ${a.status} por ${a.decidido_por} em ${new Date(a.decidido_em).toLocaleString("pt-BR")}` : " · aguardando decisão"}{a.situacao_posterior ? ` · reextração: ${a.situacao_posterior}` : ""}</dd>
                  </dl>}
                  {(() => {
                    const h = memoria.get(`${a.regra_codigo}|${a.coluna}`);
                    if (!h) return null;
                    return (
                      <p className={`mt-1 text-xs ${revisarRegra(h) ? "text-destructive" : "text-muted-foreground"}`}>
                        Já ocorreu em processamentos anteriores: {h.aceitos} aceitas, {h.recusados} recusadas. Ex.: {h.exemplos[0]}.
                        {revisarRegra(h) && " Recusas repetidas: vale revisar esta regra."}
                      </p>
                    );
                  })()}
                </div>
                <div className="text-xs">
                  <p>Original: <b>{mostrar(a.valor_original)}</b></p>
                  {a.status === "pendente" ? (
                    <label className="mt-1 block">Valor a aplicar
                      <Input className="mt-1 h-8" value={edicao[a.id] ?? (a.valor_sugerido === null ? "" : String(a.valor_sugerido))} onChange={(e) => setEdicao({ ...edicao, [a.id]: e.target.value })} />
                    </label>
                  ) : <p>Final: <b>{mostrar(a.valor_final)}</b></p>}
                </div>
                <div className="flex items-start gap-2">
                  {a.status === "pendente" ? (
                    <>
                      <Button size="sm" disabled={ocupado || !!massa} onClick={() => decidirUm(a, true)}><Check className="h-4 w-4" /> Aceitar</Button>
                      <Button size="sm" variant="outline" disabled={ocupado || !!massa} onClick={() => decidirUm(a, false)}><X className="h-4 w-4" /> Recusar</Button>
                    </>
                  ) : <Badge variant={a.status === "aceito" ? "default" : "secondary"}>{a.status === "aceito" ? "Aceito" : "Recusado"} · {a.decidido_por}</Badge>}
                </div>
              </div>
            ))}
            {lista.length > 200 && <p className="text-xs text-muted-foreground">Mostrando 200 de {lista.length}. Clique numa célula destacada para filtrar.</p>}
          </div>
          <section aria-label="Conclusão da análise" className="mt-4 space-y-2 border-t pt-4">
            {botaoFinalizar}
            <p className="text-xs text-muted-foreground">{podeFinalizar ? "Todas as críticas foram tratadas. Abra o Risco de glosa deste processamento, sem concluir a entrega." : motivoFinalizar}</p>
          </section>
        </Card>
      )}
    </div>
  );
}
