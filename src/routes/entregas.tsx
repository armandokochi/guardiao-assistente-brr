import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/Estados";
import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { lerContexto, mudarContexto, useContextoTrabalho, useEspelharContexto } from "@/lib/contexto-trabalho";
import { entregasDoContexto } from "@/lib/filtro-contexto";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Eye, Loader2, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { rotuloDist, useDistribuidoras } from "@/lib/store";
import { nomeAba } from "@/lib/siglas-aneel";
import { progressoEntrega } from "@/lib/entregas";
import { TIPOS_LAUDO, periodoPadrao, rotuloPeriodo, usaAnoInteiro, validarPeriodo, type TipoLaudo } from "@/lib/periodo-entrega";
import { baixarBytesLayout } from "@/lib/preencher-layout";
import { gerarArquivosPorFluxo, type Progresso } from "@/lib/envio-processamento";
import { BarraProgresso } from "@/components/BarraProgresso";
import { ConclusaoManual, SeloSituacao } from "@/components/ConclusaoManual";
import { finalLiberado, conclusaoVigente } from "@/lib/conclusao-manual";
import { criarEntrega, prepararCopiaEntrega, aprovarNaoAplicavel, detalharEntrega, escolherProcessamento, listarEntregas, resumirEntregas } from "@/lib/entregas.functions";

