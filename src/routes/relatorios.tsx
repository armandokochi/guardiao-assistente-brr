import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho, Markdown } from "@/components/Markdown";
import { relatorioRiscoIA } from "@/lib/ai.functions";
import { baixarPlanilha, baixarTexto } from "@/lib/planilha";
import { listarProcessamentos } from "@/lib/formatacao.functions";
import { listarAchados } from "@/lib/analise.functions";

export const Route = createFileRoute("/relatorios")({
  head: () => ({
    meta: [
      { title: "Risco de glosa | Guardião Auxiliar BRR" },
      { name: "description", content: "Auditoria de cada crítica apontada na análise e relatório executivo de risco de glosa." },
      { property: "og:title", content: "Risco de glosa | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Status, valor original, decisão e valor final de cada apontamento." },
    ],
  }),
  component: Relatorios,
});

const mostrar = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const STATUS = { pendente: "Pendente", aceito: "Aceito", recusado: "Recusado" } as const;

function Relatorios() {
  const listarP = useServerFn(listarProcessamentos);
  const listarA = useServerFn(listarAchados);
  const gerar = useServerFn(relatorioRiscoIA);
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false });
  const [procId, setProcId] = useState("");
  useEffect(() => { if (!procId && processamentos.data?.[0]) setProcId(processamentos.data[0].id); }, [processamentos.data]);
  const proc = processamentos.data?.find((p) => p.id === procId);
  const achados = useQuery({ queryKey: ["achados", procId], queryFn: () => listarA({ data: { id: procId } }), enabled: !!procId, retry: false });
  const itens = achados.data ?? [];
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const conta = (s: string) => itens.filter((a) => a.status === s).length;

  const linhasAuditoria = () => itens.map((a) => ({
    Regra: a.regra_codigo, Origem: a.origem === "ia" ? "IA" : "Automática", Severidade: a.severidade, Linha: a.linha + 1, Coluna: a.coluna,
    "Valor original": a.valor_original, "Valor sugerido": a.valor_sugerido, Comentário: a.comentario, Status: STATUS[a.status],
    "Valor final": a.valor_final, "Decidido por": a.decidido_por, "Decidido em": a.decidido_em ? new Date(a.decidido_em).toLocaleString("pt-BR") : null,
    "Mudança posterior na base": "Não verificado (reenvio de extração — próxima etapa)", "Apontado em": new Date(a.created_at).toLocaleString("pt-BR"),
  }));

  async function executivo() {
    if (!proc) return;
    setCarregando(true);
    try {
      const corpo = itens.slice(0, 400).map((a) => `- ${a.regra_codigo} | ${a.severidade} | linha ${a.linha + 1} ${a.coluna} | original ${mostrar(a.valor_original)} | ${STATUS[a.status]} | final ${mostrar(a.valor_final)} | ${a.comentario}`).join("\n");
      setTexto((await gerar({ data: { distribuidora: proc.distribuidora ?? "—", analises: `Processamento ${proc.nome} (aba ${proc.aba}, ${proc.linhas} linhas). ${itens.length} apontamentos: ${conta("aceito")} aceitos, ${conta("recusado")} recusados, ${conta("pendente")} pendentes.\n${corpo}` } })).texto);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao gerar relatório");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Risco de glosa — auditoria" subtitulo="Todos os itens apontados na análise do processamento, com status, valor original, decisão e valor final." />
      <section className="work-toolbar">
        <label className="w-full space-y-1.5 sm:w-80">
          <span className="text-xs font-medium text-muted-foreground">Processamento</span>
          <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={procId} onChange={(e) => { setProcId(e.target.value); setTexto(""); }}>
            {processamentos.data?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <p className="text-sm text-muted-foreground">{itens.length} apontamentos · {conta("aceito")} aceitos · {conta("recusado")} recusados · {conta("pendente")} pendentes</p>
        <Button variant="outline" disabled={!itens.length} onClick={() => baixarPlanilha(linhasAuditoria(), `auditoria-${proc?.nome.replace(/[^\w-]+/g, "_")}.xlsx`)}><FileSpreadsheet className="h-4 w-4" /> Exportar auditoria</Button>
        <Button onClick={executivo} disabled={!itens.length || carregando}>{carregando && <Loader2 className="h-4 w-4 animate-spin" />} Gerar relatório executivo</Button>
      </section>
      {processamentos.isError && <p className="text-sm text-destructive">Não foi possível carregar os processamentos.</p>}

      {itens.length > 0 && (
        <Card className="mt-6 overflow-x-auto p-2">
          <Table>
            <TableHeader><TableRow><TableHead>Regra</TableHead><TableHead>Sev.</TableHead><TableHead>Célula</TableHead><TableHead>Original</TableHead><TableHead>Status</TableHead><TableHead>Final</TableHead><TableHead>Decisão</TableHead><TableHead>Comentário</TableHead></TableRow></TableHeader>
            <TableBody>
              {itens.slice(0, 500).map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{a.regra_codigo}</TableCell><TableCell>{a.severidade}</TableCell><TableCell>L{a.linha + 1} · {a.coluna}</TableCell>
                  <TableCell>{mostrar(a.valor_original)}</TableCell>
                  <TableCell><Badge variant={a.status === "aceito" ? "default" : a.status === "recusado" ? "secondary" : "outline"}>{STATUS[a.status]}</Badge></TableCell>
                  <TableCell>{mostrar(a.valor_final)}</TableCell>
                  <TableCell className="text-xs">{a.decidido_por ? `${a.decidido_por}, ${new Date(a.decidido_em!).toLocaleString("pt-BR")}` : "—"}</TableCell>
                  <TableCell className="max-w-md text-xs">{a.comentario}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {itens.length > 500 && <p className="p-3 text-xs text-muted-foreground">Mostrando 500 de {itens.length}. A exportação traz todos.</p>}
        </Card>
      )}

      {texto && (
        <Card className="mt-6 p-6">
          <div className="mb-2 flex justify-end">
            <Button variant="outline" size="sm" onClick={() => baixarTexto(texto, `risco-glosa-${proc?.nome ?? ""}.md`)}><Download className="h-4 w-4" /> Baixar</Button>
          </div>
          <Markdown>{texto}</Markdown>
        </Card>
      )}
    </div>
  );
}
