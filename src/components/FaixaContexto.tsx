import { resumoContexto, useContextoTrabalho } from "@/lib/contexto-trabalho";

/** Faixa só de leitura com o contexto de trabalho atual (trocar pelo botão do topo). */
export function FaixaContexto({ nota }: { nota?: string }) {
  const ctx = useContextoTrabalho();
  return <p role="status" aria-label="Contexto atual" className="mb-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs"><span className="text-muted-foreground">Contexto: </span><strong>{resumoContexto(ctx)}</strong>{nota ? <span className="text-muted-foreground"> · {nota}</span> : null}</p>;
}
