import type { ComponentType } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ salvar: vi.fn(), listar: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => ({ options, useSearch: () => ({}), useNavigate: () => vi.fn() }), Link: () => null, useBlocker: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/documentos-padrao.functions', () => ({ listarDocumentosPadrao: mock.listar, salvarDocumentosPadrao: mock.salvar }));
import { Route } from '@/routes/documentos-padrao';
const Tela = Route.options.component as ComponentType;
const docs = [{ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', nome: 'Manual A', tipo: 'Manual', padroes_processos: ['formatacao'], padroes_versao: 2 }];
function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(['documentos'], docs);
  render(<QueryClientProvider client={client}><Tela /></QueryClientProvider>);
}
beforeEach(() => { mock.salvar.mockReset().mockResolvedValue({ ok: true }); mock.listar.mockReset().mockResolvedValue(docs); });
afterEach(cleanup);
describe('tela compartilhada de padrões', () => {
  it('salva duas marcações independentes do mesmo documento com a versão lida', async () => {
    abrir();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Assistente · Manual A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar padrões' }));
    await waitFor(() => expect(mock.salvar).toHaveBeenCalledWith({ data: { itens: [{ id: docs[0]!.id, versao: 2, processos: ['formatacao', 'assistente'] }] } }));
  });
  it('conserva marcações não salvas quando o servidor recusa concorrência', async () => {
    mock.salvar.mockRejectedValue(new Error('Alterado por outra pessoa.'));
    abrir();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Análise · Manual A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar padrões' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('checkbox', { name: 'Análise · Manual A' })).toBeChecked();
  });
});
