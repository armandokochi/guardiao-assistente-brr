import { describe, expect, it, vi } from 'vitest';
import { fontesDoLote, sugerirEmLotes } from './sugestao-mapeamento.server';
import { type FonteIA } from './validacao-proposta-ia';
import amostras from '../test/fixtures/roa-amostra-ia.json';
const fontes: FonteIA[]=[{id:'f',colunas:['VALOR'],amostra:[{VALOR:1},{VALOR:2},{VALOR:3}]}];
const destino=(n:number)=>({aba:'ROA',titulo:'ROA',colunas:Array.from({length:n},(_,i)=>({codigo:`C${i}`,nome:'Valor'}))});
const resposta=(codigos:string[])=>JSON.stringify({juncao:{base:'f',ligacoes:[]},mapa:codigos.map(codigo=>({codigo,origem:{fonte:'f',coluna:'VALOR'}})),observacoes:''});
describe('Sugestões em lotes',()=>{
 it('corrige somente o inválido, mantendo o campo recuperado',async()=>{
  const chamar=vi.fn().mockResolvedValueOnce(JSON.stringify({juncao:{base:'f',ligacoes:[]},mapa:[{codigo:'C0',origem:{fonte:'f',coluna:'VALOR'}},{codigo:'C1',origem:null,calculo:{operacao:'eval'}}]})).mockResolvedValueOnce(resposta(['C1']));
  const registrar=vi.fn(async()=>{});const r=await sugerirEmLotes({destino:destino(2),fontes,contexto:'',chamar,registrar});
  expect(chamar).toHaveBeenCalledTimes(2);expect(chamar.mock.calls[1]![0]).toContain('Conserte somente estes campos: C1');expect(r.diagnostico?.recuperados).toBe(2);expect(registrar).toHaveBeenCalledTimes(2);
 });
 it('corrige ligação inválida sem perder os campos já válidos',async()=>{
  const chamar=vi.fn().mockResolvedValueOnce(JSON.stringify({juncao:{base:'ausente',ligacoes:[]},mapa:[{codigo:'C0',origem:{fonte:'f',coluna:'VALOR'}}]})).mockResolvedValueOnce(resposta([]));
  const r=await sugerirEmLotes({destino:destino(1),fontes,contexto:'',chamar,registrar:async()=>{}});
  expect(chamar).toHaveBeenCalledTimes(2);expect(chamar.mock.calls[1]![0]).toContain('corrija somente a ligação');expect(r.juncao.base).toBe('f');expect(r.diagnostico?.recuperados).toBe(1);
 });
 it('limita a duas correções para JSON ilegível e lista todos os pendentes',async()=>{
  const chamar=vi.fn(async()=> 'não JSON');const r=await sugerirEmLotes({destino:destino(2),fontes,contexto:'',chamar,registrar:async()=>{}});
  expect(chamar).toHaveBeenCalledTimes(3);expect(r.diagnostico?.pendentes).toBe(2);expect(r.mapa.every(m=>m.justificativa?.includes('Pendente'))).toBe(true);
 });
 it.each(['Tempo esgotado na IA','Créditos de IA esgotados','Falha na IA (network_error)'])('não repete resultado incerto ou permanente: %s',async mensagem=>{
  const chamar=vi.fn(async()=>{throw new Error(mensagem)});const r=await sugerirEmLotes({destino:destino(1),fontes,contexto:'',chamar,registrar:async()=>{}});
  expect(chamar).toHaveBeenCalledTimes(1);expect(r.diagnostico?.falha).toBe(mensagem);
 });
 it('não consulta lotes restantes após falha e mantém lotes em voo',async()=>{
  const chamar=vi.fn().mockResolvedValueOnce(resposta(Array.from({length:8},(_,i)=>`C${i}`))).mockRejectedValueOnce(new Error('Créditos de IA esgotados'));
  const r=await sugerirEmLotes({destino:destino(25),fontes,contexto:'',chamar,registrar:async()=>{}});
  expect(chamar).toHaveBeenCalledTimes(2);expect(r.diagnostico?.recuperados).toBe(8);expect(r.mapa).toHaveLength(25);
 });
 it('limita simultaneidade a duas e mantém a ordem dos campos',async()=>{
  let ativos=0,max=0;
  const chamar=vi.fn(async(p:string)=>{ativos++;max=Math.max(max,ativos);await Promise.resolve();ativos--;const campos=[...p.matchAll(/"codigo":"(C\d+)"/g)].map(m=>m[1]!);return resposta(campos)});
  const r=await sugerirEmLotes({destino:destino(25),fontes,contexto:'',chamar,registrar:async()=>{}});
  expect(max).toBe(2);expect(chamar).toHaveBeenCalledTimes(4);expect(r.mapa.map(m=>m.codigo)).toEqual(destino(25).colunas.map(c=>c.codigo));
 });
 it('quatro arquivos reais: recupera os válidos e lista os inválidos em vez de rejeitar tudo',async()=>{
  const f=amostras[0]!;const coluna=f.colunas[0]!;
  const chamar=vi.fn(async()=>JSON.stringify({juncao:{base:f.id,ligacoes:[]},mapa:[{codigo:'C0',origem:{fonte:f.id,coluna}},{codigo:'C1',origem:{fonte:f.id,coluna:'inexistente'}}]}));
  const r=await sugerirEmLotes({destino:destino(2),fontes:amostras,contexto:'',chamar,registrar:async()=>{}});
  expect(amostras).toHaveLength(4);expect(r.diagnostico?.recuperados).toBe(1);expect(r.diagnostico?.pendentes).toBe(1);expect(r.mapa[1]?.justificativa).toContain('fonte/coluna inexistente');
 });
 it('não-JSON concluído é corrigido na tentativa seguinte e registra ambas as respostas',async()=>{
  const chamar=vi.fn().mockResolvedValueOnce('Resposta sem JSON.').mockResolvedValueOnce(resposta(['C0','C1']));
  const registrar=vi.fn(async()=>{});
  const r=await sugerirEmLotes({destino:destino(2),fontes,contexto:'',chamar,registrar});
  expect(chamar).toHaveBeenCalledTimes(2);expect(registrar).toHaveBeenCalledTimes(2);
  expect(r.diagnostico?.recuperados).toBe(2);expect(r.diagnostico?.pendentes).toBe(0);
  expect(r.mapa.map(m=>m.origem)).toEqual([{fonte:'f',coluna:'VALOR'},{fonte:'f',coluna:'VALOR'}]);
 });
 it('uma proposta inválida conserva os três campos reais válidos e deixa só o inválido pendente',async()=>{
  const f=amostras[0]!;
  const d={aba:'ROA',titulo:'ROA',colunas:['CD_ODI','NR_TUC','DESCRICAO','CNPJ_FORN'].map(codigo=>({codigo,nome:codigo}))};
  const chamar=vi.fn(async()=>JSON.stringify({juncao:{base:f.id,ligacoes:[]},mapa:[
    {codigo:'CD_ODI',origem:{fonte:f.id,coluna:'codcps'}},
    {codigo:'NR_TUC',origem:{fonte:f.id,coluna:'tuc'}},
    {codigo:'DESCRICAO',origem:{fonte:f.id,coluna:'dschis_lct'}},
    {codigo:'CNPJ_FORN',origem:{fonte:f.id,coluna:'coluna_inexistente'}}]}));
  const r=await sugerirEmLotes({destino:d,fontes:amostras,contexto:'',chamar,registrar:async()=>{}});
  expect(r.diagnostico?.recuperados).toBe(3);expect(r.diagnostico?.pendentes).toBe(1);
  expect(r.mapa.slice(0,3).map(m=>m.origem?.coluna)).toEqual(['codcps','tuc','dschis_lct']);
  expect(r.mapa[3]).toMatchObject({origem:null});expect(r.mapa[3]?.justificativa).toContain('Pendente');
  expect(r.mapa.every(m=>m.revisado===false)).toBe(true);
 });
 it('limita amostra a duas linhas e não envia colunas sem relação',()=>{
  const r=fontesDoLote([{...fontes[0]!,colunas:['VALOR','SEGREDO'],amostra:[{VALOR:1,SEGREDO:'não enviar'},{VALOR:2},{VALOR:3}]}],destino(1));
  expect(r[0]?.amostra).toHaveLength(2);expect(JSON.stringify(r)).not.toContain('SEGREDO');
 });
});
