import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import snapshots from './fixtures/conformidade-roa-tipos-saida-casos.json';
import casos from './fixtures/conformidade-roa-casos.json';
import bordas from './fixtures/conformidade-roa-t13-casos.json';
import headers from './fixtures/roa-cenario-real.json';
import { aplicarPerfil, reconhecer, compararPerfis, codigoNorm, definicaoPerfilSchema, type DefinicaoPerfil } from '@/lib/perfis';
import { criarDefinicaoTiposSaida, NOME_PERFIL_ROA } from '@/lib/perfil-roa-padrao';
import { consolidar, lerFontes, type Fonte } from '@/lib/formatacao';
import { lerLayoutArquivo, type AbaLayout } from '@/lib/layout-aneel';
import { tabelaNatureza, tabelaUnidade, lerPlanilhaDominio } from '@/lib/dominios';
import { conferirValor, relatorioTiposROAMarkdown, relatorioTiposROAExcel } from '@/lib/conformidade-roa';
import { CONTRATO_TIPOS_ROA, auditarTiposROA, verificarCodigosIntegrais, type RelatorioTiposROA } from '@/lib/auditoria-tipos-roa';
import { converterSaida } from '@/lib/tipos-saida';
import { preencherLayout } from '@/lib/preencher-layout';
import { compararComGabarito, lerTabelaComChave } from '@/lib/comparar-gabarito';

