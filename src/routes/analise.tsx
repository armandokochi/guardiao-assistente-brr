import { avisarErro } from "@/lib/erros-ui";
import { documentosPadrao } from "@/lib/documentos-padrao";
import { lerContexto, useEspelharContexto } from "@/lib/contexto-trabalho";
import { nomeAba } from "@/lib/siglas-aneel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Play, X } from "lucide-react";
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
import { decidirAchado, executarAnalise, historicoAprendizado, listarAchados, obterProcessamento } from "@/lib/analise.functions";
import { revisarRegra } from "@/lib/analise-aneel";
import { colunasSaoRoa } from "@/lib/roa";
import { colunasUsadasPorArquivo, criticasRoa, type OpcoesCriticasRoa, type ResultadoCriticasRoa } from "@/lib/criticas-roa";
import type { ConfigCriticasAba } from "@/lib/criticas-config";
import { CriticasRoa } from "@/components/CriticasRoa";
import { useConfirmarIA } from "@/components/ConfirmarIA";

export const Route = createFileRoute("/analise")({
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
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false });
  const [procId, setProcId] = useState("");
  useEffect(() => { if (processamentos.data && !processamentos.data.some(p => p.id === procId)) { const c = lerContexto(); const l = processamentos.data; setProcId((l.find((p) => c.entregaId && p.entrega_id === c.entregaId && p.aba === c.aba) ?? l.find((p) => c.entregaId && p.entrega_id === c.entregaId) ?? l[0])?.id ?? ""); } }, [processamentos.data]);
  const escolhido = processamentos.data?.find((p) => p.id === procId);
  useEspelharContexto(escolhido ? { aba: escolhido.aba, ...(escolhido.distribuidora ? { distribuidora: escolhido.distribuidora } : {}) } : {}, !!escolhido);
  const proc = useQuery({ queryKey: ["processamento", procId], queryFn: () => obter({ data: { id: procId } }), enabled: !!procId, retry: false });
  const achados = useQuery({ queryKey: ["achados", procId], queryFn: () => listarA({ data: { id: procId } }), enabled: !!procId, retry: false });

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
  const [edicao, setEdicao] = useState<Record<string, string>>({});
  const [opRoa, setOpRoa] = useState<OpcoesCriticasRoa>({});
  const [cfgRoa, setCfgRoa] = useState<ConfigCriticasAba | undefined>();
  const [resultadoRoa, setResultadoRoa] = useState<ResultadoCriticasRoa | null>(null);
  useEffect(() => { setResultadoRoa(null); }, [procId]);
  /** Checagens gerais + críticas do ROA (quando o quadro é ROA), sempre sobre todas as linhas. */
  function automaticas(dp: { proc: { arquivos: string[]; juncao: unknown; mapa: unknown }; linhas: Record<string, unknown>[]; colunas: { codigo: string }[] }, atual: boolean) {
    const cods = dp.colunas.map((c) => c.codigo);
    const auto = checagensAutomaticas(dp.linhas, cods, atual ? cfgRoa : undefined);
    if (!colunasSaoRoa(cods)) return auto;
    const r = criticasRoa(dp.linhas, cods, { ...opRoa, ...(opRoa.arquivosRecebidos ? { arquivosEsperados: colunasUsadasPorArquivo(dp.proc.arquivos, dp.proc.juncao, dp.proc.mapa) } : {}) });
    if (atual) setResultadoRoa(r);
    return [...auto, ...r.achados];
  }
  useEffect(() => { setPagina(0); setCelula(null); }, [procId]);

  // Só a rodada mais recente vale para a tela; as anteriores ficam na auditoria.
  const rodada = achados.data?.[0]?.rodada;
  const atuais = useMemo(() => (achados.data ?? []).filter((a) => a.rodada === rodada), [achados.data, rodada]);
  const porCelula = useMemo(() => {
    const m = new Map<string, Achado[]>();
    for (const a of atuais) if (a.status === "pendente") m.set(`${a.linha}|${a.coluna}`, [...(m.get(`${a.linha}|${a.coluna}`) ?? []), a]);
    return m;
  }, [atuais]);
  const lista = atuais.filter((a) => (filtro === "todos" || a.status === "pendente") && (!celula || (a.linha === celula.linha && a.coluna === celula.coluna)));

  async function rodar() {
    if (!proc.data) return;
    if (!(await ia.confirmar())) return;
    if (selecaoDocumentos === null) setDocumentos(documentos);
    setRodando(true);
    try {
      const auto = automaticas(proc.data, true);
      const r = await executar({ data: { id: procId, tipo, regras: regrasParaTexto(regras, tipo), documentos, automaticos: auto } });
      toast.success(`${r.total} achados (${r.ia} pela IA). A IA leu ${r.linhasVistasIA} de ${r.totalLinhas} linhas; as checagens automáticas cobrem todas.`);
      qc.invalidateQueries({ queryKey: ["achados", procId] });
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha na análise.");
    } finally {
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
        const dp = await obter({ data: { id: p.id } });
        const auto = automaticas(dp, dp.proc.id === procId);
        const r = await executar({ data: { id: p.id, tipo, regras: regrasParaTexto(regras, tipo), documentos, automaticos: auto } });
        total += r.total;
        qc.invalidateQueries({ queryKey: ["achados", p.id] });
      }
      toast.success(`${ultimaPorAba.length} abas analisadas, ${total} achados. Escolha cada aba na lista para decidir.`);
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha na análise da entrega.");
    } finally {
      setRodando(false);
    }
  }

  async function decidirUm(a: Achado, aceitar: boolean) {
    try {
      const txt = edicao[a.id];
      const valor = txt === undefined ? undefined : txt === "" ? null : Number.isFinite(Number(txt.replace(",", "."))) && /^-?[\d.,]+$/.test(txt) ? Number(txt.replace(",", ".")) : txt;
      await decidir({ data: { id: a.id, aceitar, valor } });
      qc.invalidateQueries({ queryKey: ["achados", procId] });
      if (aceitar) qc.invalidateQueries({ queryKey: ["processamento", procId] });
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha ao decidir.");
    }
  }

  const d = processamentos.data?.some(p => p.id === procId) ? proc.data : undefined;
  const totalPaginas = d ? Math.max(1, Math.ceil(d.linhas.length / POR_PAGINA)) : 1;
  const pend = atuais.filter((a) => a.status === "pendente").length;

  return (
    <div className="workspace-page">
      {ia.dialogo}
      <Cabecalho titulo="Análise de planilhas" subtitulo="Escolha um processamento gerado na Formatação Aneel, aplique as regras e decida cada crítica. Aceitar corrige a célula; recusar mantém o valor original. Tudo fica registrado na auditoria." />
      {processamentos.data && !processamentos.data.length && <p className="text-sm">Nenhum processamento. Gere um em <Link to="/formatacao" className="underline">Formatação Aneel</Link>.</p>}
      {processamentos.isError && <p className="text-sm text-destructive">Não foi possível carregar os processamentos.</p>}
      <section className="work-toolbar flex-col items-stretch">
        <div className="flex w-full flex-wrap items-start gap-4">
        <label className="w-full space-y-1.5 sm:w-80">
          <span className="block text-xs font-medium text-muted-foreground">Processamento</span>
          <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={procId} onChange={(e) => setProcId(e.target.value)}>
            {processamentos.data?.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.linhas} linhas)</option>)}
          </select>
        </label>
        <Selecao label="Tipo de extração (regras)" valor={tipo} onChange={setTipo} opcoes={TIPOS} />
        </div>
        <div className="flex w-full flex-wrap items-center gap-4">
        <SeletorDocumentos processo="analise" selecionados={documentos} onChange={setDocumentos} />
        <Button onClick={rodar} disabled={!d || rodando || documentosDisponiveis.isPending || documentosDisponiveis.isError}>{rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Aplicar regras nesta aba</Button>
        {ultimaPorAba.length > 1 && <Button variant="outline" onClick={rodarEntrega} disabled={rodando || documentosDisponiveis.isPending || documentosDisponiveis.isError}>Aplicar em toda a entrega ({ultimaPorAba.length} abas)</Button>}
        </div>
      </section>

      {d && colunasSaoRoa(d.colunas.map((c) => c.codigo)) && <CriticasRoa layoutId={d.proc.layout_id} aba={d.proc.aba} colunas={d.colunas.map((c) => c.codigo)} resultado={resultadoRoa} onChange={(op, c) => { setOpRoa(op); setCfgRoa(c); }} />}

      {proc.isLoading && <p className="mt-6 text-sm text-muted-foreground">Carregando planilha…</p>}
      {proc.isError && <p className="mt-6 text-sm text-destructive">Não foi possível abrir o processamento.</p>}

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
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium">Críticas {celula ? `da linha ${celula.linha + 1}, coluna ${celula.coluna}` : "da última aplicação"}</p>
            <select aria-label="Filtrar críticas" className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={filtro} onChange={(e) => setFiltro(e.target.value as "pendente" | "todos")}>
              <option value="pendente">Somente pendentes</option>
              <option value="todos">Todas</option>
            </select>
            <span className="text-xs text-muted-foreground">{lista.length} itens</span>
          </div>
          {!atuais.length && <p className="text-sm text-muted-foreground">Nenhuma crítica ainda. Clique em "Aplicar regras".</p>}
          <div className="space-y-2">
            {lista.slice(0, 200).map((a) => (
              <div key={a.id} className="grid gap-2 rounded border p-3 text-sm md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{a.regra_codigo}</Badge>
                    <Badge className={a.severidade === "Alta" ? "bg-destructive" : ""}>{a.severidade}</Badge>
                    <span className="text-xs text-muted-foreground">Linha {a.linha + 1} · {a.coluna} · {a.origem === "ia" ? "IA" : "Automática"}</span>
                  </div>
                  <p className="mt-1">{a.comentario}</p>
                  {a.regra_texto && <p className="mt-1 text-xs text-muted-foreground">{a.regra_texto}</p>}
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
                      <Button size="sm" onClick={() => decidirUm(a, true)}><Check className="h-4 w-4" /> Aceitar</Button>
                      <Button size="sm" variant="outline" onClick={() => decidirUm(a, false)}><X className="h-4 w-4" /> Recusar</Button>
                    </>
                  ) : <Badge variant={a.status === "aceito" ? "default" : "secondary"}>{a.status === "aceito" ? "Aceito" : "Recusado"} · {a.decidido_por}</Badge>}
                </div>
              </div>
            ))}
            {lista.length > 200 && <p className="text-xs text-muted-foreground">Mostrando 200 de {lista.length}. Clique numa célula destacada para filtrar.</p>}
          </div>
        </Card>
      )}
    </div>
  );
}
