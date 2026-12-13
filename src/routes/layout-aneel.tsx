import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { lerLayoutArquivo, type AbaLayout } from "@/lib/layout-aneel";
import { paraBase64 } from "@/lib/extrair-texto";
import { definirLayoutAtual, linkLayout, listarLayouts, salvarLayout } from "@/lib/formatacao.functions";

export const Route = createFileRoute("/layout-aneel")({
  head: () => ({
    meta: [
      { title: "Layout Aneel | Guardião Auxiliar BRR" },
      { name: "description", content: "Versões do layout oficial dos quadros Aneel usado na formatação." },
    ],
  }),
  component: LayoutAneel,
});

function useLayouts() {
  const listar = useServerFn(listarLayouts);
  return useQuery({ queryKey: ["layouts-aneel"], queryFn: () => listar(), retry: false });
}

function LayoutAneel() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError } = useLayouts();
  const salvar = useServerFn(salvarLayout);
  const definir = useServerFn(definirLayoutAtual);
  const baixar = useServerFn(linkLayout);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<AbaLayout[]>([]);
  const [verId, setVerId] = useState<string | null>(null);

  async function escolher(f?: File) {
    if (!f) return;
    try {
      setArquivo(f);
      setPrevia(await lerLayoutArquivo(f));
    } catch {
      avisarErro("Não foi possível ler o layout.");
    }
  }

  const envio = useMutation({
    mutationFn: async () => {
      if (!arquivo) throw new Error("Escolha o arquivo.");
      return salvar({ data: { nome: arquivo.name.replace(/\.\w+$/, ""), estrutura: previa, arquivo: { nome: arquivo.name, base64: await paraBase64(arquivo) } } });
    },
    onSuccess: () => {
      toast.success("Novo layout salvo e definido como atual.");
      setArquivo(null);
      setPrevia([]);
      qc.invalidateQueries({ queryKey: ["layouts-aneel"] });
    },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Falha ao salvar."),
  });
  const atual = useMutation({
    mutationFn: (id: string) => definir({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["layouts-aneel"] }),
    onError: () => avisarErro("Falha ao definir o layout atual."),
  });

  const visto = data.find((l) => l.id === verId) ?? data.find((l) => l.atual);
  return (
    <div className="workspace-page">
      <Cabecalho titulo="Layout Aneel" subtitulo="Arquivo oficial com as abas e colunas dos quadros Aneel. Quando a Aneel mudar o layout, envie o novo arquivo: ele vira o atual e os anteriores ficam guardados." />
      <section className="work-toolbar">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Novo arquivo de layout</p>
          <Input type="file" accept=".xlsx,.xls,.xlsb" className="w-full sm:w-72" onChange={(e) => escolher(e.target.files?.[0])} />
        </div>
        <Button onClick={() => { if (window.confirm("Salvar este arquivo como layout atual? Vale para todas as entregas que usam o layout atual; nada salvo é apagado.")) envio.mutate(); }} disabled={!previa.length || envio.isPending}>
          {envio.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Salvar como atual
        </Button>
        <p className="w-full text-xs text-muted-foreground"><strong>Efeito:</strong> "Salvar como atual" vale para todas as entregas novas e para as abertas que não fixaram um layout; versões anteriores e processamentos já salvos não são apagados. "Tornar atual" reativa uma versão anterior com o mesmo efeito.</p>
        {previa.length > 0 && <p className="text-xs text-muted-foreground">{previa.length} abas e {previa.reduce((n, a) => n + a.colunas.length, 0)} colunas encontradas.</p>}
      </section>

      <Card className="mt-6 overflow-x-auto p-2">
        <p className="p-3 text-sm font-medium">Versões do layout</p>
        {isLoading && <p className="p-3 text-sm text-muted-foreground">Carregando…</p>}
        {isError && <p className="p-3 text-sm text-destructive">Não foi possível carregar os layouts.</p>}
        {!isLoading && !isError && !data.length && <p className="p-3 text-sm text-muted-foreground">Nenhum layout cadastrado.</p>}
        {data.length > 0 && (
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Abas</TableHead><TableHead>Enviado por</TableHead><TableHead>Data</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.map((l) => (
                <TableRow key={l.id}>
                  <TableCell><button type="button" className="underline" onClick={() => setVerId(l.id)}>{l.nome}</button></TableCell>
                  <TableCell>{l.estrutura.length}</TableCell>
                  <TableCell>{l.criado_por ?? "—"}</TableCell>
                  <TableCell>{new Date(l.created_at).toLocaleDateString("pt-BR")}</TableCell>
                  <TableCell>{l.atual ? <Badge>Atual</Badge> : <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`Tornar "${l.nome}" o layout atual? Vale para todas as entregas que usam o layout atual; nada salvo é apagado.`)) atual.mutate(l.id); }}>Tornar atual</Button>}</TableCell>
                  <TableCell>
                    {l.arquivo_nome && (
                      <Button size="sm" variant="ghost" aria-label={`Baixar ${l.nome}`} onClick={async () => { try { window.open((await baixar({ data: { id: l.id } })).url, "_blank"); } catch { avisarErro("Arquivo indisponível."); } }}>
                        <Download className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {visto && !previa.length && <p className="mt-4 text-xs text-muted-foreground">Esta consulta mostra o arquivo original completo, sem alterações. Somente as abas ativas na Configuração administrativa são consideradas nas operações e entregas.</p>}
      {(previa.length > 0 || visto) && <Estrutura titulo={previa.length ? "Prévia do novo arquivo" : `Abas do arquivo original de ${visto!.nome}`} abas={previa.length ? previa : visto!.estrutura} />}
    </div>
  );
}

function Estrutura({ titulo, abas }: { titulo: string; abas: AbaLayout[] }) {
  return (
    <Card className="mt-6 p-4">
      <p className="mb-3 text-sm font-medium">{titulo}</p>
      <div className="space-y-2">
        {abas.map((a) => (
          <details key={a.aba} className="rounded border p-2">
            <summary className="cursor-pointer text-sm">{a.aba} <span className="text-xs text-muted-foreground">· {a.titulo} · {a.colunas.length} colunas</span></summary>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {a.colunas.map((c) => <span key={c.codigo} title={c.nome} className="rounded bg-muted px-2 py-0.5 text-xs">{c.codigo}</span>)}
            </div>
          </details>
        ))}
      </div>
    </Card>
  );
}
