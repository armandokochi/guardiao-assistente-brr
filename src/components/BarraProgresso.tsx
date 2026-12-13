import { tempoRestante, type Progresso } from "@/lib/envio-processamento";

export function BarraProgresso({ p }: { p: Progresso | null }) {
  if (!p) return null;
  const pct = p.total ? Math.min(100, Math.round((p.feitas / p.total) * 100)) : 0;
  return <div className="space-y-1" role="status" aria-label="Progresso">
    <div className="flex justify-between gap-2 text-xs"><span className="min-w-0 truncate">{p.etapa}</span><span className="shrink-0">{pct}% {tempoRestante(p)}</span></div>
    <div className="h-2 w-full overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} /></div>
  </div>;
}
