import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { resumoContexto, useContextoTrabalho } from "@/lib/contexto-trabalho";
import { filtrarPorContexto, semContexto } from "@/lib/filtro-contexto";
import { FileSearch, Wand2, ListChecks, MessagesSquare, ShieldAlert, ArrowRight, FileSpreadsheet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listarProcessamentos } from "@/lib/formatacao.functions";
import { nomeAba } from "@/lib/siglas-aneel";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Route as RootRoute } from "./__root";
import { FluxoOperacao } from "@/components/FluxoOperacao";
import { EntregaEmAndamento } from "@/components/EntregaEmAndamento";
import { useDistribuidoras, useRegras } from "@/lib/store";
import { telaVisivel } from "@/lib/exibicao-telas";
import { useExibicaoTelas } from "@/components/ExibicaoTelas";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel | Guardião Auxiliar BRR" },
      { name: "description", content: "Painel das rotinas de apoio com IA do Guardião Informações BRR." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Painel | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Rotinas de apoio com IA para a Contabilidade Patrimonial." },
    ],
  }),
  component: Painel,
});

const ROTINAS = [
  { to: "/analise", t: "Análise de planilhas", d: "Envie extrações e a IA aponta inconsistências.", i: FileSearch },
  { to: "/formatacao", t: "Formatação Aneel", d: "Padronize colunas, datas e valores.", i: Wand2 },
  { to: "/regras", t: "Regras de negócio", d: "Cadastre as regras e conferências.", i: ListChecks },
  { to: "/assistente", t: "Assistente", d: "Tire dúvidas sobre BRR e o processo.", i: MessagesSquare },
  { to: "/relatorios", t: "Risco de glosa", d: "Relatório executivo por distribuidora.", i: ShieldAlert, ArrowRight, FileSpreadsheet },
] as const;

function Painel() {
  const listar = useServerFn(listarProcessamentos);
  const historico = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listar(), retry: false });
  const ctx = useContextoTrabalho();
  const [verTodas, setVerTodas] = useState(false);
  const analises = verTodas ? historico.data ?? [] : filtrarPorContexto(historico.data ?? [], ctx);
  const [regras] = useRegras();
  const [distribuidoras] = useDistribuidoras();
  const user = RootRoute.useLoaderData();
  const { ocultas } = useExibicaoTelas();
  const rotinas = ROTINAS.filter((r) => telaVisivel(r, ocultas));
  const primeiroNome = user?.displayName?.trim().split(/\s+/)[0];
  return (
    <div className="workspace-page">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-xl font-semibold">{primeiroNome ? `Olá, ${primeiroNome}!` : "Guardião Auxiliar BRR"}</h1><p className="mt-1.5 text-xs text-muted-foreground">Guardião Auxiliar BRR · Contabilidade Patrimonial</p></div>
        {!semContexto(ctx) && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={verTodas} onChange={(e) => setVerTodas(e.target.checked)} />Ver todas as entregas<span className="text-muted-foreground">({verTodas ? "todas" : resumoContexto(ctx)})</span></label>}
      </header>
      <EntregaEmAndamento />
      <h2 className="mb-3 text-sm font-medium text-muted-foreground">Indicadores do piloto</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="metric"><p className="text-xs text-muted-foreground">Distribuidoras</p><p className="mt-2 text-2xl text-primary">{distribuidoras.length}</p><p className="mt-1 text-xs text-muted-foreground">Cadastradas</p></div>
        <div className="metric"><p className="text-xs text-muted-foreground">Processamentos disponíveis</p><p className="mt-2 text-2xl text-primary">{analises.length}</p><p className="mt-1 text-xs text-muted-foreground">Somente de abas ativas</p></div>
        <div className="metric"><p className="text-xs text-muted-foreground">Regras cadastradas</p><p className="mt-2 text-2xl text-success">{regras.length}</p><p className="mt-1 text-xs text-muted-foreground">Disponíveis para validação</p></div>
        <div className="metric"><p className="text-xs text-muted-foreground">Regras provisórias</p><p className="mt-2 text-2xl text-warning">{regras.filter((r) => r.provisoria).length}</p><p className="mt-1 text-xs text-muted-foreground">Aguardando regras oficiais</p></div>
      </div>
      <FluxoOperacao />
      {rotinas.length > 0 && <section className="mt-8">
        <h2 className="mb-3 text-sm font-medium">Rotinas de apoio</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rotinas.map((r) => (
            <Link key={r.to} to={r.to} className="group flex items-center gap-4 rounded-md border border-border bg-card p-5 transition-colors hover:border-primary/40">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-secondary text-primary"><r.i className="h-5 w-5" /></div>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{r.t}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </Link>
          ))}
        </div>
      </section>}
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-medium">Últimos processamentos de abas ativas</h2>
        <div className="overflow-hidden rounded-md border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4"><span className="text-xs text-muted-foreground">Histórico preservado no Lovable Cloud</span><Button asChild variant="ghost" size="sm"><Link to="/analise">Análise de planilhas <ArrowRight /></Link></Button></div>
          {historico.isError && <p role="alert" className="p-4 text-sm">Não foi possível consultar os processamentos de abas ativas.</p>}
          <Table>
            <TableHeader><TableRow><TableHead className="pl-5">Arquivo</TableHead><TableHead>Aba Aneel</TableHead><TableHead>Distribuidora</TableHead><TableHead className="text-right">Linhas</TableHead><TableHead>Data do processamento</TableHead></TableRow></TableHeader>
            <TableBody>
              {analises.length === 0 && <TableRow><TableCell colSpan={5} className="h-40 text-center"><FileSpreadsheet className="mx-auto mb-3 h-7 w-7 text-muted-foreground/50" /><span className="text-xs text-muted-foreground">Nenhum processamento de abas ativas.</span></TableCell></TableRow>}
              {analises.slice(0, 8).map((a) => <TableRow key={a.id}><TableCell className="max-w-64 truncate pl-5 font-medium" title={a.nome}>{a.nome}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{nomeAba(a.aba)}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{a.distribuidora}</TableCell><TableCell className="text-right">{a.linhas}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{new Date(a.created_at).toLocaleString("pt-BR")}</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
