import { Blob } from 'node:buffer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ job: {} as Record<string, unknown>, embed: vi.fn(), rpc: vi.fn(), download: vi.fn(), lock: true, updates: [] as Record<string, unknown>[] }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  storage: { from: () => ({ download: m.download }) }, rpc: m.rpc,
  from: (table: string) => {
    const q = { select: () => q, eq: () => q, update: (v: Record<string, unknown>) => { m.updates.push(v); return q; }, single: async () => ({ data: m.job, error: null }), maybeSingle: async () => ({ data: m.lock ? { id: m.job['id'] } : null, error: null }), then: (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null }) };
    if (table !== 'documento_indexacoes') throw new Error(`Escrita inesperada em ${table}`);
    return q;
  },
} }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateEmbeddings: m.embed }));
vi.mock('@/lib/documentos.server', () => ({ conferirArquivoDocumento: vi.fn() }));
import { executarBloco, retomarIndexacao } from '@/lib/documentos-indexacao.server';
beforeEach(async () => {
  vi.clearAllMocks(); m.updates = []; m.lock = true;
  const bytes = new TextEncoder().encode(JSON.stringify('texto'));
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
  m.job = { id: 'job', usuario_id: 'u', documento_id: 'doc', status: 'preparado', caracteres: 5, total: 1, concluido: 0, partes: [hash] };
  m.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
  m.embed.mockResolvedValue({ data: [{ index: 0, embedding: Array.from({ length: 3072 }, (_, i) => i === 0 ? 1 : 0) }] });
  m.rpc.mockResolvedValue({ data: true, error: null });
});
describe('indexação com progresso durável', () => {
  it('gera somente o bloco atual e registra trechos/progresso na mesma operação', async () => {
    expect(await executarBloco('u', 'job')).toMatchObject({ concluido: 1, pronto: false });
    expect(m.embed).toHaveBeenCalledTimes(1);
    expect(m.embed).toHaveBeenCalledWith({ model: 'google/gemini-embedding-2', input: ['texto'] });
    expect(m.rpc).toHaveBeenCalledWith('confirmar_bloco_documento', expect.objectContaining({ p_bloco: 0, p_trechos: [expect.objectContaining({ conteudo: 'texto' })] }));
    expect(m.rpc).not.toHaveBeenCalledWith('publicar_documento_indexado', expect.anything());
  });
  it.each(['402', '403', '429', 'resposta desconhecida'])('pausa em %s sem repetir nem publicar', async causa => {
    m.embed.mockRejectedValue(new Error(causa));
    await expect(executarBloco('u', 'job')).rejects.toThrow('pausada');
    expect(m.embed).toHaveBeenCalledTimes(1); expect(m.rpc).not.toHaveBeenCalled();
    expect(m.updates.at(-1)).toMatchObject({ status: 'pausado', lease: null });
  });
  it('impede duas execuções simultâneas antes de chamar IA', async () => {
    m.lock = false;
    await expect(executarBloco('u', 'job')).rejects.toThrow('Outro pedido');
    expect(m.embed).not.toHaveBeenCalled();
  });
  it('não chama IA quando pausado e exige retomada explícita', async () => {
    m.job['status'] = 'pausado';
    await expect(executarBloco('u', 'job')).rejects.toThrow('pausada');
    expect(m.embed).not.toHaveBeenCalled();
    await retomarIndexacao('u', 'job');
    expect(m.updates.at(-1)).toMatchObject({ status: 'preparado' });
  });
  it('não aceita bloco adulterado e preserva versão atual', async () => {
    m.download.mockResolvedValue({ data: new Blob([JSON.stringify('outro')]), error: null });
    await expect(executarBloco('u', 'job')).rejects.toThrow('pausada');
    expect(m.embed).not.toHaveBeenCalled(); expect(m.rpc).not.toHaveBeenCalled();
  });
  it('não registra vetores ausentes ou dimensionalidade incorreta', async () => {
    m.embed.mockResolvedValue({ data: [{ index: 0, embedding: [1] }] });
    await expect(executarBloco('u', 'job')).rejects.toThrow('pausada');
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it('blocos registrados não repetem IA; publicação acontece separadamente', async () => {
    m.job['concluido'] = 1; m.rpc.mockResolvedValue({ data: 'doc', error: null });
    expect(await executarBloco('u', 'job')).toMatchObject({ pronto: true, id: 'doc' });
    expect(m.embed).not.toHaveBeenCalled();
    expect(m.rpc).toHaveBeenCalledWith('publicar_documento_indexado', { p_id: 'job', p_usuario: 'u', p_texto: 'texto' });
  });
  it('retoma os 572 blocos pagos sem baixar texto nem chamar IA', async () => {
    Object.assign(m.job, { status: 'pausado', concluido: 572, total: 572, caracteres: 51_463_289 });
    await retomarIndexacao('u', 'job'); m.job['status'] = 'preparado';
    m.rpc.mockResolvedValueOnce({ data: 'doc', error: null }).mockResolvedValueOnce({ data: 0, error: null });
    expect(await executarBloco('u', 'job')).toMatchObject({ pronto: true });
    expect(m.embed).not.toHaveBeenCalled(); expect(m.download).not.toHaveBeenCalled();
    expect(m.rpc).toHaveBeenCalledWith('publicar_documento_indexado', { p_id: 'job', p_usuario: 'u', p_texto: '' });
  });
  it('falha de limpeza não desfaz publicação concluída', async () => {
    m.job['concluido'] = 1;
    m.rpc.mockResolvedValueOnce({ data: 'doc', error: null }).mockResolvedValueOnce({ data: null, error: { message: 'timeout' } });
    expect(await executarBloco('u', 'job')).toMatchObject({ pronto: true });
    expect(m.embed).not.toHaveBeenCalled();
  });
  it('publicação repetida é leitura, sem repetir custo', async () => {
    m.job['status'] = 'concluido';
    expect(await executarBloco('u', 'job')).toMatchObject({ pronto: true });
    expect(m.embed).not.toHaveBeenCalled(); expect(m.rpc).toHaveBeenCalledWith('limpar_trechos_legados', { p_documento: 'doc' });
  });
  it('conexão perdida na limpeza não transforma sucesso em falha', async () => {
    m.job['concluido'] = 1;
    m.rpc.mockResolvedValueOnce({ data: 'doc', error: null }).mockRejectedValueOnce(new Error('conexão'));
    expect(await executarBloco('u', 'job')).toMatchObject({ pronto: true });
    expect(m.embed).not.toHaveBeenCalled();
  });
});
