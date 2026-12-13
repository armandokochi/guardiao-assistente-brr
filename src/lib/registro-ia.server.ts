/** Guarda prompt e resposta de cada chamada de IA (auditoria). Falha de registro não derruba a proposta. */
export async function registrarIA(r: { tipo: string; layoutId?: string | null; aba?: string; usuario?: string; prompt: string; resposta: string }) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("ia_registros").insert({ tipo: r.tipo, layout_id: r.layoutId ?? null, aba: r.aba ?? "", usuario: r.usuario ?? "", prompt: r.prompt.slice(0, 400_000), resposta: r.resposta.slice(0, 200_000) });
  } catch (e) {
    console.error("Falha ao registrar chamada de IA", e);
  }
}
