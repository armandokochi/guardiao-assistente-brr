import { AlertTriangle, Check, Loader2, Lock } from "lucide-react";
import { PASSOS, type SituacaoPasso } from "@/lib/passos-formatacao";

const COR: Record<SituacaoPasso, string> = {
  "Pendente": "border-border bg-background text-muted-foreground",
  "Em andamento": "border-primary bg-primary/10 text-primary",
  "Concluído": "border-success bg-success/10 text-success",
  "Atenção": "border-warning bg-warning/10 text-warning",
  "Bloqueado": "border-border bg-muted text-muted-foreground",
};

/** Indicador informativo: a navegação acontece apenas nas ações sequenciais. */
export function PassosFormatacao({ situacoes, atual, exibidos = PASSOS.map((_, i) => i) }: { situacoes: SituacaoPasso[]; atual: number; exibidos?: number[] }) {
  const feitos = exibidos.map(i => situacoes[i]).filter((s) => s === "Concluído" || s === "Atenção").length;
  return (
    <nav aria-label="Passos da formatação">
      <p className="mb-2 text-xs text-muted-foreground">{feitos} de {exibidos.length} passos exibidos concluídos</p>
      <p className="mb-2 text-xs text-muted-foreground">Use Voltar e Avançar ao final da etapa para seguir em sequência.</p>
      <ol className="flex flex-wrap gap-2">
        {exibidos.map((i) => {
          const nome = PASSOS[i];
          const s = situacoes[i] ?? "Pendente";
          return (
            <li key={nome} className="min-w-[7rem] flex-1">
              <div aria-current={i === atual ? "step" : undefined}
                className={`flex w-full min-w-0 items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs ${COR[s]} ${i === atual ? "ring-2 ring-primary" : ""}`}>
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-semibold">
                  {s === "Concluído" ? <Check className="h-3 w-3" /> : s === "Atenção" ? <AlertTriangle className="h-3 w-3" /> : s === "Em andamento" ? <Loader2 className="h-3 w-3 animate-spin" /> : s === "Bloqueado" ? <Lock className="h-3 w-3" /> : i + 1}
                </span>
                <span className="min-w-0"><span className="block truncate font-medium">{nome}</span><span className="block truncate opacity-80">{s}</span></span>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
