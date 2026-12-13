import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import dados from './fixtures/roa-cenario-real.json';
import { lerFontes, type Fonte } from '@/lib/formatacao';
import { autoVincular } from '@/lib/auto-vinculo';
import { aplicarPerfil, reconhecer } from '@/lib/perfis';
import { NOME_PERFIL_ROA, PERFIL_ROA_PADRAO } from '@/lib/perfil-roa-padrao';

const destino = { aba: 'ROA', titulo: 'ROA', colunas: PERFIL_ROA_PADRAO.campos.map(m => ({codigo:m.codigo,nome:m.codigo})) };
async function carregar(recorte = false) {
  const todas: Fonte[] = [];
  for (const a of dados.arquivos) {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([a.cabecalhos, ...a.linhas]), a.aba);
    const buf = recorte ? XLSX.write(wb, {type:'array',bookType:'xlsx'}) as ArrayBuffer : Uint8Array.from(readFileSync(join(__dirname,'fixtures','pacote','DE',a.arquivo))).buffer;
    todas.push(...await lerFontes({name:a.arquivo,arrayBuffer:async()=>buf} as File));
  }
  return todas;
}
const dominios = [{id:'nat',nome:'Natureza x NG/CA'},{id:'um',nome:'Unidade de Medida'}];
describe('ROA com formas reais das extrações', () => {
  it('lê 85 e 58 cabeçalhos e preserva ambos os valores das colunas duplicadas', async () => {
    const fontes=await carregar(true), mov=fontes.find(f=>f.arquivo==='movimento-obra-odi.xlsx')!;
    expect(mov.colunas).toHaveLength(85);
    expect(fontes.find(f=>f.arquivo==='materiais.xlsx')?.colunas).toHaveLength(58);
    expect(mov.colunas).toEqual(expect.arrayContaining(['codreg_ano','codreg_ano__2','dschis_lct','dschis_lct__2']));
    const original=dados.arquivos[0]!;
    for(const nome of ['codreg_ano','dschis_lct']) {
      const indices=original.cabecalhos.flatMap((c,i)=>c===nome?[i]:[]);
      expect(indices).toHaveLength(2);
      expect(mov.linhas[0]?.[nome]).toEqual(original.linhas[0]?.[indices[0]!]);
      expect(mov.linhas[0]?.[`${nome}__2`]).toEqual(original.linhas[0]?.[indices[1]!]);
    }
  });
  it('escolhe movimento mesmo com origem-65 enviada primeiro, sem depender da ordem',async()=>{
    const fontes=await carregar(), origem=fontes.find(f=>f.arquivo==='origem-65.xlsx')!;
    for(const fs of [[origem,...fontes.filter(f=>f!==origem)],[...fontes].reverse()]) {
      const r=autoVincular(fs,destino);
      expect(r.juncao.base).toBe(fontes.find(f=>f.arquivo==='movimento-obra-odi.xlsx')?.id);
    }
  });
  it('reconhece ROA · padrão com quatro arquivos e origem-51 vazia; aplica 32 propostas sem revisar',async()=>{
    const fontes=await carregar(), rec=reconhecer(PERFIL_ROA_PADRAO,fontes,['origem-51.xlsx']);
    expect(fontes).toHaveLength(4);expect(rec.reconhecido).toBe(true);expect(rec.faltas).toEqual([]);
    expect(rec.arquivos.find(a=>a.chave==='origem-51')).toMatchObject({vazio:true,papel:'ignorado',arquivo:'origem-51.xlsx'});
    const ap=aplicarPerfil(NOME_PERFIL_ROA,PERFIL_ROA_PADRAO,rec,fontes,destino,dominios);
    expect(ap.configurados).toBe(32);expect(ap.faltas).toEqual([]);
    expect(ap.mapa.every(m=>m.propostaPerfil&&m.revisado===false)).toBe(true);
  });
  it('informa precisamente arquivo ausente e coluna ausente, sem inventar o vínculo',async()=>{
    const fontes=(await carregar()).filter(f=>f.arquivo!=='origem-86.xlsx').map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,colunas:f.colunas.filter(c=>c!=='vallct_lct')}:f);
    const rec=reconhecer(PERFIL_ROA_PADRAO,fontes,['origem-51.xlsx']);
    expect(rec.reconhecido).toBe(false);
    expect(rec.faltas).toEqual(['falta a coluna vallct_lct no arquivo movimento-obra-odi.xlsx','falta o arquivo origem-86 (existência)']);
    const ap=aplicarPerfil(NOME_PERFIL_ROA,PERFIL_ROA_PADRAO,rec,fontes,destino,dominios);
    expect(ap.mapa.find(m=>m.codigo==='VL_TOT')?.regra).toBeUndefined();
    expect(ap.mapa.find(m=>m.codigo==='FLG_INCOR_OE')?.regra).toBeUndefined();
  });
  it('liga exatamente os campos de confiança alta esperados e as 67 chaves reais da origem-86 sem IA',async()=>{
    const fontes=await carregar(),r=autoVincular(fontes,destino);
    const esperados=['CD_ODI','CD_CLS_CUSTO','TXT_DOC','NR_TI','NR_TUC','NR_A2','NR_A3','NR_A4','NR_A5','NR_A6','TXT_NOM_FORN','NR_SERIENF','CNPJ_FORN','DESCRICAO','Cod_UAR'];
    expect(r.relatorio.campos.filter(c=>c.confianca==='alta'&&c.situacao==='Ligado').map(c=>c.codigo)).toEqual(esperados);
    expect(r.relatorio.ligacoes.find(l=>l.fonte===fontes.find(f=>f.arquivo==='origem-86.xlsx')?.id)).toMatchObject({casadas:67,naoCasadas:0,cobertura:1,unica:true,criada:true});
    expect(r.mapa.filter(m=>m.origem).every(m=>m.revisado===false&&!m.propostaIA)).toBe(true);
  });
});
