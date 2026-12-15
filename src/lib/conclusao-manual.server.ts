import type { Cobertura } from "./entregas";
import type { RegistroConclusao } from "./conclusao-manual";

/** Registros de conclusão/reabertura de várias entregas (somente servidor). */
export async function lerConclusoes(ids: string[]): Promise<(RegistroConclusao & { entrega_id: string })[]> {
  if (!ids.length) return [];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("entrega_conclusoes").select("entrega_id,acao,motivo,autor,created_at,percentual_medido,pendencias").in("entrega_id", ids).order("created_at", { ascending: false }).limit(2000);
  if (error) throw new Error("Não foi possível ler as conclusões manuais.");
  return (data ?? []).map((r) => ({ ...r, acao: r.acao as RegistroConclusao["acao"], percentual_medido: Number(r.percentual_medido), pendencias: r.pendencias as unknown as RegistroConclusao["pendencias"] }));
}

/** Progresso medido no momento, recalculado no servidor a partir da cobertura salva. */
export async function medirAgora(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { progressoEntrega } = await import("./entregas");
  const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
  const { data: e } = await supabaseAdmin.from("entregas_aneel").select("id,layout_id,escolhas").eq("id", id).maybeSingle();
  if (!e) throw new Error("Entrega não encontrada.");
  const abas = (await lerAbasAtivas(e.layout_id)).map((a) => a.aba);
  const { data: ps, error: e1 } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,created_at,cobertura").is("excluido_em", null).eq("entrega_id", id);
  const { data: js, error: e2 } = await supabaseAdmin.from("entrega_justificativas").select("aba,coluna,justificativa,aprovado_por,aprovado_em").eq("entrega_id", id);
  if (e1 || e2) throw new Error("Não foi possível medir o progresso da entrega.");
  const procs = (ps ?? []).filter((p) => abas.includes(p.aba)).map((p) => ({ id: p.id, aba: p.aba, created_at: p.created_at, cobertura: p.cobertura as unknown as Cobertura | null, achados: 0, pendentes: 0 }));
  return progressoEntrega(abas, procs, (e.escolhas ?? {}) as Record<string, string>, js ?? []);
}
