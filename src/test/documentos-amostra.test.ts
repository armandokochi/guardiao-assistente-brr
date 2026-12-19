import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), error: null as null | { message: string } }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  rpc: m.rpc,
  from: m.from,
} }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateEmbeddings: vi.fn() }));
vi.mock('@/lib/ai.server', () => ({ perguntarIA: vi.fn() }));
import { amostraDocumento } from '@/lib/documentos.server';
beforeEach(() => {
  vi.clearAllMocks(); m.error = null;
  m.rpc.mockResolvedValue({ data: [{ conteudo: 'atual' }], error: null });
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [{ conteudo: 'legado' }], error: m.error }) };
  m.from.mockReturnValue(q);
});
it('a amostra nova usa o apontamento ativo, sem cair no índice legado', async () => {
  expect(await amostraDocumento('doc', 'job')).toBe('atual');
  expect(m.rpc).toHaveBeenCalledWith('amostra_documento', { p_id: 'doc' }); expect(m.from).not.toHaveBeenCalled();
});
it('documentos antigos continuam com amostra limitada', async () => {
  expect(await amostraDocumento('doc', null)).toBe('legado'); expect(m.rpc).not.toHaveBeenCalled();
});
it('falha da amostra não é disfarçada como texto vazio', async () => {
  m.rpc.mockResolvedValue({ data: null, error: { message: 'erro' } });
  await expect(amostraDocumento('doc', 'job')).rejects.toThrow('amostra');
});