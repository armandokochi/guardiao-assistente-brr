import {createFileRoute,Link,useBlocker} from '@tanstack/react-router';
import {useServerFn} from '@tanstack/react-start';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useState,useRef} from 'react';
import {z} from 'zod';
import {toast} from 'sonner';
import {Cabecalho} from '@/components/Markdown';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {EditorDePara} from '@/components/EditorDePara';
import {SeletorDocumentos,useDocumentos} from '@/components/SeletorDocumentos';
import {ESPACO_FORMATACAO,aplicarConfiguracao,fontesCatalogo,catalogar,referenciaExternaSchema,type EspacoFormatacao,type ReferenciaExterna} from '@/lib/configuracao-de-para';
import {listarCatalogo,listarConfiguracoes,salvarConfiguracaoDePara,buscarReferenciasDePara} from '@/lib/configuracao-de-para.functions';
import {listarLayouts,listarFrentesLayout,sugerirMapeamentoIA} from '@/lib/formatacao.functions';
import {resumirFontes,itemMapaSchema,juncaoSchema,type ItemMapa,type Juncao} from '@/lib/formatacao';
import {nomeAba} from '@/lib/siglas-aneel';
export const Route=createFileRoute('/configuracao-de-para')({
 validateSearch:(s:Record<string,unknown>)=>({...(typeof s['busca']==='string'?{busca:s['busca']} : {}),...(typeof s['pagina']==='number'?{pagina:s['pagina']}:{})}),
 head:()=>({meta:[{title:'Configuração dinâmica DE × PARA | Guardião Auxiliar BRR'},{name:'description',content:'Configure origens históricas, composições e cálculos para cada aba e frente Aneel.'},{property:'og:title',content:'Configuração dinâmica DE × PARA | Guardião Auxiliar BRR'},{property:'og:description',content:'Configurações versionadas com revisão humana e referências identificadas.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Configuracao,
});
const sel='min-h-9 rounded-md border border-input bg-background px-2 text-xs';
function Configuracao(){
 const qc=useQueryClient(),navigate=Route.useNavigate(),search=Route.useSearch();
 const espaco=qc.getQueryData<EspacoFormatacao>(ESPACO_FORMATACAO);
 const [aba,setAba]=useState(espaco?.abaNome??''),[frente,setFrente]=useState(espaco?.frentePorAba[aba]??0);
 const [mapa,setMapa]=useState<ItemMapa[]>(espaco?.mapa??[]),[juncao,setJuncao]=useState<Juncao>(espaco?.juncao??{base:'',ligacoes:[]}),[observacoes,setObservacoes]=useState(espaco?.observacoes??'');
 const [sujo,setSujo]=useState(false),[nome,setNome]=useState('Configuração principal'),[versao,setVersao]=useState(0),[referencias,setReferencias]=useState<ReferenciaExterna[]>([]),[documentos,setDocumentos]=useState<string[]|null>(espaco?.documentos??null);
 const permitirSaida=useRef(false);
 useBlocker({shouldBlockFn:({current,next})=>current.pathname!==next.pathname&&!permitirSaida.current&&sujo&&!window.confirm('Sair sem aplicar ou salvar as alterações desta configuração?'),enableBeforeUnload:sujo});
 const getLayouts=useServerFn(listarLayouts),getFrentes=useServerFn(listarFrentesLayout),getCatalogo=useServerFn(listarCatalogo),getConfigs=useServerFn(listarConfiguracoes),salvar=useServerFn(salvarConfiguracaoDePara),pesquisar=useServerFn(buscarReferenciasDePara),sugerir=useServerFn(sugerirMapeamentoIA);
 const layouts=useQuery({queryKey:['layouts-aneel'],queryFn:()=>getLayouts(),retry:false});const layout=layouts.data?.find(l=>l.id===espaco?.layoutId);
 const frentes=useQuery({queryKey:['frentes-layout',layout?.id],queryFn:()=>getFrentes({data:{id:layout!.id}}),enabled:!!layout,retry:false});
 const base=layout?.estrutura.find(a=>a.aba===aba),info=frentes.data?.[aba]?.[frente];const destino=base&&info?{...base,colunas:info.colunas}:base;
 const pagina=Math.max(0,Math.floor(search.pagina??0)),busca=(search.busca??'').slice(0,200);
 const catalogo=useQuery({queryKey:['catalogo-de-para',busca,pagina],queryFn:()=>getCatalogo({data:{busca,pagina}}),enabled:!!espaco,retry:false});
 const configs=useQuery({queryKey:['configuracoes-de-para',layout?.id,espaco?.dist,aba,frente],queryFn:()=>getConfigs({data:{layoutId:layout!.id,distribuidora:espaco!.dist,aba,frente}}),enabled:!!layout&&!!aba,retry:false});
 const docs=useDocumentos(),ids=documentos??(docs.data??[]).map(d=>d.id);
 // Selected historical references remain available even while catalog search/pagination changes.
 const referenciados=mapa.flatMap(m=>m.calculo?m.calculo.operandos.flatMap(o=>'fonte'in o?[o]:[]):m.origem?[m.origem]:[]).map(o=>({fonte:o.fonte,arquivo:o.fonte.split(' › ')[0]??o.fonte,tabela:o.fonte.split(' › ').pop()??o.fonte,coluna:o.coluna}));
 const fontes=fontesCatalogo([...(catalogo.data?.campos??[]),...referenciados,...catalogar(espaco?.fontes??[])],espaco?.fontes??[]);
 const pesquisa=useMutation({mutationFn:()=>pesquisar({data:{layoutId:layout!.id,aba}}),onSuccess:r=>{setReferencias(r);setSujo(true);toast.info(r.length?'Referências encontradas. Revise antes de sugerir com IA.':'Nenhuma referência oficial encontrada.');},onError:e=>toast.error(e.message)});
 const proposta=useMutation({mutationFn:()=>sugerir({data:{destino:info?{...destino!,titulo:`${destino!.titulo} — ${info.nome}`} : destino!,fontes:resumirFontes(espaco!.fontes),documentos:ids,layoutId:layout!.id,distribuidora:espaco!.dist,frente,referencias}}),onSuccess:r=>{setMapa(r.mapa.map(m=>mapa.find(a=>a.codigo===m.codigo&&a.revisado)??m));setJuncao(mapa.some(m=>m.revisado)?juncao:r.juncao);setObservacoes(r.observacoes);setSujo(true);},onError:e=>toast.error(`${e.message} Suas configurações foram preservadas.`)});
 const gravar=useMutation({mutationFn:()=>salvar({data:{layoutId:layout!.id,distribuidora:espaco!.dist,aba,frente,nome,versaoAnterior:versao,mapa,juncao,referencias}}),onSuccess:r=>{setVersao(r.versao);setSujo(false);qc.invalidateQueries({queryKey:['configuracoes-de-para']});toast.success(`Configuração salva · versão ${r.versao}. A entrega ainda não foi alterada.`);},onError:e=>toast.error(e.message)});
 const ocupado=gravar.isPending||proposta.isPending||pesquisa.isPending;
 function trocar(a:string,f:number){if(sujo&&!window.confirm('Trocar de destino sem aplicar as alterações?'))return;setAba(a);setFrente(f);const e=a===espaco?.abaNome&&f===(espaco.frentePorAba[a]??0)?espaco:espaco?.estadosFrentes[`${a}/${f}`];setMapa(e?.mapa??[]);setJuncao(e?.juncao??{base:'',ligacoes:[]});setObservacoes(e?.observacoes??'');setVersao(0);setReferencias([]);setNome('Configuração principal');setSujo(false);}
 async function aplicar(){if(!espaco||!destino)return;permitirSaida.current=true;qc.setQueryData(ESPACO_FORMATACAO,{...aplicarConfiguracao(espaco,aba,frente,{mapa,juncao,observacoes,saida:null}),documentos});setSujo(false);toast.success('Configuração aplicada à operação. Gere uma nova prévia antes de aprovar.');await navigate({to:'/formatacao'});}
 return <div className="workspace-page"><Cabecalho titulo="Configuração dinâmica DE × PARA" subtitulo="Defina de onde vêm os dados e como preencher cada campo Aneel. Configurar não altera a entrega; a aprovação permanece na Formatação."/>
 {!espaco||!layout?<Card className="p-5"><p className="mb-4">Abra esta tela pelo botão Configurar DE × PARA na Formatação. Os arquivos permanecem disponíveis ao navegar nesta mesma sessão; atualizar a página exige reenviá-los.</p><Button asChild><Link to="/formatacao">Voltar à Formatação</Link></Button></Card>:<>
 <Card className="space-y-4 p-5"><div className="grid gap-4 sm:grid-cols-3"><label className="text-xs">PARA · Aba Aneel<select aria-label="Aba de configuração" className={`${sel} w-full`} disabled={ocupado} value={aba} onChange={e=>trocar(e.target.value,0)}>{layout.estrutura.filter(a=>a.colunas.length).map(a=><option key={a.aba} value={a.aba}>{nomeAba(a.aba)}</option>)}</select></label><label className="text-xs">Frente de destino<select aria-label="Frente de configuração" className={`${sel} w-full`} disabled={ocupado} value={frente} onChange={e=>trocar(aba,Number(e.target.value))}>{frentes.data?.[aba]?.map((f,i)=><option key={f.nome} value={i}>{f.nome}</option>)}</select></label><label className="text-xs">Nome da configuração<Input aria-label="Nome da configuração" value={nome} disabled={ocupado} onChange={e=>{setNome(e.target.value);setVersao(0);setSujo(true)}}/></label></div>
 <p className="text-xs text-muted-foreground">{layout.nome} · {espaco.dist} · {espaco.fontes.length} tabelas carregadas · versão {versao||'não salva'}</p>
 <div className="flex flex-wrap gap-2"><SeletorDocumentos selecionados={ids} onChange={x=>{setDocumentos(x);setSujo(true)}}/><Button variant="outline" disabled={!destino||!espaco.fontes.length||ocupado} onClick={()=>proposta.mutate()}>Sugerir configuração com IA</Button><Button variant="outline" disabled={ocupado} onClick={()=>pesquisa.mutate()}>Pesquisar referências oficiais</Button><Button disabled={ocupado||!destino||!nome.trim()} onClick={()=>gravar.mutate()}>Salvar versão da configuração</Button><Button variant="outline" disabled={ocupado||!destino} onClick={aplicar}>Aplicar e voltar à Formatação</Button></div>
 <p className="text-xs text-muted-foreground">IA e pesquisa consomem créditos. A pesquisa usa apenas o tema do layout, sem enviar dados das extrações. Campos históricos sem arquivo atual permanecem pendentes. {ocupado?'Consulta ou salvamento em andamento…':''}</p>
 {observacoes&&<p className="text-xs">{observacoes}</p>}
 {referencias.map(r=><details key={r.url} className="text-xs"><summary className="cursor-pointer text-primary">{r.titulo}</summary><a href={r.url} target="_blank" rel="noopener noreferrer" className="block break-all underline">{r.url}</a><p className="whitespace-pre-wrap">{r.trecho}</p></details>)}
 </Card>
 <Card className="mt-5 p-5"><h2 className="mb-3 text-sm font-semibold">Configurações anteriores · mesma distribuidora, layout e frente</h2>{configs.isError&&<p className="text-xs text-destructive">Não foi possível consultar as configurações salvas.</p>}{configs.data?.map(c=><Button key={c.id} size="sm" className="mb-2 mr-2" variant="outline" disabled={ocupado} onClick={()=>{if(sujo&&!window.confirm('Substituir o trabalho atual por esta versão?'))return;const m=z.array(itemMapaSchema).safeParse(c.mapeamento),j=juncaoSchema.safeParse(c.juncao),r=z.array(referenciaExternaSchema).safeParse(c.referencias);if(!m.success||!j.success){toast.error('Configuração antiga inválida.');return;}setMapa(m.data);setJuncao(j.data);setReferencias(r.success?r.data:[]);setNome(c.nome);setVersao(c.versao);setSujo(false);}}>{c.nome} · v{c.versao} · {c.criado_por}</Button>)}{configs.data?.length===0&&<p className="text-xs text-muted-foreground">Nenhuma configuração salva para este destino.</p>}</Card>
 <Card className="mt-5 p-5"><h2 className="mb-3 text-sm font-semibold">Catálogo histórico de campos</h2><Input aria-label="Pesquisar catálogo histórico" placeholder="Pesquisar nome do campo" value={busca} onChange={e=>navigate({to:'.',replace:true,search:{busca:e.target.value,pagina:0}})}/><p className="my-2 text-xs text-muted-foreground">{catalogo.data?.total??0} campos históricos · página {pagina+1}. O histórico inicial inclui campos preservados nos mapeamentos; nomes antigos não registrados não podem ser reconstruídos.</p>{catalogo.isError&&<p className="text-xs text-destructive">Catálogo indisponível; as fontes atuais continuam selecionáveis.</p>}<div className="max-h-48 overflow-y-auto">{catalogo.data?.campos.map(c=><p key={JSON.stringify([c.fonte,c.coluna])} className="border-b border-border py-2 text-xs">{c.coluna} · {c.fonte}</p>)}</div><div className="mt-3 flex gap-2"><Button asChild variant="outline" size="sm" disabled={!pagina}><Link to="." search={{busca,pagina:Math.max(0,pagina-1)}}>Página anterior</Link></Button><Button asChild variant="outline" size="sm" disabled={(pagina+1)*100>=(catalogo.data?.total??0)}><Link to="." search={{busca,pagina:pagina+1}}>Próxima página</Link></Button></div></Card>
 {destino&&<Card className="mt-5 p-5"><fieldset disabled={ocupado}><EditorDePara destino={destino} fontes={fontes} atuais={espaco.fontes} mapa={mapa} juncao={juncao} onMapa={m=>{setMapa(m);setSujo(true)}} onJuncao={j=>{setJuncao(j);setSujo(true)}}/></fieldset></Card>}
 </>}
 </div>;
}
