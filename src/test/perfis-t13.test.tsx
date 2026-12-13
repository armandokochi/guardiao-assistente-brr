import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import original from './fixtures/conformidade-roa-perfil-cloud-origem.json';
import evidencia from './fixtures/conformidade-roa-relatorio-t13.json';
import { definicaoPerfilSchema, validacaoT13Schema, type Perfil, type VersaoPerfil } from '@/lib/perfis';
import { criarDefinicaoT10, criarDefinicaoT13 } from '@/lib/perfil-roa-padrao';
import { ControleVersaoT13 } from '@/components/PerfisConfiguracao';
import { lerVersoesPerfil } from '@/lib/perfis.server';
const estado = vi.hoisted(() => ({ autor: true, rows: [] as unknown[], insert: vi.fn(), update: vi.fn(), rpc: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('@/lib/perfis.functions', () => ({ listarPerfis: vi.fn(), listarVersoesPerfil: vi.fn(), salvarPerfil: vi.fn(), criarVersaoT10: vi.fn(), selecionarVersaoPerfilT10: vi.fn() }));
vi.mock('@/lib/configuracao-de-para.server', () => ({ exigirEquipe: async () => { if (!estado.autor) throw new Error('Acesso restrito'); return { userId: 'equipe', displayName: 'Equipe' }; } }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: estado.rpc, from: () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, insert: estado.insert, update: estado.update, then: (f: (v: unknown) => void) => f({ data: estado.rows, error: null }) }; return q;
} } }));
const d2 = criarDefinicaoT10(definicaoPerfilSchema.parse(original.definicao)), d3 = criarDefinicaoT13(d2);
const perfil: Perfil = { id: original.id, nome: original.nome, aba: 'ROA', layoutNome: d2.layoutNome, versao: 2, definicao: d2, atualizadoPor: 'Luis', motivo: 'Ativação confirmada T10', updatedAt: '2026-12-13T23:38:17Z' };
const v2: VersaoPerfil = { versao: 2, estado: 'aprovada_t10', origemVersao: 1, definicao: d2, criadoPor: 'Luis', criadoEm: perfil.updatedAt, motivo: 'T10', validacao: null };
const v3: VersaoPerfil = { versao: 3, estado: 'rascunho_t13', origemVersao: 2, definicao: d3, criadoPor: 'Luis', criadoEm: perfil.updatedAt, motivo: 'Correção T13: condições de aplicação; não ativa', validacao: null, validacaoT13: validacaoT13Schema.parse(evidencia) };
afterEach(() => { cleanup(); estado.autor = true; vi.clearAllMocks(); });
it('mostra v3 não ativa, comparação e resultados, sem controle de ativação ou gravação', () => {
  render(<ControleVersaoT13 perfil={perfil} versoes={[v3, v2]} />);
  expect(screen.getByText(/Não ativa \(rascunho T13\)/)).toBeVisible();
  expect(screen.getByRole('region', { name: 'Comparação T13 com a origem' })).toBeVisible();
  expect(screen.getByRole('region', { name: 'Resultados dos testes T13' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Ativar/ })).not.toBeInTheDocument();
  expect(estado.insert).not.toHaveBeenCalled(); expect(estado.update).not.toHaveBeenCalled(); expect(estado.rpc).not.toHaveBeenCalled();
});
it('lê evidência T13 separadamente sem reinterpretar a validação antiga da T10', async () => {
  estado.rows = [{ versao: 3, estado: 'rascunho_t13', origem_versao: 2, definicao: d3, criado_por: 'Luis', created_at: perfil.updatedAt, motivo: 'T13', validacao: evidencia }];
  const rows = await lerVersoesPerfil(perfil.id);
  expect(rows[0]?.validacao).toBeNull(); expect(rows[0]?.validacaoT13).toEqual(validacaoT13Schema.parse(evidencia));
  expect(rows[0]?.estado).toBe('rascunho_t13'); expect(rows[0]?.origemVersao).toBe(2); expect(estado.update).not.toHaveBeenCalled();
});
it('sem identidade não lê nem escreve versões T13', async () => {
  estado.autor = false; await expect(lerVersoesPerfil(perfil.id)).rejects.toThrow('Acesso restrito'); expect(estado.insert).not.toHaveBeenCalled();
});
it('origem indisponível impede comparação sem trocar a versão vigente', () => {
  render(<ControleVersaoT13 perfil={perfil} versoes={[v3]} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Versão de origem não disponível'); expect(perfil.versao).toBe(2);
});
