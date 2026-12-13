import { AlertTriangle, CheckCircle2, Circle } from "lucide-react";
import type { EtapaLinhaTempo } from "@/lib/resultados-vista";

export function LinhaTempo({ etapas }: { etapas: EtapaLinhaTempo[] }) {
  return <ol aria-label="Linha do tempo do processamento" className="grid gap-2 sm:grid-cols-5">
    {etapas.map((e, i) => {
      const Ic = e.situacao === "Concluído" ? CheckCircle2 : e.situacao === "Atenção" ? AlertTriangle : Circle;
      return <li key={e.nome} className="min-w-0 rounded-md border p-2 text-xs">
        <p className="flex items-center gap-1 font-medium"><Ic className={`h-4 w-4 shrink-0 ${e.situacao === "Concluído" ? "text-primary" : e.situacao === "Atenção" ? "text-warning" : "text-muted-foreground"}`} aria-hidden />{i + 1}. {e.nome}</p>
        <p className="mt-1">{e.situacao}</p><p className="text-muted-foreground">{e.detalhe}</p>
      </li>;
    })}
  </ol>;
}
