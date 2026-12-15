/** Conclusão manual da entrega: registro só de inclusão; o progresso medido nunca é sobrescrito. */
export type RegistroConclusao = { acao: "concluir" | "reabrir"; motivo: string; autor: string; created_at: string; percentual_medido: number; pendencias: PendenciasFechamento };
export type PendenciasFechamento = { percentual: number; faltam: string[]; abas: { aba: string; percentual: number | null }[] };
export type SituacaoEntrega = "Concluída" | "Concluída (manual)" | "Em andamento";

/** Último registro vale; sem registro, nenhuma conclusão manual. */
export function conclusaoVigente(registros: RegistroConclusao[]): RegistroConclusao | null {
  const ult = [...registros].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return ult?.acao === "concluir" ? ult : null;
}

export function situacaoEntrega(completa: boolean, registros: RegistroConclusao[]): SituacaoEntrega {
  if (completa) return "Concluída";
  return conclusaoVigente(registros) ? "Concluída (manual)" : "Em andamento";
}

/** Download final: 100% medido, ou conclusão manual vigente (reabrir volta à regra de 100%). */
export const finalLiberado = (completa: boolean, registros: RegistroConclusao[]) => completa || !!conclusaoVigente(registros);

export function validarMotivoConclusao(m: string): string | null {
  return m.trim().length >= 10 ? null : "Informe o motivo com pelo menos 10 caracteres.";
}

/** Pode concluir manualmente só com progresso medido abaixo de 100% e sem conclusão vigente. */
export function podeConcluir(completa: boolean, registros: RegistroConclusao[]) { return !completa && !conclusaoVigente(registros); }

/** Termo de pendências (arquivo separado; o arquivo da Aneel não recebe marca nem aba extra). */
export function termoPendencias(entrega: { distribuidora: string; referencia: string; tipo_laudo: string }, r: RegistroConclusao): string {
  const linhas = [
    "TERMO DE PENDÊNCIAS — CONCLUSÃO MANUAL DA ENTREGA ANEEL", "",
    `Distribuidora: ${entrega.distribuidora}`, `Mês de referência: ${entrega.referencia}`, `Tipo de laudo: ${entrega.tipo_laudo}`, "",
    `Concluída manualmente por: ${r.autor}`, `Data: ${new Date(r.created_at).toLocaleString("pt-BR")}`, `Motivo: ${r.motivo}`, "",
    `Progresso medido no fechamento: ${r.percentual_medido}% (100% confirmado manualmente)`, "",
    `Abas pendentes no fechamento (${r.pendencias.faltam.length}): ${r.pendencias.faltam.join(", ") || "nenhuma"}`, "",
    "Cobertura por aba no fechamento:",
    ...r.pendencias.abas.map((a) => `- ${a.aba}: ${a.percentual === null ? "sem quantidade de linhas definida" : `${a.percentual}%`}`),
  ];
  return linhas.join("\r\n");
}
