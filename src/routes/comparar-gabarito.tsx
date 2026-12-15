import { FaixaContexto } from "@/components/FaixaContexto";
import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Cabecalho } from "@/components/Markdown";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { filtrarDiferencas } from "@/lib/resultados-vista";
import { compararComGabarito, diferencasXlsx, lerTabelaComChave, type ResultadoComparacao } from "@/lib/comparar-gabarito";

export const Route = createFileRoute("/comparar-gabarito")({
  head: () => ({ meta: [
    { title: "Comparar com gabarito | Guardião Auxiliar BRR" },
    { name: "description", content: "Compare um quadro gerado com o PARA esperado, por chave e célula a célula." },
    { property: "og:title", content: "Comparar com gabarito | Guardião Auxiliar BRR" },
    { property: "og:description", content: "Percentual de células iguais por coluna e lista de diferenças exportável." },
  ] }),
  component: CompararGabarito,
  errorComponent: ({ error }: ErrorComponentProps) => <div className="workspace-page"><Cabecalho titulo="Comparar com gabarito" subtitulo="Conferência do quadro gerado." /><Card className="p-5"><p role="alert">{error instanceof Error ? error.message : "Falha ao abrir a tela."}</p></Card></div>,
  notFoundComponent: () => <p>Tela não encontrada.</p>,
});

const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const mostrar = (v: unknown) => (v === null || v === undefined ? "—" : v instanceof Date ? v.toLocaleDateString("pt-BR") : String(v));

