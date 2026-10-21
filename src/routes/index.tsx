import { createFileRoute, Link } from "@tanstack/react-router";
import { FileSearch, Wand2, ListChecks, MessagesSquare, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useAnalises, useRegras } from "@/lib/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel | Guardião Auxiliar BRR" },
      { name: "description", content: "Painel das rotinas de apoio com IA do Guardião Informações BRR." },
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
  { to: "/relatorios", t: "Risco de glosa", d: "Relatório executivo por distribuidora.", i: ShieldAlert },
] as const;

function Painel() {
  const [analises] = useAnalises();
  const [regras] = useRegras();
  return (
    <div className="mx-auto max-w-6xl">
      <section className="bg-hero rounded-xl p-8 text-primary-foreground">
        <p className="text-xs uppercase tracking-widest opacity-80">Contabilidade Patrimonial · Piloto</p>
        <h1 className="mt-2 font-display text-3xl font-semibold">Guardião Auxiliar BRR</h1>
        <p className="mt-2 max-w-2xl text-sm opacity-90">
          Rotinas de apoio com IA para reduzir o tempo dos relatórios que ainda não passam pelo Guardião e mitigar riscos de glosa na BRR.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-4 text-sm">
          <div><p className="text-2xl font-semibold">9</p><p className="opacity-80">Distribuidoras</p></div>
          <div><p className="text-2xl font-semibold">{regras.length}</p><p className="opacity-80">Regras cadastradas</p></div>
          <div><p className="text-2xl font-semibold">{analises.length}</p><p className="opacity-80">Análises feitas</p></div>
        </div>
      </section>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {ROTINAS.map((r) => (
          <Link key={r.to} to={r.to}>
            <Card className="h-full p-5 transition-shadow hover:shadow-md">
              <r.i className="h-5 w-5 text-primary" />
              <p className="mt-3 font-medium text-foreground">{r.t}</p>
              <p className="mt-1 text-sm text-muted-foreground">{r.d}</p>
            </Card>
          </Link>
        ))}
      </div>

      <h2 className="mt-10 font-display text-lg font-semibold">Últimas análises</h2>
      <Card className="mt-3 divide-y divide-border">
        {analises.length === 0 && <p className="p-5 text-sm text-muted-foreground">Nenhuma análise ainda.</p>}
        {analises.slice(0, 8).map((a) => (
          <div key={a.id} className="flex justify-between p-4 text-sm">
            <span className="font-medium">{a.arquivo}</span>
            <span className="text-muted-foreground">{a.tipo} · {a.distribuidora} · {a.linhas} linhas · {new Date(a.data).toLocaleString("pt-BR")}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}
