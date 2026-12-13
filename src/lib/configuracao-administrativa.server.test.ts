import { describe, it, expect, vi, beforeEach } from 'vitest';
const { user, from, q } = vi.hoisted(() => { const q = { select: vi.fn(), eq: vi.fn(), single: vi.fn(), update: vi.fn(), maybeSingle: vi.fn() }; return { user: vi.fn(), from: vi.fn(() => q), q }; });
vi.mock('./auth.server', () => ({ getSessionUser: user }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from } }));
import { salvarHabilitacao, exigirAbaHabilitada } from './configuracao-administrativa.server';
const estrutura = ['AIS', 'ROD'].map(aba => ({ aba, titulo: aba, colunas: [] }));
beforeEach(() => { vi.resetAllMocks(); from.mockReturnValue(q); for (const fn of [q.select, q.eq, q.update]) fn.mockReturnValue(q); user.mockResolvedValue({ userId: 'u' }); q.single.mockResolvedValue({ data: { estrutura, abas_habilitadas: ['AIS'], versao_configuracao: 1 }, error: null }); q.maybeSingle.mockResolvedValue({ data: { id: 'l' }, error: null }); });
describe('painel protegido e concorrência', () => {
  it('nega escrita sem identidade real', async () => { user.mockResolvedValue(null); await expect(salvarHabilitacao({ layoutId: 'l', abas: ['AIS'], versao: 1 })).rejects.toThrow('Acesso restrito'); expect(from).not.toHaveBeenCalled(); });
  it('salva por versão sem tocar em entregas existentes', async () => { await salvarHabilitacao({ layoutId: 'l', abas: ['AIS'], versao: 1 }); expect(q.eq).toHaveBeenCalledWith('versao_configuracao', 1); expect(q.update).toHaveBeenCalledWith({ abas_habilitadas: ['AIS'], versao_configuracao: 2 }); expect(from).not.toHaveBeenCalledWith('entregas_aneel'); });
  it('recusa salvamento concorrente', async () => { q.maybeSingle.mockResolvedValue({ data: null, error: null }); await expect(salvarHabilitacao({ layoutId: 'l', abas: [], versao: 1 })).rejects.toThrow('configuração mudou'); });
  it('bloqueia preenchimento novo em aba desabilitada', async () => { await expect(exigirAbaHabilitada('l', 'ROD')).rejects.toThrow('desabilitada'); });
  it('bloqueia aba desativada mesmo no escopo de entrega antiga', async () => { q.single.mockResolvedValueOnce({ data: { estrutura, abas_habilitadas: ['AIS'] }, error: null }).mockResolvedValueOnce({ data: { layout_id: 'l', abas: ['AIS', 'ROD'] }, error: null }); await expect(exigirAbaHabilitada('l', 'ROD', 'e')).rejects.toThrow('desabilitada'); });
  it('permite aba reativada sem exigir alteração do snapshot antigo', async () => { q.single.mockResolvedValueOnce({ data: { estrutura, abas_habilitadas: ['AIS', 'ROD'] }, error: null }).mockResolvedValueOnce({ data: { layout_id: 'l', abas: ['AIS'] }, error: null }); expect(await exigirAbaHabilitada('l', 'ROD', 'e')).toMatchObject({ aba: 'ROD' }); });
});
