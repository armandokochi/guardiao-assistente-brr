import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ usuario: vi.fn(), assinar: vi.fn(), listar: vi.fn(), from: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validar = (d: unknown) => d;
  const fn = {
    inputValidator: (v: (d: unknown) => unknown) => { validar = v; return fn; },
    handler: (h: (ctx: { data: unknown }) => unknown) => (opts: { data?: unknown } = {}) => h({ data: validar(opts.data) }),
  }; return fn;
} }));
vi.mock('@/lib/auth.server', () => ({ getSessionUser: mock.usuario }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { storage: { from: () => ({ createSignedUploadUrl: mock.assinar, list: mock.listar }) }, from: mock.from } }));
vi.mock('@/lib/ai.server', () => ({ perguntarIA: vi.fn() }));
import { conferirArquivoDocumento } from '@/lib/documentos.server';
import { prepararEnvioDocumento, salvarDocumento, iniciarIndexacaoDocumento, prepararBlocoDocumento, executarBlocoDocumento, retomarIndexacaoDocumento, listarIndexacoesDocumento } from '@/lib/documentos.functions';
const userId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const path = `envios/${userId}/bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb/original`;
const meta = { nome: 'Materiais', tipo: '', tamanho: 11 * 1024 * 1024 };
beforeEach(() => {
  vi.clearAllMocks(); mock.usuario.mockResolvedValue({ userId, displayName: 'Equipe' });
  mock.assinar.mockResolvedValue({ data: { signedUrl: 'https://storage.example.test/upload' }, error: null });
  mock.listar.mockResolvedValue({ data: [{ name: 'original', metadata: { size: meta.tamanho } }], error: null });
});
describe('verificação do envio privado no servidor', () => {
  it('autoriza caminho novo por usuário sem permitir sobrescrever arquivo anterior', async () => {
    const a = await prepararEnvioDocumento({ data: meta });
    const b = await prepararEnvioDocumento({ data: meta });
    expect(a.path).not.toBe(b.path); expect(a.path.startsWith(`envios/${userId}/`)).toBe(true);
    expect(mock.assinar).toHaveBeenCalledWith(a.path); expect(a.url).toBe('https://storage.example.test/upload');
  });
  it('recusa visitante sem identidade antes de autorizar envio ou salvar', async () => {
    mock.usuario.mockResolvedValue(null);
    await expect(prepararEnvioDocumento({ data: meta })).rejects.toThrow('Acesso restrito');
    await expect(salvarDocumento({ data: { nome: 'A', tipo: 'Outro', orgao: null, versao: null, data_publicacao: null, url_origem: null } })).rejects.toThrow('Acesso restrito');
    expect(mock.assinar).not.toHaveBeenCalled(); expect(mock.from).not.toHaveBeenCalled();
  });
  it('protege todos os novos caminhos de indexação antes de acessar dados privados', async () => {
    mock.usuario.mockResolvedValue(null);
    await expect(iniciarIndexacaoDocumento({ data: { nome: 'A', tipo: 'Outro', orgao: null, versao: null, data_publicacao: null, url_origem: null, arquivoEnviado: { ...meta, path }, caracteres: 1, hashes: ['a'.repeat(64)] } })).rejects.toThrow('Acesso restrito');
    await expect(prepararBlocoDocumento({ data: { id: userId, bloco: 0 } })).rejects.toThrow('Acesso restrito');
    await expect(executarBlocoDocumento({ data: { id: userId } })).rejects.toThrow('Acesso restrito');
    await expect(retomarIndexacaoDocumento({ data: { id: userId } })).rejects.toThrow('Acesso restrito');
    await expect(listarIndexacoesDocumento()).rejects.toThrow('Acesso restrito');
    expect(mock.from).not.toHaveBeenCalled(); expect(mock.assinar).not.toHaveBeenCalled();
  });
  it('confere tamanho nos metadados sem baixar conteúdo', async () => {
    await expect(conferirArquivoDocumento(userId, { path, tamanho: meta.tamanho })).resolves.toBe(path);
    expect(mock.listar).toHaveBeenCalledWith(path.slice(0, path.lastIndexOf('/')), { limit: 2 });
  });
  it('recusa caminho de outro usuário antes de ler armazenamento', async () => {
    await expect(conferirArquivoDocumento('outro', { path, tamanho: meta.tamanho })).rejects.toThrow('não autorizado');
    expect(mock.listar).not.toHaveBeenCalled();
  });
  it('recusa upload incompleto antes de qualquer alteração no cadastro', async () => {
    mock.listar.mockResolvedValue({ data: [{ name: 'original', metadata: { size: 10 } }], error: null });
    await expect(salvarDocumento({ data: { id: userId, nome: 'A', tipo: 'Outro', orgao: null, versao: null, data_publicacao: null, url_origem: null, arquivoEnviado: { ...meta, path } } })).rejects.toThrow('incompleto');
    expect(mock.from).not.toHaveBeenCalled();
  });
  it('recusa arquivo ausente e falha de armazenamento', async () => {
    mock.listar.mockResolvedValue({ data: [], error: null });
    await expect(conferirArquivoDocumento(userId, { path, tamanho: meta.tamanho })).rejects.toThrow('não foi concluído');
    mock.listar.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(conferirArquivoDocumento(userId, { path, tamanho: meta.tamanho })).rejects.toThrow('não foi concluído');
  });
});
