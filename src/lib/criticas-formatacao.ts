import { z } from "zod";
import type { AchadoNovo, Valor } from "./analise-aneel";
import type { ResultadoCriticasRoa } from "./criticas-roa";
import { chaveComplemento } from "./formatacao";

/**
 * Críticas do Passo 5 guardadas na aprovação do processamento e levadas à Análise e ao Risco de glosa.
 * Nada aqui reexecuta críticas: só registra o resultado aprovado e o localiza nas linhas salvas.
 */

/** Acima disso as críticas de célula não são registradas, e o limite fica explícito na Análise e no relatório. */
export const MAX_CRITICAS_CELULA = 200_000;
export const MAX_CRITICAS_CONJUNTO = 5_000;
export const MAX_NAO_LOCALIZADAS_EXEMPLOS = 500;

const valor = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]);

/** Crítica de célula enviada pelo navegador (antes de o servidor carimbar frente, chaves e processamento). */
export const celulaEnviadaSchema = z.object({
  codigo: z.string().min(1).max(40),
  texto: z.string().max(2000).nullable(),
  sev: z.enum(["Alta", "Média", "Baixa"]),
  linha: z.number().int().min(0),
  coluna: z.string().min(1).max(120),
  chave: z.string().max(2000).nullable(),
  vo: valor,
  vs: valor,
  com: z.string().max(2000),
}).strict();
export type CelulaEnviada = z.infer<typeof celulaEnviadaSchema>;

/** Crítica de célula guardada: `proc` é o processamento em que `linha` vale; `chave` localiza a linha nos acumulados. */
export const celulaGuardadaSchema = celulaEnviadaSchema.extend({
  frente: z.string().max(200),
  chaves: z.string().max(4000).nullable(),
  proc: z.string().uuid().nullable(),
  registrado: z.string().uuid(),
}).strict();
export type CelulaGuardada = z.infer<typeof celulaGuardadaSchema>;

export const conjuntoSchema = z.object({
  codigo: z.string().min(1).max(40),
  texto: z.string().max(2000).nullable(),
  sev: z.enum(["Alta", "Média", "Baixa"]),
  escopo: z.enum(["obra", "arquivo"]),
  identificacao: z.string().max(2000),
  com: z.string().max(2000),
  frente: z.string().max(200).optional(),
  registrado: z.string().uuid().optional(),
}).strict();
export type CriticaConjunto = z.infer<typeof conjuntoSchema>;

export const resumoCriticasSchema = z.object({
  obras: z.number().int().min(0),
  obrasDivergentes: z.number().int().min(0),
  registrosSemObra: z.number().int().min(0).nullable(),
}).strict();
export type ResumoCriticas = z.infer<typeof resumoCriticasSchema>;
export const naoExecutadaSchema = z.object({ codigo: z.string().max(40), motivo: z.string().max(2000) }).strict();

/** Metadados enviados junto com o salvamento; as críticas (célula e conjunto) vão no envio compactado. */
export const criticasEnvioSchema = z.object({
  envio: z.object({ id: z.string().uuid(), partes: z.number().int().min(1).max(200) }).nullable(),
  celulas: z.number().int().min(0),
  conjunto: z.number().int().min(0),
  naoExecutadas: z.array(naoExecutadaSchema).max(200),
  resumo: resumoCriticasSchema,
}).strict();
/** Registro do envio: "c" = célula, "g" = conjunto (obra/arquivo). */
export const registroEnviadoSchema = z.discriminatedUnion("t", [
  celulaEnviadaSchema.extend({ t: z.literal("c") }),
  conjuntoSchema.omit({ frente: true, registrado: true }).extend({ t: z.literal("g") }),
]);
export type RegistroEnviado = z.infer<typeof registroEnviadoSchema>;
export type CriticasEnvio = z.infer<typeof criticasEnvioSchema>;

