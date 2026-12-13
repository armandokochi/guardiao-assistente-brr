import { avisarErro } from "@/lib/erros-ui";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SemMapeamento } from "@/lib/formatacao";
import type { LinhaDominio, TabelaDominio } from "@/lib/dominios";
import { salvarTabelaDominio, sugerirLinhasDominio } from "@/lib/dominios.functions";
import { CHAVE_DOMINIOS } from "@/components/TabelasDominio";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Lista valores do DE sem linha na tabela de domínio; inclusão só após o usuário salvar com motivo. */
export function AlertaSemMapeamento({ itens, tabelas }: { itens: SemMapeamento[]; tabelas: TabelaDominio[] }) {
  const qc = useQueryClient();
  const salvar = useServerFn(salvarTabelaDominio), sugerir = useServerFn(sugerirLinhasDominio);
  const [novas, setNovas] = useState<Record<string, LinhaDominio[]>>({});
  const porTabela = [...new Set(itens.map((i) => i.tabela))];
  const ia = useMutation({ mutationFn: (t: TabelaDominio) => sugerir({ data: { tabelaId: t.id, faltantes: itens.filter((i) => i.tabela === t.nome).slice(0, 30) } }), onSuccess: (r, t) => { setNovas({ ...novas, [t.nome]: r }); toast.info("Sugestões da IA marcadas como Premissa (validar). Revise antes de salvar."); }, onError: (e) => avisarErro(e.message) });
  const gravar = useMutation({ mutationFn: (t: TabelaDominio) => salvar({ data: { id: t.id, versaoAnterior: t.versao, nome: t.nome, descricao: t.descricao, colunasChave: t.colunasChave, colunasResultado: t.colunasResultado, linhas: [...t.linhas, ...(novas[t.nome] ?? [])], motivo: `Inclusão de ${novas[t.nome]?.length ?? 0} valor(es) sem mapeamento encontrados na Formatação` } }), onSuccess: (r) => { setNovas({ ...novas, [r.nome]: [] }); qc.invalidateQueries({ queryKey: CHAVE_DOMINIOS }); toast.success(`Tabela ${r.nome} salva · versão ${r.versao}. Gere a prévia novamente.`); }, onError: (e) => avisarErro(e.message) });
  if (!itens.length) return null;
  return <div role="alert" className="space-y-3 rounded-md border border-destructive/50 p-3 text-xs">
    <p className="font-medium text-destructive">Valores do DE sem mapeamento nas tabelas de domínio: {itens.reduce((t, i) => t + i.linhas, 0)} linha(s) afetada(s).</p>
    {porTabela.map((nome) => { const t = tabelas.find((x) => x.nome === nome); const pend = novas[nome] ?? []; return <div key={nome} className="space-y-1">
      <p className="font-medium">{nome}</p>
      <table className="w-full"><thead><tr className="text-left text-muted-foreground"><th>Chave</th><th>Linhas</th><th>Valor afetado</th><th /></tr></thead><tbody>{itens.filter((i) => i.tabela === nome).map((i) => <tr key={JSON.stringify(i.chaves)} className="border-t border-border"><td>{i.chaves.map((k) => k || "(vazio)").join(" · ")}</td><td>{i.linhas}</td><td>{brl(i.valor)}</td><td>{t && <Button size="sm" variant="ghost" onClick={() => setNovas({ ...novas, [nome]: [...pend, { valores: Object.fromEntries([...t.colunasChave.map((c, j) => [c, i.chaves[j] || null]), ...t.colunasResultado.map((c) => [c, null])]), status: "premissa", fonte: "Inclusão a partir da Formatação" }] })}>Adicionar à tabela</Button>}</td></tr>)}</tbody></table>
      {t && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={ia.isPending} onClick={() => ia.mutate(t)}>{ia.isPending ? "Consultando IA…" : "Sugerir com IA"}</Button></div>}
      {t && pend.length > 0 && <div className="space-y-1 rounded border border-border p-2">{pend.map((l, j) => <div key={j} className="flex flex-wrap gap-1">{[...t.colunasChave, ...t.colunasResultado].map((c) => <Input key={c} aria-label={`Nova linha ${j + 1} · ${c}`} className="h-7 w-28 text-xs" placeholder={c} value={l.valores[c] === null || l.valores[c] === undefined ? "" : String(l.valores[c])} onChange={(e) => setNovas({ ...novas, [nome]: pend.map((x, k) => (k === j ? { ...x, valores: { ...x.valores, [c]: e.target.value || null } } : x)) })} />)}<span className="self-center text-amber-700">Premissa (validar)</span></div>)}
        <Button size="sm" disabled={gravar.isPending} onClick={() => gravar.mutate(t)}>Salvar {pend.length} linha(s) na tabela</Button></div>}
    </div>; })}
  </div>;
}
