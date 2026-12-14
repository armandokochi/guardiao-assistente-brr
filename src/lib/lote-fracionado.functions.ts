import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const parte = z.object({ arquivo: z.string().max(500), registros: z.number().int().min(0), tamanho: z.number().int().min(0).optional(), assinatura: z.string().max(128).optional() });
const grupo = z.object({ indice: z.number().int().min(0), partes: z.array(z.string().max(500)).max(200), linhas: z.number().int().min(0), status: z.enum(["pendente", "processando", "aprovado", "erro"]), processamentoId: z.string().uuid().nullable().optional(), erro: z.string().max(2000).nullable().optional(), somasC1: z.record(z.string(), z.number()).nullable().optional() });
const plano = z.object({ movimento: z.string().max(500), fixas: z.number().int().min(0), partes: z.array(parte).min(2).max(200), grupos: z.array(grupo).min(1).max(100) });
const chave = z.object({ entregaId: z.string().uuid().nullable(), layoutId: z.string().uuid().nullable(), aba: z.string().min(1).max(100), frente: z.number().int().min(0) });

/** Último plano de Processar em partes desta entrega/aba/frente (retomada). */
export const obterLoteFracionado = createServerFn({ method: "POST" }).inputValidator((d: unknown) => chave.parse(d)).handler(async ({ data }) => {
  const { exigirEquipe } = await import("./configuracao-de-para.server"); await exigirEquipe();
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  let q = db.from("lotes_fracionados").select("id,partes,grupos,revisao,created_at").eq("aba", data.aba).eq("frente", data.frente);
  q = data.entregaId ? q.eq("entrega_id", data.entregaId) : q.is("entrega_id", null);
  const { data: row, error } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Não foi possível abrir o plano de processamento em partes.");
  return row ? { id: row.id as string, revisao: row.revisao as number, plano: { ...(row.grupos as { movimento: string; fixas: number; grupos: z.infer<typeof grupo>[] }), partes: row.partes as z.infer<typeof parte>[] } } : null;
});

/** Cria um plano novo (os anteriores ficam como histórico). */
export const criarLoteFracionado = createServerFn({ method: "POST" }).inputValidator((d: unknown) => chave.extend({ plano }).parse(d)).handler(async ({ data }) => {
  const { exigirEquipe } = await import("./configuracao-de-para.server"); const u = await exigirEquipe();
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { partes, ...resto } = data.plano;
  const { data: row, error } = await db.from("lotes_fracionados").insert({ entrega_id: data.entregaId, layout_id: data.layoutId, aba: data.aba, frente: data.frente, partes, grupos: resto, criado_por: (u as { name?: string; email?: string }).name ?? (u as { email?: string }).email ?? "" }).select("id,revisao").single();
  if (error || !row) throw new Error("Não foi possível salvar o plano de processamento em partes.");
  return { id: row.id as string, revisao: row.revisao as number };
});

/** Atualiza o status de um grupo com conferência de revisão; um grupo aprovado nunca volta a outro status. */
export const atualizarGrupoLote = createServerFn({ method: "POST" }).inputValidator((d: unknown) => z.object({ id: z.string().uuid(), revisao: z.number().int().min(1), grupo }).parse(d)).handler(async ({ data }) => {
  const { exigirEquipe } = await import("./configuracao-de-para.server"); await exigirEquipe();
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await db.from("lotes_fracionados").select("grupos,revisao").eq("id", data.id).single();
  if (error || !row) throw new Error("Plano de processamento em partes não encontrado.");
  const g = row.grupos as { movimento: string; fixas: number; grupos: z.infer<typeof grupo>[] };
  const atual = g.grupos[data.grupo.indice];
  if (!atual) throw new Error("Grupo inexistente no plano.");
  if (atual.status === "aprovado") throw new Error("Este grupo já foi aprovado e não pode ser alterado.");
  if (JSON.stringify(atual.partes) !== JSON.stringify(data.grupo.partes)) throw new Error("As partes do grupo não conferem com o plano.");
  const grupos = { ...g, grupos: g.grupos.map((x) => x.indice === data.grupo.indice ? data.grupo : x) };
  const { data: novo, error: eu } = await db.from("lotes_fracionados").update({ grupos, revisao: data.revisao + 1, updated_at: new Date().toISOString() }).eq("id", data.id).eq("revisao", data.revisao).select("revisao").maybeSingle();
  if (eu) throw new Error("Não foi possível atualizar o grupo.");
  if (!novo) throw new Error("O plano foi alterado em outra sessão. Recarregue a tela para retomar.");
  return { revisao: novo.revisao as number };
});
