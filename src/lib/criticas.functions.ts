import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { configAbaSchema, configCriticasSchema, type ConfigCriticasAba } from "./criticas-config";

async function exigirUsuario() {
  const { getSessionUser } = await import("./auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Acesso restrito à equipe interna.");
  return user;
}

/** Configuração efetiva das críticas da aba e se ela foi salva no layout (senão, é o padrão). */
export const obterConfigCriticas = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ layoutId: z.string().uuid(), aba: z.string().max(120), colunas: z.array(z.string().max(120)).max(400) }).parse(d))
  .handler(async ({ data }): Promise<{ config: ConfigCriticasAba; salva: boolean }> => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { configDaAba } = await import("./criticas-config");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("criticas_config").eq("id", data.layoutId).maybeSingle();
    const salvas = configCriticasSchema.safeParse(l?.criticas_config ?? {});
    return { config: configDaAba(l?.criticas_config ?? null, data.aba, data.colunas), salva: !!(salvas.success && salvas.data[data.aba]) };
  });

/** Grava a configuração de uma aba sem tocar nas demais (comparação com o valor lido evita sobrescrever outra edição). */
export const salvarConfigCriticas = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ layoutId: z.string().uuid(), aba: z.string().min(1).max(120), config: configAbaSchema }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: l, error } = await supabaseAdmin.from("layouts_aneel").select("criticas_config").eq("id", data.layoutId).maybeSingle();
    if (error || !l) throw new Error("Layout não encontrado.");
    const atual = configCriticasSchema.safeParse(l.criticas_config ?? {});
    const novo = { ...(atual.success ? atual.data : {}), [data.aba]: data.config };
    let q = supabaseAdmin.from("layouts_aneel").update({ criticas_config: novo }).eq("id", data.layoutId);
    q = l.criticas_config === null ? q.is("criticas_config", null) : q.eq("criticas_config", JSON.stringify(l.criticas_config));
    const { data: ok, error: e2 } = await q.select("id").maybeSingle();
    if (e2 || !ok) throw new Error("A configuração mudou enquanto você editava. Reabra e tente de novo.");
    return { ok: true };
  });
