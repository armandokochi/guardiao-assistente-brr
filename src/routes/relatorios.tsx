import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { useContextoTrabalho } from "@/lib/contexto-trabalho";
import { filtrarPorContexto } from "@/lib/filtro-contexto";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho, Markdown } from "@/components/Markdown";
import { SituacaoEntregaContexto } from "@/components/ConclusaoManual";
import { relatorioRiscoIA } from "@/lib/ai.functions";
import { baixarPlanilha } from "@/lib/planilha";
import { baixarRelatorioDocx, gerarRelatorioDocx } from "@/lib/relatorio-docx";
import { listarProcessamentos } from "@/lib/formatacao.functions";
import { listarAchados, obterCriticasFormatacao, obterProcessamento, registrarComparacao } from "@/lib/analise.functions";
import { CriticasFormatacao, textoCriticasFormatacao } from "@/components/CriticasFormatacao";
import { rotuloOrigem } from "@/lib/criticas-formatacao";
import { abrirProcessamento } from "@/lib/carregar-processamento";
import { ajustarJuncao, consolidar, lerFontes, reaproveitarMapa } from "@/lib/formatacao";
import { compararExtracao, type Comparacao } from "@/lib/analise-aneel";
import { Input } from "@/components/ui/input";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/relatorios")({
  // processamento: aberto ao finalizar a Análise; só pré-seleciona.
  validateSearch: (s: Record<string, unknown>): { processamento?: string } => (typeof s["processamento"] === "string" ? { processamento: s["processamento"] } : {}),
  head: () => ({
    meta: [
      { title: "Risco de glosa | Guardião Auxiliar BRR" },
      { name: "description", content: "Auditoria de cada crítica apontada na análise e relatório executivo de risco de glosa." },
      { property: "og:title", content: "Risco de glosa | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Status, valor original, decisão e valor final de cada apontamento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Relatorios,
});

const rota = getRouteApi("/relatorios");
const mostrar = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const STATUS = { pendente: "Pendente", aceito: "Aceito", recusado: "Recusado" } as const;

function Relatorios() {
  const listarP = useServerFn(listarProcessamentos);
  const listarA = useServerFn(listarAchados);
  const gerar = useServerFn(relatorioRiscoIA);
  const ctx = useContextoTrabalho();
  const busca = rota.useSearch();
  const obterCriticas = useServerFn(obterCriticasFormatacao);
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false, select: (l) => filtrarPorContexto(l, ctx, { porAba: true }) });
  const [procId, setProcId] = useState("");
  useEffect(() => { if (processamentos.data && !processamentos.data.some(p => p.id === procId)) { setProcId((processamentos.data.find((p) => busca.processamento && p.id === busca.processamento) ?? processamentos.data[0])?.id ?? ""); setTexto(""); setComp(null); } }, [processamentos.data]);
  const proc = processamentos.data?.find((p) => p.id === procId);
  const achados = useQuery({ queryKey: ["achados", procId], queryFn: () => listarA({ data: { id: procId } }), enabled: !!procId, retry: false });
  const itens = proc ? achados.data ?? [] : [];
  const criticasFormatacao = useQuery({ queryKey: ["criticas-formatacao", procId], queryFn: () => obterCriticas({ data: { id: procId } }), enabled: !!proc, retry: false });
  const [texto, setTexto] = useState("");
  const [wordPronto, setWordPronto] = useState<{ texto: string; blob: Blob } | null>(null);
  const [erroWord, setErroWord] = useState(false);
  const [tentativaWord, setTentativaWord] = useState(0);
  useEffect(() => {
    let cancelado = false;
    setWordPronto(null); setErroWord(false);
    if (texto) gerarRelatorioDocx(texto).then(blob => {
      if (!cancelado) setWordPronto({ texto, blob });
    }).catch(e => {
      if (!cancelado) { setErroWord(true); avisarErro(e, "Não foi possível preparar o relatório em Word. O texto continua disponível na tela."); }
    });
    return () => { cancelado = true; };
  }, [texto, tentativaWord]);
  const [carregando, setCarregando] = useState(false);
  const qc = useQueryClient();
  const obter = useServerFn(obterProcessamento);
  const registrar = useServerFn(registrarComparacao);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [chave, setChave] = useState("");
  const [comparando, setComparando] = useState(false);
  const [comp, setComp] = useState<Comparacao | null>(null);
  const [comparacaoAberta, setComparacaoAberta] = useState(false);
  const [auditoriaAberta, setAuditoriaAberta] = useState(false);
  const comparacaoId = useId();
  const auditoriaId = useId();
  const detalhe = useQuery({ queryKey: ["processamento", procId], queryFn: async () => abrirProcessamento(await obter({ data: { id: procId } })), enabled: !!procId, retry: false });
  const colunasProc = detalhe.data?.colunas ?? [];
  useEffect(() => {
    if (!colunasProc.some((c) => c.codigo === chave)) setChave(colunasProc.find((c) => /odi/i.test(c.codigo))?.codigo ?? colunasProc[0]?.codigo ?? "");
  }, [detalhe.data]);

  async function comparar() {
    const d = detalhe.data;
    if (!d || !arquivos.length || !chave) return;
    setComparando(true);
    try {
      const fontes = (await Promise.all(arquivos.map(async (arquivo) => {
        const resultado = await lerFontes(arquivo);
        if (!resultado.length) toast.info(`Arquivo "${arquivo.name}" ignorado: sem registros de dados (vazio ou só com cabeçalho).`);
        return resultado;
      }))).flat();
      if (!fontes.length) return;
      const destino = { aba: d.proc.aba, titulo: d.proc.aba, colunas: d.colunas };
      const jr = ajustarJuncao(d.proc.juncao, fontes); const nova = consolidar(fontes, jr, reaproveitarMapa(d.proc.mapa, fontes, destino, jr.derivadas), destino);
      if (nova.avisos.length) throw new Error(`Revise os cálculos/ligação antes de comparar: ${nova.avisos.join(" ")}`);
      const r = compararExtracao(d.linhas, nova.linhas, d.colunas.map((c) => c.codigo), chave, itens);
      await registrar({ data: { id: procId, itens: r.atualizacoes } });
      setComp(r);
      qc.invalidateQueries({ queryKey: ["achados", procId] });
      toast.success("Comparação registrada na auditoria.");
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Falha na comparação.");
    } finally {
      setComparando(false);
    }
  }

  const conta = (s: string) => itens.filter((a) => a.status === s).length;

  const linhasAuditoria = () => itens.map((a) => ({
    Regra: a.regra_codigo, Origem: rotuloOrigem(a.origem), Severidade: a.severidade, Linha: a.linha + 1, Coluna: a.coluna,
    "Valor original": a.valor_original, "Valor sugerido": a.valor_sugerido, Comentário: a.comentario, Status: STATUS[a.status],
    "Valor final": a.valor_final, "Decidido por": a.decidido_por, "Decidido em": a.decidido_em ? new Date(a.decidido_em).toLocaleString("pt-BR") : null,
    "Valor na nova extração": a.valor_base_posterior ?? null, "Situação na base": a.situacao_posterior ?? "Não verificado",
    "Verificado em": a.verificado_em ? new Date(a.verificado_em).toLocaleString("pt-BR") : null, "Apontado em": new Date(a.created_at).toLocaleString("pt-BR"),
  }));

  async function executivo() {
    if (!proc) return;
    setCarregando(true);
    try {
      const corpo = itens.slice(0, 400).map((a) => `- ${a.regra_codigo} | ${rotuloOrigem(a.origem)} | ${a.severidade} | linha ${a.linha + 1} ${a.coluna} | original ${mostrar(a.valor_original)} | ${STATUS[a.status]} | final ${mostrar(a.valor_final)} | ${a.comentario}`).join("\n");
      setTexto((await gerar({ data: { distribuidora: proc.distribuidora ?? "—", analises: `Processamento ${proc.nome} (aba ${proc.aba}, ${proc.linhas} linhas). ${itens.length} apontamentos: ${conta("aceito")} aceitos, ${conta("recusado")} recusados, ${conta("pendente")} pendentes.\n${corpo}\n\n${textoCriticasFormatacao(criticasFormatacao.data)}` } })).texto);
    } catch (e) {
      avisarErro(e instanceof Error ? e.message : "Erro ao gerar relatório");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Risco de glosa — auditoria" subtitulo="Todos os itens apontados na análise do processamento, com status, valor original, decisão e valor final." />
      {ctx.entregaId && <div className="mb-3 flex flex-wrap items-center gap-2 text-xs"><span className="text-muted-foreground">Situação da entrega:</span><SituacaoEntregaContexto entregaId={ctx.entregaId} /></div>}
      <section className="work-toolbar">
        <label className="w-full space-y-1.5 sm:w-80">
          <span className="text-xs font-medium text-muted-foreground">Processamento</span>
          <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={procId} onChange={(e) => { setProcId(e.target.value); setTexto(""); setComp(null); }}>
            {processamentos.data?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <p className="text-sm text-muted-foreground">{itens.length} apontamentos · {conta("aceito")} aceitos · {conta("recusado")} recusados · {conta("pendente")} pendentes</p>
        <Button variant="outline" disabled={!itens.length} onClick={() => baixarPlanilha(linhasAuditoria(), `auditoria-${proc?.nome.replace(/[^\w-]+/g, "_")}.xlsx`)}><FileSpreadsheet className="h-4 w-4" /> Exportar auditoria</Button>
        <Button onClick={executivo} disabled={(!itens.length && !criticasFormatacao.data?.registrada) || carregando || criticasFormatacao.isLoading}>{carregando && <Loader2 className="h-4 w-4 animate-spin" />} Gerar relatório executivo</Button>
      </section>
      {proc && <CriticasFormatacao info={criticasFormatacao.data} carregando={criticasFormatacao.isLoading} erro={criticasFormatacao.isError} rodadaAtual={detalhe.data?.ultimaAplicacao?.rodada} contexto="relatorio" recolhivel nomeArquivo={`criticas-formatacao-${proc.nome.replace(/[^\w-]+/g, "_")}.xlsx`} />}
      {itens.length > 0 && (
        <Card className="mt-6 p-4" role="region" aria-label="Comparar com nova extração">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">Comparar com nova extração</p>
            <Button size="sm" variant="outline" aria-expanded={comparacaoAberta} aria-controls={comparacaoId} onClick={() => setComparacaoAberta(v => !v)}>{comparacaoAberta ? "Reduzir" : "Maximizar"}</Button>
          </div>
          <div id={comparacaoId} hidden={!comparacaoAberta}>
          <p className="mb-3 text-xs text-muted-foreground">Envie as extrações reextraídas do banco. O sistema aplica a mesma junção e o mesmo mapeamento aprovados neste processamento e compara linha a linha pela coluna-chave.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Input type="file" multiple accept=".xlsx,.xls,.xlsb,.csv,.txt" className="w-full sm:w-72" onChange={(e) => setArquivos([...(e.target.files ?? [])])} />
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Coluna-chave</span>
              <select className="h-9 w-56 rounded-md border border-input bg-background px-2 text-sm" value={chave} onChange={(e) => setChave(e.target.value)}>
                {colunasProc.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo}</option>)}
              </select>
            </label>
            <Button onClick={comparar} disabled={!arquivos.length || !detalhe.data || comparando}>{comparando && <Loader2 className="h-4 w-4 animate-spin" />} Comparar</Button>
          </div>
          {comp && (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex flex-wrap gap-2">
                {Object.entries(comp.atualizacoes.reduce<Record<string, number>>((m, a) => ({ ...m, [a.situacao_posterior]: (m[a.situacao_posterior] ?? 0) + 1 }), {})).map(([k, n]) => <Badge key={k} variant="outline">{k}: {n}</Badge>)}
                <Badge variant="outline">Linhas novas: {comp.linhasNovas}</Badge>
                <Badge variant="outline">Linhas removidas: {comp.linhasRemovidas}</Badge>
                <Badge variant="outline">Outras células alteradas: {comp.outrasMudancas.length}</Badge>
              </div>
              {comp.outrasMudancas.length > 0 && (
                <div className="overflow-x-auto">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">Mudanças sem crítica associada (até 200 na tela)</p>
                    <Button size="sm" variant="outline" onClick={() => baixarPlanilha(comp.outrasMudancas.map((m) => ({ Chave: m.chave, Coluna: m.coluna, Antes: m.antes, Depois: m.depois })), "mudancas-sem-critica.xlsx")}>Exportar</Button>
                  </div>
                  <Table>
                    <TableHeader><TableRow><TableHead>{chave}</TableHead><TableHead>Coluna</TableHead><TableHead>Antes</TableHead><TableHead>Depois</TableHead></TableRow></TableHeader>
                    <TableBody>{comp.outrasMudancas.slice(0, 200).map((m, i) => <TableRow key={i}><TableCell>{m.chave}</TableCell><TableCell>{m.coluna}</TableCell><TableCell>{mostrar(m.antes)}</TableCell><TableCell>{mostrar(m.depois)}</TableCell></TableRow>)}</TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
          </div>
        </Card>
      )}
      {processamentos.isError && <p className="text-sm text-destructive">Não foi possível carregar os processamentos.</p>}

      {itens.length > 0 && (
        <Card className="mt-6 p-2" role="region" aria-label="Tabela de auditoria das críticas">
          <div className="flex items-center justify-between gap-3 p-2">
            <p className="text-sm font-medium">Tabela de auditoria das críticas · {itens.length} apontamentos</p>
            <Button size="sm" variant="outline" aria-expanded={auditoriaAberta} aria-controls={auditoriaId} onClick={() => setAuditoriaAberta(v => !v)}>{auditoriaAberta ? "Reduzir" : "Maximizar"}</Button>
          </div>
          <div id={auditoriaId} hidden={!auditoriaAberta} className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Regra</TableHead><TableHead>Origem</TableHead><TableHead>Sev.</TableHead><TableHead>Célula</TableHead><TableHead>Original</TableHead><TableHead>Status</TableHead><TableHead>Final</TableHead><TableHead>Decisão</TableHead><TableHead>Situação na base</TableHead><TableHead>Comentário</TableHead></TableRow></TableHeader>
            <TableBody>
              {itens.slice(0, 500).map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{a.regra_codigo}</TableCell><TableCell>{rotuloOrigem(a.origem)}</TableCell><TableCell>{a.severidade}</TableCell><TableCell>L{a.linha + 1} · {a.coluna}</TableCell>
                  <TableCell>{mostrar(a.valor_original)}</TableCell>
                  <TableCell><Badge variant={a.status === "aceito" ? "default" : a.status === "recusado" ? "secondary" : "outline"}>{STATUS[a.status]}</Badge></TableCell>
                  <TableCell>{mostrar(a.valor_final)}</TableCell>
                  <TableCell className="text-xs">{a.decidido_por ? `${a.decidido_por}, ${new Date(a.decidido_em!).toLocaleString("pt-BR")}` : "—"}</TableCell>
                  <TableCell className="text-xs">{a.situacao_posterior ? `${a.situacao_posterior} (${mostrar(a.valor_base_posterior)})` : "Não verificado"}</TableCell>
                  <TableCell className="max-w-md text-xs">{a.comentario}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {itens.length > 500 && <p className="p-3 text-xs text-muted-foreground">Mostrando 500 de {itens.length}. A exportação traz todos.</p>}
          </div>
        </Card>
      )}

      {texto && (
        <Card className="mt-6 p-6">
          <div className="mb-2 flex justify-end">
            <Button variant="outline" size="sm" disabled={wordPronto?.texto !== texto} onClick={() => { if (wordPronto?.texto === texto) baixarRelatorioDocx(wordPronto.blob, proc?.nome ?? "relatorio"); }}>{!wordPronto && !erroWord ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar Word (.docx)</Button>
            {erroWord && <Button variant="outline" size="sm" onClick={() => setTentativaWord(n => n + 1)}>Tentar preparar Word novamente</Button>}
          </div>
          <Markdown>{texto}</Markdown>
        </Card>
      )}
    </div>
  );
}
