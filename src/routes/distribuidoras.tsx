import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2, Plus, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { useDistribuidoras, validarDistribuidora, type Distribuidora } from "@/lib/store";

export const Route = createFileRoute("/distribuidoras")({
  head: () => ({
    meta: [
      { title: "Distribuidoras | Guardião Auxiliar BRR" },
      { name: "description", content: "Cadastro das distribuidoras com código, sigla e nome." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Distribuidoras | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Cadastro das distribuidoras usadas nas análises." },
    ],
  }),
  component: Distribuidoras,
});

function Distribuidoras() {
  const [lista, setLista] = useDistribuidoras();
  const [cod, setCod] = useState("");
  const [sigla, setSigla] = useState("");
  const [nome, setNome] = useState("");
  const [editando, setEditando] = useState<string | undefined>();

  function limpar() { setCod(""); setSigla(""); setNome(""); setEditando(undefined); }

  function salvar() {
    const erro = validarDistribuidora(cod, sigla, nome, lista, editando);
    if (erro) { avisarErro(erro); return; }
    const item: Distribuidora = { id: editando ?? crypto.randomUUID(), cod_empresa: Number(cod), sigla: sigla.trim().toUpperCase(), nome_empresa: nome.trim() };
    const nova = editando ? lista.map((d) => (d.id === editando ? item : d)) : [...lista, item];
    setLista(nova.sort((a, b) => a.cod_empresa - b.cod_empresa));
    toast.success(editando ? "Distribuidora atualizada." : "Distribuidora cadastrada.");
    limpar();
  }

  function editar(d: Distribuidora) { setEditando(d.id); setCod(String(d.cod_empresa)); setSigla(d.sigla); setNome(d.nome_empresa); }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Distribuidoras" subtitulo="Código, sigla e nome das distribuidoras conforme a base de dados." />
      <p className="mb-4 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" role="note">Estes dados ficam só neste navegador.</p>
      <section className="work-toolbar">
        <Input placeholder="Código" inputMode="numeric" value={cod} onChange={(e) => setCod(e.target.value.replace(/\D/g, ""))} className="w-28" />
        <Input placeholder="Sigla" value={sigla} onChange={(e) => setSigla(e.target.value)} className="w-40" />
        <Input placeholder="Nome da distribuidora" value={nome} onChange={(e) => setNome(e.target.value)} className="min-w-0 flex-1 sm:min-w-60" />
        <Button onClick={salvar}><Plus className="h-4 w-4" /> {editando ? "Salvar" : "Adicionar"}</Button>
        {editando && <Button variant="outline" onClick={limpar}><X className="h-4 w-4" /> Cancelar</Button>}
      </section>
      <div className="work-panel mt-6 overflow-x-auto !p-0">
        <div className="flex items-center justify-between border-b border-border px-5 py-4"><h2 className="text-sm font-medium">Distribuidoras cadastradas</h2><span className="text-xs text-muted-foreground">{lista.length} registros</span></div>
        <Table>
          <TableHeader><TableRow><TableHead className="pl-5">Código</TableHead><TableHead>Sigla</TableHead><TableHead>Nome da distribuidora</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {lista.length === 0 && <TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground">Nenhuma distribuidora cadastrada.</TableCell></TableRow>}
            {lista.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="pl-5 font-medium text-primary">{d.cod_empresa}</TableCell>
                <TableCell className="whitespace-nowrap">{d.sigla}</TableCell>
                <TableCell className="min-w-56 text-muted-foreground">{d.nome_empresa}</TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Button variant="ghost" size="icon" aria-label="Editar distribuidora" title="Editar" onClick={() => editar(d)}><Pencil className="h-4 w-4 text-muted-foreground" /></Button>
                  <Button variant="ghost" size="icon" aria-label="Excluir distribuidora" title="Excluir" onClick={() => setLista(lista.filter((x) => x.id !== d.id))}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
