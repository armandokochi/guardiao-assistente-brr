import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { AchadoNovo, OrigemAchado } from "./analise-aneel";

/** Auth is checked by callers; never infer completion from the presence of findings. */
export async function ultimaAplicacaoAnalise(id: string) {
  const { data, error } = await supabaseAdmin.from("analise_rodadas")
    .select("rodada,status,total").eq("processamento_id", id).order("ordem", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Não foi possível conferir a última aplicação das regras.");
  return data;
}

/** Completion is published only after every batch is saved, including an empty result. */
export async function registrarAplicacaoAnalise(id: string, rodada: string, autor: string, achados: (Omit<AchadoNovo, "regra_texto" | "origem"> & { regra_texto: string | null; origem: OrigemAchado })[]) {
  const { error: inicio } = await supabaseAdmin.from("analise_rodadas").insert({ processamento_id: id, rodada, criado_por: autor, total: achados.length });
  if (inicio) throw new Error("Falha ao registrar a aplicação das regras.");
  for (let i = 0; i < achados.length; i += 500) {
    const { error } = await supabaseAdmin.from("analise_achados").insert(achados.slice(i, i + 500).map(a => ({ ...a, processamento_id: id, rodada, criado_por: autor })));
    if (error) throw new Error("Falha ao salvar os achados. Reaplique as regras antes de baixar.");
  }
  const { data, error } = await supabaseAdmin.from("analise_rodadas").update({ status: "concluida" }).eq("rodada", rodada).eq("status", "em_andamento").select("rodada").single();
  if (error || !data) throw new Error("Falha ao concluir a aplicação das regras. Reaplique antes de baixar.");
}
