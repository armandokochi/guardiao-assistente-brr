import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { baixarPlanilha, formatarModeloAneel, lerPlanilha, type Linha } from "@/lib/planilha";

export const Route = createFileRoute("/formatacao")({
  head: () => ({
    meta: [
      { title: "Formatação Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Padronize planilhas para atendimento às regras Aneel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Formatação Aneel | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Colunas, datas e valores padronizados para o modelo Aneel." },
    ],
  }),
  component: Formatacao,
});

function Formatacao() {
  const [nome, setNome] = useState("");
  const [saida, setSaida] = useState<Linha[]>([]);

  async function escolher(f: File | undefined) {
    if (!f) return;
    try {
      setNome(f.name.replace(/\.\w+$/, ""));
      setSaida(formatarModeloAneel(await lerPlanilha(f)));
    } catch {
      toast.error("Não foi possível ler o arquivo.");
    }
  }

  const colunas = Object.keys(saida[0] ?? {});
  return (
    <div className="workspace-page">
      <Cabecalho titulo="Formatação para o modelo Aneel" subtitulo="Cabeçalhos em maiúsculas sem acento, datas em dd/mm/aaaa e valores em número. O layout final será ajustado quando recebermos o modelo oficial." />
      <section className="work-toolbar">
        <Input type="file" accept=".xlsx,.xls,.csv" className="w-full sm:w-72" onChange={(e) => escolher(e.target.files?.[0])} />
        <Button disabled={!saida.length} onClick={() => baixarPlanilha(saida, `${nome}_ANEEL.xlsx`)}>
          <Download className="h-4 w-4" /> Baixar planilha formatada
        </Button>
      </section>
      {saida.length > 0 && (
        <Card className="mt-6 overflow-x-auto p-2">
          <p className="p-3 text-sm text-muted-foreground">Prévia: {Math.min(20, saida.length)} de {saida.length} linhas</p>
          <Table>
            <TableHeader><TableRow>{colunas.map((c) => <TableHead key={c}>{c}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {saida.slice(0, 20).map((l, i) => (
                <TableRow key={i}>{colunas.map((c) => <TableCell key={c}>{String(l[c] ?? "")}</TableCell>)}</TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
