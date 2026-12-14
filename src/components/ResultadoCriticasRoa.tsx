import { useEffect, useMemo, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { prepararExcelCriticas, baixarExcelCriticas, type ContextoCriticas } from "@/lib/exportar-criticas-roa";
import { subtotaisOdi, type ResultadoCriticasRoa as Resultado } from "@/lib/criticas-roa";
import { avisarErro } from "@/lib/erros-ui";

const TAMANHO = 50;
const dinheiro = (n: number | null) => n === null ? "—" : n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const texto = (v: unknown) => v === null || v === undefined ? "—" : String(v);

export function ResultadoCriticasRoa({ resultado, contexto }: { resultado: Resultado; contexto: ContextoCriticas }) {
  const rota = getRouteApi("/formatacao");
  const search = rota.useSearch();
  const navigate = rota.useNavigate();
  const [aberto, setAberto] = useState(false);
  const [criticasExpandidas, setCriticasExpandidas] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [arquivo, setArquivo] = useState<Uint8Array | null>(null);
  useEffect(() => { setArquivo(null); }, [resultado, contexto.contexto, contexto.linhas]);
  const consulta = search.crBusca ?? "", regra = search.crRegra ?? "", severidade = search.crSeveridade ?? "", campo = search.crCampo ?? "";
  const visao = search.crVisao === "odis" || search.crVisao === "obras" || search.crVisao === "naoExecutadas" ? search.crVisao : "achados";
  function mudar(valores: Partial<typeof search>) {
    void navigate({ search: anterior => ({ ...anterior, crPagina: 1, ...valores }), replace: true, resetScroll: false });
  }
  const achados = useMemo(() => resultado.achados.filter(a =>
    (!regra || a.regra_codigo === regra) && (!severidade || a.severidade === severidade) && (!campo || a.coluna === campo) &&
    `${a.regra_codigo} ${a.linha === null ? "" : a.linha + 1} ${a.linha === null ? "" : texto(contexto.linhas[a.linha]?.["TXT_DOC"])} ${a.escopo ?? "linha"} ${a.identificacao ?? ""} ${a.coluna} ${a.comentario}`.toLocaleLowerCase("pt-BR").includes(consulta.toLocaleLowerCase("pt-BR"))),
  [resultado, contexto.linhas, regra, severidade, campo, consulta]);
  const obras = useMemo(() => resultado.obras.filter(o => o.obra.toLocaleLowerCase("pt-BR").includes(consulta.toLocaleLowerCase("pt-BR"))), [resultado, consulta]);
  const naoExecutadas = useMemo(() => resultado.naoExecutadas.filter(n => `${n.codigo} ${n.motivo}`.toLocaleLowerCase("pt-BR").includes(consulta.toLocaleLowerCase("pt-BR"))), [resultado, consulta]);
  const odis = useMemo(() => subtotaisOdi(resultado.obras).filter(g => g.odi.toLocaleLowerCase("pt-BR").includes(consulta.toLocaleLowerCase("pt-BR"))), [resultado, consulta]);
  const total = visao === "achados" ? achados.length : visao === "obras" ? obras.length : visao === "odis" ? odis.length : naoExecutadas.length;
  const paginas = Math.max(1, Math.ceil(total / TAMANHO));
  const pagina = Math.max(1, Math.min(paginas, Math.floor(search.crPagina ?? 1)));
  const inicio = (pagina - 1) * TAMANHO;
  async function preparar() {
    setPreparando(true);
    try { setArquivo(await prepararExcelCriticas(resultado, contexto)); }
    catch { avisarErro("Não foi possível preparar o Excel das críticas. Os resultados foram preservados."); }
    finally { setPreparando(false); }
  }
  const select = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";
  return <section aria-label="Resultado das críticas" className="mt-3 space-y-3 rounded-md border p-3">
    <p className="text-sm font-medium">{resultado.achados.length} achado(s) · {resultado.achados.filter(a => a.severidade === "Alta").length} de severidade alta · {resultado.obras.length} obra(s)</p>
    <p className="text-xs text-muted-foreground">{resultado.obras.filter(o => o.fechada).length} obra(s) conciliada(s) · {resultado.naoExecutadas.length} crítica(s) não executada(s). Consulte tudo antes de aprovar.</p>
    <p className="text-xs text-muted-foreground">{resultado.registrosSemObra ?? 0} registros da origem-65 sem obra, fora da conciliação. Diferença = ROA − absoluto do líquido; saldo com natureza 9 = ROA + referência assinada. A referência assinada é mostrada separadamente.</p>
    <p className="text-xs">{subtotaisOdi(resultado.obras).filter(g => g.fechada).length}/{subtotaisOdi(resultado.obras).length} ODIs conciliadas. {resultado.obras.filter(o => o.mistoDC).length} sub-obras com D e C misturados.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setAberto(true)}>Ver críticas completas</Button>
      <Button variant="outline" disabled={preparando} onClick={preparar}>{preparando ? "Preparando Excel…" : "Exportar críticas em Excel"}</Button>
      {arquivo && <Button onClick={() => baixarExcelCriticas(arquivo)}>Baixar Excel completo</Button>}
    </div>
    <p className="text-xs text-muted-foreground" role="status">{arquivo ? "Excel completo pronto. Clique em Baixar Excel completo para salvar o arquivo." : "A exportação inclui todos os resultados, sem os filtros da consulta, e não aprova nem salva o processamento."}</p>
    {!!resultado.naoExecutadas.length && <>
      <Button variant="outline" size="sm" aria-expanded={criticasExpandidas} onClick={() => setCriticasExpandidas(!criticasExpandidas)}>{criticasExpandidas ? "Reduzir críticas" : "Expandir críticas"}</Button>
      {criticasExpandidas && <ul aria-label="Detalhes das críticas não executadas" className="space-y-1 text-xs text-warning">{resultado.naoExecutadas.map((n, i) => <li key={i}>{n.codigo}: {n.motivo}</li>)}</ul>}
    </>}
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-6xl flex-col overflow-hidden">
        <DialogHeader><DialogTitle>Críticas completas do ROA</DialogTitle><DialogDescription>{contexto.contexto}. Consulta somente leitura; não aprova nem altera valores.</DialogDescription></DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs">Consulta<select className={select} value={visao} onChange={e => mudar({ crVisao: e.target.value, crBusca: "" })}><option value="achados">Achados</option><option value="obras">Conciliação por obra</option><option value="odis">Subtotais por ODI</option><option value="naoExecutadas">Não executadas</option></select></label>
          <label className="space-y-1 text-xs">Buscar<Input value={consulta} onChange={e => mudar({ crBusca: e.target.value })} placeholder={visao === "obras" ? "Código da obra" : "Linha, TXT_DOC ou comentário"} /></label>
          {visao === "achados" && <>
            <label className="space-y-1 text-xs">Regra<select className={select} value={regra} onChange={e => mudar({ crRegra: e.target.value })}><option value="">Todas</option>{[...new Set(resultado.achados.map(a => a.regra_codigo))].sort().map(r => <option key={r}>{r}</option>)}</select></label>
            <label className="space-y-1 text-xs">Severidade<select className={select} value={severidade} onChange={e => mudar({ crSeveridade: e.target.value })}><option value="">Todas</option>{["Alta", "Média", "Baixa"].map(s => <option key={s}>{s}</option>)}</select></label>
            <label className="space-y-1 text-xs">Campo<select className={select} value={campo} onChange={e => mudar({ crCampo: e.target.value })}><option value="">Todos</option>{[...new Set(resultado.achados.map(a => a.coluna))].sort().map(c => <option key={c}>{c}</option>)}</select></label>
          </>}
        </div>
        <p className="text-xs text-muted-foreground">Linha = posição no resultado ROA, começando em 1; não é o registro original do DE. Os comentários são exibidos integralmente.</p>
        <div className="min-h-0 overflow-auto">
          {visao === "achados" && <Table aria-label="Achados completos"><TableHeader><TableRow>{["Regra", "Severidade", "Escopo", "Identificação", "Linha ROA", "TXT_DOC", "Campo", "Valor original", "Comentário"].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{achados.slice(inicio, inicio + TAMANHO).map((a, i) => <TableRow key={inicio + i}><TableCell>{a.regra_codigo}</TableCell><TableCell className={a.severidade === "Alta" ? "text-destructive" : ""}>{a.severidade}</TableCell><TableCell>{a.escopo ?? "linha"}</TableCell><TableCell>{texto(a.identificacao)}</TableCell><TableCell>{a.linha === null ? "—" : a.linha + 1}</TableCell><TableCell>{a.linha === null ? "—" : texto(contexto.linhas[a.linha]?.["TXT_DOC"])}</TableCell><TableCell>{a.coluna}</TableCell><TableCell>{texto(a.valor_original)}</TableCell><TableCell className="min-w-64 whitespace-pre-wrap break-words">{a.comentario}</TableCell></TableRow>)}</TableBody></Table>}
          {visao === "obras" && <Table aria-label="Conciliação completa"><TableHeader><TableRow>{["Sub-obra", "ROA", "Absoluto do líquido origem-65", "Diferença", "Referência assinada", "Saldo com nat. 9", "D/C misturados", "Situação"].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{obras.slice(inicio, inicio + TAMANHO).map(o => <TableRow key={o.obra}><TableCell>{o.obra}</TableCell>{[o.roa, o.origem, o.diferenca, o.referenciaAssinada ?? null, o.saldo].map((n, i) => <TableCell key={i} className={i === 2 && o.diferenca !== 0 ? "text-destructive" : ""}>{dinheiro(n)}</TableCell>)}<TableCell>{o.mistoDC ? "Sim" : "Não"}</TableCell><TableCell>{o.fechada ? "Fecha" : "Diferença"}</TableCell></TableRow>)}</TableBody></Table>}
          {visao === "odis" && odis.slice(inicio, inicio + TAMANHO).map(g => <details key={g.odi} className="rounded border p-3 text-xs"><summary className="cursor-pointer">ODI {g.odi} · {g.subobras.filter(o => o.fechada).length}/{g.subobras.length} sub-obras · ROA {dinheiro(g.roa)} · absoluto líquido {dinheiro(g.origem)} · diferença {dinheiro(g.diferenca)} · referência assinada {dinheiro(g.referenciaAssinada)} · saldo nat. 9 {dinheiro(g.saldo)} · {g.fechada ? "Fecha" : "Diferença nas sub-obras"}</summary><Table><TableHeader><TableRow>{["Sub-obra", "ROA", "Absoluto do líquido", "Diferença", "Referência assinada", "Saldo nat. 9", "D/C misturados"].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{g.subobras.slice(0, TAMANHO).map(o => <TableRow key={o.obra}><TableCell>{o.obra || "Sem ODI identificável"}</TableCell>{[o.roa, o.origem, o.diferenca, o.referenciaAssinada ?? null, o.saldo].map((n, i) => <TableCell key={i}>{dinheiro(n)}</TableCell>)}<TableCell>{o.mistoDC ? "Sim" : "Não"}</TableCell></TableRow>)}</TableBody></Table>{g.subobras.length > TAMANHO && <><p>Primeiras {TAMANHO} de {g.subobras.length} sub-obras. Todas estão disponíveis na consulta paginada e no Excel.</p><Button variant="outline" size="sm" onClick={() => mudar({ crVisao: "obras", crBusca: g.odi === "Sem ODI identificável" ? "" : `${g.odi}-` })}>Consultar todas as sub-obras desta ODI</Button></>}</details>)}
          {visao === "naoExecutadas" && <Table aria-label="Críticas não executadas"><TableHeader><TableRow><TableHead>Regra</TableHead><TableHead>Motivo</TableHead></TableRow></TableHeader><TableBody>{naoExecutadas.slice(inicio, inicio + TAMANHO).map((n, i) => <TableRow key={inicio + i}><TableCell>{n.codigo}</TableCell><TableCell className="whitespace-pre-wrap break-words">{n.motivo}</TableCell></TableRow>)}</TableBody></Table>}
          {total === 0 && <p className="p-4 text-sm">Nenhum resultado nesta consulta.</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p role="status">{total} resultado(s) · Página {pagina} de {paginas}</p>
          <div className="flex gap-2"><Button variant="outline" size="sm" disabled={pagina === 1} onClick={() => mudar({ crPagina: pagina - 1 })}>Página anterior</Button><Button variant="outline" size="sm" disabled={pagina === paginas} onClick={() => mudar({ crPagina: pagina + 1 })}>Próxima página</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}