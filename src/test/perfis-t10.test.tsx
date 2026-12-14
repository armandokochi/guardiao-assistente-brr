import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import origem from './fixtures/conformidade-roa-perfil-cloud-origem.json';
import { ativacaoT10Permitida, compararPerfis, definicaoPerfilSchema, selecionarT10Schema, validacaoT10Schema, type Perfil, type VersaoPerfil } from '@/lib/perfis';
import { criarDefinicaoT10 } from '@/lib/perfil-roa-padrao';
import { ControleVersaoT10 } from '@/components/PerfisConfiguracao';
import { criarRascunhoT10, selecionarVersaoT10, gravarPerfil } from '@/lib/perfis.server';
import { gravarTabelaDominio } from '@/lib/dominios.server';

const estado=vi.hoisted(()=>({autor:true,origem:null as unknown,historico:[] as unknown[],insercoes:[] as unknown[],report:{} as unknown,rpc:vi.fn(),selecionar:vi.fn(),criar:vi.fn(),updates:vi.fn()}));
vi.mock('@/lib/configuracao-de-para.server',()=>({exigirEquipe:vi.fn(async()=>{if(!estado.autor)throw new Error('Acesso restrito à equipe interna.');return {userId:'equipe-verificada',displayName:'Equipe de teste'};})}));
vi.mock('@/test/fixtures/conformidade-roa-relatorio-t10.json',()=>({get default(){return estado.report;}}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:estado.rpc,from:(tabela:string)=>{
  let single=false;
  const q={select:()=>q,eq:()=>q,in:()=>q,order:()=>q,limit:()=>q,single:()=>{single=true;return q;},maybeSingle:()=>{single=true;return q;},insert:(r:unknown)=>{estado.insercoes.push({tabela,r});return Promise.resolve({error:null});},update:estado.updates,then:(resolve:(x:unknown)=>void)=>resolve({data:tabela==='perfis_configuracao_ativacoes'?[]:tabela==='perfis_configuracao'&&single?estado.origem:estado.historico,error:null})};return q;
}}}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(f:unknown)=>f}));
vi.mock('@/lib/perfis.functions',()=>({listarPerfis:vi.fn(),listarVersoesPerfil:vi.fn(),salvarPerfil:vi.fn(),criarVersaoT10:estado.criar,selecionarVersaoPerfilT10:estado.selecionar}));

