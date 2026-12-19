import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import {
  celulaGuardadaSchema, registroEnviadoSchema, conjuntoSchema, localizarCriticas, MAX_CRITICAS_CELULA, MAX_CRITICAS_CONJUNTO, MAX_NAO_LOCALIZADAS_EXEMPLOS,
  mesclarCriticas, naoExecutadaSchema, resolucaoSchema, resumoCriticasSchema,
  type CelulaGuardada, type CriticaConjunto, type CriticasEnvio, type CriticasFormatacaoInfo, type Resolucao,
} from "./criticas-formatacao";

const CAMPOS_CELULA = ["t", "codigo", "texto", "sev", "linha", "coluna", "chave", "vo", "vs", "com"] as const;
const CAMPOS_CONJUNTO = ["t", "codigo", "texto", "sev", "escopo", "identificacao", "com"] as const;

/** Auth is checked by callers. Only the server writes or reads this table (service role). */
export type RegistroCriticas = {
  processamento_id: string; situacao: "registrada" | "acima_limite"; dados_path: string | null; total: number; celulas: number;
  conjunto: NonNullable<Json>; nao_executadas: NonNullable<Json>; resumo: NonNullable<Json>; herdado_de: string | null; criado_por: string;
};

/**
 * Prepara o registro das críticas do Passo 5 para um novo processamento: lê o envio do navegador, carimba frente,
 * chaves e o processamento em que a posição vale, e herda as do preenchimento anterior da entrega.
 * Falha aqui impede o salvamento do processamento.
 */
export async function prepararRegistroCriticas(op: { id: string; anteriorId: string | null; frente: string; chaves: string[]; identidade: boolean; criticas: CriticasEnvio | undefined; autor: string }): Promise<RegistroCriticas | null> {
  const { lerEnvio, lerLinhas, guardarLinhas } = await import("./formatacao.server");
  let novas: { celulas: CelulaGuardada[]; conjunto: CriticaConjunto[] } | null = null;
  if (op.criticas) {
    const brutas = op.criticas.envio ? await lerEnvio(op.criticas.envio.id, op.criticas.envio.partes) : [];
    // O formato colunar devolve null para campos do outro tipo de registro: só os campos do tipo são lidos.
    const lidos = z.array(registroEnviadoSchema).safeParse(brutas.map((r) => Object.fromEntries((r["t"] === "c" ? CAMPOS_CELULA : CAMPOS_CONJUNTO).map((k) => [k, r[k] ?? null]))));
    if (!lidos.success) throw new Error("As críticas da Formatação enviadas não conferem. Nada foi salvo.");
    const chaves = op.chaves.length ? JSON.stringify(op.chaves) : null;
    const celulas: CelulaGuardada[] = []; const conjunto: CriticaConjunto[] = [];
    for (const r of lidos.data) {
      if (r.t === "c") { const { t: _t, ...c } = r; celulas.push({ ...c, chave: chaves ? c.chave : null, frente: op.frente, chaves, proc: op.identidade ? op.id : null, registrado: op.id }); }
      else { const { t: _t, ...c } = r; conjunto.push({ ...c, frente: op.frente, registrado: op.id }); }
    }
    if (celulas.length !== op.criticas.celulas || conjunto.length !== op.criticas.conjunto) throw new Error("A quantidade de críticas da Formatação enviadas não confere. Nada foi salvo.");
    novas = { celulas, conjunto };
  }
  let anterior: { celulas: CelulaGuardada[]; conjunto: CriticaConjunto[] } | null = null;
  let linhaAnterior: { situacao: string; celulas: number; nao_executadas: Json; resumo: Json } | null = null;
  if (op.anteriorId) {
    const { data, error } = await supabaseAdmin.from("formatacao_criticas").select("situacao,dados_path,celulas,conjunto,nao_executadas,resumo").eq("processamento_id", op.anteriorId).maybeSingle();
    if (error) throw new Error("Não foi possível ler as críticas da Formatação do preenchimento anterior. Nada foi salvo.");
    if (data) {
      linhaAnterior = data;
      const conjunto = z.array(conjuntoSchema).safeParse(data.conjunto);
      const celulas = data.situacao === "registrada" && data.dados_path ? z.array(celulaGuardadaSchema).safeParse(await lerLinhas(data.dados_path)) : { success: true as const, data: [] as CelulaGuardada[] };
      if (!conjunto.success || !celulas.success) throw new Error("As críticas da Formatação do preenchimento anterior estão ilegíveis. Nada foi salvo.");
      anterior = { celulas: celulas.data, conjunto: conjunto.data };
    }
  }
  if (!novas && !linhaAnterior) return null;
  const juntas = novas ? mesclarCriticas(novas, anterior) : anterior!;
  // Células herdadas de um registro acima do limite não são conhecidas: o limite continua explícito.
  const herdouLimite = linhaAnterior?.situacao === "acima_limite";
  const celulas = juntas.celulas.length + (herdouLimite ? linhaAnterior!.celulas : 0);
  const excedeCelulas = herdouLimite || celulas > MAX_CRITICAS_CELULA;
  const excedeConjunto = juntas.conjunto.length > MAX_CRITICAS_CONJUNTO;
  const dados_path = !excedeCelulas && juntas.celulas.length ? await guardarLinhas(`criticas-formatacao/${op.id}`, juntas.celulas as never) : null;
  return {
    processamento_id: op.id, situacao: excedeCelulas || excedeConjunto ? "acima_limite" : "registrada", dados_path,
    total: celulas + juntas.conjunto.length, celulas,
    conjunto: (excedeConjunto ? [] : juntas.conjunto) as unknown as NonNullable<Json>,
    nao_executadas: (op.criticas?.naoExecutadas ?? linhaAnterior?.nao_executadas ?? []) as NonNullable<Json>,
    resumo: (op.criticas?.resumo ?? linhaAnterior?.resumo ?? {}) as NonNullable<Json>,
    herdado_de: linhaAnterior ? op.anteriorId : null, criado_por: op.autor,
  };
}

