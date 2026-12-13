import { expect, it } from 'vitest';
import { consolidar, type ItemMapa, type Fonte } from '@/lib/formatacao';
import { CAMPO_ANEEL } from '@/lib/regras-campo';

it.each([['COD_ITEM', 'CD_NG'], ['CD_NG', 'COD_ITEM']])('T13 lê CD_NG calculado independentemente da ordem %j %j, sem mudar o motor', (a, b) => {
  const fonte: Fonte = { id: 'mov', arquivo: 'mov.xlsx', aba: 'DE', colunas: ['ng', 'material'], linhas: [{ ng: '1', material: '0090560' }, { ng: '3', material: '0090560' }] };
  const mapa: ItemMapa[] = [
    { codigo: 'COD_ITEM', origem: null, tipoSaida: 'texto', regra: { aplicarSe: [{ de: { tipo: 'coluna', fonte: CAMPO_ANEEL, coluna: 'CD_NG' }, operador: 'igual', valor: '1;2' }], passos: [{ tipo: 'valor', de: { tipo: 'coluna', fonte: 'mov', coluna: 'material' } }] } },
    { codigo: 'CD_NG', origem: null, tipoSaida: 'texto', regra: { passos: [{ tipo: 'valor', de: { tipo: 'coluna', fonte: 'mov', coluna: 'ng' } }] } },
  ];
  const r = consolidar([fonte], { base: 'mov', ligacoes: [] }, mapa, { aba: 'ROA', titulo: '', colunas: [a, b].map(codigo => ({ codigo, nome: codigo })) });
  expect(r.linhas).toEqual([{ CD_NG: '1', COD_ITEM: '0090560' }, { CD_NG: '3', COD_ITEM: null }]);
  expect(r.avisos).toEqual([]);
});

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe } from 'vitest';
import * as XLSX from 'xlsx';
import casos from './fixtures/conformidade-roa-casos.json';
import bordas from './fixtures/conformidade-roa-t13-casos.json';
import original from './fixtures/conformidade-roa-perfil-cloud-origem.json';
import headers from './fixtures/roa-cenario-real.json';
import { criarDefinicaoT10, criarDefinicaoT13, CAMPOS_T13, NOME_PERFIL_ROA } from '@/lib/perfil-roa-padrao';
import { aplicarPerfil, reconhecer, compararPerfis, codigoNorm, definicaoPerfilSchema, type DefinicaoPerfil, type ValidacaoT13 } from '@/lib/perfis';
import { lerFontes, validarMapa, reaproveitarMapa } from '@/lib/formatacao';
import { lerLayoutArquivo, type AbaLayout } from '@/lib/layout-aneel';
import { tabelaNatureza, tabelaUnidade, lerPlanilhaDominio } from '@/lib/dominios';
import { conferirValor, relatorioT13Markdown, relatorioT13Excel } from '@/lib/conformidade-roa';
import { preencherLayout } from '@/lib/preencher-layout';
import { compararComGabarito, lerTabelaComChave } from '@/lib/comparar-gabarito';

