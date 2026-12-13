import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listarEntregas } from "@/lib/entregas.functions";
import { rotuloDist, useDistribuidoras } from "@/lib/store";
import { mesReferencia, mudarContexto, resumoContexto, useContextoTrabalho, CONTEXTO_VAZIO } from "@/lib/contexto-trabalho";

const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/** Contexto de trabalho na barra superior: distribuidora · entrega · mês · aba, com "Trocar". */
export function ContextoTrabalho() {
  const ctx = useContextoTrabalho();
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState(ctx);
  const [distribuidoras] = useDistribuidoras();
  const listar = useServerFn(listarEntregas);
  const entregas = useQuery({ queryKey: ["entregas-aneel"], queryFn: () => listar(), retry: false, enabled: aberto });
  const daDist = (entregas.data ?? []).filter((e) => !rascunho.distribuidora || e.distribuidora === rascunho.distribuidora);
  const entrega = entregas.data?.find((e) => e.id === rascunho.entregaId);
  return (
    <>
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <Briefcase className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate" title={resumoContexto(ctx)}><span className="sr-only">Contexto de trabalho: </span>{resumoContexto(ctx)}</span>
        <Button size="sm" variant="outline" className="h-7 shrink-0 px-2 text-xs" onClick={() => { setRascunho(ctx); setAberto(true); }}>Trocar</Button>
      </div>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Contexto de trabalho</DialogTitle>
            <DialogDescription>Pré-seleciona distribuidora, entrega e aba em Entregas, Formatação, Configuração DE × PARA, Análise e Processamentos. Fica só neste navegador e não altera seleções já feitas numa tela.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1 text-xs">Distribuidora
              <select className={sel} value={rascunho.distribuidora} onChange={(e) => setRascunho({ ...CONTEXTO_VAZIO, distribuidora: e.target.value })}>
                <option value="">Nenhuma</option>
                {distribuidoras.map((d) => <option key={rotuloDist(d)} value={rotuloDist(d)}>{rotuloDist(d)}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-xs">Entrega (mês)
              <select className={sel} value={rascunho.entregaId} onChange={(e) => { const x = entregas.data?.find((y) => y.id === e.target.value); setRascunho({ ...rascunho, entregaId: e.target.value, referencia: x?.referencia ?? "", tipoLaudo: x?.tipo_laudo ?? "", distribuidora: x?.distribuidora ?? rascunho.distribuidora, aba: "" }); }}>
                <option value="">Nenhuma</option>
                {daDist.map((e) => <option key={e.id} value={e.id}>{mesReferencia(e.referencia)} · {e.tipo_laudo}{rascunho.distribuidora ? "" : ` · ${e.distribuidora}`}</option>)}
              </select>
              {entregas.isLoading && <span className="text-muted-foreground">Carregando entregas…</span>}
            </label>
            <label className="block space-y-1 text-xs">Aba
              <select className={sel} value={rascunho.aba} onChange={(e) => setRascunho({ ...rascunho, aba: e.target.value })}>
                <option value="">Nenhuma</option>
                {(entrega?.abas ?? (rascunho.aba ? [rascunho.aba] : [])).map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { mudarContexto(CONTEXTO_VAZIO); setAberto(false); }}>Limpar</Button>
            <Button onClick={() => { mudarContexto(rascunho); setAberto(false); }}>Aplicar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
