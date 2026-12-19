import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ selects: [] as string[], total: 10, rpc: vi.fn(), embed: vi.fn(), texto: 'texto integral' }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from: (t: string) => { if (t !== 'documentos') throw new Error('Tabela inesperada'); let cols = ''; const q = { select: (s: string) => { cols = s; m.selects.push(s); return q; }, in: () => Promise.resolve({ data: cols === 'id,texto' ? [{ id: 'doc', texto: m.texto }] : [{ id: 'doc', nome: 'Materiais', tipo: 'Outro', caracteres: m.total }], error: null }) }; return q; }, rpc: m.rpc,
} }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateEmbeddings: m.embed }));
vi.mock('@/lib/ai.server', () => ({ perguntarIA: vi.fn() }));
import { contextoDocumentos } from '@/lib/documentos.server';
beforeEach(() => { vi.clearAllMocks(); m.selects = []; m.total = 10; m.texto = 'texto integral'; m.embed.mockResolvedValue({ data: [{ index: 0, embedding: [1] }] }); m.rpc.mockResolvedValue({ data: [{ documento_id: 'doc', ordem: 0, conteudo: 'trecho publicado' }], error: null }); });
describe('contexto de documentos publicados', () => {
 it('carrega texto integral somente depois de verificar o tamanho', async () => {
  expect(await contextoDocumentos(['doc'], 'pergunta')).toMatchObject({ modo: 'integral', texto: expect.stringContaining('texto integral') });
  expect(m.selects).toEqual(['id,nome,tipo,orgao,versao,data_publicacao,caracteres', 'id,texto']); expect(m.embed).not.toHaveBeenCalled();
 });
 it('51 milhões usam índice publicado sem carregar texto inteiro no servidor', async () => {
  m.total = 51_463_289;
  expect(await contextoDocumentos(['doc'], 'pergunta')).toMatchObject({ modo: 'trechos', texto: expect.stringContaining('trecho publicado') });
  expect(m.selects).toEqual(['id,nome,tipo,orgao,versao,data_publicacao,caracteres']);
  expect(m.embed).toHaveBeenCalledWith({ model: 'google/gemini-embedding-2', input: ['pergunta'] });
 });
});