const d=definicaoPerfilSchema.parse(origem.definicao),t10=criarDefinicaoT10(d);
const evidencia=validacaoT10Schema.parse(JSON.parse(readFileSync(`${__dirname}/fixtures/conformidade-roa-relatorio-t10.json`,'utf8')));
const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(definicaoPerfilSchema.parse(x))).digest('hex');
const validacao=()=>validacaoT10Schema.parse({...evidencia,suiteVerde:true,origemHash:hash(d),t10Hash:hash(t10)});
const perfil:Perfil={id:origem.id,nome:origem.nome,aba:'ROA',layoutNome:d.layoutNome,versao:1,definicao:d,atualizadoPor:'Área de negócio',motivo:'Origem intacta',updatedAt:'2026-12-13T00:00:00Z'};
const v1:VersaoPerfil={versao:1,criadoPor:'Área de negócio',motivo:'Original',criadoEm:perfil.updatedAt,definicao:d,estado:'historica',origemVersao:null,validacao:null};
const v2=():VersaoPerfil=>({versao:2,criadoPor:'Equipe',motivo:'Correção T10: tabelas de domínio',criadoEm:perfil.updatedAt,definicao:t10,estado:'rascunho_t10',origemVersao:1,validacao:validacao()});
function mostrar(p=perfil,vs=[v2(),v1]){const qc=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={qc}><ControleVersaoT10 perfil={p} versoes={vs}/></QueryClientProvider>);}
beforeEach(()=>{vi.stubGlobal('crypto',webcrypto);estado.autor=true;estado.origem={id:perfil.id,nome:perfil.nome,aba:perfil.aba,layout_nome:d.layoutNome,versao:1,definicao:d,atualizado_por:'Área',motivo:'Original',updated_at:perfil.updatedAt};estado.historico=[{versao:1,estado:'historica',origem_versao:null,definicao:d}];estado.insercoes=[];estado.report=validacao();estado.rpc.mockReset();estado.updates.mockReset();estado.criar.mockReset();estado.selecionar.mockReset();});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe('Versão T10 não ativa e confirmação explícita',()=>{
  it('cria somente histórico com origem, autor e validação, sem substituir o perfil',async()=>{
    const anterior=structuredClone(estado.origem);
    await expect(criarRascunhoT10({perfilId:perfil.id,versaoAnterior:1})).resolves.toEqual({versao:2,estado:'rascunho_t10'});
    expect(estado.origem).toEqual(anterior);expect(estado.updates).not.toHaveBeenCalled();expect(estado.rpc).not.toHaveBeenCalled();
    expect(estado.insercoes).toHaveLength(1);expect(estado.insercoes[0]).toMatchObject({tabela:'perfis_configuracao_versoes',r:{versao:2,origem_versao:1,estado:'rascunho_t10',criado_por:'Equipe de teste',motivo:expect.stringContaining('Correção T10')}});
    expect(compararPerfis(d,t10).map(x=>x.item)).toEqual(['CD_NG','CD_CA','UNIDADE']);
  });
  it('não cria rascunho sem identidade verificada',async()=>{estado.autor=false;await expect(criarRascunhoT10({perfilId:perfil.id,versaoAnterior:1})).rejects.toThrow('Acesso restrito');expect(estado.insercoes).toEqual([]);});
  it('recusa origem alterada ou relatório de outra definição antes de qualquer escrita',async()=>{
    await expect(criarRascunhoT10({perfilId:perfil.id,versaoAnterior:3})).rejects.toThrow('origem mudou');
    estado.report={...validacao(),t10Hash:'outro'};
    await expect(criarRascunhoT10({perfilId:perfil.id,versaoAnterior:1})).rejects.toThrow('não tem suíte completa');expect(estado.insercoes).toEqual([]);
  });
  it('não ativa por criação repetida nem por salvar configuração sobre o perfil controlado',async()=>{
    estado.historico=[{versao:2,estado:'rascunho_t10',origem_versao:1,definicao:t10}];
    await expect(criarRascunhoT10({perfilId:perfil.id,versaoAnterior:1})).resolves.toMatchObject({versao:2});expect(estado.insercoes).toEqual([]);
    await expect(gravarPerfil({id:perfil.id,nome:perfil.nome,versaoAnterior:1,motivo:'Outro mapa',definicao:d})).rejects.toThrow('versão T10 controlada');
    expect(estado.updates).not.toHaveBeenCalled();expect(estado.rpc).not.toHaveBeenCalled();
  });
  it('a ativação exige confirmação, origem vigente e testes/gabaritos verdes',async()=>{
    expect(selecionarT10Schema.safeParse({perfilId:perfil.id,versaoAnterior:1,destino:2,retorno:false,confirmado:false}).success).toBe(false);
    await expect(selecionarVersaoT10({perfilId:perfil.id,versaoAnterior:1,destino:2,retorno:false,confirmado:false})).rejects.toThrow();expect(estado.rpc).not.toHaveBeenCalled();
    expect(ativacaoT10Permitida(1,v2())).toBe(true);expect(ativacaoT10Permitida(3,v2())).toBe(false);
    expect(ativacaoT10Permitida(1,{...v2(),validacao:{...validacao(),suiteVerde:false}})).toBe(false);
    expect(ativacaoT10Permitida(1,{...v2(),validacao:{...validacao(),gabaritos:[{perfil:'T10',percentual:99,relido:100,linhas:2786}]}})).toBe(false);
  });
  it('a comparação não ativa e cancelar a confirmação conserva a versão atual',()=>{
    mostrar();expect(screen.getByText(/Não ativa \(rascunho T10\)/)).toBeVisible();expect(screen.getByRole('region',{name:'Comparação T10 com a origem'})).toBeVisible();
    expect(screen.getByRole('region',{name:'Resultados dos testes T10'})).toBeVisible();expect(estado.selecionar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Ativar versão T10'}));
    expect(screen.getByRole('button',{name:'Confirmar mudança de versão'})).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox',{name:'Confirmo explicitamente esta mudança de versão'}));expect(screen.getByRole('button',{name:'Confirmar mudança de versão'})).toBeEnabled();
    fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));expect(estado.selecionar).not.toHaveBeenCalled();
  });
  it('apresenta retorno à origem somente depois de ativação e não o executa ao renderizar',()=>{
    const v={...v2(),estado:'aprovada_t10'};mostrar({...perfil,versao:2,definicao:t10},[v,v1]);
    expect(screen.getByRole('button',{name:'Voltar para a versão anterior'})).toBeEnabled();expect(screen.queryByRole('button',{name:'Ativar versão T10'})).not.toBeInTheDocument();expect(estado.selecionar).not.toHaveBeenCalled();
  });
});

