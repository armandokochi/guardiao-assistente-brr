import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Cabecalho, Markdown } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { relatorioRiscoIA } from "@/lib/ai.functions";
import { baixarTexto } from "@/lib/planilha";
import { useAnalises } from "@/lib/store";
import { rotuloDist, useDistribuidoras } from "@/lib/store";

export const Route = createFileRoute("/relatorios")({
  head: () => ({
    meta: [
      { title: "Risco de glosa | Guardião Auxiliar BRR" },
      { name: "description", content: "Relatório executivo de risco de glosa por distribuidora, gerado com IA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Risco de glosa | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Resumo de riscos de glosa da BRR por distribuidora." },
    ],
  }),
  component: Relatorios,
});

function Relatorios() {
  const [distribuidoras] = useDistribuidoras();
  const opcoesDist = distribuidoras.map(rotuloDist);
  const [dist, setDist] = useState("");
  useEffect(() => { if (!opcoesDist.includes(dist) && opcoesDist[0]) setDist(opcoesDist[0]); }, [opcoesDist.join("|")]);
  const nomeDist = distribuidoras.find((d) => rotuloDist(d) === dist)?.nome_empresa ?? "";
  const [analises] = useAnalises();
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const gerar = useServerFn(relatorioRiscoIA);
  const daDist = analises.filter((a) => a.distribuidora === dist);

  async function rodar() {
    setCarregando(true);
    try {
      const corpo = daDist.map((a) => `### ${a.tipo} — ${a.arquivo} (${a.linhas} linhas)\n${a.resultado}`).join("\n\n");
      setTexto((await gerar({ data: { distribuidora: `${dist} (${nomeDist})`, analises: corpo } })).texto);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao gerar relatório");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Relatório de risco de glosa" subtitulo="Consolida as análises feitas para a distribuidora em um relatório executivo." />
      <section className="work-toolbar">
        <Selecao label="Distribuidora" valor={dist} onChange={setDist} opcoes={opcoesDist} />
        <p className="text-sm text-muted-foreground">{daDist.length} análise(s) disponíveis</p>
        <Button onClick={rodar} disabled={!daDist.length || carregando}>
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />} Gerar relatório
        </Button>
      </section>
      {texto && (
        <Card className="mt-6 p-6">
          <div className="mb-2 flex justify-end">
            <Button variant="outline" size="sm" onClick={() => baixarTexto(texto, `risco-glosa-${dist}.md`)}><Download className="h-4 w-4" /> Baixar</Button>
          </div>
          <Markdown>{texto}</Markdown>
        </Card>
      )}
    </div>
  );
}
