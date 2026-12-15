import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { avisarErro } from "@/lib/erros-ui";
import { MOTIVO_MINIMO, validarMotivo } from "@/lib/exclusao-processamento";
import { excluirProcessamento, previaExclusaoProcessamento } from "@/lib/exclusao-processamento.functions";

/** Exclusão lógica com motivo obrigatório; mostra dependências que bloqueiam e o efeito no progresso da entrega. */
export function ExcluirProcessamento({ id, nome, disabled }: { id: string; nome: string; disabled?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [confirmo, setConfirmo] = useState(false);
  const qc = useQueryClient();
  const previa = useServerFn(previaExclusaoProcessamento), excluir = useServerFn(excluirProcessamento);
  const p = useQuery({ queryKey: ["previa-exclusao", id], queryFn: () => previa({ data: { id } }), enabled: aberto, retry: false, staleTime: 0 });
  const m = useMutation({
    mutationFn: () => excluir({ data: { id, motivo } }),
    onSuccess: async () => { setAberto(false); setMotivo(""); setConfirmo(false); await qc.invalidateQueries(); toast.success("Processamento excluído. O registro fica na auditoria e pode ser restaurado na Configuração administrativa."); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Falha ao excluir o processamento."),
  });
  const erroMotivo = validarMotivo(motivo);
  const bloqueado = !!p.data?.dependencias.length;
  const imp = p.data?.impacto;
  return <>
    <Button size="sm" variant="outline" className="text-destructive" disabled={disabled} onClick={() => setAberto(true)}>Excluir processamento</Button>
    <Dialog open={aberto} onOpenChange={(o) => { if (!m.isPending) setAberto(o); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Excluir processamento</DialogTitle><DialogDescription>{nome}. A exclusão é lógica: ele some das listas, mas o arquivo salvo, as críticas, as decisões de conflito e a auditoria são preservados.</DialogDescription></DialogHeader>
        {p.isPending && <p className="text-sm text-muted-foreground">Conferindo dependências…</p>}
        {p.isError && <p role="alert" className="text-sm text-destructive">{p.error instanceof Error ? p.error.message : "Não foi possível conferir as dependências."}</p>}
        {bloqueado && <div role="alert" className="space-y-1 text-sm"><p className="font-medium text-destructive">Exclusão bloqueada. Dependem deste processamento:</p><ul className="list-disc pl-5">{p.data!.dependencias.map((d, i) => <li key={i}>{d.descricao}</li>)}</ul></div>}
        {p.data && !bloqueado && <>
          <p role="status" className="text-sm">{!imp ? "Não está vinculado a uma entrega; o progresso de entregas não muda." : imp.voltaPendente ? `A aba ${p.data.aba} da entrega voltará a "pendente" (progresso ${imp.percentualAntes}% → ${imp.percentualDepois}%).` : imp.mudaProgresso ? `O progresso da entrega muda de ${imp.percentualAntes}% para ${imp.percentualDepois}% (passa a valer outro processamento da aba).` : "O progresso da entrega não muda."}</p>
          <label className="block space-y-1 text-sm"><span>Motivo (obrigatório, mínimo {MOTIVO_MINIMO} caracteres)</span><Textarea aria-label="Motivo da exclusão" value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />Confirmo a exclusão</label>
        </>}
        <DialogFooter>
          <Button variant="outline" disabled={m.isPending} onClick={() => setAberto(false)}>Cancelar</Button>
          <Button variant="destructive" disabled={!p.data || bloqueado || !!erroMotivo || !confirmo || m.isPending} onClick={() => m.mutate()}>Excluir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
