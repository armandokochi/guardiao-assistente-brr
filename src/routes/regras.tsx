import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { TIPOS } from "@/lib/planilha";
import { useRegras } from "@/lib/store";

export const Route = createFileRoute("/regras")({
  head: () => ({
    meta: [
      { title: "Regras de negócio | Guardião Auxiliar BRR" },
      { name: "description", content: "Cadastro das regras de negócio e conferências usadas nas análises." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Regras de negócio | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Regras e conferências usadas pela IA nas validações." },
    ],
  }),
  component: Regras,
});

const OPCOES = ["Todos", ...TIPOS] as const;

function Regras() {
  const [regras, setRegras] = useRegras();
  const [codigo, setCodigo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tipo, setTipo] = useState<string>("Todos");

  function adicionar() {
    if (!codigo.trim() || !descricao.trim()) return;
    setRegras([...regras, { id: crypto.randomUUID(), codigo: codigo.trim(), descricao: descricao.trim(), tipo, provisoria: false }]);
    setCodigo("");
    setDescricao("");
  }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Regras de negócio e conferências" subtitulo="As regras marcadas como exemplo são provisórias, até recebermos as 54 regras e 19 conferências oficiais." />
      <section className="work-toolbar">
        <Input placeholder="Código (ex.: RN-01)" value={codigo} onChange={(e) => setCodigo(e.target.value)} className="w-40" />
        <Input placeholder="Descrição da regra" value={descricao} onChange={(e) => setDescricao(e.target.value)} className="min-w-0 flex-1 sm:min-w-60" />
        <Selecao label="Aplica-se a" valor={tipo} onChange={setTipo} opcoes={OPCOES} />
        <Button onClick={adicionar}><Plus className="h-4 w-4" /> Adicionar</Button>
      </section>
      <div className="work-panel mt-6 overflow-x-auto !p-0">
        <div className="flex items-center justify-between border-b border-border px-5 py-4"><h2 className="text-sm font-medium">Regras cadastradas</h2><span className="text-xs text-muted-foreground">{regras.length} registros</span></div>
        <Table>
          <TableHeader><TableRow><TableHead className="pl-5">Código</TableHead><TableHead>Descrição</TableHead><TableHead>Aplica-se a</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {regras.length === 0 && <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground">Nenhuma regra cadastrada.</TableCell></TableRow>}
            {regras.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap pl-5 font-medium text-primary">{r.codigo}</TableCell>
                <TableCell className="min-w-56">{r.descricao}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{r.tipo}</TableCell>
                <TableCell><Badge variant="secondary" className={r.provisoria ? "bg-warning/10 text-warning" : "bg-success/10 text-success"}>{r.provisoria ? "Exemplo" : "Cadastrada"}</Badge></TableCell>
                <TableCell className="text-right"><Button variant="ghost" size="icon" aria-label="Excluir regra" title="Excluir regra" onClick={() => setRegras(regras.filter((x) => x.id !== r.id))}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
