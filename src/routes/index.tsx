import { createFileRoute, Link } from "@tanstack/react-router";
import { FileSearch, Wand2, ListChecks, MessagesSquare, ShieldAlert, ArrowRight, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Route as RootRoute } from "./__root";
import { FluxoOperacao } from "@/components/FluxoOperacao";
import { useAnalises, useDistribuidoras, useRegras } from "@/lib/store";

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
  const [analises] = useAnalises();
  const [regras] = useRegras();
  const [distribuidoras] = useDistribuidoras();
  const user = RootRoute.useLoaderData();
  const primeiroNome = user?.displayName?.trim().split(/\s+/)[0];
  return (
    <div className="workspace-page">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-xl font-semibold">{primeiroNome ? `Olá, ${primeiroNome}!` : "Guardião Auxiliar BRR"}</h1><p className="mt-1.5 text-xs text-muted-foreground">Guardião Auxiliar BRR · Contabilidade Patrimonial</p></div>
        <Button asChild size="sm"><Link to="/analise"><FileSearch /> Nova análise</Link></Button>
      </header>
      <h2 className="mb-3 text-sm font-medium">Indicadores do piloto</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="metric"><p className="text-xs text-muted-foreground">Distribuidoras</p><p className="mt-2 text-2xl text-primary">{distribuidoras.length}</p><p className="mt-1 text-xs text-muted-foreground">Cadastradas</p></div>
        <div className="metric"><p className="text-xs text-muted-foreground">Análises realizadas</p><p className="mt-2 text-2xl text-primary">{analises.length}</p><p className="mt-1 text-xs text-muted-foreground">No histórico deste navegador</p></div>
        <div className="metric"><p className="text-xs text-muted-foreground">Regras cadastradas</p><p className="mt-2 text-2xl text-success">{regras.length}</p><p className="mt-1 text-xs text-muted-foreground">Disponíveis para validação</p></div>
        <div className="metric"><p className="text-xs text-muted-foreground">Regras provisórias</p><p className="mt-2 text-2xl text-warning">{regras.filter((r) => r.provisoria).length}</p><p className="mt-1 text-xs text-muted-foreground">Aguardando regras oficiais</p></div>
      </div>
      <FluxoOperacao />
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-medium">Rotinas de apoio</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ROTINAS.map((r) => (
            <Link key={r.to} to={r.to} className="group flex items-center gap-4 rounded-md border border-border bg-card p-5 transition-colors hover:border-primary/40">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-secondary text-primary"><r.i className="h-5 w-5" /></div>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{r.t}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </Link>
          ))}
        </div>
      </section>
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-medium">Últimas análises</h2>
        <div className="overflow-hidden rounded-md border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4"><span className="text-xs text-muted-foreground">Histórico de arquivos</span><Button asChild variant="ghost" size="sm"><Link to="/analise">Análise de planilhas <ArrowRight /></Link></Button></div>
          <Table>
            <TableHeader><TableRow><TableHead className="pl-5">Arquivo</TableHead><TableHead>Tipo de extração</TableHead><TableHead>Distribuidora</TableHead><TableHead className="text-right">Linhas</TableHead><TableHead>Data da análise</TableHead></TableRow></TableHeader>
            <TableBody>
              {analises.length === 0 && <TableRow><TableCell colSpan={5} className="h-40 text-center"><FileSpreadsheet className="mx-auto mb-3 h-7 w-7 text-muted-foreground/50" /><span className="text-xs text-muted-foreground">Nenhuma análise realizada.</span></TableCell></TableRow>}
              {analises.slice(0, 8).map((a) => <TableRow key={a.id}><TableCell className="max-w-64 truncate pl-5 font-medium" title={a.arquivo}>{a.arquivo}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{a.tipo}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{a.distribuidora}</TableCell><TableCell className="text-right">{a.linhas}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{new Date(a.data).toLocaleString("pt-BR")}</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