function CompararGabarito() {
  const [gerado, setGerado] = useState<File | null>(null);
  const [esperado, setEsperado] = useState<File | null>(null);
  const [chave, setChave] = useState("TXT_DOC");
  const [ignorar, setIgnorar] = useState("IDE_RO_ANALITICO");
  const [res, setRes] = useState<ResultadoComparacao | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function comparar() {
    if (!gerado || !esperado) return;
    setOcupado(true);
    try {
      const ler = async (f: File) => lerTabelaComChave(XLSX.read(await f.arrayBuffer(), { cellDates: true }), chave);
      const [g, e] = await Promise.all([ler(gerado), ler(esperado)]);
      setRes(compararComGabarito(g, e, { chave, ignorar: ignorar.split(/[;,]/).map((s) => s.trim()).filter(Boolean) }));
    } catch (e) { avisarErro(e instanceof Error ? e.message : "Falha ao comparar."); }
    finally { setOcupado(false); }
  }
  const [colDif, setColDif] = useState("");
  const [buscaDif, setBuscaDif] = useState("");
  const difs = res ? filtrarDiferencas(res.diferencas, colDif, buscaDif) : [];
  function baixar(filtrada = false) {
    if (!res) return;
    const url = URL.createObjectURL(new Blob([diferencasXlsx(filtrada ? { ...res, diferencas: difs } : res) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a"); a.href = url; a.download = "diferencas-gabarito.xlsx"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="workspace-page">
    <Cabecalho titulo="Comparar com gabarito" subtitulo="Envie o quadro gerado e o PARA esperado. Os arquivos ficam só no seu navegador." /><FaixaContexto nota="Os arquivos enviados não são filtrados" />
    <Card className="space-y-3 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Quadro gerado (XLSX exportado)<Input type="file" accept=".xlsx,.xls,.xlsb,.csv" aria-label="Quadro gerado" onChange={(e) => { setGerado(e.target.files?.[0] ?? null); setRes(null); }} /></label>
        <label className="text-sm">PARA esperado (gabarito)<Input type="file" accept=".xlsx,.xls,.xlsb,.csv" aria-label="PARA esperado" onChange={(e) => { setEsperado(e.target.files?.[0] ?? null); setRes(null); }} /></label>
        <label className="text-sm">Coluna chave<Input aria-label="Coluna chave" value={chave} onChange={(e) => setChave(e.target.value)} /></label>
        <label className="text-sm">Colunas ignoradas (separadas por ;)<Input aria-label="Colunas ignoradas" value={ignorar} onChange={(e) => setIgnorar(e.target.value)} /></label>
      </div>
      <p className="text-xs text-muted-foreground">Valores com tolerância de 0,01; textos sem diferença de maiúsculas e espaços; datas comparadas pelo dia. Zeros à esquerda contam.</p>
      <div className="flex flex-wrap gap-2"><Button onClick={comparar} disabled={!gerado || !esperado || !chave.trim() || ocupado}>Comparar</Button>{res && <Button variant="outline" onClick={() => baixar()}>Baixar lista de diferenças</Button>}</div>
    </Card>
    {res && <>
      <Card className="mt-5 p-5">
        <p className="text-2xl font-semibold" aria-label="Percentual de células iguais">{fmt(res.percentual)}% das células iguais</p>
        <p className="text-sm">{res.colunas.filter((c) => c.percentual >= 100).length} de {res.colunas.length} colunas com 100% · piores: {[...res.colunas].sort((a, b) => a.percentual - b.percentual).filter((c) => c.percentual < 100).slice(0, 3).map((c) => `${c.coluna} (${fmt(c.percentual)}%)`).join(", ") || "nenhuma"}</p>
        <p className="text-sm text-muted-foreground">{fmt(res.iguais)} de {fmt(res.total)} células · {res.soGerado.length} linha(s) só no gerado · {res.soEsperado.length} linha(s) só no esperado{res.repetidasGerado.length + res.repetidasEsperado.length ? ` · chaves repetidas: ${res.repetidasGerado.length} no gerado, ${res.repetidasEsperado.length} no esperado` : ""}</p>
      </Card>
      <Card className="mt-5 overflow-x-auto p-2"><Table><TableHeader><TableRow><TableHead>Coluna</TableHead><TableHead>Iguais</TableHead><TableHead>Total</TableHead><TableHead>% iguais</TableHead></TableRow></TableHeader>
        <TableBody>{[...res.colunas].sort((a, b) => a.percentual - b.percentual).map((c) => <TableRow key={c.coluna}><TableCell>{c.coluna}</TableCell><TableCell>{fmt(c.iguais)}</TableCell><TableCell>{fmt(c.total)}</TableCell><TableCell className={c.percentual < 100 ? "text-destructive" : ""}>{fmt(c.percentual)}%</TableCell></TableRow>)}</TableBody></Table></Card>
      {(res.soGerado.length > 0 || res.soEsperado.length > 0) && <Card className="mt-5 p-5 text-sm"><h2 className="font-semibold">Linhas faltantes</h2>
        {res.soGerado.length > 0 && <p>Só no gerado ({res.soGerado.length}): {res.soGerado.slice(0, 50).join(", ")}{res.soGerado.length > 50 ? "…" : ""}</p>}
        {res.soEsperado.length > 0 && <p>Só no esperado ({res.soEsperado.length}): {res.soEsperado.slice(0, 50).join(", ")}{res.soEsperado.length > 50 ? "…" : ""}</p>}</Card>}
      {res.diferencas.length > 0 && <Card className="mt-5 overflow-x-auto p-2"><div className="flex flex-wrap items-end gap-3 p-3 text-sm"><p className="min-w-0 grow">Diferenças: {fmt(difs.length)} de {fmt(res.diferencas.length)} (mostrando até 200).</p>
          <label className="text-xs">Coluna<select aria-label="Filtrar diferenças por coluna" className="ml-1 h-8 rounded-md border border-input bg-background px-2" value={colDif} onChange={(e) => setColDif(e.target.value)}><option value="">Todas</option>{res.colunas.filter((c) => c.percentual < 100).map((c) => <option key={c.coluna} value={c.coluna}>{c.coluna}</option>)}</select></label>
          <Input aria-label="Buscar nas diferenças" placeholder="Buscar chave ou valor" className="h-8 w-48" value={buscaDif} onChange={(e) => setBuscaDif(e.target.value)} />
          <Button size="sm" variant="outline" onClick={() => baixar(true)} disabled={!difs.length}>Exportar diferenças filtradas</Button></div><Table><TableHeader><TableRow><TableHead>{res.chave}</TableHead><TableHead>Coluna</TableHead><TableHead>Gerado</TableHead><TableHead>Esperado</TableHead></TableRow></TableHeader>
        <TableBody>{difs.slice(0, 200).map((d, i) => <TableRow key={i}><TableCell>{d.chave}</TableCell><TableCell>{d.coluna}</TableCell><TableCell>{mostrar(d.gerado)}</TableCell><TableCell>{mostrar(d.esperado)}</TableCell></TableRow>)}</TableBody></Table></Card>}
    </>}
  </div>;
}
