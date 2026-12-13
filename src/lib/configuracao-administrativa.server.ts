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
  if (entregaId) {
    const { data: e, error: erro } = await db.from('entregas_aneel').select('layout_id,abas').eq('id', entregaId).single();
    if (erro || !e || e.layout_id !== layoutId) throw new Error('Entrega incompatível com o layout.');
  }
  const destino = abasPermitidas(estruturaSchema.parse(l.estrutura), l.abas_habilitadas).find(a => a.aba === aba);
  if (!destino) throw new Error('Aba desabilitada ou fora do escopo desta entrega.');
  return destino;
}

/** Resolve the layout's live scope without modifying stored delivery snapshots. */
export async function lerAbasAtivas(layoutId: string | null) {
  await exigirEquipe();
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  let q = db.from('layouts_aneel').select('id,estrutura,abas_habilitadas');
  q = layoutId ? q.eq('id', layoutId) : q.eq('atual', true);
  const { data: l, error } = await q.maybeSingle();
  if (error || !l) throw new Error('Layout indisponível.');
  return abasPermitidas(estruturaSchema.parse(l.estrutura), l.abas_habilitadas);
}

/** Batch filter historical rows by their own layout; legacy rows use the current layout. */
export async function filtrarRegistrosAtivos<T extends { aba: string; layout_id?: string | null }>(rows: T[]): Promise<T[]> {
  await exigirEquipe();
  if (!rows.length) return [];
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: layouts, error } = await db.from('layouts_aneel').select('id,atual,estrutura,abas_habilitadas');
  if (error) throw new Error('Não foi possível conferir as abas habilitadas.');
  const scopes = new Map((layouts ?? []).map(l => [l.id, new Set(abasPermitidas(estruturaSchema.parse(l.estrutura), l.abas_habilitadas).map(a => a.aba))]));
  const atual = layouts?.find(l => l.atual)?.id;
  return rows.filter(row => scopes.get(row.layout_id ?? atual ?? '')?.has(row.aba));
}

/** Direct RPC calls also recheck enablement before reading or changing a processing. */
export async function exigirProcessamentoAtivo(id: string) {
  await exigirEquipe();
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: p, error } = await db.from('processamentos_aneel').select('id,aba,layout_id').eq('id', id).single();
  if (error || !p) throw new Error('Processamento não encontrado.');
  if (!(await lerAbasAtivas(p.layout_id)).some(a => a.aba === p.aba)) throw new Error('Aba desabilitada no painel administrativo.');
}
