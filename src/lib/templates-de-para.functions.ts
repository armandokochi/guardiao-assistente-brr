import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { alvoTemplatesSchema, uploadTemplateSchema, propostaTemplatesSchema, aprovarTemplateSchema } from './templates-de-para';
export const carregarTemplates = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => alvoTemplatesSchema.parse(d)).handler(async ({ data }) => { const { listarTemplates } = await import('./templates-de-para.server'); return listarTemplates(data); });
export const salvarTemplate = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => uploadTemplateSchema.parse(d)).handler(async ({ data }) => { const { guardarTemplate } = await import('./templates-de-para.server'); return guardarTemplate(data); });
export const sugerirCorrelacaoTemplates = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => propostaTemplatesSchema.parse(d)).handler(async ({ data }) => { const { interpretarTemplates } = await import('./templates-de-para.server'); return interpretarTemplates(data); });
export const aprovarCorrelacaoTemplates = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => aprovarTemplateSchema.parse(d)).handler(async ({ data }) => { const { aprovarCorrelacao } = await import('./templates-de-para.server'); return aprovarCorrelacao(data); });
export const carregarCorrelacoesTemplates = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => alvoTemplatesSchema.parse(d)).handler(async ({ data }) => { const { listarCorrelacoes } = await import('./templates-de-para.server'); return listarCorrelacoes(data); });
export const abrirArquivoTemplate = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d)).handler(async ({ data }) => {
  const { exigirEquipe } = await import('./configuracao-de-para.server'); await exigirEquipe();
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: t, error } = await db.from('templates_de_para').select('arquivo_path,arquivo_nome,layout_id,aba').eq('id', data.id).single();
  if (error || !t) throw new Error('Template indisponível.');
  const { exigirAbaHabilitada } = await import('./configuracao-administrativa.server'); await exigirAbaHabilitada(t.layout_id, t.aba);
  const { data: link, error: erro } = await db.storage.from('planilhas').createSignedUrl(t.arquivo_path, 300, {download:t.arquivo_nome});
  if (erro || !link) throw new Error('Arquivo indisponível.'); return { url: link.signedUrl };
});
