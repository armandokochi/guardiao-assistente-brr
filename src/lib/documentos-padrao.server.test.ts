import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ user: true, rpc: vi.fn(), order: vi.fn() }));
vi.mock('./auth.server', () => ({ getSessionUser: async () => mock.user ? { userId: 'equipe' } : null }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  rpc: mock.rpc, from: () => ({ select: () => ({ order: mock.order }) }),
} }));
import { gravarDocumentosPadrao, lerDocumentosPadrao } from './documentos-padrao.server';
const item = { id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', versao: 4, processos: ['assistente'] };
beforeEach(() => { mock.user = true; mock.rpc.mockReset().mockResolvedValue({ error: null }); mock.order.mockReset().mockResolvedValue({ data: [], error: null }); });
describe('padrões compartilhados protegidos', () => {
  it('envia todas as marcações e versões em uma única operação', async () => {
    await gravarDocumentosPadrao({ itens: [item] });
    expect(mock.rpc).toHaveBeenCalledWith('salvar_documentos_padrao', { p_itens: [item] });
    expect(mock.rpc).toHaveBeenCalledTimes(1);
  });
  it('bloqueia leitura e salvamento sem identidade real', async () => {
    mock.user = false;
    await expect(lerDocumentosPadrao()).rejects.toThrow('Acesso restrito');
    await expect(gravarDocumentosPadrao({ itens: [item] })).rejects.toThrow('Acesso restrito');
    expect(mock.rpc).not.toHaveBeenCalled(); expect(mock.order).not.toHaveBeenCalled();
  });
  it('não anuncia sucesso após conflito com outra pessoa', async () => {
    mock.rpc.mockResolvedValue({ error: { message: 'Os documentos foram alterados por outra pessoa.' } });
    await expect(gravarDocumentosPadrao({ itens: [item] })).rejects.toThrow('marcações foram preservadas');
  });
});
