import { AlertCircle, X } from "lucide-react";
import { dispensarAlerta, useAlertas } from "@/lib/erros-ui";

/** Painel de erros persistentes: causa + o que fazer; só some quando a pessoa dispensa. */
export function Alertas() {
  const lista = useAlertas();
  return (
    <div aria-live="assertive" className="space-y-2 empty:hidden">
      {lista.map((a) => (
        <div key={a.id} role="alert" className="mb-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <div className="min-w-0">
            <p><strong>Erro · Causa:</strong> <span className="break-words">{a.causa}</span></p>
            <p className="mt-1"><strong>O que fazer:</strong> {a.acao}</p>
            {a.detalhes && <details className="mt-2"><summary className="cursor-pointer font-medium">Por que a IA falhou</summary><p className="mt-2 whitespace-pre-wrap break-words text-xs">{a.detalhes}</p></details>}
          </div>
          <button type="button" onClick={() => dispensarAlerta(a.id)} aria-label="Dispensar alerta" className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      ))}
    </div>
  );
}
