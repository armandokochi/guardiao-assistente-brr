import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, History, Loader2, Sparkles, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { SeletorDocumentos } from "@/components/SeletorDocumentos";
import { rotuloDist, useDistribuidoras } from "@/lib/store";
import type { Linha } from "@/lib/planilha";
import { baixarAneel, consolidar, lerFontes, reaproveitarMapa, validarMapa, type Fonte, type ItemMapa, type Juncao } from "@/lib/formatacao";
import { listarLayouts, listarProcessamentos, salvarProcessamento, sugerirMapeamentoIA, ultimoMapeamento } from "@/lib/formatacao.functions";

export const Route = createFileRoute("/formatacao")({
  head: () => ({
    meta: [
      { title: "Formatação Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Junte várias extrações e gere a planilha no layout oficial Aneel." },
      { property: "og:title", content: "Formatação Aneel | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Junção de extrações e mapeamento de colunas com apoio da IA." },
    ],
  }),
  component: Formatacao,
});

const SEP = "|||";
const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";

function Formatacao() {
  const qc = useQueryClient();
  const listarL = useServerFn(listarLayouts);
  const listarP = useServerFn(listarProcessamentos);
  const sugerir = useServerFn(sugerirMapeamentoIA);
  const ultimo = useServerFn(ultimoMapeamento);
  const salvar = useServerFn(salvarProcessamento);
  const layouts = useQuery({ queryKey: ["layouts-aneel"], queryFn: () => listarL(), retry: false });
  const processamentos = useQuery({ queryKey: ["processamentos-aneel"], queryFn: () => listarP(), retry: false });
  const layout = layouts.data?.find((l) => l.atual);
  const abas = layout?.estrutura.filter((a) => a.colunas.length) ?? [];
  const [abaNome, setAbaNome] = useState("");
  const destino = abas.find((a) => a.aba === abaNome);
  useEffect(() => { if (!destino && abas[0]) setAbaNome(abas[0].aba); }, [layout?.id]);

  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState("");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) setDist(opcoesDist[0]); }, [opcoesDist.join("|")]);

  const [fontes, setFontes] = useState<Fonte[]>([]);
  const [documentos, setDocumentos] = useState<string[]>([]);
  const [juncao, setJuncao] = useState<Juncao>({ base: "", ligacoes: [] });
  const [mapa, setMapa] = useState<ItemMapa[]>([]);
  const [observacoes, setObservacoes] = useState("");
  const [ocupado, setOcupado] = useState<"" | "ia" | "salvar">("");
  const [saida, setSaida] = useState<{ linhas: Linha[]; semLigacao: number } | null>(null);

  useEffect(() => { setMapa(destino ? validarMapa([], fontes, destino) : []); setSaida(null); }, [abaNome]);

  async function escolher(files: FileList | null) {
    if (!files?.length) return;
    try {
      const novas = (await Promise.all([...files].map(lerFontes))).flat();
      const todas = [...fontes.filter((f) => !novas.some((n) => n.id === f.id)), ...novas];
      setFontes(todas);
      setJuncao((j) => ({ base: j.base || todas[0]?.id || "", ligacoes: j.ligacoes }));
      if (destino) setMapa((m) => validarMapa(m, todas, destino));
      setSaida(null);
    } catch {
      toast.error("Não foi possível ler um dos arquivos.");
    }
  }

  async function sugerirIA() {
    if (!destino || !fontes.length) return;
    setOcupado("ia");
    try {
      const r = await sugerir({ data: { destino, documentos, fontes: fontes.map((f) => ({ id: f.id, colunas: f.colunas.slice(0, 400), amostra: f.linhas.slice(0, 3).map((l) => JSON.parse(JSON.stringify(l))) })) } });
      setMapa(validarMapa(r.mapa, fontes, destino));
      setJuncao(ajustarJuncao(r.juncao, fontes));
      setObservacoes(r.observacoes);
      setSaida(null);
      toast.success("Sugestão pronta. Revise antes de aprovar.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha na sugestão.");
    } finally {
      setOcupado("");
    }
  }

  async function usarUltimo() {
    if (!destino) return;
    try {
      const r = await ultimo({ data: { aba: destino.aba } });
      if (!r) { toast.info("Ainda não há mapeamento aprovado para esta aba."); return; }
      setMapa(reaproveitarMapa(r.mapa, fontes, destino));
      setJuncao(ajustarJuncao(r.juncao, fontes));
      setObservacoes(`Mapeamento reaproveitado de "${r.nome}" (${new Date(r.created_at).toLocaleDateString("pt-BR")}).`);
      setSaida(null);
    } catch {
      toast.error("Não foi possível ler o último mapeamento.");
    }
  }

  function gerar() {
    if (!destino) return;
    try { setSaida(consolidar(fontes, juncao, mapa, destino)); } catch (e) { toast.error(e instanceof Error ? e.message : "Falha na junção."); }
  }

  async function aprovar() {
    if (!destino || !saida) return;
    setOcupado("salvar");
    const nome = `${destino.aba} - ${dist} - ${new Date().toLocaleDateString("pt-BR")}`;
    try {
      await salvar({ data: { layoutId: layout?.id ?? null, aba: destino.aba, distribuidora: dist, nome, arquivos: [...new Set(fontes.map((f) => f.arquivo))], juncao, mapa, linhas: saida.linhas.length, dados: JSON.stringify(saida.linhas) } });
      baixarAneel(destino, saida.linhas, `${nome.replace(/[^\w-]+/g, "_")}_ANEEL.xlsx`);
      qc.invalidateQueries({ queryKey: ["processamentos-aneel"] });
      toast.success("Processamento salvo. Ele ficará disponível para a Análise.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setOcupado("");
    }
  }

  const usadas = useMemo(() => new Set(mapa.map((m) => m.origem?.fonte).filter(Boolean)), [mapa]);
  const outras = fontes.filter((f) => f.id !== juncao.base);
  const base = fontes.find((f) => f.id === juncao.base);
  const preenchidas = mapa.filter((m) => m.origem).length;

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Formatação para o modelo Aneel" subtitulo="Envie as extrações, escolha a aba Aneel de destino, revise a junção e o mapeamento de colunas (a IA pode sugerir) e aprove para gerar o processamento." />
      {layouts.isError && <p className="text-sm text-destructive">Não foi possível carregar o layout Aneel.</p>}
      {layouts.data && !layout && <p className="text-sm">Nenhum layout atual. Cadastre em <Link to="/layout-aneel" className="underline">Layout Aneel</Link>.</p>}

      <section className="work-toolbar">
        <Selecao label="Aba Aneel de destino" valor={abaNome} onChange={setAbaNome} opcoes={abas.map((a) => a.aba)} />
        <Selecao label="Distribuidora" valor={dist} onChange={setDist} opcoes={opcoesDist} />
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Extrações (várias)</p>
          <Input type="file" multiple accept=".xlsx,.xls,.xlsb,.csv" className="w-full sm:w-72" onChange={(e) => escolher(e.target.files)} />
        </div>
        <SeletorDocumentos selecionados={documentos} onChange={setDocumentos} />
        <Button onClick={sugerirIA} disabled={!destino || !fontes.length || !!ocupado}>
          {ocupado === "ia" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Sugerir com IA
        </Button>
        <Button variant="outline" onClick={usarUltimo} disabled={!destino || !fontes.length}><History className="h-4 w-4" /> Usar último aprovado</Button>
      </section>

      {fontes.length > 0 && (
        <Card className="mt-6 p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-medium">Planilhas carregadas ({fontes.length} abas)</p>
            <Button size="sm" variant="ghost" onClick={() => { setFontes([]); setJuncao({ base: "", ligacoes: [] }); setSaida(null); }}>Limpar</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {fontes.map((f) => <span key={f.id} className={`rounded px-2 py-1 text-xs ${usadas.has(f.id) ? "bg-primary/10 text-primary" : "bg-muted"}`}>{f.id} · {f.linhas.length} linhas</span>)}
          </div>

          <p className="mb-2 mt-5 text-sm font-medium">Junção</p>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Planilha base (uma linha de saída por linha dela)</span>
              <select className={sel} value={juncao.base} onChange={(e) => setJuncao({ base: e.target.value, ligacoes: juncao.ligacoes.filter((l) => l.fonte !== e.target.value) })}>
                {fontes.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
              </select>
            </label>
            <div className="space-y-2">
              {outras.map((f) => {
                const lig = juncao.ligacoes.find((l) => l.fonte === f.id);
                const set = (chaveBase: string, chaveFonte: string) => setJuncao({ ...juncao, ligacoes: [...juncao.ligacoes.filter((l) => l.fonte !== f.id), ...(chaveBase && chaveFonte ? [{ fonte: f.id, chaveBase, chaveFonte }] : [])] });
                return (
                  <div key={f.id} className="grid grid-cols-1 items-end gap-2 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <span className="truncate pb-2" title={f.id}>{f.id}</span>
                    <select aria-label={`Chave da base para ${f.id}`} className={sel} value={lig?.chaveBase ?? ""} onChange={(e) => set(e.target.value, lig?.chaveFonte ?? e.target.value)}>
                      <option value="">— sem ligação —</option>
                      {base?.colunas.map((c) => <option key={c} value={c}>base: {c}</option>)}
                    </select>
                    <select aria-label={`Chave em ${f.id}`} className={sel} value={lig?.chaveFonte ?? ""} onChange={(e) => set(lig?.chaveBase ?? "", e.target.value)}>
                      <option value="">— coluna —</option>
                      {f.colunas.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                );
              })}
              {!outras.length && <p className="text-xs text-muted-foreground">Só uma planilha: não há junção.</p>}
            </div>
          </div>
        </Card>
      )}

      {destino && fontes.length > 0 && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm font-medium">Mapeamento de colunas · {preenchidas} de {destino.colunas.length} preenchidas</p>
          {observacoes && <p className="px-3 pb-3 text-xs text-muted-foreground">{observacoes}</p>}
          <Table>
            <TableHeader><TableRow><TableHead>Coluna Aneel</TableHead><TableHead className="w-[40%]">Origem</TableHead><TableHead>Justificativa</TableHead></TableRow></TableHeader>
            <TableBody>
              {destino.colunas.map((c) => {
                const m = mapa.find((x) => x.codigo === c.codigo);
                const valor = m?.origem ? `${m.origem.fonte}${SEP}${m.origem.coluna}` : "";
                return (
                  <TableRow key={c.codigo}>
                    <TableCell><span className="font-medium">{c.codigo}</span><span className="block text-xs text-muted-foreground">{c.nome}</span></TableCell>
                    <TableCell>
                      <select aria-label={`Origem de ${c.codigo}`} className={sel} value={valor} onChange={(e) => {
                        const [fonte, coluna] = e.target.value.split(SEP);
                        const item: ItemMapa = { codigo: c.codigo, origem: fonte && coluna ? { fonte, coluna } : null, justificativa: "Definido manualmente." };
                        setMapa([...mapa.filter((x) => x.codigo !== c.codigo), item]);
                        setSaida(null);
                      }}>
                        <option value="">— deixar em branco —</option>
                        {fontes.map((f) => <optgroup key={f.id} label={f.id}>{f.colunas.map((col) => <option key={col} value={`${f.id}${SEP}${col}`}>{col}</option>)}</optgroup>)}
                      </select>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m?.justificativa ?? ""}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <div className="flex flex-wrap gap-2 p-3">
            <Button variant="outline" onClick={gerar} disabled={!juncao.base}><Table2 className="h-4 w-4" /> Gerar prévia</Button>
            <Button onClick={aprovar} disabled={!saida || !!ocupado}>
              {ocupado === "salvar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Aprovar, salvar e baixar
            </Button>
          </div>
        </Card>
      )}

      {saida && destino && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm text-muted-foreground">
            Prévia: {Math.min(20, saida.linhas.length)} de {saida.linhas.length} linhas.
            {saida.semLigacao > 0 && <span className="text-destructive"> {saida.semLigacao} linhas sem correspondência em alguma planilha ligada.</span>}
          </p>
          <Table>
            <TableHeader><TableRow>{destino.colunas.map((c) => <TableHead key={c.codigo} title={c.nome}>{c.codigo}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {saida.linhas.slice(0, 20).map((l, i) => <TableRow key={i}>{destino.colunas.map((c) => <TableCell key={c.codigo}>{String(l[c.codigo] ?? "")}</TableCell>)}</TableRow>)}
            </TableBody>
          </Table>
        </Card>
      )}

      <Card className="mt-6 overflow-x-auto p-2">
        <p className="p-3 text-sm font-medium">Processamentos gerados</p>
        {processamentos.isError && <p className="p-3 text-sm text-destructive">Não foi possível carregar os processamentos.</p>}
        {processamentos.data && !processamentos.data.length && <p className="p-3 text-sm text-muted-foreground">Nenhum processamento ainda.</p>}
        {!!processamentos.data?.length && (
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Aba</TableHead><TableHead>Linhas</TableHead><TableHead>Arquivos</TableHead><TableHead>Por</TableHead><TableHead>Data</TableHead></TableRow></TableHeader>
            <TableBody>
              {processamentos.data.map((p) => (
                <TableRow key={p.id}><TableCell>{p.nome}</TableCell><TableCell>{p.aba}</TableCell><TableCell>{p.linhas}</TableCell><TableCell className="text-xs">{p.arquivos.join(", ")}</TableCell><TableCell>{p.criado_por ?? "—"}</TableCell><TableCell>{new Date(p.created_at).toLocaleString("pt-BR")}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

/** Mantém só ligações válidas para as planilhas carregadas. */
function ajustarJuncao(j: Juncao, fontes: Fonte[]): Juncao {
  const porId = new Map(fontes.map((f) => [f.id, f]));
  const baseId = porId.has(j.base) ? j.base : fontes.find((f) => f.aba === j.base.split(" › ").pop())?.id ?? fontes[0]?.id ?? "";
  const base = porId.get(baseId);
  const ligacoes = j.ligacoes.flatMap((l) => {
    const f = porId.get(l.fonte) ?? fontes.find((x) => x.aba === l.fonte.split(" › ").pop());
    return f && f.id !== baseId && base?.colunas.includes(l.chaveBase) && f.colunas.includes(l.chaveFonte) ? [{ ...l, fonte: f.id }] : [];
  });
  return { base: baseId, ligacoes };
}
