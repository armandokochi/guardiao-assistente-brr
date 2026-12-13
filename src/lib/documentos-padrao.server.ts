import type { DocumentoResumo } from './documentos';
import { documentosPadrao, salvarPadroesSchema } from './documentos-padrao';

async function acessoPadroes() {
  const { getSessionUser } = await import('./auth.server');
  if (!await getSessionUser()) throw new Error('Acesso restrito à equipe interna.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}
export async function lerDocumentosPadrao(): Promise<DocumentoResumo[]> {
  const db = await acessoPadroes();
  const { data, error } = await db.from('documentos')
    .select('id,nome,tipo,orgao,versao,data_publicacao,url_origem,arquivo_nome,caracteres,updated_at,padroes_processos,padroes_versao')
    .order('nome');
  if (error) throw new Error('Não foi possível carregar os documentos e seus padrões.');
  return data ?? [];
}
export async function lerPadroesAssistente(): Promise<string[]> {
  const ids = documentosPadrao(await lerDocumentosPadrao(), 'assistente');
  if (ids.length > 50) throw new Error('O Assistente aceita até 50 documentos selecionados. Ajuste os padrões antes de iniciar a conversa.');
  return ids;
}
export async function gravarDocumentosPadrao(input: unknown) {
  const db = await acessoPadroes();
  const { itens } = salvarPadroesSchema.parse(input);
  const { error } = await db.rpc('salvar_documentos_padrao', { p_itens: itens });
  if (error) {
    if (error.message.includes('outra pessoa')) throw new Error('Os documentos foram alterados por outra pessoa. Recarregue os padrões antes de salvar; suas marcações foram preservadas.');
    throw new Error('Não foi possível salvar os padrões. Suas marcações foram preservadas.');
  }
  return { ok: true };
}
