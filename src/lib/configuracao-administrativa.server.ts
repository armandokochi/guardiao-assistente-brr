import { habilitacaoSchema, validarHabilitacao, abasPermitidas } from './configuracao-administrativa';
import { estruturaSchema } from './layout-aneel';
import { exigirEquipe } from './configuracao-de-para.server';
import type { z } from 'zod';
export async function salvarHabilitacao(data: z.infer<typeof habilitacaoSchema>) {
  await exigirEquipe();
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: l, error } = await db.from('layouts_aneel').select('estrutura,versao_configuracao').eq('id', data.layoutId).single();
  if (error || !l) throw new Error('Layout indisponível.');
  const abas = validarHabilitacao(estruturaSchema.parse(l.estrutura), data.abas);
  const { data: salvo, error: erro } = await db.from('layouts_aneel').update({ abas_habilitadas: abas, versao_configuracao: data.versao + 1 }).eq('id', data.layoutId).eq('versao_configuracao', data.versao).select('id').maybeSingle();
  if (erro || !salvo) throw new Error('A configuração mudou. Reabra o painel antes de salvar.');
  return { ok: true, versao: data.versao + 1 };
}
/** Called only after authentication; no client-provided scope is trusted. */
export async function exigirAbaHabilitada(layoutId: string, aba: string, entregaId?: string) {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: l, error } = await db.from('layouts_aneel').select('estrutura,abas_habilitadas').eq('id', layoutId).single();
  if (error || !l) throw new Error('Layout indisponível.');
  let escopo: string[] | null = null;
  if (entregaId) {
    const { data: e, error: erro } = await db.from('entregas_aneel').select('layout_id,abas').eq('id', entregaId).single();
    if (erro || !e || e.layout_id !== layoutId) throw new Error('Entrega incompatível com o layout.');
    escopo = e.abas;
  }
  const destino = abasPermitidas(estruturaSchema.parse(l.estrutura), l.abas_habilitadas, escopo).find(a => a.aba === aba);
  if (!destino) throw new Error('Aba desabilitada ou fora do escopo desta entrega.');
  return destino;
}
