import { configDaAba, type ConfigCriticasAba } from "./criticas-config";

/** Configuração efetiva das críticas de uma aba, lida do layout (nula usa o padrão do código). */
export async function configAbaLayout(layoutId: string | null | undefined, aba: string, colunas: string[]): Promise<ConfigCriticasAba> {
  if (!layoutId) return configDaAba(null, aba, colunas);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("layouts_aneel").select("criticas_config").eq("id", layoutId).maybeSingle();
  return configDaAba(data?.criticas_config ?? null, aba, colunas);
}
