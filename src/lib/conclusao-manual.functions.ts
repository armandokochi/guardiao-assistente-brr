import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const entrada = z.object({ id: z.string().uuid(), motivo: z.string().trim().min(10).max(2000) });

async function exigirUsuario() {
  const { getSessionUser } = await import("./auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Acesso restrito à equipe interna.");
  return user;
}

/** Fecha a entrega em 100% confirmado manualmente; o progresso medido e as pendências ficam no registro. */
export const concluirEntregaManual = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => entrada.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerConclusoes, medirAgora } = await import("./conclusao-manual.server");
    const { podeConcluir } = await import("./conclusao-manual");
    const r = await medirAgora(data.id);
    if (!r.itens.length) throw new Error("Habilite pelo menos uma aba antes de concluir a entrega.");
    if (!podeConcluir(r.completa, await lerConclusoes([data.id]))) throw new Error(r.completa ? "A entrega já está 100% medida; a conclusão manual não é necessária." : "A entrega já está concluída manualmente.");
    const pendencias = { percentual: r.percentual, faltam: r.faltam, abas: r.itens.map((i) => ({ aba: i.aba, percentual: i.percentual })) };
    const { error } = await supabaseAdmin.from("entrega_conclusoes").insert({ entrega_id: data.id, acao: "concluir", motivo: data.motivo, autor: user.displayName ?? user.userId, autor_user_id: user.userId, percentual_medido: r.percentual, pendencias });
    if (error) throw new Error("Não foi possível registrar a conclusão manual.");
    return { ok: true };
  });

/** Reabre a entrega concluída manualmente; o download final volta a exigir 100% medido. */
export const reabrirEntrega = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => entrada.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerConclusoes, medirAgora } = await import("./conclusao-manual.server");
    const { conclusaoVigente } = await import("./conclusao-manual");
    if (!conclusaoVigente(await lerConclusoes([data.id]))) throw new Error("A entrega não está concluída manualmente.");
    const r = await medirAgora(data.id);
    const pendencias = { percentual: r.percentual, faltam: r.faltam, abas: r.itens.map((i) => ({ aba: i.aba, percentual: i.percentual })) };
    const { error } = await supabaseAdmin.from("entrega_conclusoes").insert({ entrega_id: data.id, acao: "reabrir", motivo: data.motivo, autor: user.displayName ?? user.userId, autor_user_id: user.userId, percentual_medido: r.percentual, pendencias });
    if (error) throw new Error("Não foi possível registrar a reabertura.");
    return { ok: true };
  });
