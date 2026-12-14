import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { DecisaoComplemento, ResumoComplemento } from "@/lib/formatacao";

export type Conferencia = { resumo: ResumoComplemento | null; bloqueio: string; envio: { id: string; partes: number } | null; nome: string; decidivel?: boolean };

const fmt = (v: unknown) => (v == null || String(v).trim() === "" ? "vazio" : String(v));
const MOTIVO_PADRAO = "Valor aprovado sem lançamento correspondente na origem";

/** Resumo da complementação antes de salvar; conflitos reais só seguem com decisão explícita e motivo. */
export function ConferenciaComplemento({ conferencia, ocupado, onConfirmar, onCancelar }: { conferencia: Conferencia; ocupado: boolean; onConfirmar: (decisoes: DecisaoComplemento[]) => void; onCancelar: () => void }) {
  const r = conferencia.resumo;
  const pendentes = conferencia.decidivel && r ? r.pendentes : [];
  const [escolhas, setEscolhas] = useState<Record<number, { usar: boolean; motivo: string }>>({});
  const escolha = (i: number) => escolhas[i] ?? { usar: false, motivo: MOTIVO_PADRAO };
  const completas = pendentes.every((_, i) => escolha(i).usar && escolha(i).motivo.trim().length >= 5);
  const liberado = conferencia.envio && (conferencia.bloqueio ? conferencia.decidivel && pendentes.length > 0 && completas : true);
  const decisoes = (): DecisaoComplemento[] => pendentes.map((c, i) => ({ ...c, decisao: "usar_origem", motivo: escolha(i).motivo.trim() }));
  return (
    <div role="region" aria-label="Conferência da complementação" className={`mx-3 space-y-2 rounded-md border p-3 text-xs ${conferencia.bloqueio && !completas ? "border-destructive/40 bg-destructive/5" : "border-primary/30 bg-primary/5"}`}>
      <p className="font-semibold">Conferência da complementação</p>
      {r && <ul className="space-y-1">
        <li>Chave: {r.colunasChave.join(" + ") || "chave fixa"} + frente</li>
        <li>{r.preservadas.toLocaleString("pt-BR")} linha(s) já aprovada(s) preservada(s) · {r.adicionadas.toLocaleString("pt-BR")} nova(s) adicionada(s) · {r.conflitos} conflito(s) real(is)</li>
        {r.sequencia.map((q) => <li key={q.coluna}>{q.coluna} (campo gerado, fora da comparação): aprovadas mantêm o número; {q.inicioNovas ? `novas de ${q.inicioNovas.toLocaleString("pt-BR")} a ${(q.fim ?? 0).toLocaleString("pt-BR")}` : "nenhuma linha nova"}</li>)}
      </ul>}
      {pendentes.length > 0 ? <table className="w-full text-left"><thead><tr><th>Chave</th><th>Coluna</th><th>Aprovado</th><th>Novo (origem)</th><th>Decisão</th><th>Motivo</th></tr></thead><tbody>{pendentes.map((a, i) => <tr key={i}>
        <td>{a.chave}</td><td>{a.coluna}</td><td>{fmt(a.aprovado)}</td><td>{fmt(a.novo)}</td>
        <td><label className="flex items-center gap-1"><input type="checkbox" checked={escolha(i).usar} onChange={(e) => setEscolhas({ ...escolhas, [i]: { ...escolha(i), usar: e.target.checked } })} /> Usar valor da origem</label></td>
        <td><input aria-label={`Motivo ${a.chave} ${a.coluna}`} className="w-full rounded border px-1" value={escolha(i).motivo} onChange={(e) => setEscolhas({ ...escolhas, [i]: { ...escolha(i), motivo: e.target.value } })} /></td>
      </tr>)}</tbody></table>
        : r && r.amostra.length > 0 && <table className="w-full text-left"><thead><tr><th>Chave</th><th>Coluna</th><th>Aprovado</th><th>Novo</th></tr></thead><tbody>{r.amostra.map((a, i) => <tr key={i}><td>{a.chave}</td><td>{a.coluna}</td><td>{fmt(a.aprovado)}</td><td>{fmt(a.novo)}</td></tr>)}</tbody></table>}
      {conferencia.bloqueio && !conferencia.decidivel && <p role="alert"><strong>Bloqueado:</strong> {conferencia.bloqueio}</p>}
      {conferencia.decidivel && <p>{completas ? "Todas as divergências têm decisão registrada; o valor aprovado anterior fica preservado no histórico." : "Marque a decisão e informe o motivo (mínimo 5 caracteres) para cada conflito; sem isso o valor aprovado é preservado e nada é salvo."}</p>}
      {!conferencia.bloqueio && <p>Nenhum valor aprovado será alterado.</p>}
      <div className="flex gap-2">
        {(conferencia.envio) && <Button size="sm" onClick={() => onConfirmar(decisoes())} disabled={ocupado || !liberado}>Confirmar e salvar</Button>}
        <Button size="sm" variant="outline" onClick={onCancelar} disabled={ocupado}>{conferencia.bloqueio && !conferencia.decidivel ? "Fechar" : "Cancelar"}</Button>
      </div>
    </div>
  );
}
