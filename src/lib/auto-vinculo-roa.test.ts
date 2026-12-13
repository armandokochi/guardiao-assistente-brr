import {describe,it,expect} from 'vitest';
import dados from '../test/fixtures/auto-vinculo-roa.json';
import {autoVincular} from './auto-vinculo';
import {consolidar,type Fonte} from './formatacao';
const fonte=(id:string,linhas:Fonte['linhas']):Fonte=>({id,arquivo:`${id}.xlsx`,aba:id,colunas:[...new Set(linhas.flatMap(l=>Object.keys(l)))],linhas});
describe('vínculo da origem-86 com recorte real',()=>{
 it('67 registros oficiais casam, zero faltantes; existência gera 1 nas 67 linhas',()=>{
  const movimento=fonte('movimento-obra-odi',dados.movimento),origem=fonte('origem-86',dados.origem);
  const destino={aba:'ROA',titulo:'ROA',colunas:[{codigo:'TXT_DOC',nome:'Documento'},{codigo:'CD_ODI',nome:'ODI'},{codigo:'FLG_INCOR_OE',nome:'Existência'}]};
  const r=autoVincular([origem,movimento],destino);
  expect(r.juncao.base).toBe(movimento.id);expect(r.relatorio.ligacoes[0]).toMatchObject({casadas:67,naoCasadas:0,cobertura:1,unica:true,criada:true});
  const mapa=r.mapa.map(m=>m.codigo==='FLG_INCOR_OE'?{...m,regra:{passos:[{tipo:'existencia' as const,em:{fonte:origem.id,coluna:'chave_auto_vinculo'},chave:{tipo:'coluna' as const,fonte:movimento.id,coluna:'chave_primaria'}}]}}:m);
  const out=consolidar([origem,movimento],r.juncao,mapa,destino);
  expect(out.linhas).toHaveLength(67);expect(out.linhas.filter(l=>l['FLG_INCOR_OE']===1)).toHaveLength(67);
 });
 it('não usa uma parcela da chave de lançamento como ligação mesmo se ela for única',()=>{
  const movimento=fonte('movimento-obra-odi',[{chave_primaria:'A',numlin_lct:1,codcps:'00'}]),origem=fonte('origem-86',[{numlin_lct:1}]);
  const r=autoVincular([origem,movimento],{aba:'ROA',titulo:'ROA',colunas:[{codigo:'CD_ODI',nome:'ODI'}]});expect(r.juncao.ligacoes).toEqual([]);
 });
});
