import {describe,it,expect,vi,afterEach} from 'vitest';
const {user,from,lerFrentes,query}=vi.hoisted(()=>{const query={select:vi.fn(),eq:vi.fn(),order:vi.fn(),limit:vi.fn(),single:vi.fn(),maybeSingle:vi.fn(),insert:vi.fn(),upsert:vi.fn()};return {user:vi.fn(),from:vi.fn(()=>query),lerFrentes:vi.fn(),query}});
vi.mock('./auth.server',()=>({getSessionUser:user}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from}}));
vi.mock('./configuracao-administrativa.server',()=>({exigirAbaHabilitada:vi.fn(async()=>({}))}));
vi.mock('./formatacao.server',()=>({lerFrentesModelo:lerFrentes}));
import {salvarConfiguracao,registrarCampos,pesquisarReferencia} from './configuracao-de-para.server';
const data={layoutId:'00000000-0000-4000-8000-000000000001',distribuidora:'Empresa',aba:'AIS',frente:0,nome:'Principal',juncao:{base:'arquivo › bens',ligacoes:[]},mapa:[{codigo:'C',origem:{fonte:'ausente',coluna:'VALOR'}}],referencias:[],versaoAnterior:0};
function preparar(){user.mockResolvedValue({userId:'u',displayName:'Equipe'});query.select.mockReturnValue(query);query.eq.mockReturnValue(query);query.order.mockReturnValue(query);query.limit.mockReturnValue(query);query.insert.mockReturnValue(query);query.single.mockResolvedValueOnce({data:{estrutura:[{aba:'AIS',titulo:'AIS',colunas:[{codigo:'C',nome:'Custo'}]}],arquivo_path:'modelo.xlsx'},error:null}).mockResolvedValueOnce({data:{id:'nova',versao:1},error:null});query.maybeSingle.mockResolvedValue({data:null,error:null});lerFrentes.mockResolvedValue({AIS:[{nome:'Principal',colunas:[{codigo:'C',nome:'Custo'}]}]});}
afterEach(()=>{vi.resetAllMocks();vi.unstubAllGlobals();});
describe('configurações protegidas e versionadas',()=>{
 it('nega catálogo, salvamento e pesquisa sem identidade real',async()=>{user.mockResolvedValue(null);await expect(salvarConfiguracao(data)).rejects.toThrow('Acesso restrito');await expect(registrarCampos([])).rejects.toThrow('Acesso restrito');await expect(pesquisarReferencia(data.layoutId,'AIS')).rejects.toThrow('Acesso restrito');expect(from).not.toHaveBeenCalled();});
 it('salva versão imutável e fonte ausente, sem alterar processamentos',async()=>{preparar();expect(await salvarConfiguracao(data)).toEqual({id:'nova',versao:1});expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({versao:1,criado_por:'Equipe',mapeamento:data.mapa}));expect(from).not.toHaveBeenCalledWith('processamentos_aneel');});
 it('recusa sobrescrever versão que mudou',async()=>{preparar();query.maybeSingle.mockResolvedValue({data:{versao:2},error:null});await expect(salvarConfiguracao(data)).rejects.toThrow('configuração mudou');expect(query.insert).not.toHaveBeenCalled();});
 it('recusa campo fora da frente escolhida',async()=>{preparar();await expect(salvarConfiguracao({...data,mapa:[{codigo:'INVENTADO',origem:null}]})).rejects.toThrow('Frente ou campo');expect(query.insert).not.toHaveBeenCalled();});
 it('registra somente nomes de campos em lotes, sem dados das planilhas',async()=>{preparar();query.upsert.mockResolvedValue({error:null});const c={fonte:'f',arquivo:'f',tabela:'t',coluna:'C'};await registrarCampos([c,c]);expect(query.upsert).toHaveBeenCalledWith([c],expect.objectContaining({ignoreDuplicates:true}));});
});
