import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { detalharEntrega } from "@/lib/entregas.functions";
import { mesReferencia, useContextoTrabalho } from "@/lib/contexto-trabalho";
import { PASSOS } from "@/lib/passos-formatacao";
import { SituacaoEntregaContexto } from "@/components/ConclusaoManual";

/** % de cobertura da aba ROA a partir da cobertura já salva no processamento mais recente da aba. */
export function coberturaRoa(procs: { aba: string; created_at: string; cobertura: { total: number; preenchidas: number } | null }[]): number | null {
  const roa = procs.filter((p) => /^ROA$/i.test(p.aba) && p.cobertura?.total).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return roa?.cobertura ? Math.round((roa.cobertura.preenchidas / roa.cobertura.total) * 100) : null;
}

/** Cartão do Painel com a entrega do contexto de trabalho. */
export function EntregaEmAndamento() {
  const ctx = useContextoTrabalho();
  const detalhar = useServerFn(detalharEntrega);
  const det = useQuery({ queryKey: ["entrega", ctx.entregaId], queryFn: () => detalhar({ data: { id: ctx.entregaId } }), enabled: !!ctx.entregaId, retry: false });
  const pct = det.data ? coberturaRoa(det.data.procs) : null;
  return (
    <section className="mb-6 rounded-md border border-primary/30 bg-card p-5" aria-labelledby="entrega-andamento">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <h2 id="entrega-andamento" className="flex items-center gap-2 text-sm font-semibold"><PackageCheck className="h-4 w-4 shrink-0 text-primary" /> Sua entrega em andamento</h2>
          {ctx.entregaId ? (
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
              <div className="min-w-0"><dt className="text-muted-foreground">Distribuidora</dt><dd className="truncate font-medium">{ctx.distribuidora || "—"}</dd></div>
              <div><dt className="text-muted-foreground">Período</dt><dd className="font-medium">{ctx.periodo || (ctx.referencia ? mesReferencia(ctx.referencia) : "—")}</dd></div>
              <div><dt className="text-muted-foreground">Passo atual</dt><dd className="font-medium">{ctx.passo !== undefined ? `${ctx.passo + 1} · ${PASSOS[ctx.passo] ?? ""}` : "—"}</dd></div>
              <div><dt className="text-muted-foreground">Cobertura da aba ROA</dt><dd className="font-medium">{det.isLoading ? "…" : pct === null ? "Sem ROA aprovado" : `${pct}%`}</dd></div>
            </dl>
          ) : null}
          {ctx.entregaId && <div className="mt-3"><SituacaoEntregaContexto entregaId={ctx.entregaId} /></div>}
          {ctx.entregaId ? null : <p className="mt-2 text-xs text-muted-foreground">Nenhuma entrega escolhida. Abra uma entrega para começar.</p>}
        </div>
        {ctx.entregaId
          ? <Button asChild><Link to="/formatacao">Continuar de onde parei <ArrowRight /></Link></Button>
          : <Button asChild><Link to="/entregas">Abrir entrega <ArrowRight /></Link></Button>}
      </div>
    </section>
  );
}
