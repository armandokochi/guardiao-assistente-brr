import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { avisarErro } from "@/lib/erros-ui";
import { validarMotivo } from "@/lib/exclusao-processamento";
import { listarProcessamentosExcluidos, restaurarProcessamento } from "@/lib/exclusao-processamento.functions";
import { nomeAba } from "@/lib/siglas-aneel";

/** Lista de processamentos excluídos (exclusão lógica) com restauração auditada. */
export function ProcessamentosExcluidos() {
  const listar = useServerFn(listarProcessamentosExcluidos), restaurar = useServerFn(restaurarProcessamento);
  const qc = useQueryClient();
  const lista = useQuery({ queryKey: ["processamentos-excluidos"], queryFn: () => listar(), retry: false });
  const [motivos, setMotivos] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: (id: string) => restaurar({ data: { id, motivo: motivos[id] ?? "" } }),
    onSuccess: async () => { await qc.invalidateQueries(); toast.success("Processamento restaurado."); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Falha ao restaurar."),
  });
  return <Card className="my-5 space-y-3 p-5" role="region" aria-label="Processamentos excluídos">
    <h2 className="text-base font-semibold">Processamentos excluídos</h2>
    <p className="text-xs text-muted-foreground">Exclusões são lógicas e ficam registradas na auditoria. Restaurar exige motivo e que a base do processamento esteja ativa.</p>
    {lista.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar a lista.</p>}
    {lista.data && !lista.data.length && <p className="text-sm text-muted-foreground">Nenhum processamento excluído.</p>}
    {lista.data?.map((p) => <div key={p.id} className="grid gap-2 border-t border-border pt-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] sm:items-center">
      <div className="min-w-0"><p className="truncate font-medium">{p.nome}</p><p className="text-xs text-muted-foreground">{nomeAba(p.aba)} · {p.linhas} linhas · excluído por {p.excluido_por} em {p.excluido_em ? new Date(p.excluido_em).toLocaleString("pt-BR") : "—"} · motivo: {p.excluido_motivo}</p></div>
      <Input aria-label={`Motivo da restauração de ${p.nome}`} placeholder="Motivo da restauração" value={motivos[p.id] ?? ""} onChange={(e) => setMotivos({ ...motivos, [p.id]: e.target.value })} />
      <Button size="sm" variant="outline" disabled={!!validarMotivo(motivos[p.id] ?? "") || m.isPending} onClick={() => m.mutate(p.id)}>Restaurar</Button>
    </div>)}
  </Card>;
}