/** Converte o resultado aprovado do Passo 5 em registros, com a chave de complementação da linha quando houver. */
export function prepararCriticasFormatacao(r: ResultadoCriticasRoa, linhas: Record<string, unknown>[], chaves: string[]) {
  const celulas: CelulaEnviada[] = [];
  const conjunto: CriticaConjunto[] = [];
  for (const a of r.achados) {
    const base = { codigo: a.regra_codigo, texto: a.regra_texto ?? null, sev: a.severidade, com: a.comentario };
    if (a.linha !== null && (!a.escopo || a.escopo === "linha") && a.coluna) {
      const linha = linhas[a.linha];
      celulas.push({ ...base, linha: a.linha, coluna: a.coluna, chave: linha && chaves.length ? chaveComplemento(linha as never, chaves) : null, vo: a.valor_original, vs: a.valor_sugerido });
    } else {
      conjunto.push({ ...base, escopo: a.escopo === "arquivo" ? "arquivo" : "obra", identificacao: a.identificacao ?? "" });
    }
  }
  const resumo: ResumoCriticas = { obras: r.obras.length, obrasDivergentes: r.obras.filter((o) => !o.fechada).length, registrosSemObra: r.registrosSemObra ?? null };
  const registros: RegistroEnviado[] = [...celulas.map((c) => ({ t: "c" as const, ...c })), ...conjunto.map((c) => ({ t: "g" as const, ...c }))];
  return { celulas, conjunto, registros, naoExecutadas: r.naoExecutadas.map((n) => ({ codigo: n.codigo, motivo: n.motivo })), resumo };
}

const idCelula = (c: CelulaGuardada) => (c.chave === null ? null : JSON.stringify([c.codigo, c.frente, c.chave, c.coluna]));
const idConjunto = (c: CriticaConjunto) => JSON.stringify([c.codigo, c.frente ?? "", c.escopo, c.identificacao]);

/**
 * Junta as críticas do novo grupo com as herdadas do processamento anterior da entrega.
 * A crítica nova substitui a herdada da mesma regra, frente, chave e coluna; as demais são preservadas.
 */
export function mesclarCriticas<T extends { celulas: CelulaGuardada[]; conjunto: CriticaConjunto[] }>(novas: T, anteriores: T | null): T {
  if (!anteriores) return novas;
  const ids = new Set(novas.celulas.map(idCelula).filter((x): x is string => x !== null));
  const idsConjunto = new Set(novas.conjunto.map(idConjunto));
  return {
    ...novas,
    celulas: [...anteriores.celulas.filter((c) => { const id = idCelula(c); return id === null || !ids.has(id); }), ...novas.celulas],
    conjunto: [...anteriores.conjunto.filter((c) => !idsConjunto.has(idConjunto(c))), ...novas.conjunto],
  };
}

export const ORIGEM_FORMATACAO = "formatacao" as const;
/** Crítica da Formatação localizada numa célula do processamento salvo. */
export type AchadoFormatacao = Omit<AchadoNovo, "origem"> & { origem: typeof ORIGEM_FORMATACAO };

export type MotivoNaoLocalizada = "linha_sem_chave" | "linha_ausente" | "chave_repetida" | "coluna_ausente" | "valor_alterado";
export const MOTIVOS_NAO_LOCALIZADA: Record<MotivoNaoLocalizada, string> = {
  linha_sem_chave: "A linha não tem chave de complementação neste processamento acumulado.",
  linha_ausente: "A linha não foi encontrada no processamento salvo.",
  chave_repetida: "A chave aparece em mais de uma linha; nenhuma foi escolhida.",
  coluna_ausente: "A coluna não existe no processamento salvo.",
  valor_alterado: "O valor da célula mudou desde a Formatação.",
};
export type NaoLocalizada = { codigo: string; sev: CelulaGuardada["sev"]; coluna: string; chave: string | null; linhaFormatacao: number; vo: Valor; com: string; motivo: MotivoNaoLocalizada };

const vazio = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");
const mesmoValor = (a: unknown, b: unknown) => (vazio(a) && vazio(b)) || (!vazio(a) && !vazio(b) && String(a).trim() === String(b).trim());

/**
 * Localiza cada crítica de célula numa linha do processamento salvo: pela chave de complementação (mesmas colunas,
 * mesma frente, uma única linha) ou, sem chave, pela posição apenas no processamento em que foi registrada.
 * Só vira crítica de célula quando a coluna existe e o valor ainda é o apontado; o resto fica para consulta.
 */