it('retorno confirmado precisa da origem T10 e não executa RPC para versão arbitrária',async()=>{
  estado.historico=[{versao:2,estado:'aprovada_t10',origem_versao:1,validacao:validacao()},{versao:3,estado:'historica',origem_versao:null,validacao:null}];
  await expect(selecionarVersaoT10({perfilId:perfil.id,versaoAnterior:2,destino:3,retorno:true,confirmado:true})).rejects.toThrow('não permitido');
  expect(estado.rpc).not.toHaveBeenCalled();expect(estado.updates).not.toHaveBeenCalled();
});

it('editar uma linha de domínio cria nova versão no histórico sem apagar a anterior',async()=>{
  const id='213e5fab-15f2-4478-abeb-eadc60668799';
  const original={versao:1,linhas:[{valores:{CODNTZ_LCT:'2184',CD_NG:'4'},status:'validado' as const}]};
  const linhas=[{valores:{CODNTZ_LCT:'2184',CD_NG:'3'},status:'validado' as const}];
  estado.historico=[structuredClone(original)];
  const resultado={id,nome:'Natureza x NG/CA',descricao:'',colunas_chave:['CODNTZ_LCT'],colunas_resultado:['CD_NG'],linhas,versao:2,atualizado_por:'Equipe de teste',motivo:'Correção de linha aprovada',updated_at:'2026-12-13T00:00:00Z'};
  estado.updates.mockImplementation(()=>{const q={eq:()=>q,select:()=>q,maybeSingle:()=>Promise.resolve({data:resultado,error:null})};return q;});
  await expect(gravarTabelaDominio({id,nome:resultado.nome,descricao:'',colunasChave:['CODNTZ_LCT'],colunasResultado:['CD_NG'],linhas,versaoAnterior:1,motivo:resultado.motivo})).resolves.toMatchObject({versao:2,linhas});
  expect(estado.historico).toEqual([original]);
  expect(estado.insercoes).toEqual([{tabela:'tabelas_dominio_versoes',r:expect.objectContaining({tabela_id:id,versao:2,linhas,motivo:resultado.motivo,criado_por:'Equipe de teste'})}]);
});

it('conflito de versão da tabela mantém as edições e não cria histórico falso',async()=>{
  estado.updates.mockImplementation(()=>{const q={eq:()=>q,select:()=>q,maybeSingle:()=>Promise.resolve({data:null,error:null})};return q;});
  await expect(gravarTabelaDominio({id:'213e5fab-15f2-4478-abeb-eadc60668799',nome:'Natureza x NG/CA',descricao:'',colunasChave:['N'],colunasResultado:['NG'],linhas:[{valores:{N:1,NG:3},status:'validado'}],versaoAnterior:1,motivo:'Nova versão'})).rejects.toThrow('alterada por outra pessoa');
  expect(estado.insercoes).toEqual([]);
});
