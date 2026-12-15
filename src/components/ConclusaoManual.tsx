import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, FileText, Hand } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { avisarErro } from "@/lib/erros-ui";
import { nomeAba } from "@/lib/siglas-aneel";
import { conclusaoVigente, podeConcluir, termoPendencias, validarMotivoConclusao, type RegistroConclusao, type SituacaoEntrega } from "@/lib/conclusao-manual";
import { concluirEntregaManual, reabrirEntrega } from "@/lib/conclusao-manual.functions";
import { resumirEntregas } from "@/lib/entregas.functions";

/** Selo da situação da entrega; a manual é visualmente distinta da automática. */
export function SeloSituacao({ situacao }: { situacao: SituacaoEntrega }) {
  if (situacao === "Concluída (manual)") return <Badge className="gap-1 border-amber-600 bg-amber-100 text-amber-900 hover:bg-amber-100"><Hand className="h-3 w-3" /> Concluída (manual)</Badge>;
  if (situacao === "Concluída") return <Badge className="gap-1"><BadgeCheck className="h-3 w-3" /> Concluída</Badge>;
  return <Badge variant="secondary">Em andamento</Badge>;
}

/** Situação da entrega do contexto, lida pelo mesmo resumo da lista (Painel e Relatórios). */
export function SituacaoEntregaContexto({ entregaId }: { entregaId: string }) {
  const resumir = useServerFn(resumirEntregas);
  const q = useQuery({ queryKey: ["entregas-aneel", "resumo"], queryFn: () => resumir(), retry: false, enabled: !!entregaId });
  const e = q.data?.find((x) => x.id === entregaId);
  if (!e) return null;
  return <span className="inline-flex flex-wrap items-center gap-2 text-xs"><SeloSituacao situacao={e.situacao} /><span>{e.percentual}% medido{e.situacao === "Concluída (manual)" ? " · 100% confirmado manualmente" : ""}</span></span>;
}

function baixarTexto(texto: string, nome: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + texto], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Props = { entrega: { id: string; distribuidora: string; referencia: string; tipo_laudo: string }; completa: boolean; percentual: number; faltam: string[]; conclusoes: RegistroConclusao[]; onMudou: () => void };

/** Confirmar conclusão manual (100%) / Reabrir, com motivo obrigatório e registro só de inclusão. */
export function ConclusaoManual({ entrega, completa, percentual, faltam, conclusoes, onMudou }: Props) {
  const qc = useQueryClient();
  const concluir = useServerFn(concluirEntregaManual);
  const reabrir = useServerFn(reabrirEntrega);
  const [acao, setAcao] = useState<"concluir" | "reabrir" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [confirmo, setConfirmo] = useState(false);
  const vigente = conclusaoVigente(conclusoes);
  const m = useMutation({
    mutationFn: () => (acao === "concluir" ? concluir : reabrir)({ data: { id: entrega.id, motivo } }),
    onSuccess: () => { toast.success(acao === "concluir" ? "Entrega concluída manualmente. O progresso medido foi mantido." : "Entrega reaberta. O download final volta a exigir 100% medido."); qc.invalidateQueries({ queryKey: ["entrega", entrega.id] }); qc.invalidateQueries({ queryKey: ["entregas-aneel"] }); setAcao(null); setMotivo(""); setConfirmo(false); onMudou(); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Não foi possível registrar."),
  });
  const erroMotivo = validarMotivoConclusao(motivo);
  const base = `${entrega.distribuidora}_${entrega.referencia}_${entrega.tipo_laudo}`.replace(/[^\w-]+/g, "_");
  return (
    <div className="mt-4 rounded-md border border-dashed p-3 text-xs" aria-label="Conclusão manual">
      {vigente ? (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <div className="min-w-0 space-y-1">
            <p className="flex flex-wrap items-center gap-2"><SeloSituacao situacao="Concluída (manual)" /><span className="font-medium">100% confirmado manualmente</span><span className="text-muted-foreground">· progresso medido {percentual}%</span></p>
            <p>Por {vigente.autor} em {new Date(vigente.created_at).toLocaleString("pt-BR")} — {vigente.motivo}</p>
            <p className="text-muted-foreground">Pendências no fechamento ({vigente.percentual_medido}% medido): {vigente.pendencias.faltam.map(nomeAba).join(", ") || "nenhuma"}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => baixarTexto(termoPendencias(entrega, vigente), `${base}_TERMO_PENDENCIAS_CONCLUSAO_MANUAL.txt`)}><FileText className="h-4 w-4" /> Termo de pendências</Button>
            <Button size="sm" variant="outline" onClick={() => setAcao("reabrir")}>Reabrir</Button>
          </div>
        </div>
      ) : podeConcluir(completa, conclusoes) ? (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p className="min-w-0 text-muted-foreground">Progresso medido abaixo de 100%. Se as pendências estiverem justificadas fora do sistema, a entrega pode ser fechada manualmente; o valor medido continua visível.</p>
          <Button size="sm" variant="outline" className="shrink-0" onClick={() => setAcao("concluir")}><Hand className="h-4 w-4" /> Confirmar conclusão manual (100%)</Button>
        </div>
      ) : null}
      {conclusoes.length > 0 && (
        <details className="mt-2"><summary className="cursor-pointer text-muted-foreground">Histórico de conclusões ({conclusoes.length})</summary>
          <ul className="mt-1 space-y-1">{conclusoes.map((c, i) => <li key={i}>{new Date(c.created_at).toLocaleString("pt-BR")} · {c.acao === "concluir" ? "Concluída manualmente" : "Reaberta"} por {c.autor} ({c.percentual_medido}% medido) — {c.motivo}</li>)}</ul>
        </details>
      )}
      <Dialog open={!!acao} onOpenChange={(o) => { if (!o) { setAcao(null); setConfirmo(false); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{acao === "concluir" ? "Confirmar conclusão manual (100%)" : "Reabrir entrega"}</DialogTitle>
            <DialogDescription>{acao === "concluir" ? "A entrega passa a \"Concluída (manual)\" e libera o download final. Cobertura, críticas, processamentos e dados aprovados não mudam." : "A entrega volta a \"Em andamento\" e o download final volta a exigir 100% medido."}</DialogDescription>
          </DialogHeader>
          {acao === "concluir" && <div className="rounded-md bg-muted p-3 text-xs"><p className="font-medium">Pendências agora (serão guardadas no registro)</p><p>Progresso medido: {percentual}%</p><p>Abas pendentes ({faltam.length}): {faltam.map(nomeAba).join(", ") || "nenhuma"}</p></div>}
          <label className="text-xs font-medium">Motivo (obrigatório)<Textarea aria-label="Motivo" className="mt-1" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={2000} /></label>
          {motivo && erroMotivo && <p className="text-xs text-destructive">{erroMotivo}</p>}
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />{acao === "concluir" ? "Confirmo o fechamento com as pendências acima" : "Confirmo a reabertura"}</label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAcao(null)}>Cancelar</Button>
            <Button disabled={!!erroMotivo || !confirmo || m.isPending} onClick={() => m.mutate()}>{acao === "concluir" ? "Concluir manualmente" : "Reabrir"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
