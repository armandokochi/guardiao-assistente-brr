import { describe, expect, it } from 'vitest';
import { documentosPadrao, salvarPadroesSchema } from './documentos-padrao';
import type { DocumentoResumo } from './documentos';
const doc = (id: string, processos: string[]): DocumentoResumo => ({ id, nome: id, tipo: 'Manual', orgao: null, versao: null, data_publicacao: null, url_origem: null, arquivo_nome: null, caracteres: 0, updated_at: '', padroes_processos: processos });
const a = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', b = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
describe('documentos padrão por processo', () => {
  it('um arquivo pode ser padrão em vários processos sem incluir os demais', () => {
    const docs = [doc(a, ['formatacao', 'assistente']), doc(b, ['analise'])];
    expect(documentosPadrao(docs, 'formatacao')).toEqual([a]);
    expect(documentosPadrao(docs, 'assistente')).toEqual([a]);
    expect(documentosPadrao(docs, 'analise')).toEqual([b]);
  });
  it('novos documentos e processo sem marcação começam sem selecionados', () => {
    expect(documentosPadrao([doc(a, [])], 'formatacao')).toEqual([]);
    expect(documentosPadrao([doc(a, ['formatacao'])], 'analise')).toEqual([]);
  });
  it('aceita desmarcar todos os usos de um documento', () => {
    expect(salvarPadroesSchema.parse({ itens: [{ id: a, versao: 1, processos: [] }] }).itens[0]?.processos).toEqual([]);
  });
  it('recusa documentos duplicados, processos inexistentes e versões inválidas', () => {
    const item = { id: a, versao: 0, processos: ['formatacao'] };
    expect(salvarPadroesSchema.safeParse({ itens: [item, item] }).success).toBe(false);
    expect(salvarPadroesSchema.safeParse({ itens: [{ ...item, processos: ['outro'] }] }).success).toBe(false);
    expect(salvarPadroesSchema.safeParse({ itens: [{ ...item, versao: -1 }] }).success).toBe(false);
  });
});
