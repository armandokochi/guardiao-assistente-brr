import {describe,it,expect} from 'vitest';
import * as XLSX from 'xlsx';
import {autoVincular,medirLigacao} from './auto-vinculo';
import {normalizarNome,nomesCabecalho,tokensNome,SINONIMOS_ROA} from './sinonimos-vinculo';
import {consolidar,lerFontes,type Fonte} from './formatacao';
import type {AbaLayout} from './layout-aneel';
const destino:AbaLayout={aba:'ROA',titulo:'ROA',colunas:Object.keys(SINONIMOS_ROA).map(codigo=>({codigo,nome:codigo}))};
function fonte(id:string,linhas:Fonte['linhas']):Fonte{return {id,arquivo:`${id}.xlsx`,aba:id,colunas:[...new Set(linhas.flatMap(l=>Object.keys(l)))],linhas};}
const movimento=fonte('movimento-obra-odi',[{chave_primaria:'02026-00009-00086-0000000001-00001-00001',codcps:'001',codarea_lct:12,numtip_ist:1,tuc:190,nomecdr:'Empresa',doccdr:'01234567000199',dschis_lct:'Rede',uar:2,cod_material:10},{chave_primaria:'02026-00009-00020-0000000002-00001-00001',codcps:'002',codarea_lct:13,numtip_ist:2,tuc:191,nomecdr:null,doccdr:null,dschis_lct:'Obra',uar:3,cod_material:11}]);
describe('vínculo automático sem IA',()=>{
 it('pontua base sem depender da ordem e liga todos os sinônimos fornecidos, sem revisão',()=>{
  const apoio=fonte('origem-65',[{codarea_lct:12,dschis_lct:'Apoio'}]);
  for(const fs of [[apoio,movimento],[movimento,apoio]]){const r=autoVincular(fs,destino);expect(r.juncao.base).toBe(movimento.id);expect(r.mapa.every(m=>m.origem?.fonte===movimento.id&&m.revisado===false)).toBe(true);expect(r.relatorio.campos.every(c=>c.confianca==='alta')).toBe(true);}
 });
 it('preserva regras, revisados, base, filtros e ligações existentes',()=>{
  const regra={codigo:'CD_ODI',origem:null,revisado:true,regra:{passos:[{tipo:'constante' as const,valor:'00'}]}};
  const juncao={base:'origem-65',ligacoes:[{fonte:movimento.id,chaveBase:'codcps',chaveFonte:'codcps'}],filtros:[{coluna:'codcps',operador:'preenchido' as const}]};
  const apoio=fonte('origem-65',[{codcps:'001'}]);const r=autoVincular([apoio,movimento],destino,{juncao,mapa:[regra]});expect(r.mapa[0]).toEqual(regra);expect(r.juncao).toMatchObject(juncao);expect(r.relatorio.baseSugerida).toBe(movimento.id);
 });
 it('nome equivalente sem acentos/prefixos e compatibilidade não inventam valores',()=>{
  const f=fonte('dados',[{descricao:'Rede',valor_total:'10,25',DT:'2026-09-25',cnpj:'01234567000199'}]);
  const d:AbaLayout={aba:'AIS',titulo:'AIS',colunas:[{codigo:'TXT_DESCRICAO',nome:'Descrição'},{codigo:'VL_TOTAL',nome:'Valor total',tipo:'decimal'},{codigo:'DT',nome:'Data',tipo:'data'},{codigo:'CNPJ',nome:'CNPJ'}]};
  const r=autoVincular([f],d);expect(r.mapa.map(m=>m.origem?.coluna)).toEqual(['descricao','valor_total','DT','cnpj']);
  const out=consolidar([f],r.juncao,r.mapa,d);expect(out.linhas[0]?.['CNPJ']).toBe('01234567000199');expect(out.linhas[0]?.['VL_TOTAL']).toBe(10.25);expect(typeof out.linhas[0]?.['DT']).toBe('number');
 });
 it('normalização de prefixos e sufixos técnicos liga nomes equivalentes sem alterar o valor',()=>{const f=fonte('dados',[{ODI:'001',a2:'00',VALOR_TOTAL:10}]);const r=autoVincular([f],{aba:'AIS',titulo:'AIS',colunas:[{codigo:'CD_ODI',nome:'Obra'},{codigo:'NR_A2',nome:'Atributo'},{codigo:'VL_TOTAL',nome:'Montante',tipo:'decimal'}]});expect(r.mapa.map(m=>m.origem?.coluna)).toEqual(['ODI','a2','VALOR_TOTAL']);expect(r.mapa.every(m=>m.revisado===false)).toBe(true);});
 it('conteúdo incompatível e nome aproximado ficam em atenção sem origem aplicada',()=>{
  const f=fonte('dados',[{Valor:'texto livre',descricao_bem:'Rede'}]);const d={aba:'AIS',titulo:'AIS',colunas:[{codigo:'VL_X',nome:'Valor',tipo:'decimal' as const},{codigo:'TXT_X',nome:'Descrição de bem patrimonial'}]};
  const r=autoVincular([f],d);expect(r.mapa.every(m=>m.origem===null)).toBe(true);expect(r.relatorio.campos[1]?.confianca).toBe('media');expect(r.relatorio.campos[1]?.situacao).toBe('Atenção');
 });
 it('duplicados escolhem conteúdo preenchido e deixam ambiguidades para revisão',()=>{
  const f=fonte('dados',[{dschis_lct:null,dschis_lct__2:'Rede',codreg_ano:'2026',codreg_ano__2:'926'}]);const r=autoVincular([f],{...destino,colunas:[...destino.colunas,{codigo:'ANO',nome:'codreg_ano'}]});expect(r.mapa.find(m=>m.codigo==='DESCRICAO')?.origem?.coluna).toBe('dschis_lct__2');expect(r.mapa.find(m=>m.codigo==='ANO')?.origem).toBeNull();
 });
 it('deriva chave da origem-86 e liga materiais por codmat, com contagem de ambos os lados',()=>{
  const origem=fonte('origem-86',[{anoctz_lct:2026,mesctz_lct:9,codorg_lct_lct:86,numflc_lct:1,numfol_lct:1,numlin_lct:1}]);const mat=fonte('materiais',[{codmat:10,descricao:'A'},{codmat:11,descricao:'B'}]);const r=autoVincular([origem,mat,movimento],destino);
  expect(r.juncao.ligacoes).toHaveLength(2);expect(r.juncao.derivadas?.[0]?.partes).toContainEqual({coluna:'numflc_lct',digitos:10});expect(r.relatorio.ligacoes.find(l=>l.fonte===origem.id)).toMatchObject({casadas:1,naoCasadas:0,casadasBase:1,naoCasadasBase:1,cobertura:1,criada:true});
  const d={...destino,colunas:[{codigo:'TXT_DOC',nome:'Documento'},{codigo:'FLG',nome:'Existência'}]};const out=consolidar([origem,mat,movimento],r.juncao,[{codigo:'TXT_DOC',origem:{fonte:movimento.id,coluna:'chave_primaria'}},{codigo:'FLG',origem:null,regra:{passos:[{tipo:'existencia',em:{fonte:origem.id,coluna:'chave_auto_vinculo'},chave:{tipo:'coluna',fonte:movimento.id,coluna:'chave_primaria'}}]}}],d);expect(out.resumoLigacoes.find(l=>l.fonte===origem.id)?.casadas).toBe(1);expect(out.linhas.map(l=>l['FLG'])).toEqual([1,0]);
 });
 it('exige 90% dos registros da busca e unicidade, nunca 90% da base',()=>{
  expect(medirLigacao('f','id','id',['1','2','3'],['1']).criada).toBe(true);expect(medirLigacao('f','id','id',['1'],['1','1']).criada).toBe(false);expect(medirLigacao('f','id','id',['1'],['1','2']).criada).toBe(false);expect(medirLigacao('f','id','id',['1'],['1','']).criada).toBe(false);
  expect(medirLigacao('f','id','id',Array.from({length:9},(_,i)=>String(i)),Array.from({length:10},(_,i)=>String(i))).criada).toBe(true);
 });
 it('arquivos vazios e não utilizados não bloqueiam, e sem fonte não inventa base',()=>{
  const vazio=fonte('origem-51',[]),outro=fonte('origem-52',[{sem_relacao:'A'}]);const r=autoVincular([vazio,outro,movimento],destino);expect(r.relatorio.naoUsadas).toEqual([vazio.id,outro.id]);expect(autoVincular([],destino).juncao.base).toBe('');
 });
 it('troca explícita da base prevalece sobre a pontuação sem apagar configuração',()=>{const apoio=fonte('apoio',[{codcps:'001'}]);const r=autoVincular([apoio,movimento],destino,undefined,0.9,apoio.id);expect(r.juncao.base).toBe(apoio.id);expect(r.relatorio.baseSugerida).toBe(movimento.id);});
 it('segunda execução não altera campos já vinculados nem duplica ligações',()=>{
  const mat=fonte('materiais',[{codmat:10},{codmat:11}]);const a=autoVincular([mat,movimento],destino),b=autoVincular([mat,movimento],destino,a);expect(b.mapa).toEqual(a.mapa);expect(b.juncao).toEqual(a.juncao);
 });
 it('pontua movimento com 42.135 linhas sem depender do nome do arquivo',()=>{
  const f=fonte('arquivo-renomeado',Array.from({length:42135},(_,i)=>({...movimento.linhas[0],chave_primaria:String(i)})));const r=autoVincular([fonte('origem-65',[{codarea_lct:12}]),f],destino);expect(r.juncao.base).toBe(f.id);expect(r.relatorio.bases[0]?.registros).toBe(42135);
 });
});
describe('cabeçalhos duplicados',()=>{
 it('normaliza nomes e tokens, sem acentos e com sufixos reconhecidos',()=>{expect(normalizarNome('Descrição__2')).toBe('descricao');expect(tokensNome('CD_Descricao_lct')).toEqual(['descricao']);});
 it('gera sufixos sem perder cabeçalho oficial com nome reservado',()=>{expect(nomesCabecalho(['nome','nome','nome__2','nome'])).toEqual(['nome','nome__3','nome__2','nome__4']);});
 it('lê XLSX duplicado sem perder valores nem zeros à esquerda',async()=>{const w=XLSX.utils.book_new();XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet([['dschis_lct','dschis_lct','atributo'],['Texto','Outro','00']]),'dados');const buf=XLSX.write(w,{type:'array',bookType:'xlsx'}) as ArrayBuffer;const [f]=await lerFontes({name:'dados.xlsx',arrayBuffer:async()=>buf} as File);expect(f?.colunas).toEqual(['dschis_lct','dschis_lct__2','atributo']);expect(f?.linhas[0]).toEqual({dschis_lct:'Texto',dschis_lct__2:'Outro',atributo:'00'});});
});
