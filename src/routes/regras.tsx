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
import { useRegras, type CategoriaRegra } from "@/lib/store";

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

const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Regras() {
  const [regras, setRegras] = useRegras();
  const [codigo, setCodigo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tipo, setTipo] = useState<string>("Todos");
  const [categoria, setCategoria] = useState<string>("Crítica");
  const [filtro, setFiltro] = useState<string>("Todos");
  const [filtroAplica, setFiltroAplica] = useState<string>("Sem filtro");
  const [busca, setBusca] = useState("");
  const termo = normalizar(busca.trim());
  const visiveis = regras.filter(
    (r) =>
      (filtro === "Todos" || (r.categoria ?? "Crítica") === filtro) &&
      (filtroAplica === "Sem filtro" || r.tipo === filtroAplica) &&
      (!termo || normalizar(`${r.codigo} ${r.descricao}`).includes(termo)),
  );

  function adicionar() {
    if (!codigo.trim() || !descricao.trim()) return;
    setRegras([...regras, { id: crypto.randomUUID(), codigo: codigo.trim(), descricao: descricao.trim(), tipo, categoria: categoria as CategoriaRegra, pendente: false, provisoria: false }]);
    setCodigo("");
    setDescricao("");
  }

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Regras de negócio e conferências" subtitulo="Críticas e validações para laudos anuais, prévios e finais. Classificações aguardam confirmação; itens pendentes são não verificáveis." />
      <p className="mb-4 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" role="note">Estes dados ficam só neste navegador.</p>
      <section className="work-toolbar">
        <Input placeholder="Código (ex.: RN-01)" value={codigo} onChange={(e) => setCodigo(e.target.value)} className="w-40" />
        <Input placeholder="Descrição da regra" value={descricao} onChange={(e) => setDescricao(e.target.value)} className="min-w-0 flex-1 sm:min-w-60" />
        <Selecao label="Aplica-se a" valor={tipo} onChange={setTipo} opcoes={OPCOES} />
        <Selecao label="Tipo" valor={categoria} onChange={setCategoria} opcoes={["Crítica", "Conferência"]} />
        <Button onClick={adicionar}><Plus className="h-4 w-4" /> Adicionar</Button>
      </section>
      <div className="work-panel mt-6 overflow-x-auto !p-0">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4"><div><h2 className="text-sm font-medium">Regras cadastradas</h2><span className="text-xs text-muted-foreground">{visiveis.length} de {regras.length} registros</span></div><div className="flex flex-wrap items-end gap-3"><Input type="search" aria-label="Pesquisar na crítica" placeholder="Pesquisar código ou descrição" value={busca} onChange={(e) => setBusca(e.target.value)} className="w-64" /><Selecao label="Filtrar por tipo" valor={filtro} onChange={setFiltro} opcoes={["Todos", "Crítica", "Conferência"]} /><Selecao label="Filtrar aplica-se a" valor={filtroAplica} onChange={setFiltroAplica} opcoes={["Sem filtro", ...OPCOES]} /></div></div>
        <Table>
          <TableHeader><TableRow><TableHead className="pl-5">Código</TableHead><TableHead>Descrição</TableHead><TableHead>Tipo</TableHead><TableHead>Aplica-se a</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {visiveis.length === 0 && <TableRow><TableCell colSpan={6} className="h-32 text-center text-muted-foreground">Nenhuma regra encontrada.</TableCell></TableRow>}
            {visiveis.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap pl-5 font-medium text-primary">{r.codigo}</TableCell>
                <TableCell className="min-w-56">{r.descricao}</TableCell>
                <TableCell className="whitespace-nowrap">{r.categoria ?? "Crítica"}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{r.tipo}</TableCell>
                <TableCell><Badge variant="secondary" className={r.pendente || r.provisoria ? "bg-warning/10 text-warning" : "bg-success/10 text-success"}>{r.pendente ? "Pendente" : r.provisoria ? "Exemplo" : "Cadastrada"}</Badge></TableCell>
                <TableCell className="text-right"><Button variant="ghost" size="icon" aria-label="Excluir regra" title="Excluir regra" onClick={() => setRegras(regras.filter((x) => x.id !== r.id))}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