export const Route = createFileRoute("/entregas")({
  head: () => ({
    meta: [
      { title: "Entregas Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Controle das abas consolidadas e do que falta para a entrega final Aneel." },
      { property: "og:title", content: "Entregas Aneel | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Preenchimento do layout por abas, colunas e linhas, com pendências e justificativas aprovadas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Entregas,
});


function Entregas() {
  const qc = useQueryClient();
  const listar = useServerFn(listarEntregas);
  const criar = useServerFn(criarEntrega);
  const detalhar = useServerFn(detalharEntrega);
  const escolher = useServerFn(escolherProcessamento);
  const preparar = useServerFn(prepararCopiaEntrega);
  const justificar = useServerFn(aprovarNaoAplicavel);
  const ctx = useContextoTrabalho();
  const [verTodas, setVerTodas] = useState(false);
  const entregas = useQuery({ queryKey: ["entregas-aneel"], queryFn: () => listar(), retry: false, select: (l) => entregasDoContexto(l, ctx, verTodas) });
  const resumirFn = useServerFn(resumirEntregas);
  const resumos = useQuery({ queryKey: ["entregas-aneel", "resumo"], queryFn: () => resumirFn(), retry: false, select: (l) => entregasDoContexto(l, ctx, verTodas) });
  const [id, setId] = useState("");
  // Trocar o contexto leva para a entrega dele; sem entrega, a primeira da lista filtrada.
  useEffect(() => { if (ctx.entregaId && entregas.data?.some((e) => e.id === ctx.entregaId)) setId(ctx.entregaId); else if (id && entregas.data && !entregas.data.some((e) => e.id === id)) setId(entregas.data[0]?.id ?? ""); }, [ctx.entregaId, ctx.distribuidora, entregas.data]);
  useEffect(() => { if (!id && entregas.data?.[0]) setId(entregas.data.find((e) => e.id === lerContexto().entregaId)?.id ?? entregas.data[0].id); }, [entregas.data]);
  const escolhida = entregas.data?.find((e) => e.id === id);
  useEspelharContexto(escolhida ? { entregaId: escolhida.id, referencia: escolhida.referencia, tipoLaudo: escolhida.tipo_laudo, periodo: rotuloPeriodo(escolhida), distribuidora: escolhida.distribuidora } : {}, !!escolhida);
  const det = useQuery({ queryKey: ["entrega", id], queryFn: () => detalhar({ data: { id } }), enabled: !!id, retry: false });

  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState("");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) { const c = lerContexto().distribuidora; setDist(opcoesDist.includes(c) ? c : opcoesDist[0]); } }, [opcoesDist.join("|")]);
  useEffect(() => { if (ctx.distribuidora && opcoesDist.includes(ctx.distribuidora)) setDist(ctx.distribuidora); }, [ctx.distribuidora]);
  const [ref, setRef] = useState(new Date().toISOString().slice(0, 7));
  const [tipo, setTipo] = useState<TipoLaudo>("Anual");
  const [ano, setAno] = useState(new Date().getFullYear());
  const [periodo, setPeriodo] = useState(() => periodoPadrao("Anual", new Date().toISOString().slice(0, 7), new Date().getFullYear()));
  useEffect(() => { setPeriodo(periodoPadrao(tipo, ref, ano)); }, [tipo, ref, ano]);
  const erroPeriodo = validarPeriodo(periodo);
  const nova = useMutation({
    mutationFn: async () => {
      const r = await criar({ data: { distribuidora: dist, tipo_laudo: tipo, inicio: periodo.inicio, fim: periodo.fim, confirmarSobreposicao: false } });
      if (r.id || !r.sobreposicao.length) return r;
      if (!window.confirm(`O período se sobrepõe a outra entrega ${tipo} desta distribuidora: ${r.sobreposicao.join("; ")}. Abrir mesmo assim?`)) return r;
      return criar({ data: { distribuidora: dist, tipo_laudo: tipo, inicio: periodo.inicio, fim: periodo.fim, confirmarSobreposicao: true } });
    },
    onSuccess: (r) => { if (!r.id) return; qc.invalidateQueries({ queryKey: ["entregas-aneel"] }); setId(r.id); toast.success("Entrega aberta."); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Falha ao abrir a entrega."),
  });
  const trocar = useMutation({
    mutationFn: (v: { aba: string; processamento: string }) => escolher({ data: { id, ...v } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["entrega", id] }); qc.invalidateQueries({ queryKey: ["entregas-aneel"] }); setArquivoPronto(null); },
  });
  const [baixando, setBaixando] = useState(false);
  const [arquivoPronto, setArquivoPronto] = useState<{ bytes: Uint8Array; nome: string }[] | null>(null);
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const [abaJust, setAbaJust] = useState("");
  const [colunaJust, setColunaJust] = useState("");
  const [textoJust, setTextoJust] = useState("");
  const decisao = useMutation({
    mutationFn: (v: { aba: string; coluna: string; justificativa: string; revogar: boolean }) => justificar({ data: { id, ...v } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["entrega", id] }); qc.invalidateQueries({ queryKey: ["entregas-aneel"] }); setArquivoPronto(null); setTextoJust(""); toast.success("Decisão registrada. Campos permanecem vazios e o progresso será recalculado."); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Não foi possível registrar a decisão."),
  });
  useEffect(() => { setArquivoPronto(null); setAbaJust(""); setColunaJust(""); setTextoJust(""); }, [id, det.data?.entrega.abas.join("|")]);

  const d = det.data;
  const r = d ? progressoEntrega(d.entrega.abas, d.procs, d.entrega.escolhas, d.justificativas) : null;
  const liberada = !!r && !!d && finalLiberado(r.completa, d.conclusoes);
  const manual = !!d && !!r && !r.completa && !!conclusaoVigente(d.conclusoes);

  async function baixar(final: boolean) {
    if (!d || !r) return;
    setBaixando(true);
    setArquivoPronto(null);
    try {
      const copia = await preparar({ data: { id, final } });
      const resposta = await fetch(copia.url);
      if (!resposta.ok) throw new Error("Não foi possível baixar o arquivo de layout original.");
      const modelo = new Uint8Array(await resposta.arrayBuffer());
      const base = `${d.entrega.distribuidora}_${d.entrega.referencia}_${d.entrega.tipo_laudo}`.replace(/[^\w-]+/g, "_");
      const inicio = Date.now();
      // A aba grande é lida parte a parte; a divisão e os nomes dos arquivos não mudam.
      setArquivoPronto(await gerarArquivosPorFluxo(modelo, copia.layout, copia.fontes, `${base}_ANEEL_${final ? (manual ? "FINAL_CONCLUIDA_MANUAL" : "FINAL") : "PARCIAL"}`, copia.quadrosFixos ?? ["5A"], { progresso: (feitas, total) => setProgresso({ etapa: "Gerando a planilha Aneel", feitas, total, inicio }), ...(copia.formatosData ? { formatosData: copia.formatosData } : {}), ...(copia.porArquivo ? { porArquivo: copia.porArquivo } : {}) }));
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha ao gerar a planilha.");
    } finally {
      setBaixando(false); setProgresso(null);
    }
  }

  return (
    <div className="workspace-page">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <Cabecalho titulo="Entregas Aneel" subtitulo="Acompanhe a cópia preenchida do layout por abas/frentes, colunas e linhas. Campos vazios ficam pendentes até preenchimento ou aprovação de uma justificativa de não aplicabilidade." />
        <Button asChild variant="outline" className="mb-6 w-fit shrink-0"><Link to="/exibicao-telas"><Eye className="h-4 w-4" aria-hidden />Exibição de telas</Link></Button>
      </div>
      <section className="work-toolbar">
        {ctx.distribuidora && opcoesDist.includes(ctx.distribuidora) ? <div className="space-y-1.5 text-xs"><span className="font-medium text-muted-foreground">Distribuidora</span><p className="flex h-9 items-center rounded-md border border-input bg-muted px-2 text-sm" aria-label="Distribuidora do contexto">{ctx.distribuidora}</p></div> : <Selecao label="Distribuidora" valor={dist} onChange={setDist} opcoes={opcoesDist} />}
        <Selecao label="Tipo de laudo" valor={tipo} onChange={(v) => setTipo(v as TipoLaudo)} opcoes={[...TIPOS_LAUDO]} />
        {tipo === "Mensal" ? (
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Mês de referência</span>
            <Input type="month" aria-label="Mês de referência" value={ref} onChange={(e) => setRef(e.target.value)} className="h-9 w-44" />
          </label>
        ) : (
          <>
            {usaAnoInteiro(tipo) && <label className="space-y-1.5"><span className="text-xs font-medium text-muted-foreground">Ano</span><Input type="number" aria-label="Ano" min={2000} max={2100} value={ano} onChange={(e) => setAno(Number(e.target.value) || ano)} className="h-9 w-24" /></label>}
            <label className="space-y-1.5"><span className="text-xs font-medium text-muted-foreground">Data início</span><Input type="date" aria-label="Data início" value={periodo.inicio} onChange={(e) => setPeriodo({ ...periodo, inicio: e.target.value })} className="h-9 w-40" /></label>
            <label className="space-y-1.5"><span className="text-xs font-medium text-muted-foreground">Data fim</span><Input type="date" aria-label="Data fim" value={periodo.fim} onChange={(e) => setPeriodo({ ...periodo, fim: e.target.value })} className="h-9 w-40" /></label>
          </>
        )}
        <Button onClick={() => nova.mutate()} disabled={!dist || !!erroPeriodo || nova.isPending} title={erroPeriodo ?? undefined}><Plus className="h-4 w-4" /> Abrir entrega</Button>
        {erroPeriodo && tipo !== "Mensal" && <p role="status" className="self-end pb-2 text-xs text-destructive">{erroPeriodo}</p>}
      </section>

      {!!resumos.data?.length && (
        <Card className="mt-6 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2"><p className="text-sm font-semibold">Acompanhamento das entregas</p>{ctx.distribuidora && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={verTodas} onChange={(e) => setVerTodas(e.target.checked)} />Ver todas as entregas</label>}</div>
          <Table>
            <TableHeader><TableRow><TableHead>Distribuidora</TableHead><TableHead colSpan={2}>Período · Laudo</TableHead><TableHead>Progresso</TableHead><TableHead>Abas faltando</TableHead><TableHead>Situação</TableHead><TableHead>Download</TableHead></TableRow></TableHeader>
            <TableBody>
              {resumos.data.map((e) => (
                <TableRow key={e.id} className={`cursor-pointer ${e.id === id ? "bg-muted/60" : ""}`} onClick={() => setId(e.id)}>
                  <TableCell className="font-medium">{e.distribuidora}</TableCell>
                  <TableCell colSpan={2}>{rotuloPeriodo(e)}{e.duplicada && <Badge variant="outline" className="ml-2 border-amber-600 text-[10px] text-amber-800" title="Mesma distribuidora, tipo e período de outra entrega; tratar depois.">Duplicada</Badge>}</TableCell>
                  <TableCell>
                    <span className="text-xs">{e.percentual}% medido · {e.feitas} de {e.total} completas</span>
                    <div className="mt-1 h-1.5 w-24 overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${e.percentual}%` }} /></div>
                  </TableCell>
                  <TableCell><div className="flex max-w-md flex-wrap gap-1">{e.faltam.slice(0, 6).map((a) => <Badge key={a} variant="outline" className="text-[10px]">{a}</Badge>)}{e.faltam.length > 6 && <Badge variant="secondary" className="text-[10px]">+{e.faltam.length - 6}</Badge>}</div></TableCell>
                  <TableCell><SeloSituacao situacao={e.situacao} />{e.situacao === "Concluída (manual)" && <p className="mt-1 text-[10px] text-muted-foreground">100% confirmado manualmente</p>}</TableCell>
                  <TableCell className="text-xs">{e.situacao === "Em andamento" ? "Só parcial" : "Pronta para baixar"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {entregas.isPending && <EstadoCarregando rotulo="Carregando entregas…" />}
      {entregas.isError && <div className="mt-4"><EstadoErro titulo="Não foi possível carregar as entregas." erro={entregas.error} acao={<Button size="sm" variant="outline" onClick={() => entregas.refetch()}>Tentar de novo</Button>} /></div>}
      {entregas.data && !entregas.data.length && <EstadoVazio mensagem="Nenhuma entrega aberta ainda. Escolha a distribuidora e o mês acima e clique em Abrir entrega." />}

      {!!entregas.data?.length && (
        <label className="mt-6 block w-full space-y-1.5 sm:w-96">
          <span className="text-xs font-medium text-muted-foreground">Entrega</span>
          <select aria-label="Entrega" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={id} onChange={(e) => setId(e.target.value)}>
            {entregas.data.map((e) => <option key={e.id} value={e.id}>{e.distribuidora} · {rotuloPeriodo(e)}{e.duplicada ? " · duplicada" : ""}</option>)}
          </select>
        </label>
      )}

      {det.isError && <div className="mt-4"><EstadoErro titulo="Não foi possível abrir a entrega." erro={det.error} acao={<Button size="sm" variant="outline" onClick={() => det.refetch()}>Tentar de novo</Button>} /></div>}
      {d && r && (
        <>
          <Card className="mt-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{r.percentual}% de avanço medido · {r.feitas} de {d.entrega.abas.length} abas completas</p>
                <p className="mt-1 text-xs text-muted-foreground">Somente abas atualmente ativas do layout. A seleção administrativa também vale para entregas existentes. Média da cobertura das abas, com igual peso por aba. Linhas e células consideram os registros conhecidos; abas ainda sem dados permanecem pendentes.</p>
                <div className="mt-2 h-2 w-64 max-w-full overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${r.percentual}%` }} /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => baixar(false)} disabled={baixando || !d.entrega.abas.length}><Download className="h-4 w-4" /> Baixar parcial</Button>
                <Button onClick={() => baixar(true)} disabled={!liberada || baixando} title={liberada ? undefined : "Disponível quando todas as abas ativas estiverem completas ou dispensadas."}>{baixando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar final</Button>
                {arquivoPronto && <Button variant="outline" onClick={() => { for (const a of arquivoPronto) baixarBytesLayout(a.bytes, a.nome); }}>{arquivoPronto.length > 1 ? `Baixar ${arquivoPronto.length} arquivos preparados` : "Baixar arquivo preparado"}</Button>}
                {progresso && <div className="w-full sm:w-80"><BarraProgresso p={progresso} /></div>}
              </div>
            </div>
            {!!d.entrega.abas.length && <ConclusaoManual entrega={d.entrega} completa={r.completa} percentual={r.percentual} faltam={r.faltam} conclusoes={d.conclusoes} onMudou={() => setArquivoPronto(null)} />}
            {!d.entrega.abas.length && <p role="status" className="mt-4 text-sm">Nenhuma aba ativa. Habilite uma aba na Configuração administrativa para processar ou concluir esta entrega.</p>}
            {r.faltam.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-muted-foreground">Falta fazer ({r.faltam.length}) — gere em <Link to="/formatacao" className="underline">Formatação Aneel</Link> escolhendo esta entrega:</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{r.faltam.map((a) => <Badge key={a} variant="outline">{nomeAba(a)}</Badge>)}</div>
              </div>
            )}
          </Card>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Situação por aba">
            {r.itens.map((i) => {
              const passo = i.dispensada ? "Não aplicável aprovado" : i.completa ? "Concluída" : !i.proc ? "Arquivos (DE) — falta processar" : !i.proc.achados ? "Críticas — falta analisar" : i.proc.pendentes ? "Críticas — decisões pendentes" : "Cobertura — campos vazios a preencher ou justificar";
              return <Card key={i.aba} className="min-w-0 p-3 text-xs">
                <p className="truncate text-sm font-semibold">{nomeAba(i.aba)}</p>
                <p className="mt-1"><span className="font-medium">Passo atual:</span> {i.completa ? "✓ " : ""}{passo}</p>
                <p className="text-muted-foreground">{i.percentual === null ? "Sem quantidade de linhas definida" : `${i.percentual}% de cobertura`}</p>
                {!i.completa && <Button asChild size="sm" variant="outline" className="mt-2"><Link to="/formatacao" onClick={() => mudarContexto({ entregaId: d.entrega.id, aba: i.aba })}>{i.proc ? "Continuar" : "Começar"} na Formatação</Link></Button>}
              </Card>;
            })}
          </div>
          <Card className="mt-4 p-2">
            <Table>
              <TableHeader><TableRow><TableHead>Aba / frente</TableHead><TableHead>Preenchimento</TableHead><TableHead>Colunas e linhas completas</TableHead><TableHead>Processamento que vale</TableHead><TableHead>Críticas</TableHead></TableRow></TableHeader>
              <TableBody>
                {r.itens.map((i) => {
                  const opcoes = d.procs.filter((p) => p.aba === i.aba);
                  return (
                    <TableRow key={i.aba}>
                      <TableCell className="font-medium">{nomeAba(i.aba)}</TableCell>
                      <TableCell><Badge variant={i.completa ? "default" : "secondary"}>{i.dispensada ? "Não aplicável aprovado" : i.completa ? "Completa" : i.proc ? "Parcial" : "Falta fazer"}</Badge><p className="mt-1 text-xs">{i.percentual === null ? "Sem quantidade de linhas definida" : `${i.percentual}% de cobertura`}</p>{i.cobertura && <p className="mt-1 text-xs text-muted-foreground">{i.cobertura.preenchidas} preenchidas · {i.dispensadas} dispensadas · {i.pendentes} pendentes</p>}{i.frentesFaltando.length > 0 && i.proc && <p className="mt-1 text-xs text-destructive">Frentes ainda sem dados: {i.frentesFaltando.join("; ")}</p>}</TableCell>
                      <TableCell className="text-xs">{i.cobertura ? <>{i.frentesConcluidas} de {i.cobertura.frentesEsperadas?.length ?? 1} frentes<br />{i.colunasCompletas} de {i.cobertura.colunas} colunas<br />{i.linhasCompletas} de {i.cobertura.linhas} linhas</> : "Ainda sem registros"}</TableCell>
                      <TableCell>
                        {opcoes.length > 1 ? (
                          <select aria-label={`Processamento de ${i.aba}`} className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={i.proc?.id} onChange={(e) => trocar.mutate({ aba: i.aba, processamento: e.target.value })}>
                            {opcoes.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.linhas} linhas)</option>)}
                          </select>
                        ) : opcoes[0] ? <span className="text-xs">{opcoes[0].nome} ({opcoes[0].linhas} linhas)</span> : <span className="text-xs text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-xs">{i.proc ? (i.proc.achados ? `${i.proc.pendentes} pendentes de ${i.proc.achados}` : <Link to="/analise" className="underline">Analisar</Link>) : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
          <Card className="mt-4 p-4">
            <p className="text-sm font-semibold">Justificativas de não aplicabilidade</p>
            <p className="mt-2 text-xs text-muted-foreground">Aprovar dispensa somente os campos vazios da coluna escolhida, ou a aba inteira. Nenhum valor é inventado; a decisão pode ser revogada. Confira a referência contábil antes de aprovar.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs">Aba da justificativa<select aria-label="Aba da justificativa" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2" value={abaJust} onChange={(e) => { setAbaJust(e.target.value); setColunaJust(""); }}><option value="">Selecione</option>{d.layout.map((a) => <option key={a.aba} value={a.aba}>{nomeAba(a.aba)}</option>)}</select></label>
              <label className="text-xs">Escopo da justificativa<select aria-label="Escopo da justificativa" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2" value={colunaJust} onChange={(e) => setColunaJust(e.target.value)}><option value="">Aba inteira</option>{d.layout.find((a) => a.aba === abaJust)?.colunas.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nome}</option>)}</select></label>
            </div>
            <label className="mt-3 block text-xs">Justificativa e referência<textarea aria-label="Justificativa e referência" className="mt-1 min-h-20 w-full rounded-md border border-input bg-background p-2" maxLength={2000} value={textoJust} onChange={(e) => setTextoJust(e.target.value)} /></label>
            <Button className="mt-3" disabled={!abaJust || textoJust.trim().length < 10 || decisao.isPending} onClick={() => { if (window.confirm(`Aprovar não aplicável: ${abaJust} · ${colunaJust || "aba inteira"}? Os campos permanecerão vazios.`)) decisao.mutate({ aba: abaJust, coluna: colunaJust, justificativa: textoJust, revogar: false }); }}>Aprovar não aplicável</Button>
            <div className="mt-4 space-y-3">{[...new Set(d.justificativas.map((j) => j.aba))].map((aba) => <section key={aba} aria-label={`Justificativas de ${nomeAba(aba)}`}><p className="text-xs font-semibold">{nomeAba(aba)} · {d.justificativas.filter((j) => j.aba === aba).length} justificativa(s)</p><ul className="mt-1 space-y-2">{d.justificativas.filter((j) => j.aba === aba).map((j) => <li key={`${j.aba}/${j.coluna}`} className="rounded-md border border-border p-3 text-xs"><p className="font-medium">Campo: {j.coluna || "todos (aba inteira)"} · Condição: {j.coluna ? "somente células vazias desta coluna" : "aba inteira dispensada"}</p><p className="my-1">{j.justificativa}</p><p className="text-muted-foreground">Aprovado por {j.aprovado_por} · {new Date(j.aprovado_em).toLocaleString("pt-BR")}</p><Button size="sm" variant="outline" className="mt-2" disabled={decisao.isPending} onClick={() => { if (window.confirm("Revogar esta aprovação? Os campos vazios voltarão a ficar pendentes.")) decisao.mutate({ aba: j.aba, coluna: j.coluna, justificativa: j.justificativa, revogar: true }); }}>Revogar aprovação</Button></li>)}</ul></section>)}</div>
          </Card>
        </>
      )}
    </div>
  );
}
