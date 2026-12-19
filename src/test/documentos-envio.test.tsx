import type { ComponentType } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arquivoEnviadoSchema, documentoSchema, envioDocumentoSchema, MAX_ARQUIVO_DOCUMENTO, validarArquivoEnviado, validarTextoDocumento } from '@/lib/documentos';
const mock = vi.hoisted(() => ({ salvar: vi.fn(), preparar: vi.fn(), extrair: vi.fn(), erro: vi.fn(), fetch: vi.fn(), iniciar: vi.fn(), assinar: vi.fn(), executar: vi.fn(), listar: vi.fn(), retomar: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/documentos.functions', () => ({ iniciarIndexacaoDocumento: mock.iniciar, prepararBlocoDocumento: mock.assinar, executarBlocoDocumento: mock.executar, listarIndexacoesDocumento: mock.listar, retomarIndexacaoDocumento: mock.retomar, salvarDocumento: mock.salvar, prepararEnvioDocumento: mock.preparar, excluirDocumento: vi.fn(), obterDocumento: vi.fn(), buscarVersaoOficial: vi.fn(), decidirSubstituicao: vi.fn() }));
vi.mock('@/components/SeletorDocumentos', () => ({ useDocumentos: () => ({ data: [{ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', nome: 'Existente', tipo: 'Outro', caracteres: 20, updated_at: '' }] }) }));
vi.mock('@/lib/extrair-texto', () => ({ extrairTexto: mock.extrair }));
vi.mock('@/lib/erros-ui', () => ({ avisarErro: mock.erro }));
import { Route } from '@/routes/documentos';
const Tela = Route.options.component as ComponentType;
const user = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const path = `envios/${user}/bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb/original`;
function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Tela /></QueryClientProvider>);
}
function arquivo(tamanho: number) {
  const file = new File(['conteúdo'], 'materiais.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  Object.defineProperty(file, 'size', { value: tamanho });
  fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [file] } });
  return file;
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.extrair.mockResolvedValue('Texto integral');
  mock.preparar.mockResolvedValue({ path, url: 'https://storage.example.test/upload' });
  mock.fetch.mockResolvedValue({ ok: true });
  mock.salvar.mockResolvedValue({ id: user });
  mock.iniciar.mockResolvedValue({ id: user }); mock.assinar.mockResolvedValue({ url: 'https://storage.example.test/texto' });
  mock.executar.mockResolvedValue({ id: user, concluido: 1, total: 1, pronto: true }); mock.listar.mockResolvedValue([]);
  vi.stubGlobal('crypto', { subtle: { digest: vi.fn(async () => new Uint8Array(32).buffer) } });
  vi.stubGlobal('fetch', mock.fetch);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('limites e autoria de documentos', () => {
  it.each([11 * 1024 * 1024, MAX_ARQUIVO_DOCUMENTO])('aceita arquivo de %i bytes inclusive o limite de 50 MB', tamanho => {
    expect(envioDocumentoSchema.parse({ nome: 'A', tipo: '', tamanho }).tamanho).toBe(tamanho);
  });
  it('recusa acima de 50 MB e arquivo vazio', () => {
    expect(() => envioDocumentoSchema.parse({ nome: 'A', tipo: '', tamanho: MAX_ARQUIVO_DOCUMENTO + 1 })).toThrow();
    expect(() => envioDocumentoSchema.parse({ nome: 'A', tipo: '', tamanho: 0 })).toThrow();
  });
  it('mantém limite separado do texto sem cortar conteúdo', () => {
    expect(() => validarTextoDocumento('a'.repeat(60_000_000))).not.toThrow();
    expect(() => validarTextoDocumento('a'.repeat(60_000_001))).toThrow('não foi cortado');
    expect(documentoSchema.shape.texto.safeParse('a'.repeat(60_000_001)).success).toBe(false);
  });
  it('confere tamanho real e autoria antes de associar', () => {
    expect(() => validarArquivoEnviado(path, user, MAX_ARQUIVO_DOCUMENTO, MAX_ARQUIVO_DOCUMENTO)).not.toThrow();
    expect(() => validarArquivoEnviado(path, 'outra-pessoa', 10, 10)).toThrow('não autorizado');
    expect(() => validarArquivoEnviado(path, user, 10, 9)).toThrow('incompleto');
    expect(() => validarArquivoEnviado(path, user, 10, NaN)).toThrow();
    expect(() => validarArquivoEnviado(path, user, MAX_ARQUIVO_DOCUMENTO + 1, MAX_ARQUIVO_DOCUMENTO + 1)).toThrow();
    expect(arquivoEnviadoSchema.shape.path.safeParse(`envios/${user}/../original`).success).toBe(false);
  });
});
describe('cadastro e substituição por envio privado direto', () => {
  it('envia arquivo acima de 10 MB diretamente e salva somente referência e texto', async () => {
    abrir(); fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Materiais' } });
    const file = arquivo(11 * 1024 * 1024);
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar documento' }));
    await waitFor(() => expect(mock.iniciar).toHaveBeenCalled());
    await waitFor(() => expect(mock.executar).toHaveBeenCalled());
    expect(mock.fetch).toHaveBeenCalledWith('https://storage.example.test/upload', expect.objectContaining({ method: 'PUT', body: file }));
    const data = mock.iniciar.mock.calls[0]![0].data;
    expect(data.arquivoEnviado).toEqual({ path, nome: file.name, tipo: file.type, tamanho: file.size });
    expect(data.arquivo).toBeUndefined(); expect(data.texto).toBeUndefined(); expect(data.caracteres).toBe(14); expect(data.hashes).toHaveLength(1);
  });
  it('substitui no mesmo documento com arquivo no limite de 50 MB', async () => {
    abrir(); fireEvent.click(screen.getByRole('button', { name: /^Editar$/ })); arquivo(MAX_ARQUIVO_DOCUMENTO);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(mock.iniciar).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ id: user, arquivoEnviado: expect.objectContaining({ tamanho: MAX_ARQUIVO_DOCUMENTO }) }) })));
  });
  it('edita metadados sem reenviar nem substituir arquivo existente', async () => {
    abrir(); fireEvent.click(screen.getByRole('button', { name: /^Editar$/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(mock.salvar).toHaveBeenCalled());
    expect(mock.preparar).not.toHaveBeenCalled(); expect(mock.fetch).not.toHaveBeenCalled();
    expect(mock.salvar.mock.calls[0]![0].data.arquivoEnviado).toBeUndefined();
  });
  it('recusa acima de 50 MB antes de extrair ou enviar', async () => {
    abrir(); fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'A' } }); arquivo(MAX_ARQUIVO_DOCUMENTO + 1);
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar documento' }));
    await waitFor(() => expect(mock.erro).toHaveBeenCalledWith('Arquivo acima de 50 MB.'));
    expect(mock.extrair).not.toHaveBeenCalled(); expect(mock.preparar).not.toHaveBeenCalled(); expect(mock.salvar).not.toHaveBeenCalled();
  });
  it('não envia texto acima do limite separado', async () => {
    mock.extrair.mockResolvedValue('a'.repeat(60_000_001)); abrir();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'A' } }); arquivo(11 * 1024 * 1024);
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar documento' }));
    await waitFor(() => expect(mock.erro).toHaveBeenCalledWith(expect.stringContaining('60 milhões')));
    expect(mock.preparar).not.toHaveBeenCalled(); expect(mock.salvar).not.toHaveBeenCalled();
  });
  it('mostra andamento e bloqueia novo salvamento durante o envio', async () => {
    let finalizar!: (value: { ok: boolean }) => void;
    mock.fetch.mockImplementationOnce(() => new Promise(resolve => { finalizar = resolve; }));
    abrir(); fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'A' } }); arquivo(11 * 1024 * 1024);
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar documento' }));
    await screen.findByText('Enviando arquivo…');
    expect(screen.getByRole('button', { name: 'Cadastrar documento' })).toBeDisabled(); expect(mock.salvar).not.toHaveBeenCalled();
    finalizar({ ok: true }); await waitFor(() => expect(mock.executar).toHaveBeenCalledTimes(1));
  });
  it('não associa documento quando o envio falha, nem tenta automaticamente', async () => {
    mock.fetch.mockResolvedValue({ ok: false }); abrir();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'A' } }); arquivo(11 * 1024 * 1024);
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar documento' }));
    await waitFor(() => expect(mock.erro).toHaveBeenCalled());
    expect(mock.salvar).not.toHaveBeenCalled(); expect(mock.fetch).toHaveBeenCalledTimes(1);
  });
});
