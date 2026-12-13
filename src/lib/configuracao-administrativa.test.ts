import { describe, it, expect } from 'vitest';
import { abasPermitidas, validarHabilitacao } from './configuracao-administrativa';
const estrutura = ['AIS', 'ROD', '5A'].map(aba => ({ aba, titulo: aba, colunas: [] }));
describe('habilitação administrativa', () => {
  it('mantém todas disponíveis até uma configuração explícita', () => expect(abasPermitidas(estrutura, null).map(a => a.aba)).toEqual(['AIS', 'ROD', '5A']));
  it('disponibiliza só as habilitadas para novas operações', () => expect(abasPermitidas(estrutura, ['AIS']).map(a => a.aba)).toEqual(['AIS']));
  it('não oferece abas quando todas foram desabilitadas', () => expect(abasPermitidas(estrutura, [])).toEqual([]));
  it('retira abas desativadas também de entregas existentes', () => expect(abasPermitidas(estrutura, ['AIS'], ['AIS', 'ROD']).map(a => a.aba)).toEqual(['AIS']));
  it('inclui abas reativadas também em entregas existentes', () => expect(abasPermitidas(estrutura, ['AIS', 'ROD'], ['AIS']).map(a => a.aba)).toEqual(['AIS', 'ROD']));
  it('não restaura escopo antigo quando todas são desativadas', () => expect(abasPermitidas(estrutura, [], ['AIS', 'ROD'])).toEqual([]));
  it('recusa nomes fora do layout e normaliza duplicatas', () => { expect(() => validarHabilitacao(estrutura, ['inventada'])).toThrow('não pertence'); expect(validarHabilitacao(estrutura, ['ROD', 'AIS', 'ROD'])).toEqual(['AIS', 'ROD']); });
});
