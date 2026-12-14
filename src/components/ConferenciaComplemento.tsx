import { Button } from "@/components/ui/button";
import type { ResumoComplemento } from "@/lib/formatacao";

export type Conferencia = { resumo: ResumoComplemento | null; bloqueio: string; envio: { id: string; partes: number } | null; nome: string };

const fmt = (v: unknown) => (v == null || String(v).trim() === "" ? "vazio" : String(v));

/** Resumo da complementação antes de salvar; só libera a confirmação sem conflitos reais. */
export function ConferenciaComplemento({ conferencia, ocupado, onConfirmar, onCancelar }: { conferencia: Conferencia; ocupado: boolean; onConfirmar: () => void; onCancelar: () => void }) {
  const r = conferencia.resumo;
  return (
    <div role="region" aria-label="Conferência da complementação" className={`mx-3 space-y-2 rounded-md border p-3 text-xs ${conferencia.bloqueio ? "border-destructive/40 bg-destructive/5" : "border-primary/30 bg-primary/5"}`}>
      <p className="font-semibold">Conferência da complementação</p>
      {r && <ul className="space-y-1">
        <li>Chave: {r.colunasChave.join(" + ") || "chave fixa"} + frente</li>
        <li>{r.preservadas.toLocaleString("pt-BR")} linha(s) já aprovada(s) preservada(s) · {r.adicionadas.toLocaleString("pt-BR")} nova(s) adicionada(s) · {r.conflitos} conflito(s) real(is)</li>
        {r.sequencia.map((q) => <li key={q.coluna}>{q.coluna} (campo gerado, fora da comparação): aprovadas mantêm o número; {q.inicioNovas ? `novas de ${q.inicioNovas.toLocaleString("pt-BR")} a ${(q.fim ?? 0).toLocaleString("pt-BR")}` : "nenhuma linha nova"}</li>)}
      </ul>}
      {r && r.amostra.length > 0 && <table className="w-full text-left"><thead><tr><th>Chave</th><th>Coluna</th><th>Aprovado</th><th>Novo</th></tr></thead><tbody>{r.amostra.map((a, i) => <tr key={i}><td>{a.chave}</td><td>{a.coluna}</td><td>{fmt(a.aprovado)}</td><td>{fmt(a.novo)}</td></tr>)}</tbody></table>}
      {conferencia.bloqueio ? <p role="alert"><strong>Bloqueado:</strong> {conferencia.bloqueio}</p> : <p>Nenhum valor aprovado será alterado.</p>}
      <div className="flex gap-2">
        {!conferencia.bloqueio && <Button size="sm" onClick={onConfirmar} disabled={ocupado}>Confirmar e salvar</Button>}
        <Button size="sm" variant="outline" onClick={onCancelar} disabled={ocupado}>{conferencia.bloqueio ? "Fechar" : "Cancelar"}</Button>
      </div>
    </div>
  );
}
