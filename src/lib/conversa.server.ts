import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";
import type { Database } from "@/integrations/supabase/types";
import { getEnv, getSessionUser } from "./auth.server";
import { conversaSchema, type Conversa } from "./conversa";

export async function acessoConversa() {
  const user = await getSessionUser();
  const token = getRequest()?.headers.get("x-lovable-identity-token");
  if (!user || !token) throw new Error("Acesso restrito à equipe interna.");
  const env = await getEnv();
  const url = env["SUPABASE_URL"] ?? env["VITE_SUPABASE_URL"];
  const key = env["SUPABASE_PUBLISHABLE_KEY"] ?? env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Armazenamento da conversa indisponível.");
  const db = createClient<Database>(url, key, {
    accessToken: async () => token,
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { db, userId: user.userId };
}

export async function lerConversa(db: SupabaseClient<Database>, userId: string): Promise<Conversa> {
  const { data: existente, error: consulta } = await db.from('assistente_conversas')
    .select('geracao,revisao,mensagens,documentos,pendente,erro').eq('user_id', userId).maybeSingle();
  if (consulta) throw new Error('Não foi possível recuperar o histórico da conversa.');
  if (existente) return conversaSchema.parse(existente);
  const { lerPadroesAssistente } = await import('./documentos-padrao.server');
  const documentos = await lerPadroesAssistente();
  const { error: criacao } = await db
    .from("assistente_conversas")
    .upsert({ user_id: userId, documentos }, { onConflict: "user_id", ignoreDuplicates: true });
  if (criacao) throw new Error("Não foi possível abrir o histórico da conversa.");
  const { data, error } = await db
    .from("assistente_conversas")
    .select("geracao,revisao,mensagens,documentos,pendente,erro")
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new Error("Não foi possível recuperar o histórico da conversa.");
  return conversaSchema.parse(data);
}

/** Compare-and-swap: nenhuma aba ou resposta antiga pode apagar mensagens novas. */
export async function gravarConversa(
  db: SupabaseClient<Database>,
  userId: string,
  anterior: Conversa,
  proxima: Conversa,
): Promise<Conversa> {
  const { data, error } = await db
    .from("assistente_conversas")
    .update({
      ...proxima,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("geracao", anterior.geracao)
    .eq("revisao", anterior.revisao)
    .select("geracao,revisao,mensagens,documentos,pendente,erro")
    .maybeSingle();
  if (error)
    throw new Error("Não foi possível salvar a conversa. Atualize antes de reenviar a pergunta.");
  if (!data)
    throw new Error("A conversa foi atualizada em outra aba. Atualize antes de continuar.");
  return conversaSchema.parse(data);
}