/** Grava o registro depois do processamento; quem chama remove o processamento se isto falhar. */
export async function gravarRegistroCriticas(r: RegistroCriticas) {
  const { error } = await supabaseAdmin.from("formatacao_criticas").insert(r);
  if (error) throw new Error("Não foi possível registrar as críticas da Formatação. Nada foi salvo; o preenchimento aprovado continua o mesmo.");
}

async function lerRegistro(id: string) {
  const { data, error } = await supabaseAdmin.from("formatacao_criticas").select("*").eq("processamento_id", id).maybeSingle();
  if (error) throw new Error("Não foi possível ler as críticas da Formatação deste processamento.");
  return data;
}

/** Resumo para a Análise e o Risco de glosa (sem baixar as críticas de célula). */
export async function infoCriticasFormatacao(id: string): Promise<CriticasFormatacaoInfo> {
  const r = await lerRegistro(id);
  if (!r) return { registrada: false };
  const conjunto = z.array(conjuntoSchema).safeParse(r.conjunto);
  const nao = z.array(naoExecutadaSchema).safeParse(r.nao_executadas);
  const resumo = resumoCriticasSchema.safeParse(r.resumo);
  const resolucao = r.resolucao ? resolucaoSchema.safeParse(r.resolucao) : null;
  if (!conjunto.success || !nao.success) throw new Error("As críticas da Formatação deste processamento estão ilegíveis.");
  return {
    registrada: true, situacao: r.situacao === "acima_limite" ? "acima_limite" : "registrada", total: r.total, celulas: r.celulas, conjunto: conjunto.data,
    naoExecutadas: nao.data, resumo: resumo.success ? resumo.data : null, herdadoDe: r.herdado_de, resolucao: resolucao?.success ? resolucao.data : null, criadoEm: r.created_at,
  };
}

/**
 * Localiza as críticas de célula registradas nas linhas salvas e grava o resultado da inclusão para esta rodada.
 * Chamado antes de registrar a aplicação: se falhar, nada da aplicação é gravado.
 */
export async function criticasParaAnalise(op: { id: string; rodada: string; linhas: Record<string, unknown>[]; colunas: string[]; chavesPorFrente: unknown; repetidasCom: (achados: ReturnType<typeof localizarCriticas>["achados"]) => { incluidas: ReturnType<typeof localizarCriticas>["achados"]; repetidas: number } }) {
  const r = await lerRegistro(op.id);
  if (!r || r.situacao !== "registrada" || !r.dados_path) return { achados: [], resolucao: null };
  const { lerLinhas } = await import("./formatacao.server");
  const celulas = z.array(celulaGuardadaSchema).safeParse(await lerLinhas(r.dados_path));
  if (!celulas.success) throw new Error("As críticas da Formatação deste processamento estão ilegíveis. Nada foi aplicado.");
  const chaves = z.record(z.array(z.string())).safeParse(op.chavesPorFrente ?? {});
  const chavesPorFrente = chaves.success ? chaves.data : {};
  const frentePadrao = String(op.linhas.find((l) => l["__frente"] != null)?.["__frente"] ?? celulas.data[0]?.frente ?? "Principal");
  const { achados, naoLocalizadas } = localizarCriticas(celulas.data, op.linhas, { processamentoId: op.id, colunas: op.colunas, chavesPorFrente, frentePadrao });
  const { incluidas, repetidas } = op.repetidasCom(achados);
  const resolucao: Resolucao = {
    rodada: op.rodada, em: new Date().toISOString(), incluidas: incluidas.length, repetidas, naoLocalizadas: naoLocalizadas.length,
    exemplos: naoLocalizadas.slice(0, MAX_NAO_LOCALIZADAS_EXEMPLOS).map((n) => ({ ...n })),
  };
  const { error } = await supabaseAdmin.from("formatacao_criticas").update({ resolucao: resolucao as unknown as Json }).eq("processamento_id", op.id);
  if (error) throw new Error("Não foi possível registrar a inclusão das críticas da Formatação. Nada foi aplicado.");
  return { achados: incluidas, resolucao };
}