const fi = (p: string) => readFileSync(join(__dirname, 'fixtures', p));
const file = (p: string) => ({ name: p.split('/').pop()!, arrayBuffer: async () => Uint8Array.from(fi(p)).buffer }) as File;
const v2 = criarDefinicaoT10(definicaoPerfilSchema.parse(original.definicao));
const v3 = criarDefinicaoT13(v2);
const hash = (d: DefinicaoPerfil) => createHash('sha256').update(JSON.stringify(definicaoPerfilSchema.parse(d))).digest('hex');
const dominio = [
  { ...tabelaNatureza(lerPlanilhaDominio(new Uint8Array(fi('natureza.csv')), 'natureza.csv'), 'natureza.csv'), id: 'nat' },
  { ...tabelaUnidade(lerPlanilhaDominio(new Uint8Array(fi('unidade-medida.xlsb')), 'unidade-medida.xlsb', 'Planilha2'), 'unidade-medida.xlsb'), id: 'um' },
];
let fontes: Fonte[], destino: AbaLayout;
const evidencia: ValidacaoT13 = { tipo: 'T13', data: new Date().toISOString(), origemHash: hash(v2), destinoHash: hash(v3), suite: 'Suíte completa ainda não registrada.', suiteVerde: false, gabaritos: [], campos: [], dependencias: [], remocoes: [] };
async function sintetica(nome: string, linhas: Record<string, unknown>[]) {
  const h = headers.arquivos.find(a => a.arquivo === nome)!;
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([h.cabecalhos, ...linhas.map(l => h.cabecalhos.map((c, i) => h.cabecalhos.slice(0, i).includes(c) ? `SEGUNDO_${c}` : l[c] ?? null))]), h.aba);
  const b = XLSX.write(w, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return lerFontes({ name: nome, arrayBuffer: async () => b } as File);
}
function gerar(d: DefinicaoPerfil, fs = fontes, dst = destino) {
  const cfg = aplicarPerfil(NOME_PERFIL_ROA, d, reconhecer(d, fs, ['origem-51.xlsx']), fs, dst, dominio);
  return { cfg, r: consolidar(fs, cfg.juncao, cfg.mapa, dst, { dominios: dominio, rastrear: 20 }) };
}
function uma(entrada: Record<string, unknown>, d = v3) {
  return gerar(d, fontes.map(f => f.arquivo === 'movimento-obra-odi.xlsx' ? { ...f, linhas: [entrada as Fonte['linhas'][number]] } : f)).r;
}
beforeAll(async () => {
  fontes = (await Promise.all([
    sintetica('movimento-obra-odi.xlsx', casos.casos.map(c => c.entrada)),
    sintetica('materiais.xlsx', [{ codmat: 90283 }]),
    sintetica('origem-65.xlsx', [{ codorg_lct_lct: 65, vallct_lct: 1 }]),
    sintetica('origem-86.xlsx', [casos.casos.find(c => c.id === 'C11')!.entrada]),
  ])).flat();
  destino = (await lerLayoutArquivo(file('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx'))).find(a => a.aba === 'ROA')!;
});

