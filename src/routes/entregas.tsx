import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { rotuloDist, useDistribuidoras } from "@/lib/store";
import { nomeAba } from "@/lib/siglas-aneel";
import { baixarEntrega, resumoEntrega, type SituacaoAba } from "@/lib/entregas";
import { criarEntrega, dadosProcessamentos, detalharEntrega, escolherProcessamento, listarEntregas, resumirEntregas } from "@/lib/entregas.functions";

export const Route = createFileRoute("/entregas")({
  head: () => ({
    meta: [
      { title: "Entregas Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Controle das abas consolidadas e do que falta para a entrega final Aneel." },
    ],
  }),
  component: Entregas,
});

const corSit: Record<SituacaoAba, "outline" | "secondary" | "default" | "destructive"> = { "Falta fazer": "destructive", Consolidada: "secondary", Analisada: "outline", Concluída: "default" };
const mes = (r: string) => r.split("-").reverse().join("/");

function Entregas() {
  const qc = useQueryClient();
  const listar = useServerFn(listarEntregas);
  const criar = useServerFn(criarEntrega);
  const detalhar = useServerFn(detalharEntrega);
  const escolher = useServerFn(escolherProcessamento);
  const dadosFn = useServerFn(dadosProcessamentos);
  const entregas = useQuery({ queryKey: ["entregas-aneel"], queryFn: () => listar(), retry: false });
  const resumirFn = useServerFn(resumirEntregas);
  const resumos = useQuery({ queryKey: ["entregas-aneel", "resumo"], queryFn: () => resumirFn(), retry: false });
  const [id, setId] = useState("");
  useEffect(() => { if (!id && entregas.data?.[0]) setId(entregas.data[0].id); }, [entregas.data]);
  const det = useQuery({ queryKey: ["entrega", id], queryFn: () => detalhar({ data: { id } }), enabled: !!id, retry: false });

  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState("");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) setDist(opcoesDist[0]); }, [opcoesDist.join("|")]);
  const [ref, setRef] = useState(new Date().toISOString().slice(0, 7));
  const [tipo, setTipo] = useState<"Anual" | "Prévio" | "Final">("Anual");
  const nova = useMutation({
    mutationFn: () => criar({ data: { distribuidora: dist, referencia: ref, tipo_laudo: tipo } }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["entregas-aneel"] }); setId(r.id); toast.success("Entrega aberta."); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha ao abrir a entrega."),
  });
  const trocar = useMutation({
    mutationFn: (v: { aba: string; processamento: string }) => escolher({ data: { id, ...v } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["entrega", id] }); qc.invalidateQueries({ queryKey: ["entregas-aneel"] }); },
  });
  const [baixando, setBaixando] = useState(false);

  const d = det.data;
  const r = d ? resumoEntrega(d.entrega.abas, d.procs, d.entrega.escolhas) : null;

  async function baixar(final: boolean) {
    if (!d || !r) return;
    setBaixando(true);
    try {
      const ids = r.itens.flatMap((i) => (i.proc ? [i.proc.id] : []));
      const dados = ids.length ? await dadosFn({ data: { ids } }) : {};
      const base = `${d.entrega.distribuidora}_${d.entrega.referencia}_${d.entrega.tipo_laudo}`.replace(/[^\w-]+/g, "_");
      baixarEntrega(d.layout.filter((a) => d.entrega.abas.includes(a.aba)), dados, `${base}_ANEEL_${final ? "FINAL" : "PARCIAL"}.xlsx`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar a planilha.");
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Entregas Aneel" subtitulo="Acompanhe a consolidação parcial de cada aba da entrega (ex.: AIS hoje, ROD amanhã), veja o que falta e baixe a planilha final quando todas as abas estiverem prontas." />
      <section className="work-toolbar">
        <Selecao label="Distribuidora" valor={dist} onChange={setDist} opcoes={opcoesDist} />
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Mês de referência</span>
          <Input type="month" aria-label="Mês de referência" value={ref} onChange={(e) => setRef(e.target.value)} className="h-9 w-44" />
        </label>
        <Selecao label="Tipo de laudo" valor={tipo} onChange={(v) => setTipo(v as typeof tipo)} opcoes={["Anual", "Prévio", "Final"]} />
        <Button onClick={() => nova.mutate()} disabled={!dist || !ref || nova.isPending}><Plus className="h-4 w-4" /> Abrir entrega</Button>
      </section>

      {!!resumos.data?.length && (
        <Card className="mt-6 p-2">
          <p className="px-2 pt-2 text-sm font-semibold">Acompanhamento das entregas</p>
          <Table>
            <TableHeader><TableRow><TableHead>Distribuidora</TableHead><TableHead>Mês</TableHead><TableHead>Laudo</TableHead><TableHead>Progresso</TableHead><TableHead>Abas faltando</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader>
            <TableBody>
              {resumos.data.map((e) => (
                <TableRow key={e.id} className={`cursor-pointer ${e.id === id ? "bg-muted/60" : ""}`} onClick={() => setId(e.id)}>
                  <TableCell className="font-medium">{e.distribuidora}</TableCell>
                  <TableCell>{mes(e.referencia)}</TableCell>
                  <TableCell>{e.tipo_laudo}</TableCell>
                  <TableCell>
                    <span className="text-xs">{e.feitas} de {e.total}</span>
                    <div className="mt-1 h-1.5 w-24 overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${e.total ? (e.feitas / e.total) * 100 : 0}%` }} /></div>
                  </TableCell>
                  <TableCell><div className="flex max-w-md flex-wrap gap-1">{e.faltam.slice(0, 6).map((a) => <Badge key={a} variant="outline" className="text-[10px]">{a}</Badge>)}{e.faltam.length > 6 && <Badge variant="secondary" className="text-[10px]">+{e.faltam.length - 6}</Badge>}</div></TableCell>
                  <TableCell><Badge variant={e.completa ? "default" : "secondary"}>{e.completa ? "Pronta para baixar" : "Em andamento"}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {entregas.isError && <p className="mt-4 text-sm text-destructive">Não foi possível carregar as entregas.</p>}
      {entregas.data && !entregas.data.length && <p className="mt-4 text-sm text-muted-foreground">Nenhuma entrega aberta ainda.</p>}

      {!!entregas.data?.length && (
        <label className="mt-6 block w-full space-y-1.5 sm:w-96">
          <span className="text-xs font-medium text-muted-foreground">Entrega</span>
          <select aria-label="Entrega" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={id} onChange={(e) => setId(e.target.value)}>
            {entregas.data.map((e) => <option key={e.id} value={e.id}>{e.distribuidora} · {mes(e.referencia)} · {e.tipo_laudo}</option>)}
          </select>
        </label>
      )}

      {det.isError && <p className="mt-4 text-sm text-destructive">Não foi possível abrir a entrega.</p>}
      {d && r && (
        <>
          <Card className="mt-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{r.feitas} de {d.entrega.abas.length} abas consolidadas</p>
                <div className="mt-2 h-2 w-64 max-w-full overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${d.entrega.abas.length ? (r.feitas / d.entrega.abas.length) * 100 : 0}%` }} /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => baixar(false)} disabled={baixando}><Download className="h-4 w-4" /> Baixar parcial</Button>
                <Button onClick={() => baixar(true)} disabled={!r.completa || baixando}>{baixando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar planilha Aneel completa</Button>
              </div>
            </div>
            {r.faltam.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-muted-foreground">Falta fazer ({r.faltam.length}) — gere em <Link to="/formatacao" className="underline">Formatação Aneel</Link> escolhendo esta entrega:</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{r.faltam.map((a) => <Badge key={a} variant="outline">{nomeAba(a)}</Badge>)}</div>
              </div>
            )}
          </Card>

          <Card className="mt-4 p-2">
            <Table>
              <TableHeader><TableRow><TableHead>Aba</TableHead><TableHead>Situação</TableHead><TableHead>Processamento que vale</TableHead><TableHead>Críticas</TableHead></TableRow></TableHeader>
              <TableBody>
                {r.itens.map((i) => {
                  const opcoes = d.procs.filter((p) => p.aba === i.aba);
                  return (
                    <TableRow key={i.aba}>
                      <TableCell className="font-medium">{nomeAba(i.aba)}</TableCell>
                      <TableCell><Badge variant={corSit[i.situacao]}>{i.situacao}</Badge></TableCell>
                      <TableCell>
                        {opcoes.length > 1 ? (
                          <select aria-label={`Processamento de ${i.aba}`} className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={i.proc?.id} onChange={(e) => trocar.mutate({ aba: i.aba, processamento: e.target.value })}>
                            {opcoes.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.linhas} linhas)</option>)}
                          </select>
                        ) : opcoes[0] ? <span className="text-xs">{opcoes[0].nome} ({opcoes[0].linhas} linhas)</span> : <span className="text-xs text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-xs">{i.proc ? (i.proc.achados ? `${i.proc.pendentes} pendentes de ${i.proc.achados}` : <Link to="/analise" className="underline">Analisar</Link>) : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
