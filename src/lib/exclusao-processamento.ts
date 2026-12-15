import { progressoEntrega, type Cobertura, type Justificativa } from "./entregas";

/** Regras puras da exclusão lógica de processamentos (sem acesso a dados). */
export const MOTIVO_MINIMO = 10;
export type ProcResumo = { id: string; nome: string; aba: string; created_at: string; entrega_id: string | null; processamento_anterior_id: string | null; excluido_em: string | null; cobertura?: Cobertura | null };
export type LoteResumo = { id: string; aba: string; grupos: { indice: number; status: string; processamentoId?: string | null }[] };
export type Dependencia = { tipo: "complementacao" | "lote" | "entrega"; descricao: string };

/** Motivos que impedem excluir: complementação ativa sobre ele (reaproveita as partes), lote em andamento ou escolha fixada na entrega. */
export function dependenciasExclusao(id: string, procs: ProcResumo[], lotes: LoteResumo[], escolhas: Record<string, string>): Dependencia[] {
  const deps: Dependencia[] = [];
  for (const p of procs) if (p.processamento_anterior_id === id && !p.excluido_em)
    deps.push({ tipo: "complementacao", descricao: `Complementação "${p.nome}" (${new Date(p.created_at).toLocaleString("pt-BR")}) usa este processamento como base e reaproveita as partes salvas dele.` });
  for (const l of lotes) {
    const emAndamento = l.grupos.some((g) => g.status !== "aprovado");
    if (emAndamento && l.grupos.some((g) => g.processamentoId === id)) deps.push({ tipo: "lote", descricao: `Lote fracionado da aba ${l.aba} ainda em andamento (${l.grupos.filter((g) => g.status === "aprovado").length} de ${l.grupos.length} grupos aprovados).` });
  }
  for (const [aba, escolhido] of Object.entries(escolhas)) if (escolhido === id) deps.push({ tipo: "entrega", descricao: `Escolhido como resultado da aba ${aba} em Entregas Aneel.` });
  return deps;
}

/** Restaurar exige que a base (se houver) esteja ativa. */
export function bloqueioRestauracao(p: ProcResumo, procs: ProcResumo[]): string | null {
  if (!p.processamento_anterior_id) return null;
  const base = procs.find((x) => x.id === p.processamento_anterior_id);
  if (!base) return "A base deste processamento não foi encontrada; a restauração foi bloqueada.";
  return base.excluido_em ? `A base "${base.nome}" está excluída. Restaure a base antes.` : null;
}

/** Efeito da exclusão no progresso da entrega: aba que volta a pendente e percentual antes/depois. */
export function impactoNaEntrega(id: string, abas: string[], procs: ProcResumo[], escolhas: Record<string, string>, justificativas: Justificativa[]) {
  const ativos = procs.filter((p) => !p.excluido_em).map((p) => ({ ...p, achados: 0, pendentes: 0 }));
  const antes = progressoEntrega(abas, ativos, escolhas, justificativas);
  const depois = progressoEntrega(abas, ativos.filter((p) => p.id !== id), escolhas, justificativas);
  const alvo = procs.find((p) => p.id === id);
  const voltaPendente = alvo ? !!antes.itens.find((i) => i.aba === alvo.aba && i.proc?.id === id) && !depois.itens.find((i) => i.aba === alvo.aba)?.proc : false;
  const substituto = alvo ? depois.itens.find((i) => i.aba === alvo.aba)?.proc?.id ?? null : null;
  return { voltaPendente, substituto, percentualAntes: antes.percentual, percentualDepois: depois.percentual, mudaProgresso: antes.percentual !== depois.percentual || antes.feitas !== depois.feitas };
}

export function validarMotivo(m: string) { return m.trim().length >= MOTIVO_MINIMO ? null : `Informe o motivo (mínimo ${MOTIVO_MINIMO} caracteres).`; }
