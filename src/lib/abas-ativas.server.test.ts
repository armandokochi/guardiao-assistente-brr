import { beforeEach, describe, expect, it, vi } from 'vitest';
const { user, from, chamadas } = vi.hoisted(() => ({ user: vi.fn(), from: vi.fn(), chamadas: [] as string[] }));
vi.mock('./auth.server', () => ({ getSessionUser: user }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from } }));
import { filtrarRegistrosAtivos, exigirProcessamentoAtivo } from './configuracao-administrativa.server';
import { historicoDecisoes } from './aprendizado.server';
const estrutura = ['AIS', 'ROD'].map(aba => ({ aba, titulo: aba, colunas: [] }));
let ativas = ['AIS'];
const rows = [{ id: 'ais', aba: 'AIS', layout_id: 'l' }, { id: 'rod', aba: 'ROD', layout_id: 'l' }];
beforeEach(() => {
  vi.clearAllMocks(); chamadas.length = 0; ativas = ['AIS']; user.mockResolvedValue({ userId: 'u' });
  from.mockImplementation((table: string) => {
    chamadas.push(table); let selectedId = '';
    const result = () => ({ data: table === 'layouts_aneel' ? [{ id: 'l', atual: true, estrutura, abas_habilitadas: ativas }] : rows, error: null });
    const q: Record<string, unknown> = {};
    for (const method of ["select", "limit", "in", "order", "is"]) q[method] = vi.fn(() => q);
    q['eq'] = vi.fn((key: string, value: string) => { if (key === 'id') selectedId = value; return q; });
    q['single'] = async () => ({ data: rows.find(p => p.id === selectedId), error: null });
    q['maybeSingle'] = async () => ({ data: result().data[0], error: null });
    q['then'] = (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve);
    return q;
  });
});
describe('histórico operacional sob habilitação global', () => {
  it('oculta registros desativados sem alterar o histórico de entrada', async () => {
    expect(await filtrarRegistrosAtivos(rows)).toEqual([rows[0]]);
    expect(rows).toHaveLength(2);
  });
  it('reativar disponibiliza os mesmos registros novamente', async () => {
    expect(await filtrarRegistrosAtivos(rows)).toHaveLength(1);
    ativas = ['AIS', 'ROD'];
    expect(await filtrarRegistrosAtivos(rows)).toEqual(rows);
  });
  it('não admite IDs diretos de processamentos de abas desativadas', async () => {
    await expect(exigirProcessamentoAtivo('rod')).rejects.toThrow('desabilitada');
    await expect(exigirProcessamentoAtivo('ais')).resolves.toBeUndefined();
  });
  it('sem abas ativas não consulta achados para aprendizado do Assistente', async () => {
    ativas = [];
    expect(await historicoDecisoes()).toEqual([]);
    expect(chamadas).not.toContain('analise_achados');
  });
  it('não consulta habilitação nem histórico sem identidade', async () => {
    user.mockResolvedValue(null);
    await expect(filtrarRegistrosAtivos(rows)).rejects.toThrow('Acesso restrito');
    expect(from).not.toHaveBeenCalled();
  });
});
