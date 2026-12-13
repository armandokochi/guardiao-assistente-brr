import { z } from 'zod';
import { campoCatalogoSchema, configSchema, referenciaExternaSchema } from './configuracao-de-para';
import { estruturaSchema } from './layout-aneel';
export async function exigirEquipe(){const {getSessionUser}=await import('./auth.server');const u=await getSessionUser();if(!u)throw new Error('Acesso restrito à equipe interna.');return u;}
export async function salvarConfiguracao(data:z.infer<typeof configSchema>){
 const u=await exigirEquipe();const {exigirAbaHabilitada}=await import('./configuracao-administrativa.server');await exigirAbaHabilitada(data.layoutId,data.aba,data.entregaId);const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
 const {data:l,error:el}=await db.from('layouts_aneel').select('estrutura,arquivo_path').eq('id',data.layoutId).single();const estrutura=estruturaSchema.safeParse(l?.estrutura);
 if(el||!estrutura.success||!estrutura.data.some(a=>a.aba===data.aba))throw new Error('Destino não existe neste layout.');
 if(!l?.arquivo_path)throw new Error('Arquivo do modelo indisponível.');
 const {lerFrentesModelo}=await import('./formatacao.server');const frentes=await lerFrentesModelo(l!.arquivo_path,estrutura.data);const d=frentes[data.aba]?.[data.frente];
 if(!d||data.mapa.some(m=>!d.colunas.some(c=>c.codigo===m.codigo)))throw new Error('Frente ou campo não existe no modelo.');
 const {data:ultimo,error:eu}=await db.from('configuracoes_de_para').select('versao').eq('layout_id',data.layoutId).eq('distribuidora',data.distribuidora).eq('aba',data.aba).eq('frente',data.frente).eq('nome',data.nome).order('versao',{ascending:false}).limit(1).maybeSingle();if(eu)throw new Error('Não foi possível verificar a versão atual.');
 if((ultimo?.versao??0)!==data.versaoAnterior)throw new Error('Esta configuração mudou. Carregue a versão atual antes de salvar.');
 const {data:salvo,error}=await db.from('configuracoes_de_para').insert({layout_id:data.layoutId,distribuidora:data.distribuidora,aba:data.aba,frente:data.frente,nome:data.nome,versao:data.versaoAnterior+1,juncao:JSON.parse(JSON.stringify(data.juncao)),mapeamento:JSON.parse(JSON.stringify(data.mapa)),referencias:JSON.parse(JSON.stringify(data.referencias)),criado_por:u.displayName??u.userId}).select('id,versao').single();if(error)throw new Error('Não foi possível salvar: a versão pode ter mudado. Suas configurações foram preservadas.');return salvo;
}
export async function registrarCampos(campos:z.infer<typeof campoCatalogoSchema>[]){await exigirEquipe();const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const unicos=[...new Map(campos.map(c=>[JSON.stringify([c.fonte,c.coluna]),c])).values()];for(let i=0;i<unicos.length;i+=200){const {error}=await db.from('campos_origem_aneel').upsert(unicos.slice(i,i+200),{onConflict:'fonte,coluna',ignoreDuplicates:true});if(error)throw new Error('Não foi possível registrar o catálogo. Os arquivos locais foram preservados.');}}
export async function pesquisarReferencia(layoutId:string,aba:string){await exigirEquipe();const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const {data:l}=await db.from('layouts_aneel').select('estrutura').eq('id',layoutId).single();const s=estruturaSchema.safeParse(l?.estrutura);const d=s.success?s.data.find(a=>a.aba===aba):null;if(!d)throw new Error('Aba não existe no layout.');
 const fc=process.env['FIRECRAWL_API_KEY'],key=process.env['LOVABLE_API_KEY'];if(!fc||!key)throw new Error('Pesquisa oficial indisponível: confira a conexão Firecrawl.');
 // Query uses only server-owned destination metadata, never extraction data or free client text.
 const query=`ANEEL MCSE MCPSE ${d.aba} ${d.titulo.slice(0,150)} (site:gov.br OR site:aneel.gov.br OR site:cpc.org.br)`;
 const r=await fetch('https://connector-gateway.lovable.dev/firecrawl/v2/search',{method:'POST',headers:{Authorization:`Bearer ${key}`,'X-Connection-Api-Key':fc,'Content-Type':'application/json'},body:JSON.stringify({query,limit:5,scrapeOptions:{formats:['markdown']}})});
 if(!r.ok){const corpo=await r.text();console.error('Pesquisa DE PARA',r.status,corpo);throw new Error(`Pesquisa oficial não concluída (${r.status}). Suas configurações foram preservadas.`);}
 const parsed=z.object({success:z.boolean(),data:z.object({web:z.array(z.object({url:z.string(),title:z.string().optional(),description:z.string().optional(),markdown:z.string().optional()})).default([])}).optional()}).parse(await r.json());if(!parsed.success)throw new Error('Firecrawl não concluiu a pesquisa.');
 return (parsed.data?.web??[]).filter(x=>{try{const url=new URL(x.url);return url.protocol==='https:'&&['gov.br','aneel.gov.br','cpc.org.br'].some(h=>url.hostname===h||url.hostname.endsWith(`.${h}`));}catch{return false;}}).map(x=>referenciaExternaSchema.parse({url:x.url,titulo:(x.title??x.url).slice(0,500),trecho:(x.markdown??x.description??'').slice(0,8000)}));
}