const fi = (p: string) => readFileSync(join(__dirname, 'fixtures', p));
const file = (p: string) => ({ name: p.split('/').pop()!, arrayBuffer: async () => Uint8Array.from(fi(p)).buffer }) as File;
// These are actual read-only snapshots of all saved Cloud definitions, not reconstructions from the seed.
const anteriores = snapshots.versoes.map(v => ({ ...v, definicao: definicaoPerfilSchema.parse(v.definicao) }));
const v3 = anteriores.find(v => v.versao === 3)!.definicao;
const v4 = criarDefinicaoTiposSaida(v3);
const dominio = [
  { ...tabelaNatureza(lerPlanilhaDominio(new Uint8Array(fi('natureza.csv')), 'natureza.csv'), 'natureza.csv'), id: 'nat' },
  { ...tabelaUnidade(lerPlanilhaDominio(new Uint8Array(fi('unidade-medida.xlsb')), 'unidade-medida.xlsb', 'Planilha2'), 'unidade-medida.xlsb'), id: 'um' },
];
let fontes: Fonte[], destino: AbaLayout, pacote: Fonte[];
const evidencia: RelatorioTiposROA = {
  data: new Date().toISOString(), suite: 'Suíte completa ainda não registrada.', suiteVerde: false, vigente: snapshots.vigenteEsperada,
  hashes: anteriores.map(v => ({ versao: v.versao, definicao: v.hashDefinicao, validacao: v.hashValidacao })),
  comparacoes: [], gabaritos: [], celulas: [], dependencias: [
    'Somente NR_TUC/COD_ITEM tipoSaida texto, na derivação da v3 salva; v1/v2/v3 e suas validações preservadas. V2 vigente; v3/v4 não ativas. Sem controle de ativação.',
    'C6: aviso/premissa do fallback CA 5 continua PARCIAL — aguardando correção própria. Sem modificação de avisos.',
    'C12: aviso de material ausente permanece pendente; domínio e premissas preservados.',
    'C13/C14: aviso D/C sem identificação de linha permanece dependência; valores nulos, cálculos e avisos preservados.',
    'Filtro T14 exclui só natureza 9; exclusão de 53/55/56/84/96 é dependência futura, não implementada.',
    'Reinício de IDE por parte segue premissa anterior, sem correção. Sem IA ou mudança de prompts.',
    'Codigo da Natureza dos Gasto: coluna auxiliar presente no layout do pacote, classificada como número para cobrir todas as 32 colunas; contrato apresentado para validação de Luis.',
    'Tipo e espaços nas pontas são verificações separadas; divergências fora de NR_TUC/COD_ITEM são expostas, nunca corrigidas nesta etapa.',
  ],
};
async function sintetica(nome: string, linhas: Record<string, unknown>[]) {
  const h = headers.arquivos.find(a => a.arquivo === nome)!;
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([h.cabecalhos, ...linhas.map(l => h.cabecalhos.map((c, i) => h.cabecalhos.slice(0, i).includes(c) ? `SEGUNDO_${c}` : l[c] ?? null))]), h.aba);
  const b = XLSX.write(w, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return lerFontes({ name: nome, arrayBuffer: async () => b } as File);
}
function gerar(d: DefinicaoPerfil, fs = fontes) {
  const cfg = aplicarPerfil(NOME_PERFIL_ROA, d, reconhecer(d, fs, ['origem-51.xlsx']), fs, destino, dominio);
  return consolidar(fs, cfg.juncao, cfg.mapa, destino, { dominios: dominio, rastrear: 20 });
}
function uma(entrada: Record<string, unknown>, d = v4) {
  return gerar(d, fontes.map(f => f.arquivo === 'movimento-obra-odi.xlsx' ? { ...f, linhas: [entrada as Fonte['linhas'][number]] } : f));
}
function registrar(caso: string, campo: string, antes: unknown, depois: unknown, esperado: unknown) {
  evidencia.comparacoes.push({ caso, campo, antes: antes ?? null, depois: depois ?? null, esperado, statusAntes: conferirValor(campo, antes, esperado) ? 'OK' : 'FALHA', statusDepois: conferirValor(campo, depois, esperado) ? 'OK' : 'FALHA' });
}
beforeAll(async () => {
  fontes = (await Promise.all([
    sintetica('movimento-obra-odi.xlsx', [...casos.casos, ...casos.bordasSinal].map(c => c.entrada)),
    sintetica('materiais.xlsx', [{ codmat: 90283 }]),
    sintetica('origem-65.xlsx', [{ codorg_lct_lct: 65, vallct_lct: 1 }]),
    sintetica('origem-86.xlsx', [casos.casos.find(c => c.id === 'C11')!.entrada]),
  ])).flat();
  destino = (await lerLayoutArquivo(file('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx'))).find(a => a.aba === 'ROA')!;
  pacote = (await Promise.all(['origem-65','movimento-obra-odi','materiais','origem-86','origem-51'].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
});

describe('V4 não ativa — dois tipos derivados da v3 salva', () => {
  it('altera exclusivamente tipoSaida dos dois campos, sem alterar origem, passos, condições ou semente', () => {
    const intacta = JSON.stringify(v3);
    expect(criarDefinicaoTiposSaida(v3)).toEqual(v4); expect(JSON.stringify(v3)).toBe(intacta);
    expect(compararPerfis(v3, v4).map(x => x.item).sort()).toEqual(['COD_ITEM','NR_TUC']);
    for (const m of v3.campos) {
      const n = v4.campos.find(c => c.codigo === m.codigo)!;
      expect(n).toEqual(m.codigo === 'NR_TUC' || m.codigo === 'COD_ITEM' ? { ...m, tipoSaida: 'texto' } : m);
    }
    expect(v4.juncao).toEqual(v3.juncao);
    expect(anteriores.map(v => v.hashDefinicao)).toEqual(['17d350bcb4532c9cb6f70b7462bec3f6','a5e42368549049acf649a4264aba3423','9bff38a7ef022491d0fdf0d16734f834']);
  });
  it('contrato cobre exatamente as 32 colunas reais, nenhuma omitida ou inventada', () => {
    expect(destino.colunas).toHaveLength(32);
    expect(destino.colunas.map(c => codigoNorm(c.codigo)).sort()).toEqual(CONTRATO_TIPOS_ROA.map(c => codigoNorm(c.campo)).sort());
  });
  it('dados reais não exigem arredondar/truncar nem normalizar strings decimais', () => {
    const mov = pacote.find(f => f.arquivo === 'movimento-obra-odi.xlsx')!;
    expect(mov.linhas.length).toBeGreaterThan(2786);
    expect(() => verificarCodigosIntegrais(mov.linhas)).not.toThrow();
    evidencia.dependencias.push(`Pré-verificação: ${mov.linhas.length} linhas DE verificadas para tuc/cod_material; nenhuma conversão não aprovada necessária.`);
  });
  it.each([190.0, 90283.0, 1126.0])('número de extração %s vira texto sem .0 ou milhar nos dois campos', async n => {
    const entrada = { ...casos.casos[0]!.entrada, tuc: n, cod_material: n };
    const fs = await sintetica('movimento-obra-odi.xlsx', [entrada]);
    const mov = fs[0]!;
    expect(typeof mov.linhas[0]?.['tuc']).toBe('number'); expect(typeof mov.linhas[0]?.['cod_material']).toBe('number');
    verificarCodigosIntegrais(mov.linhas);
    const r = gerar(v4, fontes.map(f => f.arquivo === mov.arquivo ? mov : f));
    for (const campo of ['NR_TUC','COD_ITEM']) {
      expect(r.linhas[0]?.[campo]).toBe(String(n)); expect(r.linhas[0]?.[campo]).not.toMatch(/[.,]/);
      registrar(`Inteiro ${n}`, campo, uma(entrada, v3).linhas[0]?.[campo], r.linhas[0]?.[campo], String(n));
    }
  });
  it('190.5 não sofre arredondamento/truncamento: a pré-verificação interrompe e exige decisão', async () => {
    const [mov] = await sintetica('movimento-obra-odi.xlsx', [{ ...casos.casos[0]!.entrada, tuc: 190.5 }]);
    expect(mov?.linhas[0]?.['tuc']).toBe(190.5);
    expect(() => verificarCodigosIntegrais(mov!.linhas)).toThrow('Interromper e consultar Luis');
    expect(converterSaida(190.5, 'texto', 'NR_TUC').valor).toBe('190.5');
    expect(() => verificarCodigosIntegrais([{ tuc: 190.5, cod_material: 90283 }])).toThrow('Interromper e consultar Luis');
    expect(() => verificarCodigosIntegrais([{ tuc: 190, cod_material: 190.5 }])).toThrow('não arredondar nem truncar');
    evidencia.dependencias.push('Contraprova sintética 190.5: conversão existente preserva "190.5", sem arredondar/truncar; pré-verificação interrompe e exige decisão de Luis. Não ocorreu no pacote real. Strings literais "190,0" também exigiriam nova aprovação.');
  });
  it('regex, zeros textuais e nulos mantêm exatamente os valores', () => {
    const c2 = casos.casos.find(c => c.id === 'C2')!;
    expect(uma(c2.entrada).linhas[0]?.['COD_ITEM']).toBe('619109');
    expect(uma({ ...casos.casos[0]!.entrada, tuc: '00190', cod_material: '0090283' }).linhas[0]).toMatchObject({ NR_TUC: '00190', COD_ITEM: '0090283' });
    const entrada = { ...casos.casos[0]!.entrada, tuc: null, cod_material: null, dsccpm_his_lct: null };
    expect(uma(entrada).linhas[0]).toMatchObject({ NR_TUC: null, COD_ITEM: null });
  });
  it('C1–C14: somente os dois tipos mudam, demais campos/avisos/filtro permanecem idênticos à v3', () => {
    for (const c of [...casos.casos, ...casos.bordasSinal]) {
      const a = uma(c.entrada, v3), b = uma(c.entrada);
      expect(b.avisos).toEqual(a.avisos); expect(b.excluidasPorFiltro).toEqual(a.excluidasPorFiltro);
      if ('excluida' in c && c.excluida) { expect(b.linhas).toHaveLength(0); continue; }
      const la = a.linhas[0]!, lb = b.linhas[0]!;
      for (const [campo, valor] of Object.entries(la)) if (!['NR_TUC','COD_ITEM'].includes(campo)) expect(lb[campo], `${c.id} ${campo}`).toEqual(valor);
      const entrada = c.entrada as Record<string, unknown>;
      const exp = c.esperado as Record<string, unknown>;
      for (const campo of ['NR_TUC','COD_ITEM']) {
        let esperado: unknown = exp[campo];
        if (!Object.hasOwn(exp, campo)) esperado = campo === 'NR_TUC' && entrada['tuc'] != null ? String(entrada['tuc']) : null;
        registrar(c.id,campo,la[campo],lb[campo],esperado);
        expect(conferirValor(campo,lb[campo],esperado), `${c.id} ${campo}`).toBe(true);
      }
    }
    for (const id of ['C4','C5','C6','C7','C8']) {
      const c = casos.casos.find(c => c.id === id)!;
      expect(uma({ ...c.entrada, ...bordas.residuais }).linhas[0]).toMatchObject({ NR_TUC: null, COD_ITEM: null });
    }
  });
  it('exportação das contraprovas mantém nulos reais em C4–C8 e textos em C1/C2', () => {
    const entradas = ['C1','C2','C4','C5','C6','C7','C8'].map(id => {
      const c = casos.casos.find(c => c.id === id)!;
      return id === 'C1' || id === 'C2' ? c.entrada : { ...c.entrada, ...bordas.residuais };
    });
    const fs = fontes.map(f => f.arquivo === 'movimento-obra-odi.xlsx' ? { ...f, linhas: entradas as Fonte['linhas'] } : f);
    const r = gerar(v4,fs);
    const b = preencherLayout(new Uint8Array(fi('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx')), [destino], { ROA:r.linhas });
    const ws = XLSX.read(b,{cellDates:false}).Sheets['ROA']!;
    for (const campo of ['NR_TUC','COD_ITEM']) {
      const ci = destino.colunas.findIndex(c => c.codigo===campo);
      for (let i=0;i<7;i++) {
        const c = ws[XLSX.utils.encode_cell({r:i+4,c:ci})] as XLSX.CellObject | undefined;
        if (i<2) { expect(c?.t).toBe('s'); expect(typeof c?.v).toBe('string'); }
        else expect(c?.v ?? null).toBeNull();
      }
    }
  });
  it('quatro versões: gabarito 100% antes/depois de exportar/reler e auditoria das 32 colunas', () => {
    const gabarito = lerTabelaComChave(XLSX.read(fi('pacote/PARA/PARA_ROA_GABARITO.xlsx'), { cellDates: true }), 'TXT_DOC');
    const todas = [...anteriores.map(v => [v.versao,v.definicao] as const), [4,v4] as const];
    for (const [versao, d] of todas) {
      const nome = `v${versao}${versao === 2 ? ' vigente' : versao >= 3 ? ' não ativa' : ' histórica'}`;
      const r = gerar(d,pacote);
      const oficiais = r.linhas.map(l => Object.fromEntries(destino.colunas.map(c => [c.codigoOficial ?? c.codigo,l[c.codigo]])));
      const cmp = compararComGabarito(oficiais,gabarito,{ chave:'TXT_DOC',ignorar:['IDE_RO_ANALITICO'] });
      expect(r.linhas).toHaveLength(2786); expect(cmp.percentual).toBe(100);
      const bytes = preencherLayout(new Uint8Array(fi('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx')), [destino], { ROA:r.linhas });
      const raw = XLSX.read(bytes, { cellDates:false,cellNF:true });
      const datas = XLSX.read(bytes, { cellDates:true,cellNF:true });
      const cmpRelido = compararComGabarito(lerTabelaComChave(datas,'TXT_DOC'),gabarito,{ chave:'TXT_DOC',ignorar:['IDE_RO_ANALITICO'] });
      expect(cmpRelido.percentual).toBe(100);
      const audit = auditarTiposROA(raw.Sheets['ROA']!,destino.colunas,r.linhas.length,nome);
      expect(audit).toHaveLength(32); expect(audit.every(c => !c.colunaAusente)).toBe(true);
      for (const c of audit) expect(c.preenchidas+c.vazias).toBe(2786);
      const data = audit.find(c => c.campo === 'DT_LCMTO')!;
      expect(data.divergentes).toBe(0);
      const di = destino.colunas.findIndex(c => c.codigo === 'DT_LCMTO');
      for (let i=0;i<r.linhas.length;i++) {
        const c = datas.Sheets['ROA']![XLSX.utils.encode_cell({r:i+4,c:di})] as XLSX.CellObject | undefined;
        if (c?.v != null && c.v !== '') { expect(c.t).toBe('d'); expect(c.v).toBeInstanceOf(Date); }
      }
      for (const campo of ['FLG_PLPT','CD_PEDIDO','TXT_ITEMNF']) expect(audit.find(c => c.campo === campo)).toMatchObject({ corretas:2786,vazias:2786,preenchidas:0,divergentes:0,status:'OK' });
      if (versao===4) for (const campo of ['NR_TUC','COD_ITEM','CD_NG','CD_CA']) {
        const c = audit.find(c => c.campo===campo)!;
        expect(c.preenchidas).toBeGreaterThan(0); expect(c.divergentes).toBe(0); expect(c.corretas).toBe(c.preenchidas);
      }
      evidencia.celulas.push(...audit);
      evidencia.gabaritos.push({ versao:nome,antes:cmp.percentual,relido:cmpRelido.percentual,linhas:r.linhas.length });
      if (process.env['ROA_TIPOS_OUTPUT']) {
        const out=process.env['ROA_TIPOS_OUTPUT'];mkdirSync(out,{recursive:true});
        writeFileSync(join(out,`v${versao}-ROA-exportado.xlsx`),new Uint8Array(bytes));
      }
    }
    evidencia.dependencias.push(`SHA-256 gabarito oficial: ${createHash('sha256').update(fi('pacote/PARA/PARA_ROA_GABARITO.xlsx')).digest('hex')}. Nenhum esperado/gabarito convertido para obter igualdade.`);
    const md = relatorioTiposROAMarkdown(evidencia);
    expect(md).toContain('todas as 32 colunas'); expect(md).toContain('v4 não ativa');
    const wb = XLSX.read(relatorioTiposROAExcel(evidencia));
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Contrato 32 colunas']!)).toHaveLength(32);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Tipos das células']!)).toHaveLength(128);
    if (process.env['ROA_TIPOS_OUTPUT']) {
      const out=process.env['ROA_TIPOS_OUTPUT'];
      writeFileSync(join(out,'relatorio-tipos.json'),JSON.stringify(evidencia,null,2));
      writeFileSync(join(out,'definicao-v4.json'),JSON.stringify(v4,null,2));
      writeFileSync(join(out,'conformidade-roa-v4-tipos.md'),md);
      writeFileSync(join(out,'conformidade-roa-v4-tipos.xlsx'),relatorioTiposROAExcel(evidencia));
    }
    console.info('V4',JSON.stringify({ gabaritos:evidencia.gabaritos,tipos:evidencia.celulas.filter(c => c.divergentes || ['COD_ITEM','NR_TUC'].includes(c.campo)).map(c => ({versao:c.versao,campo:c.campo,corretas:c.corretas,preenchidas:c.preenchidas,divergentes:c.divergentes,espacos:c.espacos})) }));
  },60000);
});
