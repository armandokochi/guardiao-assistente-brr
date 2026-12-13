import { AlertTriangle, Check, Loader2, Lock } from "lucide-react";
import { PASSOS, passoLiberado, type SituacaoPasso } from "@/lib/passos-formatacao";

const COR: Record<SituacaoPasso, string> = {
  "Pendente": "border-border bg-background text-muted-foreground",
  "Em andamento": "border-primary bg-primary/10 text-primary",
  "Concluído": "border-success bg-success/10 text-success",
  "Atenção": "border-warning bg-warning/10 text-warning",
  "Bloqueado": "border-border bg-muted text-muted-foreground",
};

/** Indicador de progresso clicável (e por teclado) dos 7 passos. */
export function PassosFormatacao({ situacoes, atual, onAbrir }: { situacoes: SituacaoPasso[]; atual: number; onAbrir: (n: number) => void }) {
  const feitos = situacoes.filter((s) => s === "Concluído" || s === "Atenção").length;
  return (
    <nav aria-label="Passos da formatação">
      <p className="mb-2 text-xs text-muted-foreground">{feitos} de {PASSOS.length} passos concluídos</p>
      <ol className="flex flex-wrap gap-2">
        {PASSOS.map((nome, i) => {
          const s = situacoes[i] ?? "Pendente";
          const livre = passoLiberado(situacoes, i);
          return (
            <li key={nome} className="min-w-[7rem] flex-1">
              <button type="button" disabled={!livre} aria-current={i === atual ? "step" : undefined} onClick={() => onAbrir(i)}
                title={livre ? undefined : "Conclua o passo anterior para liberar"}
                className={`flex w-full min-w-0 items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed ${COR[s]} ${i === atual ? "ring-2 ring-primary" : ""}`}>
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-semibold">
                  {s === "Concluído" ? <Check className="h-3 w-3" /> : s === "Atenção" ? <AlertTriangle className="h-3 w-3" /> : s === "Em andamento" ? <Loader2 className="h-3 w-3 animate-spin" /> : s === "Bloqueado" ? <Lock className="h-3 w-3" /> : i + 1}
                </span>
                <span className="min-w-0"><span className="block truncate font-medium">{nome}</span><span className="block truncate opacity-80">{s}</span></span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
