import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { TIPOS } from "@/lib/planilha";
import { useRegras } from "@/lib/store";

export const Route = createFileRoute("/regras")({
  head: () => ({
    meta: [
      { title: "Regras de negócio | Guardião Auxiliar BRR" },
      { name: "description", content: "Cadastro das regras de negócio e conferências usadas nas análises." },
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
    <div className="mx-auto max-w-5xl">
      <Cabecalho titulo="Regras de negócio e conferências" subtitulo="As regras marcadas como exemplo são provisórias, até recebermos as 54 regras e 19 conferências oficiais." />
      <Card className="flex flex-wrap items-end gap-3 p-5">
        <Input placeholder="Código (ex.: RN-01)" value={codigo} onChange={(e) => setCodigo(e.target.value)} className="w-40" />
        <Input placeholder="Descrição da regra" value={descricao} onChange={(e) => setDescricao(e.target.value)} className="min-w-72 flex-1" />
        <Selecao label="Aplica-se a" valor={tipo} onChange={setTipo} opcoes={OPCOES} />
        <Button onClick={adicionar}><Plus className="h-4 w-4" /> Adicionar</Button>
      </Card>
      <Card className="mt-6 divide-y divide-border">
        {regras.map((r) => (
          <div key={r.id} className="flex items-center gap-4 p-4 text-sm">
            <span className="w-24 font-mono font-medium text-primary">{r.codigo}</span>
            <span className="flex-1">{r.descricao}</span>
            <span className="text-xs text-muted-foreground">{r.tipo}</span>
            {r.provisoria && <Badge variant="secondary">Exemplo</Badge>}
            <Button variant="ghost" size="icon" aria-label="Excluir regra" onClick={() => setRegras(regras.filter((x) => x.id !== r.id))}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </Card>
    </div>
  );
}
