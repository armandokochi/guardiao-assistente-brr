import { describe, expect, it } from 'vitest';
import { extrairJsonTolerante, mesclarProposta, SAIDA_MAPEAMENTO, validarProposta, type FonteIA } from './validacao-proposta-ia';
const fontes: FonteIA[]=[{id:'f',colunas:['valor','id'],amostra:[]}];
const destino={aba:'ROA',titulo:'ROA',colunas:['A','B','C','D'].map(codigo=>({codigo,nome:codigo}))};
const juncao={base:'f',ligacoes:[]};
const direto=(codigo:string)=>({codigo,origem:{fonte:'f',coluna:'valor'}});
describe('Recuperação de JSON',()=>{
 it('remove cercas, texto externo e vírgulas finais sem alterar strings',()=>expect(extrairJsonTolerante('antes ```json\n{"a":"texto,} e \\\"{", "b":[1,],}\n``` depois')).toEqual({a:'texto,} e "{',b:[1]}));
 it('usa o primeiro objeto válido mesmo depois de um fragmento inválido',()=>expect(extrairJsonTolerante('nota {não JSON} resposta {"ok":true} fim')).toEqual({ok:true}));
 it('rejeita texto sem JSON sem executar código',()=>expect(()=>extrairJsonTolerante('alert(1)')).toThrow('fora do formato'));
});
describe('Validação isolada',()=>{
 it('aproveita campo válido mesmo com cálculo malformado, texto longo e origem inexistente',()=>{
  const r=validarProposta({juncao,mapa:[direto('A'),{...direto('B'),calculo:{operacao:'eval'}},{...direto('C'),justificativa:'x'.repeat(1001)},{codigo:'D',origem:{fonte:'f',coluna:'inexistente'}}]},destino,fontes);
  expect(r.validos.map(m=>m.codigo)).toEqual(['A']);expect(r.mapa.slice(1).every(m=>m.origem===null)).toBe(true);
  expect(r.erros).toEqual(expect.arrayContaining([expect.stringContaining('B: calculo'),expect.stringContaining('C: justificativa'),expect.stringContaining('D: origem')]));
  expect(r.erros.join(' ')).not.toContain('x'.repeat(1001));
 });
 it('retira null opcional do transporte e nunca aceita revisado vindo da IA',()=>{
  const r=validarProposta({juncao:{...juncao,filtros:null},mapa:[{...direto('A'),regra:null,tipoSaida:null,revisado:true},...['B','C','D'].map(codigo=>({codigo,origem:null}))]},destino,fontes);
  expect(r.validos).toHaveLength(4);expect(r.mapa[0]).toMatchObject({revisado:false,propostaIA:true});expect(r.erros).toEqual([]);
 });
 it('duplicado e ausente ficam pendentes, sem escolher arbitrariamente',()=>{
  const r=validarProposta({juncao,mapa:[direto('A'),direto('A'),direto('B')]},destino,fontes);
  expect(r.validos.map(m=>m.codigo)).toEqual(['B']);expect(r.erros.join(' ')).toMatch(/duplicado/);expect(r.erros.join(' ')).toMatch(/ausente/);
 });
 it('valida referências de passos, cálculos e chaves derivadas',()=>{
  const r=validarProposta({juncao:{...juncao,derivadas:[{fonte:'f',nome:'chave',partes:[{coluna:'id',digitos:5}]}]},mapa:[{codigo:'A',origem:{fonte:'f',coluna:'chave'}},{codigo:'B',origem:null,regra:{passos:[{tipo:'valor',de:{tipo:'coluna',fonte:'f',coluna:'ausente'}}]}},{codigo:'C',origem:null,calculo:{operacao:'soma',operandos:[{fonte:'f',coluna:'valor',agregacao:'soma',escopo:'ligacao',filtros:[{coluna:'ausente',valor:'x'}]}]}},{codigo:'D',origem:null}]},destino,fontes);
  expect(r.validos.map(m=>m.codigo)).toEqual(['A','D']);expect(r.erros.join(' ')).toContain('regra: fonte/coluna inexistente');
 });
 it('schema estruturado é fechado e todas as propriedades são obrigatórias no transporte',()=>{
  expect(SAIDA_MAPEAMENTO).toMatchObject({type:'object',additionalProperties:false,required:['juncao','mapa','observacoes']});
 });
 it('resposta inválida não apaga regra anterior e campos revisados nunca são substituídos',()=>{
  const anterior=[{...direto('A'),revisado:true},{...direto('B'),regra:{passos:[{tipo:'constante' as const,valor:'01'}]}}];
  expect(mesclarProposta(anterior,[{codigo:'A',origem:null},{codigo:'B',origem:null}])).toEqual(anterior);
 });
});
