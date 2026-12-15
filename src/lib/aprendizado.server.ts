import { agregarDecisoes, type Aprendizado } from "./analise-aneel";

/** Decisões já tomadas em processamentos (opcionalmente só de uma aba), exceto o atual. */
export async function historicoDecisoes(aba?: string, excluir?: string): Promise<Aprendizado[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let procs = supabaseAdmin.from("processamentos_aneel").select("id,aba,layout_id").is("excluido_em", null);
  if (aba) procs = procs.eq("aba", aba);
  const { data: ps } = await procs.limit(1000);
  const { filtrarRegistrosAtivos } = await import("./configuracao-administrativa.server");
  const ids = (await filtrarRegistrosAtivos(ps ?? [])).map((p) => p.id).filter((id) => id !== excluir);
  if (!ids.length) return [];
  const { data, error } = await supabaseAdmin.from("analise_achados").select("regra_codigo,coluna,status,valor_original,valor_final,comentario").in("processamento_id", ids).in("status", ["aceito", "recusado"]).order("decidido_em", { ascending: false }).limit(5000);
  if (error) return [];
  return agregarDecisoes(data as never);
}
