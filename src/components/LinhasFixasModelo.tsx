import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { abasPermitidas } from "@/lib/configuracao-administrativa";
import { avisarErro } from "@/lib/erros-ui";
import { configurarQuadrosFixos, type LayoutResumo } from "@/lib/formatacao.functions";
import { nomeAba } from "@/lib/siglas-aneel";

/** Quadros cujas linhas fixas (exemplo) do modelo são preservadas nas cópias; padrão só 5A. */
export function LinhasFixasModelo({ layout, busy = false }: { layout: LayoutResumo; busy?: boolean }) {
  const qc = useQueryClient();
  const configurar = useServerFn(configurarQuadrosFixos);
  const fixos = useMutation({
    mutationFn: (quadros: string[]) => configurar({ data: { id: layout.id, quadros } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["layouts-aneel"] }); toast.success("Linhas fixas do modelo atualizadas."); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Falha ao salvar linhas fixas."),
  });
  const abas = abasPermitidas(layout.estrutura, layout.abas_habilitadas).filter((a) => a.colunas.length);
  const atuais = layout.quadros_fixos ?? ["5A"];
  return (
    <Card className="my-5 space-y-3 p-5" role="region" aria-label="Linhas fixas do modelo">
      <h2 className="text-base font-semibold">Linhas fixas do modelo · configuração</h2>
      <p className="text-xs text-muted-foreground">Inicialmente apenas 5A preserva contas e atividades. Quadros desmarcados têm seus registros de exemplo removidos da cópia, sem alterar cabeçalhos, fórmulas ou o original. A mudança vale para as próximas cópias deste layout.</p>
      <div className="flex flex-wrap gap-4">
        {abas.map((a) => (
          <label key={a.aba} className="flex items-center gap-2 text-xs">
            <input type="checkbox" aria-label={`Preservar linhas fixas de ${a.aba}`} checked={atuais.includes(a.aba)} disabled={fixos.isPending || busy}
              onChange={(e) => fixos.mutate(e.target.checked ? [...atuais, a.aba] : atuais.filter((q) => q !== a.aba))} />
            {nomeAba(a.aba)}
          </label>
        ))}
      </div>
    </Card>
  );
}
