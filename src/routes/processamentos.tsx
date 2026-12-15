import { LinhaTempo } from "@/components/LinhaTempo";
import { etapasProcessamento } from "@/lib/resultados-vista";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/Estados";
import { descreverCalculo } from "@/lib/calculos-formatacao";
import { lerContexto, useContextoTrabalho } from "@/lib/contexto-trabalho";
import { filtrarPorContexto } from "@/lib/filtro-contexto";

import { paresLigacao, temPreenchimento } from "@/lib/formatacao";
import { nomeAba } from "@/lib/siglas-aneel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { listarProcessamentos } from "@/lib/formatacao.functions";
import { detalharProcessamento } from "@/lib/processamentos.functions";

export const Route = createFileRoute("/processamentos")({
  head: () => ({
    meta: [
      { title: "Processamentos | Guardião Auxiliar BRR" },
      { name: "description", content: "Revisão passo a passo de cada processamento Aneel." },
      { property: "og:title", content: "Processamentos | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Revise junções, cálculos, mapeamentos aprovados e comparações." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Processamentos,
});

const mostrar = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const data = (s?: string | null) => (s ? new Date(s).toLocaleString("pt-BR") : "—");

function Passo({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <p className="mb-3 text-sm font-medium"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{n}</span>{titulo}</p>
      {children}
    </Card>
  );
}

function Processamentos() {
  const listar = useServerFn(listarProcessamentos);
  const detalhar = useServerFn(detalharProcessamento);
  const ctx = useContextoTrabalho();
  const lista = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listar(), retry: false, select: (l) => filtrarPorContexto(l, ctx, { porAba: true }) });
  const [id, setId] = useState("");
  useEffect(() => { if (lista.data && !lista.data.some(p => p.id === id)) { const c = lerContexto(); const l = lista.data; setId((l.find((p) => c.entregaId && p.entrega_id === c.entregaId && p.aba === c.aba) ?? l.find((p) => c.entregaId && p.entrega_id === c.entregaId) ?? l[0])?.id ?? ""); } }, [lista.data]);
  const escolhido = lista.data?.find((p) => p.id === id);
  // A lista já segue o contexto; escolher um processamento não muda o contexto (evita estreitar a lista sozinho).
  const det = useQuery({ queryKey: ["processamento-detalhe", id], queryFn: () => detalhar({ data: { id } }), enabled: !!id, retry: false });
  const d = lista.data?.some(p => p.id === id) ? det.data : undefined;
  const achados = d?.achados ?? [];
  const porStatus = (s: string) => achados.filter((a) => a.status === s).length;
  const porRegra = Object.entries(achados.reduce<Record<string, { t: number; a: number; r: number }>>((m, a) => {
    const x = m[a.regra_codigo] ?? { t: 0, a: 0, r: 0 };
    x.t++; if (a.status === "aceito") x.a++; if (a.status === "recusado") x.r++;
    m[a.regra_codigo] = x; return m;
  }, {})).sort((a, b) => b[1].t - a[1].t);
  const comparados = achados.filter((a) => a.situacao_posterior);

  return (
    <div className="space-y-4">
      <Cabecalho titulo="Processamentos" subtitulo="Revise cada passo de um processamento: layout, junção, mapeamento aprovado, críticas e comparações com a nova extração." />
      {lista.isPending && <EstadoCarregando rotulo="Carregando processamentos…" />}
      {lista.isError && <EstadoErro titulo="Não foi possível listar os processamentos." erro={lista.error} acao={<Button size="sm" variant="outline" onClick={() => lista.refetch()}>Tentar de novo</Button>} />}
      {lista.data && !lista.data.length && <EstadoVazio mensagem="Nenhum processamento salvo neste contexto." acao={<Button asChild size="sm"><Link to="/formatacao">Ir para a Formatação Aneel</Link></Button>} />}
      <label className="block max-w-xl space-y-1 text-sm">
        <span className="text-muted-foreground">Processamento</span>
        <select aria-label="Processamento" className="h-9 w-full rounded-md border border-input bg-background px-2" value={id} onChange={(e) => setId(e.target.value)}>
          {!lista.data?.length && <option value="">Nenhum processamento salvo</option>}
          {lista.data?.map((p) => <option key={p.id} value={p.id}>{p.nome} · {nomeAba(p.aba)} · {data(p.created_at)}</option>)}
        </select>
      </label>
      {det.isError && <EstadoErro titulo="Não foi possível abrir o processamento." erro={det.error} acao={<Button size="sm" variant="outline" onClick={() => det.refetch()}>Tentar de novo</Button>} />}
      {d && (
        <>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">Aba {nomeAba(d.proc.aba)}</Badge>
            <Badge variant="outline">Distribuidora {mostrar(d.proc.distribuidora)}</Badge>
            <Badge variant="outline">{d.proc.linhas} linhas</Badge>
            <Badge variant="outline">Por {mostrar(d.proc.criado_por)} em {data(d.proc.created_at)}</Badge>
          </div>
          <LinhaTempo etapas={etapasProcessamento({ arquivos: d.proc.arquivos.length, camposMapeados: d.mapa.filter(temPreenchimento).length, totalCampos: d.mapa.length, linhas: d.proc.linhas, achados: achados.length, pendentes: porStatus("pendente"), aprovadoEm: d.proc.created_at })} />
          <Passo n={1} titulo="Layout usado">
            {d.layout ? <div className="text-sm">{d.layout.nome} ({mostrar(d.layout.arquivo_nome)}), carregado em {data(d.layout.created_at)} {d.layout.atual ? <Badge>Atual</Badge> : <Badge variant="outline">Versão anterior</Badge>}</div> : <p className="text-sm text-muted-foreground">Layout não registrado.</p>}
          </Passo>
          <Passo n={2} titulo="Fontes e junção">
            <p className="text-sm">Arquivos: {d.proc.arquivos.join(", ") || "—"}</p>
            {d.juncao.agrupamento?.length ? <p className="text-sm">Agrupamento: {d.juncao.agrupamento.join(", ")}</p> : null}
            {d.juncao.filtros?.length ? <p className="text-sm">Filtros da base: {d.juncao.filtros.map((f) => `${f.coluna} ${f.operador}${f.valor ? ` ${f.valor}` : ""}`).join("; ")}</p> : null}
            <p className="text-sm">Base: <strong>{d.juncao.base || "sem junção registrada"}</strong></p>
            {d.juncao.ligacoes.length ? (
              <Table>
                <TableHeader><TableRow><TableHead>Fonte ligada</TableHead><TableHead>Chave na base</TableHead><TableHead>Chave na fonte</TableHead></TableRow></TableHeader>
                <TableBody>{d.juncao.ligacoes.map((l, i) => <TableRow key={i}><TableCell>{l.fonte}</TableCell><TableCell>{paresLigacao(l).map(p=>p[0]).join(' + ')}</TableCell><TableCell>{paresLigacao(l).map(p=>p[1]).join(' + ')}</TableCell></TableRow>)}</TableBody>
              </Table>
            ) : <p className="text-sm text-muted-foreground">Sem ligações: somente a base.</p>}
          </Passo>
          <Passo n={3} titulo={`Mapeamento aprovado (${d.mapa.filter(temPreenchimento).length} de ${d.mapa.length} colunas preenchidas)`}>
            <div className="max-h-96 overflow-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Coluna Aneel</TableHead><TableHead>Origem</TableHead><TableHead>Justificativa</TableHead></TableRow></TableHeader>
                <TableBody>{d.mapa.map((m) => <TableRow key={m.codigo}><TableCell className="font-medium">{m.codigo}</TableCell><TableCell>{m.calculo ? descreverCalculo(m.calculo) : m.origem ? `${m.origem.fonte} › ${m.origem.coluna}` : <span className="text-muted-foreground">Sem origem</span>}</TableCell><TableCell className="text-xs">{mostrar(m.justificativa)}</TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
          </Passo>
          <Passo n={4} titulo={`Críticas (${achados.length})`}>
            <div className="mb-3 flex flex-wrap gap-2">
              <Badge variant="outline">Pendentes: {porStatus("pendente")}</Badge>
              <Badge variant="outline">Aceitas: {porStatus("aceito")}</Badge>
              <Badge variant="outline">Recusadas: {porStatus("recusado")}</Badge>
              {porRegra.map(([r, x]) => <Badge key={r} variant="secondary">{r}: {x.t} ({x.a} aceitas, {x.r} recusadas)</Badge>)}
            </div>
            {achados.length ? (
              <div className="max-h-96 overflow-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Regra</TableHead><TableHead>Célula</TableHead><TableHead>Original</TableHead><TableHead>Final</TableHead><TableHead>Status</TableHead><TableHead>Decisão</TableHead><TableHead>Comentário</TableHead></TableRow></TableHeader>
                  <TableBody>{achados.slice(0, 500).map((a) => <TableRow key={a.id}><TableCell>{a.regra_codigo}</TableCell><TableCell>L{a.linha + 1} · {a.coluna}</TableCell><TableCell>{mostrar(a.valor_original)}</TableCell><TableCell>{mostrar(a.valor_final)}</TableCell><TableCell>{a.status}</TableCell><TableCell className="text-xs">{mostrar(a.decidido_por)} {a.decidido_em ? `· ${data(a.decidido_em)}` : ""}</TableCell><TableCell className="max-w-md text-xs">{a.comentario}</TableCell></TableRow>)}</TableBody>
                </Table>
              </div>
            ) : <p className="text-sm text-muted-foreground">Análise ainda não executada.</p>}
          </Passo>
          <Passo n={5} titulo={`Comparações com nova extração (${comparados.length})`}>
            {comparados.length ? (
              <div className="max-h-96 overflow-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Regra</TableHead><TableHead>Célula</TableHead><TableHead>Decisão</TableHead><TableHead>Valor na nova extração</TableHead><TableHead>Situação na base</TableHead><TableHead>Verificado em</TableHead></TableRow></TableHeader>
                  <TableBody>{comparados.slice(0, 500).map((a) => <TableRow key={a.id}><TableCell>{a.regra_codigo}</TableCell><TableCell>L{a.linha + 1} · {a.coluna}</TableCell><TableCell>{a.status}</TableCell><TableCell>{mostrar(a.valor_base_posterior)}</TableCell><TableCell>{a.situacao_posterior}</TableCell><TableCell>{data(a.verificado_em)}</TableCell></TableRow>)}</TableBody>
                </Table>
              </div>
            ) : <p className="text-sm text-muted-foreground">Nenhuma comparação feita. Use "Comparar com nova extração" no Risco de glosa.</p>}
          </Passo>
        </>
      )}
    </div>
  );
}
