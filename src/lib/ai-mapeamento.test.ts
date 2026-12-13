import { describe, expect, it, vi, beforeEach } from 'vitest';
const stream=vi.hoisted(()=>vi.fn());
vi.mock('@lovable.dev/ai-gateway',()=>({streamResponse:stream,GatewayError:class extends Error{}}));
import { perguntarIA } from './ai.server';
beforeEach(()=>stream.mockResolvedValue((async function*(){yield {type:'response.output_text.delta',delta:'{}'};})()));
describe('Contrato de IA por finalidade',()=>{
 it('mapeamento usa schema estrito, raciocínio alto, modelo existente e nenhum teto artificial',async()=>{
  await perguntarIA([{role:'user',content:'JSON'}],undefined,{type:'object'});
  expect(stream).toHaveBeenLastCalledWith(expect.objectContaining({model:'openai/gpt-6-astra',reasoning:{effort:'high'},text:{format:{type:'json_schema',name:'mapeamento',schema:{type:'object'},strict:true}}}));
  expect(stream.mock.lastCall?.[0]).not.toHaveProperty('max_output_tokens');expect(stream.mock.lastCall?.[0]).not.toHaveProperty('signal');
 });
 it('outras finalidades mantêm esforço baixo e sem schema',async()=>{
  await perguntarIA([{role:'user',content:'Texto'}]);
  expect(stream.mock.lastCall?.[0].reasoning).toEqual({effort:'low'});expect(stream.mock.lastCall?.[0]).not.toHaveProperty('text');
 });
});