export function localizarCriticas(celulas: CelulaGuardada[], linhas: Record<string, unknown>[], op: { processamentoId: string; colunas: string[]; chavesPorFrente: Record<string, string[]>; frentePadrao: string }) {
  const colunas = new Set(op.colunas);
  const indices = new Map<string, Map<string, number | -1>>();
  const indicePor = (frente: string, chaves: string[]) => {
    const id = JSON.stringify([frente, chaves]);
    let m = indices.get(id);
    if (!m) {
      m = new Map();
      linhas.forEach((l, i) => {
        if (String(l["__frente"] ?? op.frentePadrao) !== frente) return;
        const k = chaveComplemento(l as never, chaves);
        if (k) m!.set(k, m!.has(k) ? -1 : i);
      });
      indices.set(id, m);
    }
    return m;
  };
  const achados: AchadoFormatacao[] = [];
  const naoLocalizadas: NaoLocalizada[] = [];
  for (const c of celulas) {
    const falha = (motivo: MotivoNaoLocalizada) => naoLocalizadas.push({ codigo: c.codigo, sev: c.sev, coluna: c.coluna, chave: c.chave, linhaFormatacao: c.linha, vo: c.vo, com: c.com, motivo });
    if (!colunas.has(c.coluna)) { falha("coluna_ausente"); continue; }
    let linha: number | undefined;
    const chavesRegistro = c.chaves ? (JSON.parse(c.chaves) as string[]) : [];
    const chavesAtuais = op.chavesPorFrente[c.frente] ?? [];
    if (c.chave !== null && chavesRegistro.length && JSON.stringify(chavesRegistro) === JSON.stringify(chavesAtuais)) {
      const i = indicePor(c.frente, chavesAtuais).get(c.chave);
      if (i === -1) { falha("chave_repetida"); continue; }
      if (i === undefined) { falha("linha_ausente"); continue; }
      linha = i;
    } else if (c.proc === op.processamentoId) {
      if (!linhas[c.linha]) { falha("linha_ausente"); continue; }
      linha = c.linha;
    } else { falha("linha_sem_chave"); continue; }
    const atual = linhas[linha]?.[c.coluna];
    if (!mesmoValor(atual, c.vo)) { falha("valor_alterado"); continue; }
    achados.push({ regra_codigo: c.codigo, ...(c.texto ? { regra_texto: c.texto } : {}), linha, coluna: c.coluna, valor_original: c.vo, valor_sugerido: c.vs, comentario: c.com, severidade: c.sev, origem: ORIGEM_FORMATACAO });
  }
  return { achados, naoLocalizadas };
}

/** Une as críticas da Análise com as da Formatação, sem repetir a mesma regra na mesma célula. */
type Celula = { regra_codigo: string; linha: number; coluna: string };
export function unirComFormatacao<A extends Celula>(analise: Celula[], formatacao: A[]) {
  const vistos = new Set(analise.map((a) => `${a.regra_codigo}|${a.linha}|${a.coluna}`));
  const incluidas: A[] = [];
  let repetidas = 0;
  for (const a of formatacao) { const k = `${a.regra_codigo}|${a.linha}|${a.coluna}`; if (vistos.has(k)) { repetidas++; continue; } vistos.add(k); incluidas.push(a); }
  return { incluidas, repetidas };
}

export const resolucaoSchema = z.object({
  rodada: z.string().uuid(),
  em: z.string(),
  incluidas: z.number().int().min(0),
  repetidas: z.number().int().min(0),
  naoLocalizadas: z.number().int().min(0),
  exemplos: z.array(z.object({ codigo: z.string(), sev: z.string(), coluna: z.string(), chave: z.string().nullable(), linhaFormatacao: z.number(), vo: valor, com: z.string(), motivo: z.string() })),
});
export type Resolucao = z.infer<typeof resolucaoSchema>;

/** Resumo exibido na Análise e no Risco de glosa. */
export type CriticasFormatacaoInfo =
  | { registrada: false }
  | { registrada: true; situacao: "registrada" | "acima_limite"; total: number; celulas: number; conjunto: CriticaConjunto[]; naoExecutadas: { codigo: string; motivo: string }[]; resumo: ResumoCriticas | null; herdadoDe: string | null; resolucao: Resolucao | null; criadoEm: string };

/** Rótulo da origem de uma crítica da Análise/auditoria. */
export const rotuloOrigem = (o: string) => (o === "ia" ? "IA" : o === ORIGEM_FORMATACAO ? "Formatação" : "Automática");