describe('T13 isolado — versão 3 explicitamente selecionada', () => {
  it('altera só condições/justificativas dos 11 campos e preserva v2, T10, filtro e demais passos', () => {
    expect(hash(v2)).toBe('0b693ff77acaf5e53f0f7a973f51b6d98ae649705938d0239eefe3cbbc0f0611');
    const anterior = JSON.stringify(v2);
    expect(criarDefinicaoT13(v2)).toEqual(v3); expect(JSON.stringify(v2)).toBe(anterior);
    expect(compararPerfis(v2, v3).every(x => x.area === 'Campo' && CAMPOS_T13.some(c => c === x.item))).toBe(true);
    expect(compararPerfis(v2, v3)).toHaveLength(11);
    for (const m of v2.campos) {
      const n = v3.campos.find(x => x.codigo === m.codigo)!;
      if (!CAMPOS_T13.some(c => c === m.codigo)) expect(n).toEqual(m);
      else if (m.codigo !== 'QTD') expect(n.regra?.passos).toEqual(m.regra?.passos);
      else for (const [i, p] of (n.regra?.passos ?? []).entries()) {
        const old = m.regra!.passos[i]!;
        if (p.tipo === 'valor' || p.tipo === 'sinal') { const { quando: _, ...resto } = p; const { quando: __, ...antes } = old; expect(resto).toEqual(antes); }
        else expect(p).toEqual(old);
      }
    }
  });
  it('C1–C14 não regridem valores e evidenciam tipos legados herdados, sem alterar esperados', () => {
    const a = gerar(v2).r, b = gerar(v3).r;
    expect(b.linhas).toHaveLength(11); expect(b.excluidasPorFiltro).toEqual(a.excluidasPorFiltro);
    for (const c of casos.casos) {
      const la = a.linhas.find(l => l['TXT_DOC'] === c.entrada.chave_primaria), lb = b.linhas.find(l => l['TXT_DOC'] === c.entrada.chave_primaria);
      if (c.excluida) { expect(lb).toBeUndefined(); continue; }
      for (const [campo, esperado] of Object.entries(c.esperado)) {
        const codigo = destino.colunas.find(x => codigoNorm(x.codigo) === codigoNorm(campo))?.codigo ?? campo;
        if (!conferirValor(campo, lb?.[codigo], esperado)) {
          expect(lb?.[codigo], `${c.id} ${campo}: divergência herdada não pode mudar`).toEqual(la?.[codigo]);
          expect(conferirValor(campo, la?.[codigo], esperado)).toBe(false);
          evidencia.dependencias.push(`${c.id} ${campo}: FALHA herdada da v2, obtido ${JSON.stringify(lb?.[codigo])} (${typeof lb?.[codigo]}) × esperado ${JSON.stringify(esperado)}; tipo não corrigido em T13.`);
        }
      }
      for (const campo of CAMPOS_T13) {
        const e = c.esperado as Record<string, unknown>;
        if (!Object.hasOwn(e, campo)) continue;
        registrar(campo, c.id, la?.[campo] ?? null, lb?.[campo] ?? null, e[campo] as string | number | null);
      }
    }
    for (const c of casos.bordasSinal) {
      const a = uma(c.entrada, v2), b = uma(c.entrada);
      expect(b.linhas).toHaveLength(1);
      for (const [campo, esperado] of Object.entries(c.esperado)) if (!conferirValor(campo, b.linhas[0]?.[campo], esperado)) {
        expect(b.linhas[0]?.[campo], `${c.id} ${campo}`).toEqual(a.linhas[0]?.[campo]);
        expect(conferirValor(campo, a.linhas[0]?.[campo], esperado)).toBe(false);
        evidencia.dependencias.push(`${c.id} ${campo}: FALHA herdada da v2, obtido ${JSON.stringify(b.linhas[0]?.[campo])} × esperado ${JSON.stringify(esperado)}; não corrigida.`);
      }
      expect(b.avisos).toEqual(a.avisos);
      for (const campo of CAMPOS_T13) {
        const e = c.esperado as Record<string, unknown>;
        if (Object.hasOwn(e, campo)) registrar(campo, c.id, a.linhas[0]?.[campo] ?? null, b.linhas[0]?.[campo] ?? null, e[campo] as string | number | null);
      }
    }
    evidencia.dependencias.push('C6: PARCIAL — aguardando correção própria do aviso/premissa do fallback CA 5; avisos atuais preservados.', 'C12: aviso de material ausente permanece pendente; premissa da tabela UNIDADE T10 preservada.', 'C13/C14: valores nulos corretos; aviso D/C não identifica a linha exigida, permanece dependência de correção própria.', 'T14 continua excluindo apenas natureza 9; 53/55/56/84/96 preservadas com NG vazio e aviso existente. Não ampliar filtro.', 'Sem alteração do motor, sinal, exportador, autenticação, prompts, IA ou versão vigente.');
  });
  it.each(['C4', 'C5', 'C6', 'C7', 'C8'])('%s com atributos residuais fica nulo, QTD zero numérico, sem mudar fallback', id => {
    const c = casos.casos.find(c => c.id === id)!;
    const entrada = { ...c.entrada, ...bordas.residuais };
    const a = uma(entrada, v2), b = uma(entrada);
    for (const campo of bordas.vazios) { expect(b.linhas[0]?.[campo], campo).toBeNull(); registrar(campo, `${id} · residual`, a.linhas[0]?.[campo] ?? null, b.linhas[0]?.[campo] ?? null, null); }
    expect(b.linhas[0]?.['QTD']).toBe(0);
    registrar('QTD', `${id} · residual`, a.linhas[0]?.['QTD'] ?? null, b.linhas[0]?.['QTD'] ?? null, 0);
    for (const campo of ['CD_NG', 'CD_CA', 'VL_TOT']) expect(b.linhas[0]?.[campo]).toEqual(a.linhas[0]?.[campo]);
    expect(b.avisos.filter(x => x.startsWith('CD_CA:'))).toEqual(a.avisos.filter(x => x.startsWith('CD_CA:')));
  });
  it.each(bordas.semNg)('natureza %s sem NG mantém linha, aviso atual e QTD nula', natureza => {
    const entrada = { ...casos.casos[0]!.entrada, ...bordas.residuais, codntz_lct_lct: natureza, vallct_lct: 10, chave_primaria: `SEM-NG-${natureza}` };
    const a = uma(entrada, v2), b = uma(entrada);
    expect(b.linhas).toHaveLength(1);
    for (const campo of [...bordas.vazios, 'CD_NG', 'CD_CA', 'QTD']) expect(b.linhas[0]?.[campo], campo).toBeNull();
    const avisos = (xs: string[]) => xs.filter(x => x.includes('natureza sem NG na tabela de domínio'));
    expect(avisos(b.avisos)).toHaveLength(1); expect(avisos(b.avisos)).toEqual(avisos(a.avisos));
    expect(avisos(b.avisos)[0]).toContain('1 linha(s)'); expect(avisos(b.avisos)[0]).toContain('10,00');
    registrar('QTD', `NG vazio · natureza ${natureza}`, a.linhas[0]?.['QTD'] ?? null, b.linhas[0]?.['QTD'] ?? null, null);
  });
  it.each(['5', '6', null])('NG %s não preenche residuais; zero QTD só para 5/6, nulo para ausente', ng => {
    const cfg = gerar(v3).cfg;
    const mapa = cfg.mapa.map(m => m.codigo === 'CD_NG' ? { ...m, regra: { passos: [{ tipo: 'constante' as const, valor: ng }] } } : m);
    const fs = fontes.map(f => f.id === cfg.juncao.base ? { ...f, linhas: [{ ...casos.casos[0]!.entrada, ...bordas.residuais }] } : f);
    for (const dst of [destino, { ...destino, colunas: [...destino.colunas].reverse() }]) {
      const r = consolidar(fs, cfg.juncao, mapa, dst, { dominios: dominio });
      for (const campo of bordas.vazios) expect(r.linhas[0]?.[campo], campo).toBeNull();
      expect(r.linhas[0]?.['QTD']).toBe(ng === null ? null : 0);
      if (ng === null) { const semCampo = consolidar(fs, cfg.juncao, mapa.filter(m => m.codigo !== 'CD_NG'), { ...dst, colunas: dst.colunas.filter(c => c.codigo !== 'CD_NG') }, { dominios: dominio }); for (const campo of [...bordas.vazios,'QTD']) expect(semCampo.linhas[0]?.[campo], campo).toBeNull(); }
    }
  });
  it('layout real: COD_ITEM coluna 5 lê CD_NG coluna 6, também em ordem invertida', () => {
    expect(destino.colunas.findIndex(c => c.codigo === 'COD_ITEM')).toBe(4);
    expect(destino.colunas.findIndex(c => c.codigo === 'CD_NG')).toBe(5);
    const a = gerar(v3).r, b = gerar(v3, fontes, { ...destino, colunas: [...destino.colunas].reverse() }).r;
    expect(b.linhas).toEqual(a.linhas); expect(b.avisos.sort()).toEqual(a.avisos.sort());
  });
  it('validarMapa e reaproveitarMapa mantêm condições, nulos e passos T13', () => {
    const { cfg } = gerar(v3);
    const mapa = validarMapa(cfg.mapa, fontes, destino, cfg.juncao.derivadas);
    const reuso = reaproveitarMapa(mapa, fontes, destino, cfg.juncao.derivadas);
    for (const campo of CAMPOS_T13) for (const xs of [mapa, reuso]) expect(xs.find(m => m.codigo === campo)?.regra).toEqual(cfg.mapa.find(m => m.codigo === campo)?.regra);
  });
  it('exportação das contraprovas mantém células vazias e QTD zero numérico só em NG 3/4', () => {
    const linhas = ['C4','C5','C6','C7','C8'].map(id => uma({ ...casos.casos.find(c => c.id === id)!.entrada, ...bordas.residuais }).linhas[0]!);
    const bytes = preencherLayout(new Uint8Array(fi('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx')), [destino], { ROA: linhas });
    const w = XLSX.read(bytes), ws = w.Sheets['ROA']!;
    for (let i=0;i<linhas.length;i++) for (const campo of [...bordas.vazios,'QTD']) {
      const ref = XLSX.utils.encode_cell({ r:i+4, c:destino.colunas.findIndex(c=>c.codigo===campo) }), cell = ws[ref];
      if (campo==='QTD') { expect(cell?.t).toBe('n'); expect(cell?.v).toBe(0); }
      else expect(cell?.v == null || cell.v === '').toBe(true);
    }
  });
  it('v2 e v3 atingem gabarito 100%, 2786 linhas e tipos textuais após exportação/releitura', async () => {
    const pacote = (await Promise.all(['origem-65', 'movimento-obra-odi', 'materiais', 'origem-86', 'origem-51'].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
    const gabarito = lerTabelaComChave(XLSX.read(fi('pacote/PARA/PARA_ROA_GABARITO.xlsx'), { cellDates: true }), 'TXT_DOC');
    for (const [nome, d] of [['v2 T10 vigente', v2], ['v3 T13 não ativa', v3]] as const) {
      const { r } = gerar(d, pacote);
      const oficiais = r.linhas.map(l => Object.fromEntries(destino.colunas.map(c => [c.codigoOficial ?? c.codigo, l[c.codigo]])));
      const cmp = compararComGabarito(oficiais, gabarito, { chave: 'TXT_DOC', ignorar: ['IDE_RO_ANALITICO'] });
      expect(r.linhas).toHaveLength(2786); expect(cmp.percentual).toBe(100);
      const soma = Math.round(r.linhas.reduce((s, l) => s + Number(l['VL_TOT'] ?? 0), 0) * 100) / 100;
      expect(soma).toBe(3774821.95);
      const bytes = preencherLayout(new Uint8Array(fi('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx')), [destino], { ROA: r.linhas });
      const w = XLSX.read(bytes, { cellDates: true });
      const relido = compararComGabarito(lerTabelaComChave(w, 'TXT_DOC'), gabarito, { chave: 'TXT_DOC', ignorar: ['IDE_RO_ANALITICO'] });
      expect(relido.percentual).toBe(100);
      for (const [campo, quantidade] of [['CD_NG', 2786], ['CD_CA', 581]] as const) {
        const ci = destino.colunas.findIndex(c => c.codigo === campo), ws = w.Sheets['ROA']!;
        const cells = Array.from({ length: r.linhas.length }, (_, i) => ws[XLSX.utils.encode_cell({ r: i + 4, c: ci })]).filter(c => c?.v != null && c.v !== '');
        expect(cells).toHaveLength(quantidade); expect(cells.every(c => c?.t === 's' && typeof c.v === 'string')).toBe(true);
        evidencia.dependencias.push(`${nome}: ${campo} ${cells.length}/${quantidade} células preenchidas como TEXTO após exportação/releitura.`);
      }
      for (const campo of [...CAMPOS_T13, 'CD_NG', 'CD_CA']) {
        const ci = destino.colunas.findIndex(c => c.codigo === campo), ws = w.Sheets['ROA']!;
        const cs = Array.from({ length: r.linhas.length }, (_, i) => ({ ref: XLSX.utils.encode_cell({ r: i + 4, c: ci }), c: ws[XLSX.utils.encode_cell({ r: i + 4, c: ci })] }));
        const vivos = cs.filter(x => x.c?.v != null && x.c.v !== '');
        (evidencia.celulas ??= []).push({ perfil: nome, campo, texto: vivos.filter(x => x.c?.t === 's').length, numero: vivos.filter(x => x.c?.t === 'n').length, vazio: cs.length - vivos.length, amostras: vivos.slice(0, 3).map(x => `${x.ref}: ${JSON.stringify(x.c?.v)} (${x.c?.t})`).join('; ') });
      }
      evidencia.gabaritos.push({ perfil: nome, percentual: cmp.percentual, relido: relido.percentual, linhas: r.linhas.length });
      if (process.env['ROA_T13_OUTPUT']) { mkdirSync(process.env['ROA_T13_OUTPUT'], { recursive: true }); writeFileSync(join(process.env['ROA_T13_OUTPUT'], `${nome.startsWith('v2') ? 'v2' : 'v3'}-ROA-exportado.xlsx`), new Uint8Array(bytes)); }
    }
    if (process.env['ROA_T13_OUTPUT']) { writeFileSync(join(process.env['ROA_T13_OUTPUT'], 'relatorio-t13.json'), JSON.stringify(evidencia, null, 2)); writeFileSync(join(process.env['ROA_T13_OUTPUT'], 'definicao-v3.json'), JSON.stringify(v3, null, 2)); }
    expect(relatorioT13Markdown(evidencia)).toContain('Tipos herdados divergentes');
    expect(relatorioT13Markdown(evidencia)).toContain('FALHA');
    const reportWorkbook = XLSX.read(relatorioT13Excel(evidencia));
    expect(reportWorkbook.SheetNames).toEqual(['Resumo','Antes e depois','Gabarito','Tipos das células','Dependências']);
    expect(XLSX.utils.sheet_to_json(reportWorkbook.Sheets['Antes e depois']!)).toHaveLength(evidencia.campos.reduce((n,c)=>n+c.comparacoes.length,0));
    console.info('T13', JSON.stringify({ campos: evidencia.campos.map(c => ({ campo: c.campo, antes: c.statusAntes, depois: c.statusDepois })), gabaritos: evidencia.gabaritos }));
  }, 60000);
});
function registrar(campo: string, caso: string, antes: unknown, depois: unknown, esperado: string | number | null) {
  let c = evidencia.campos.find(c => c.campo === campo);
  if (!c) { c = { campo, statusAntes: 'OK', statusDepois: 'OK', comparacoes: [] }; evidencia.campos.push(c); }
  const statusAntes = conferirValor(campo, antes, esperado) ? 'OK' : 'FALHA', statusDepois = conferirValor(campo, depois, esperado) ? 'OK' : 'FALHA';
  c.comparacoes.push({ caso, antes: antes as string | number | null, depois: depois as string | number | null, esperado, statusAntes, statusDepois });
  if (statusAntes === 'FALHA') c.statusAntes = 'FALHA'; if (statusDepois === 'FALHA') c.statusDepois = 'FALHA';
}

import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import { EditorRegra } from '@/components/EditorRegra';
import { executarRegra, type Regra } from '@/lib/regras-campo';
afterEach(cleanup);
function EditorTeste({ inicial, aoMudar }: { inicial: Regra; aoMudar: (r: Regra) => void }) {
  const [r, setR] = useState(inicial);
  return <EditorRegra regra={r} codigo="QTD" fontes={[]} destino={{ aba: 'ROA', titulo: '', colunas: [] }} dominios={[]} onChange={n => { if (n) { setR(n); aoMudar(n); } }} />;
}
it.each([undefined, null, '0', 0, 'legado', 7])('editor antigo abre sem converter senão %s nem emitir mudança', senao => {
  const r: Regra = { passos: [{ tipo: 'constante', valor: 1 }], aplicarSe: [{ de: { tipo: 'constante', valor: '3' }, operador: 'igual', valor: '1;2' }], ...(senao !== undefined ? { senao } : {}) };
  const changes: Regra[] = [];
  render(<EditorTeste inicial={r} aoMudar={n => changes.push(n)} />);
  expect(changes).toEqual([]);
  expect(executarRegra(r, { valor: () => null, indice: 0, existe: () => false }, () => {}).valor).toBe(senao ?? null);
});
it('editor só grava zero numérico por escolha explícita e retorna a vazio sem aplicar passos', () => {
  const inicial: Regra = { passos: [{ tipo: 'constante', valor: 4 }], aplicarSe: [{ de: { tipo: 'constante', valor: '3' }, operador: 'igual', valor: '1' }] };
  let atual = inicial;
  render(<EditorTeste inicial={inicial} aoMudar={n => { atual = n; }} />);
  fireEvent.change(screen.getByLabelText('Tipo do senão de QTD'), { target: { value: 'numero' } });
  expect(atual.senao).toBe(0); expect(typeof atual.senao).toBe('number');
  const ctx = { valor: () => null, indice: 0, existe: () => false };
  expect(executarRegra(atual, ctx, () => {}).valor).toBe(0);
  fireEvent.change(screen.getByLabelText('Senão de QTD'), { target: { value: '12' } }); expect(atual.senao).toBe(12);
  fireEvent.change(screen.getByLabelText('Tipo do senão de QTD'), { target: { value: 'vazio' } });
  expect(atual.senao).toBeUndefined(); expect(executarRegra(atual, ctx, () => {}).valor).toBeNull(); expect(atual.passos).toEqual(inicial.passos);
});
