import type { ReactNode } from "react";
import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { explicarErro } from "@/lib/erros-ui";

/** Estados padrão de listas: carregando, vazio (com ação) e erro (causa + recuperação). */
export function EstadoCarregando({ rotulo = "Carregando…", linhas = 3 }: { rotulo?: string; linhas?: number }) {
  return <div role="status" aria-live="polite" className="space-y-2 p-3"><p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{rotulo}</p>{Array.from({ length: linhas }, (_, i) => <Skeleton key={i} className="h-6 w-full" />)}</div>;
}
export function EstadoVazio({ mensagem, acao }: { mensagem: string; acao?: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 p-6 text-center"><Inbox className="h-7 w-7 text-muted-foreground" aria-hidden /><p className="text-sm text-muted-foreground">{mensagem}</p>{acao}</div>;
}
export function EstadoErro({ erro, titulo, acao }: { erro: unknown; titulo: string; acao?: ReactNode }) {
  const x = explicarErro(erro);
  return <div role="alert" className="flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden /><div className="min-w-0 space-y-1"><p className="font-medium">{titulo}</p><p><strong>Causa:</strong> {x.causa}</p><p><strong>O que fazer:</strong> {x.acao}</p>{acao}</div></div>;
}
