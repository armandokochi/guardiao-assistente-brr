import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Cabecalho, Markdown } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { analisarPlanilhaIA } from "@/lib/ai.functions";
import { TIPOS, baixarTexto, lerPlanilha, resumoEstatistico, textoParaIA, type Linha } from "@/lib/planilha";
import { regrasParaTexto, useAnalises, useRegras } from "@/lib/store";
import { rotuloDist, useDistribuidoras } from "@/lib/store";
import { SeletorDocumentos } from "@/components/SeletorDocumentos";

export const Route = createFileRoute("/analise")({
  head: () => ({
    meta: [
      { title: "Análise de planilhas | Guardião Auxiliar BRR" },
      { name: "description", content: "Análise de extrações contábeis com IA para encontrar inconsistências." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Análise de planilhas | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Envie extrações e a IA aponta inconsistências e riscos." },
    ],
  }),
  component: Analise,
});

function Analise() {
  const [tipo, setTipo] = useState<string>("Obras em Curso");
  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState("");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) setDist(opcoesDist[0]); }, [opcoesDist.join("|")]);
  const nomeDist = distribuidoras.find((d) => rotuloDist(d) === dist)?.nome_empresa ?? "";
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [resultado, setResultado] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [regras] = useRegras();
  const [documentos, setDocumentos] = useState<string[]>([]);
  const [analises, setAnalises] = useAnalises();
  const analisar = useServerFn(analisarPlanilhaIA);

  async function escolher(f: File | undefined) {
    if (!f) return;
    try {
      setArquivo(f);
      setLinhas(await lerPlanilha(f));
      setResultado("");
    } catch {
      toast.error("Não foi possível ler o arquivo.");
    }
  }

  async function rodar() {
    if (!arquivo || !linhas.length) return;
    setCarregando(true);
    try {
      const { texto } = await analisar({ data: { tipo, distribuidora: `${dist} (${nomeDist})`, resumo: textoParaIA(linhas), regras: regrasParaTexto(regras, tipo), documentos } });
      setResultado(texto);
      setAnalises([{ id: crypto.randomUUID(), data: new Date().toISOString(), arquivo: arquivo.name, tipo, distribuidora: dist, linhas: linhas.length, resultado: texto }, ...analises].slice(0, 100));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro na análise");
    } finally {
      setCarregando(false);
    }
  }

  const resumo = linhas.length ? resumoEstatistico(linhas) : null;

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Análise de planilhas" subtitulo="Envie uma extração (Excel ou CSV). A IA verifica as regras cadastradas e aponta inconsistências." />
      <section className="work-toolbar">
        <Selecao label="Tipo de extração" valor={tipo} onChange={setTipo} opcoes={TIPOS} />
        <Selecao label="Distribuidora" valor={dist} onChange={setDist} opcoes={opcoesDist} />
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Arquivo</p>
          <Input type="file" accept=".xlsx,.xls,.csv" className="w-full sm:w-72" onChange={(e) => escolher(e.target.files?.[0])} />
        </div>
        <SeletorDocumentos selecionados={documentos} onChange={setDocumentos} />
        <Button onClick={rodar} disabled={!linhas.length || carregando}>
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />} Analisar com IA
        </Button>
      </section>

      {resumo && (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <Card className="p-5"><p className="text-xs text-muted-foreground">Linhas</p><p className="text-2xl font-semibold">{resumo.total}</p></Card>
          <Card className="p-5"><p className="text-xs text-muted-foreground">Colunas</p><p className="text-2xl font-semibold">{resumo.colunas.length}</p></Card>
          <Card className="p-5"><p className="text-xs text-muted-foreground">Linhas duplicadas</p><p className={`text-2xl font-semibold ${resumo.duplicadas ? "text-destructive" : "text-success"}`}>{resumo.duplicadas}</p></Card>
          <Card className="p-5 md:col-span-3">
            <p className="mb-2 text-sm font-medium">Campos vazios por coluna</p>
            <div className="flex flex-wrap gap-2">
              {resumo.colunas.map((c) => (
                <span key={c.coluna} className={`rounded px-2 py-1 text-xs ${c.vazios ? "bg-warning/20 text-foreground" : "bg-muted text-muted-foreground"}`}>
                  {c.coluna}: {c.vazios}
                </span>
              ))}
            </div>
          </Card>
        </div>
      )}

      {resultado && (
        <Card className="mt-6 p-6">
          <div className="mb-2 flex justify-end">
            <Button variant="outline" size="sm" onClick={() => baixarTexto(resultado, `analise-${dist}-${tipo}.md`)}><Download className="h-4 w-4" /> Baixar</Button>
          </div>
          <Markdown>{resultado}</Markdown>
        </Card>
      )}
    </div>
  );
}
