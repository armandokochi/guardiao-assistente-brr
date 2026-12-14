import {describe,it,expect} from 'vitest';
import {autoVincular,avaliarVolumeLote,verificarChavesLigacoes,LIMITE_AMOSTRA_VINCULO} from './auto-vinculo';
import type {Fonte} from './formatacao';
import type {AbaLayout} from './layout-aneel';
const destino:AbaLayout={aba:'ROA',titulo:'ROA',colunas:[{codigo:'QTD',nome:'QTD'},{codigo:'DESCRICAO',nome:'DESCRICAO'}]};
function fonte(id:string,linhas:Fonte['linhas']):Fonte{return {id,arquivo:`${id}.xlsx`,aba:id,colunas:[...new Set(linhas.flatMap(l=>Object.keys(l)))],linhas};}
const grande=(n:number)=>fonte('movimento',Array.from({length:n},(_,i)=>({chave_primaria:`K${i}`,cod_material:i%500,QTD:1})));
const materiais=fonte('materiais',Array.from({length:500},(_,i)=>({cod_material:i,DESCRICAO:`M${i}`})));

describe('vínculo automático por amostra',()=>{
 it('arquivo grande: estimativa por amostra e nunca "única confirmada"',()=>{
  const r=autoVincular([grande(LIMITE_AMOSTRA_VINCULO*2),materiais],destino);
  const b=r.relatorio.bases.find(x=>x.fonte==='movimento')!;
  expect(b.amostra).toEqual({lidas:50000,total:100000});
  expect(b.motivo).toContain('chave única na amostra; verificação completa na Prévia');
  expect(b.motivo).toContain('estimado por amostra de 50.000 de 100.000 linhas');
  expect(b.motivo).not.toMatch(/· chave única: /);
  const l=r.relatorio.ligacoes.find(x=>x.fonte==='materiais')!;
  expect(l.criada).toBe(true); expect(l.cobertura).toBe(1); // cobertura contra o conjunto completo da base
  expect(l.motivo).toContain('estimado por amostra');
 });
 it('arquivo pequeno: medição completa como antes, sem texto de amostra',()=>{
  const r=autoVincular([grande(2786),materiais],destino);
  const b=r.relatorio.bases.find(x=>x.fonte==='movimento')!;
  expect(b.amostra).toBeUndefined(); expect(b.motivo).toContain('chave única: chave_primaria');
  expect(r.relatorio.ligacoes.every(l=>!l.amostra&&!l.motivo.includes('amostra'))).toBe(true);
 });
 it('verificação completa acusa repetição fora da amostra',()=>{
  const f=fonte('busca',[...Array.from({length:120000},(_,i)=>({id:`A${i}`})),{id:'A7'}]);
  const [v]=verificarChavesLigacoes([f],{base:'x',ligacoes:[{fonte:'busca',chaveBase:'id',chaveFonte:'id'}]});
  expect(v).toMatchObject({linhas:120001,repetidas:1,vazias:0,exemplos:['A7']});
 });
 it('avisa antes de avançar quando o lote passa do limite seguro',()=>{
  const v=avaliarVolumeLote([{linhas:new Array(3_200_000)}]);
  expect(v.excede).toBe(true); expect(v.mensagem).toContain('~3,2 milhões de linhas'); expect(v.mensagem).toContain('processe o movimento por partes');
  expect(avaliarVolumeLote([{linhas:new Array(607_205)}]).excede).toBe(false);
 });
});
