/** Assistente da Formatação Aneel: estados dos 7 passos calculados do que a tela já tem (sem regras novas). */
export type SituacaoPasso = "Pendente" | "Em andamento" | "Concluído" | "Atenção" | "Bloqueado";
export const PASSOS = ["Entrega", "Arquivos (DE)", "Configuração (DE × PARA)", "Prévia", "Críticas", "Aprovar e salvar", "Baixar cópia do layout"] as const;

export type EntradaPassos = {
  destino: boolean;           // distribuidora + aba de destino escolhidas
  lendo: boolean;
  arquivos: number;           // fontes carregadas
  falhaLeitura: boolean;
  configurados: number;
  totalCampos: number;
  configuracaoPronta?: boolean; // decisão de avanço explícita da apresentação (legados mantêm o contrato)
  iaEmAndamento: boolean;
  previa: boolean;
  resultadoPreparado?: boolean; // cálculo interno concluído, independente da prévia visual
  validando?: boolean;
  avisosPrevia: number;       // sem ligação, avisos, sem mapeamento
  criticasExecutadas: boolean;
  criticasAplicaveis: boolean; // há críticas determinísticas para esta aba
  criticasAlta: number;
  criticasOutras: number;
  ciente: boolean;            // revisou as críticas de severidade alta e decidiu prosseguir
  salvando: boolean;
  aprovado: boolean;
  baixado: boolean;
};

const ok = (s: SituacaoPasso) => s === "Concluído" || s === "Atenção";

/** Situação de cada passo; Críticas pode abrir sem prévia, mas aprovação mantém todas as exigências. */
export function situacoesPassos(e: EntradaPassos): SituacaoPasso[] {
  const proprio: SituacaoPasso[] = [
    e.destino ? "Concluído" : "Pendente",
    e.lendo ? "Em andamento" : e.arquivos ? (e.falhaLeitura ? "Atenção" : "Concluído") : e.falhaLeitura ? "Atenção" : "Pendente",
    e.iaEmAndamento ? "Em andamento" : e.configuracaoPronta === false ? "Pendente" : e.configuracaoPronta === true ? "Concluído" : !e.configurados ? "Pendente" : e.configurados < e.totalCampos ? "Atenção" : "Concluído",
    !e.previa ? "Pendente" : e.avisosPrevia ? "Atenção" : "Concluído",
    e.validando ? "Em andamento" : !e.criticasAplicaveis ? ((e.resultadoPreparado ?? e.previa) ? "Concluído" : "Pendente") : !e.criticasExecutadas ? "Pendente" : e.criticasAlta && !e.ciente ? "Bloqueado" : e.criticasAlta || e.criticasOutras ? "Atenção" : "Concluído",
    e.salvando ? "Em andamento" : e.aprovado ? "Concluído" : "Pendente",
    e.baixado ? "Concluído" : "Pendente",
  ];
  const out: SituacaoPasso[] = [];
  proprio.forEach((s, i) => {
    const anteriorPronto = i === 4 ? out.slice(0, 3).every(ok) : i === 0 || ok(out[i - 1]!);
    out.push(!anteriorPronto && s !== "Concluído" ? "Bloqueado" : s);
  });
  return out;
}

/** Pode abrir o passo n (0..6)? Passos concluídos sempre podem ser reabertos. */
export function passoLiberado(sit: SituacaoPasso[], n: number): boolean {
  if (n <= 0) return true;
  if (n === 4) return sit[n] === "Concluído" || sit.slice(0, 3).every(ok);
  if (n >= 5) return sit[n] === "Concluído" || sit.slice(0, n).filter((_, i) => i !== 3).every(ok);
  return sit[n] === "Concluído" || sit.slice(0, n).every(ok);
}

/** Primeiro passo ainda não concluído (onde continuar). */
export function passoAtual(sit: SituacaoPasso[]): number {
  const i = sit.findIndex((s) => !ok(s));
  return i < 0 ? sit.length - 1 : i;
}

/** Mantém a etapa escolhida; se ficou bloqueada, recua sem saltar adiante. */
export function passoVisivel(sit: SituacaoPasso[], escolhido: number): number {
  let n = Number.isInteger(escolhido) ? Math.max(0, Math.min(escolhido, sit.length - 1)) : 0;
  while (n > 0 && !passoLiberado(sit, n)) n--;
  return n;
}

/** Navegação de apresentação; os números e requisitos originais continuam válidos. */
export function indicesPassosExibidos(ocultos: readonly number[], reexibidos: readonly number[] = []): number[] {
  return PASSOS.map((_, i) => i).filter(i => !ocultos.includes(i + 1) || reexibidos.includes(i + 1));
}
export function vizinhoExibido(indices: readonly number[], atual: number, direcao: -1 | 1): number | undefined {
  return direcao === 1 ? indices.find(i => i > atual) : [...indices].reverse().find(i => i < atual);
}
/** Só dispensa o resumo após o clique de aprovação, com Passo 6 oculto e conferência sem conflito/bloqueio. */
export function confirmarSalvamentoOculto(e: { oculto: boolean; porClique: boolean; bloqueio: string | null | undefined; conflitos: number }): boolean {
  return e.oculto && e.porClique && !e.bloqueio && e.conflitos === 0;
}
export function motivoPerfilAutomatico(e: { roa: boolean; reconhecido: boolean; configurados: number; total: number; faltas: number; substitui: boolean; memoria: boolean }): string {
  if (!e.roa) return "A aplicação automática é exclusiva do padrão ROA. Escolha a configuração desta aba.";
  if (!e.reconhecido || e.configurados !== 32 || e.total !== 32 || e.faltas) return "O padrão ROA não foi reconhecido completo (32 de 32). Confira arquivos, colunas e domínios no Passo 3.";
  if (e.substitui) return "A configuração existente exige confirmação antes de substituir campos. Confira o Passo 3.";
  if (!e.memoria) return "Aplicar o perfil exige uma decisão sobre memória. Confira o Passo 3.";
  return "";
}
