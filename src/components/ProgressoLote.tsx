import { Button } from "@/components/ui/button";
import { progressoLote, type PlanoLote, type StatusGrupo } from "@/lib/lote-partes";

const ROTULO: Record<StatusGrupo, string> = { pendente: "Pendente", processando: "Processando", aprovado: "Aprovado", erro: "Erro" };
const n = (x: number) => x.toLocaleString("pt-BR");

/** Plano de "Processar em partes": grupos, status, progresso total e retomada. */
export function ProgressoLote({ plano, salvo, ativo, problemas, erroPlano, ocupado, onProcessar }: {
  plano: PlanoLote | null; salvo: boolean; ativo: number | null; problemas: string[]; erroPlano: string | null; ocupado: boolean;
  onProcessar: (indice: number) => void;
}) {
  if (erroPlano) return <div role="alert" className="mt-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs">{erroPlano}</div>;
  if (!plano) return null;
  const p = progressoLote(plano);
  const proximo = plano.grupos.find((g) => g.status !== "aprovado");
  return (
    <section aria-label="Processar em partes" className="mt-3 rounded-md border border-border bg-card p-3 text-xs">
      <h3 className="text-sm font-semibold">Processar em partes</h3>
      <p className="mt-1 text-muted-foreground">O lote passa do limite seguro e será processado em {plano.grupos.length} grupos. Origens, materiais e RGO ({n(plano.fixas)} linhas) entram em todos os grupos. O 1º grupo é aprovado normalmente; os seguintes entram como complementação da aba aprovada, com IDE contínuo e conferência de conflitos. A conciliação C1 só é feita no último grupo, sobre o total.</p>
      <p className="mt-1"><strong>Progresso:</strong> {p.aprovados} de {p.grupos} grupos aprovados · {n(p.feitas)} de {n(p.total)} linhas do movimento{salvo ? "" : " · plano ainda não iniciado"}</p>
      {!!problemas.length && <div role="alert" className="mt-2 rounded-md border border-destructive/40 bg-destructive/5 p-2"><p className="font-medium">Retomada bloqueada: os arquivos não conferem com o plano salvo.</p><ul className="list-disc pl-4">{problemas.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      <ul className="mt-2 space-y-1">
        {plano.grupos.map((g) => (
          <li key={g.indice} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border border-border p-2">
            <span className="min-w-0"><strong>Grupo {g.indice + 1}</strong> · {n(g.linhas)} linhas · <span className="break-words">{g.partes.join(", ")}</span>{g.erro ? <span className="block text-destructive">{g.erro}</span> : null}</span>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 font-medium ${g.status === "aprovado" ? "border-success" : g.status === "erro" ? "border-destructive text-destructive" : g.status === "processando" ? "border-primary" : "border-border"}`}>{ativo === g.indice && g.status !== "aprovado" ? "Em processamento nesta tela" : ROTULO[g.status]}</span>
          </li>
        ))}
      </ul>
      {proximo && ativo !== proximo.indice && <Button className="mt-2" size="sm" disabled={ocupado || !!problemas.length} onClick={() => onProcessar(proximo.indice)}>{proximo.indice === 0 && proximo.status === "pendente" ? "Processar o grupo 1" : `Processar o grupo ${proximo.indice + 1}`}</Button>}
      {!proximo && <p className="mt-2 font-medium">Todos os grupos foram aprovados.</p>}
    </section>
  );
}
