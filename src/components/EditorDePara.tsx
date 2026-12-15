import {autoVincular,type RelatorioVinculo} from "@/lib/auto-vinculo";
import {RelatorioAutoVinculo} from "@/components/RelatorioAutoVinculo";
import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {SeletorOrigem} from '@/components/SeletorOrigem';
import {agruparCampos,buscaCampo,copiarRegra,descreverItem,FILTROS,passaFiltro,statusCampo,tipoRegra,usaPremissa,type FiltroCampo,type StatusCampo} from '@/lib/editor-de-para-vista';
import {EditorRegra} from '@/components/EditorRegra';
import {exibirValor} from '@/lib/tipos-saida';
import {exemplosAntesDepois,ROTULOS_CONFIANCA,type Rastro} from '@/lib/propostas-ia';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {calculoSchema,type Calculo} from '@/lib/calculos-formatacao';
import {fontesAusentes,type CampoCatalogo} from '@/lib/configuracao-de-para';
import {aplicarDerivadas,consolidar,valorCampoPrevia,temPreenchimento,paresLigacao,type ColunaDerivada,type ResumoLigacao,type DominioCarregado,type FiltroBase,type Fonte,type ItemMapa,type Juncao} from '@/lib/formatacao';
import type {AbaLayout} from '@/lib/layout-aneel';
import {ROTULOS_TIPO_SAIDA,TIPOS_SAIDA,tipoSaidaSchema,tipoSugerido} from '@/lib/tipos-saida';
const sel='min-h-9 w-full rounded-md border border-input bg-background px-2 text-xs';
export function EditorDePara({destino,fontes,atuais,mapa,juncao,onMapa,onJuncao,dominios=[],onSalvar}:{destino:AbaLayout;fontes:Fonte[];atuais:Fonte[];mapa:ItemMapa[];juncao:Juncao;onMapa:(m:ItemMapa[])=>void;onJuncao:(j:Juncao)=>void;dominios?:DominioCarregado[];onSalvar?:()=>void}){
 const baseEscolhida=useRef<string|undefined>(undefined);
 const [relatorio,setRelatorio]=useState<RelatorioVinculo|null>(null);
 const vincular=()=>{const r=autoVincular(atuais,destino,{juncao,mapa},0.9,baseEscolhida.current);onJuncao(r.juncao);onMapa(r.mapa);setRelatorio(r.relatorio);};
 const fontesD=useMemo(()=>aplicarDerivadas(fontes,juncao.derivadas),[fontes,juncao.derivadas]);const base=fontesD.find(f=>f.id===juncao.base);
 const previa=useMemo(()=>{const b=atuais.find(f=>f.id===juncao.base);if(!b)return null;try{return consolidar(atuais.map(f=>f.id===b.id?{...f,linhas:f.linhas.slice(0,500)}:f),juncao,mapa,destino,{dominios,rastrear:5});}catch(e){return {erro:e instanceof Error?e.message:'Prévia indisponível.'};}},[atuais,juncao,mapa,destino,dominios]);
 const mudar=(m:ItemMapa)=>{const ant=mapa.find(x=>x.codigo===m.codigo);if(ant?.semValorSaida&&!m.semValorSaida)m={...m,semValorSaida:ant.semValorSaida};if(ant?.semValorPrevia&&!m.semValorPrevia)m={...m,semValorPrevia:ant.semValorPrevia};onMapa([...mapa.filter(x=>x.codigo!==m.codigo),'tipoSaida' in m||!ant?.tipoSaida?m:{...m,tipoSaida:ant.tipoSaida}])};
 return <div className="space-y-5">
 <div className="rounded-md border border-border p-4"><h2 className="text-sm font-semibold">DE · grupo de tabelas e buscas por chave</h2><p className="my-2 text-xs text-muted-foreground">Escolha a tabela que define as linhas de saída e relacione as demais por chave. Fontes históricas podem ser configuradas antes de reenviar os arquivos.</p>
 <Button type="button" variant="outline" size="sm" disabled={!atuais.some(f=>f.linhas.length)} onClick={vincular}>Vincular automaticamente</Button>
 {relatorio&&<RelatorioAutoVinculo relatorio={{...relatorio,base:juncao.base}} onTrocar={base=>{baseEscolhida.current=base;onJuncao({...juncao,base,ligacoes:[]});}} onAceitar={(codigo,fonte,coluna)=>{mudar({...mapa.find(m=>m.codigo===codigo),codigo,origem:{fonte,coluna},revisado:false});setRelatorio(r=>r?{...r,campos:r.campos.map(c=>c.codigo===codigo?{...c,situacao:"Ligado"}:c)}:r);}}/>}
 <label className="text-xs">Tabela que define as linhas<select aria-label="Tabela que define as linhas" className={sel} value={juncao.base} onChange={e=>onJuncao({base:e.target.value,ligacoes:[],...(juncao.derivadas?{derivadas:juncao.derivadas}:{})})}><option value="">Selecione uma tabela fundamentada</option>{fontes.map(f=><option key={f.id} value={f.id}>{f.id}{atuais.some(a=>a.id===f.id)?'':' · Fonte ausente'}</option>)}</select></label>
 {base&&<label className="mt-3 block text-xs">Agrupar por colunas<select aria-label="Agrupar por colunas" multiple className={sel} value={juncao.agrupamento??[]} onChange={e=>onJuncao({...juncao,agrupamento:[...e.target.selectedOptions].map(x=>x.value)})}>{base.colunas.map(c=><option key={c}>{c}</option>)}</select></label>}
 {base&&<FiltrosBase base={base} juncao={juncao} onJuncao={onJuncao} {...(previa&&'excluidasPorFiltro' in previa?{excluidas:previa.excluidasPorFiltro}:{})}/>}{previa&&'erro' in previa&&<p className="mt-2 text-xs text-destructive">Prévia: {previa.erro}</p>}{previa&&'semMapeamento' in previa&&previa.semMapeamento.length>0&&<p className="mt-2 text-xs text-destructive">Prévia (até 500 linhas): {previa.semMapeamento.reduce((t,x)=>t+x.linhas,0)} linha(s) com valores sem mapeamento em tabelas de domínio. A lista completa aparece na Formatação.</p>}
 <ColunasDerivadas fontes={fontes} derivadas={juncao.derivadas??[]} onChange={d=>onJuncao({...juncao,derivadas:d})}/>
 {fontesD.filter(f=>f.id!==juncao.base).map(f=><LigacaoFonte key={f.id} fonte={f} base={base} juncao={juncao} onJuncao={onJuncao} {...(previa&&'resumoLigacoes' in previa?{resumo:previa.resumoLigacoes.find(x=>x.fonte===f.id)}:{})}/>)}
 </div>
 <CamposPara destino={destino} fontesD={fontesD} atuais={atuais} mapa={mapa} onMapa={onMapa} mudar={mudar} dominios={dominios} previa={previa} {...(onSalvar?{onSalvar}:{})}/></div>;
}

type Previa=ReturnType<typeof consolidar>|{erro:string}|null;
const COR_STATUS:Record<StatusCampo,string>={'Pendente':'bg-muted text-muted-foreground','Proposta IA':'bg-primary/10 text-primary','Proposta do perfil':'bg-primary/10 text-primary','Revisado':'bg-success/10 text-success','Configurado':'bg-secondary text-secondary-foreground','Fonte ausente':'bg-destructive/10 text-destructive','Atenção':'bg-warning/10 text-foreground'};
const ATALHOS=[['N','Próximo campo pendente'],['P','Campo pendente anterior'],['/','Buscar campo'],['R','Marcar o campo atual como revisado'],['Ctrl+S','Salvar versão da configuração']] as const;

function CamposPara({destino,fontesD,atuais,mapa,onMapa,mudar,dominios,previa,onSalvar}:{destino:AbaLayout;fontesD:Fonte[];atuais:Fonte[];mapa:ItemMapa[];onMapa:(m:ItemMapa[])=>void;mudar:(m:ItemMapa)=>void;dominios:DominioCarregado[];previa:Previa;onSalvar?:()=>void}){
 const [filtro,setFiltro]=useState<FiltroCampo>('Todos'),[termo,setTermo]=useState(''),[fechados,setFechados]=useState<Record<string,boolean>>({}),[marcados,setMarcados]=useState<string[]>([]),[atual,setAtual]=useState('');
 const busca=useRef<HTMLInputElement>(null);
 const item=(c:string)=>mapa.find(x=>x.codigo===c);
 const aus=(c:string)=>{const m=item(c);return m?fontesAusentes(m,atuais).length:0};
 const grupos=agruparCampos(destino.colunas);
 const visiveis=destino.colunas.filter(c=>buscaCampo(c,termo)&&passaFiltro(filtro,item(c.codigo),aus(c.codigo),dominios));
 const pendentes=destino.colunas.filter(c=>statusCampo(item(c.codigo),aus(c.codigo))==='Pendente').map(c=>c.codigo);
 const ir=(codigo:string)=>{const g=grupos.find(x=>x.colunas.some(c=>c.codigo===codigo));if(g)setFechados(f=>({...f,[g.bloco]:false}));setAtual(codigo);requestAnimationFrame(()=>{const el=document.getElementById(`campo-${codigo}`);el?.scrollIntoView({block:'center'});el?.querySelector<HTMLElement>('[role=combobox]')?.focus();});};
 const ref=useRef({pendentes,atual,ir,onSalvar,mapa,mudar});ref.current={pendentes,atual,ir,onSalvar,mapa,mudar};
 useEffect(()=>{const h=(e:KeyboardEvent)=>{const r=ref.current;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&r.onSalvar){e.preventDefault();r.onSalvar();return;}const alvo=e.target as HTMLElement|null;if(e.ctrlKey||e.metaKey||e.altKey||alvo?.closest('input,textarea,select,[contenteditable=true],[role=dialog]'))return;
  if(e.key==='/'){e.preventDefault();busca.current?.focus();return;}
  if(e.key==='n'||e.key==='N'||e.key==='p'||e.key==='P'){const l=r.pendentes;if(!l.length)return;const i=l.indexOf(r.atual);const prox=e.key.toLowerCase()==='n'?l[(i+1)%l.length]:l[(i-1+l.length)%l.length];if(prox){e.preventDefault();r.ir(prox);}return;}
  if((e.key==='r'||e.key==='R')&&r.atual){const m=r.mapa.find(x=>x.codigo===r.atual);e.preventDefault();r.mudar({...m,codigo:r.atual,origem:m?.origem??null,revisado:true});}};
  window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h);},[]);
 const marcarRevisados=()=>{onMapa(destino.colunas.map(c=>c.codigo).filter(c=>mapa.some(x=>x.codigo===c)||marcados.includes(c)).map(c=>{const m=item(c)??{codigo:c,origem:null};return marcados.includes(c)?{...m,revisado:true}:m}).concat(mapa.filter(m=>!destino.colunas.some(c=>c.codigo===m.codigo))));setMarcados([]);};
 const rastros=previa&&'rastros' in previa?previa.rastros:undefined;
 return <>
  <div className="sticky top-0 z-10 space-y-2 rounded-md border border-border bg-card p-3">
   <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="truncate text-sm font-semibold">PARA · {destino.aba} · {destino.colunas.length} campos · {pendentes.length} pendentes</h2>
    <details className="relative text-xs"><summary className="cursor-pointer text-primary">Atalhos de teclado</summary><ul className="absolute right-0 z-20 mt-1 w-64 space-y-1 rounded-md border border-border bg-popover p-3 shadow-md">{ATALHOS.map(([k,d])=><li key={k}><kbd className="rounded border border-border px-1">{k}</kbd> {d}</li>)}<li className="text-muted-foreground">Atalhos não funcionam enquanto você digita num campo.</li></ul></details></div>
   <div className="flex flex-wrap items-center gap-2"><Input ref={busca} aria-label="Buscar campo por nome ou código" placeholder="Buscar campo por nome ou código ( / )" value={termo} onChange={e=>setTermo(e.target.value)} className="h-8 w-full text-xs sm:w-64"/>
    <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-1">{FILTROS.map(f=><Button key={f} type="button" size="sm" variant={filtro===f?'default':'outline'} aria-pressed={filtro===f} className="h-8 text-xs" onClick={()=>setFiltro(f)}>{f}</Button>)}</div>
    <Button type="button" size="sm" variant="outline" className="h-8 text-xs" disabled={!marcados.length} onClick={marcarRevisados}>Marcar {marcados.length||''} selecionado(s) como revisados</Button>
    <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" disabled={!pendentes.length} onClick={()=>{const i=pendentes.indexOf(atual);const p=pendentes[(i+1)%pendentes.length];if(p)ir(p);}}>Próximo pendente (N)</Button></div>
  </div>
  {!visiveis.length&&<p className="text-xs text-muted-foreground">Nenhum campo com este filtro.</p>}
  {grupos.map(g=>{const cols=g.colunas.filter(c=>visiveis.includes(c));if(!cols.length)return null;const pend=g.colunas.filter(c=>pendentes.includes(c.codigo)).length;const aberto=!fechados[g.bloco];return <section key={g.bloco} className="rounded-md border border-border">
   <button type="button" aria-expanded={aberto} className="flex w-full items-center justify-between gap-2 rounded-t-md bg-muted/40 px-3 py-2 text-left text-sm font-medium" onClick={()=>setFechados({...fechados,[g.bloco]:aberto})}><span>{g.bloco} · {pend} pendente(s) de {g.colunas.length}</span><ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${aberto?'':'-rotate-90'}`} aria-hidden/></button>
   {aberto&&<ul className="divide-y divide-border">{cols.map(c=>{const m=item(c.codigo);const ausentes=m?fontesAusentes(m,atuais):[];const st=statusCampo(m,ausentes.length);const outros=destino.colunas.filter(o=>o.codigo!==c.codigo&&temPreenchimento(item(o.codigo)??{codigo:o.codigo,origem:null}));
    return <li key={c.codigo} id={`campo-${c.codigo}`} onFocus={()=>setAtual(c.codigo)} className={`grid gap-3 p-3 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,16rem)] ${atual===c.codigo?'bg-primary/5':''}`}>
     <div className="min-w-0 space-y-1 text-xs"><label className="flex items-start gap-2"><input type="checkbox" aria-label={`Selecionar ${c.codigo}`} checked={marcados.includes(c.codigo)} onChange={e=>setMarcados(e.target.checked?[...marcados,c.codigo]:marcados.filter(x=>x!==c.codigo))}/><span className="min-w-0"><span className="block break-all text-sm font-medium">{c.codigo}</span><span className="block text-muted-foreground">{c.nome}</span></span></label>{c.codigoOficial&&<span className="block text-muted-foreground">Código oficial: {c.codigoOficial}</span>}
      <div className="flex flex-wrap gap-1"><Badge variant="outline">{tipoRegra(m)}</Badge><span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${COR_STATUS[st]}`}>{st}</span>{usaPremissa(m,dominios)&&<span className="rounded bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-warning">Premissa</span>}</div>
      <select aria-label={`Tipo de saída de ${c.codigo}`} className={`${sel} mt-1`} value={m?.tipoSaida??''} onChange={e=>{const t=tipoSaidaSchema.safeParse(e.target.value);const {tipoSaida:_,...resto}=m??{codigo:c.codigo,origem:null};mudar(t.success?{...resto,tipoSaida:t.data}:{...resto,tipoSaida:undefined})}}><option value="">{tipoSugerido(c)?`Sugerido pelo layout: ${ROTULOS_TIPO_SAIDA[tipoSugerido(c)!]}`:'Manter tipo da origem'}</option>{TIPOS_SAIDA.map(t=><option key={t} value={t}>{ROTULOS_TIPO_SAIDA[t]}</option>)}</select></div>
     <div className="min-w-0 space-y-2 text-xs"><p className="font-medium">{descreverItem(m)}</p>{m?.semValorSaida&&<p className="text-primary">Sem dado: {m.semValorSaida}. Política do perfil para prévia e novos downloads.</p>}{m?.semValorPrevia&&<p className="text-primary">Sem dado na prévia: {m.semValorPrevia}. Somente apresentação; não altera valores salvos.</p>}
      <SeletorOrigem codigo={c.codigo} fontes={fontesD} atuais={atuais} valor={m?.origem??null} temCalculo={!!(m?.calculo||m?.regra)} onChange={v=>mudar({codigo:c.codigo,origem:v,justificativa:m?.justificativa??'Definido manualmente.',revisado:true})}/>
      {rastros&&<ul aria-label={`Prévia de ${c.codigo}`} className="rounded border border-border bg-background p-2">{rastros.slice(0,5).map((r,i)=><li key={i} className="truncate"><span className="text-muted-foreground">{exibirValor(r[c.codigo]?.origem,undefined)||'—'}</span> → <span>{exibirValor(valorCampoPrevia(destino.aba,m,r[c.codigo]?.valor),m?.tipoSaida??(/^DT_/i.test(c.codigo)?'data':undefined))||'(vazio)'}</span></li>)}</ul>}
      <details><summary className="cursor-pointer text-primary">Composição e cálculo de {c.codigo}</summary><EditorCalculo codigo={c.codigo} fontes={fontesD} calculo={m?.calculo??null} disabled={false} onChange={calculo=>mudar({codigo:c.codigo,origem:null,calculo,justificativa:m?.justificativa??'Definido manualmente.',revisado:true})}/></details>
      <details open={!!m?.regra}><summary className="cursor-pointer text-primary">Regra em passos de {c.codigo}{m?.regra?` · ${m.regra.passos.length} passo(s)`:''}</summary><EditorRegra codigo={c.codigo} fontes={fontesD} destino={destino} dominios={dominios} regra={m?.regra??null} onChange={regra=>{const {regra:_r,calculo:_c,...resto}=m??{codigo:c.codigo,origem:null};mudar({...resto,origem:regra?null:resto.origem??null,...(regra?{regra}:{}),justificativa:m?.justificativa??'Definido manualmente.',revisado:true})}}/></details>
      {rastros&&<details><summary className="cursor-pointer text-primary">Regra aplicada nas 5 linhas</summary><ul className="mt-1">{rastros.map((r,i)=><li key={i}>{r[c.codigo]?.regra}</li>)}</ul></details>}
      {ausentes.map(a=><p key={a} className="text-destructive">Fonte ausente · {a}</p>)}
      {outros.length>0&&<select aria-label={`Copiar regra para ${c.codigo}`} className={sel} value="" onChange={e=>{const de=item(e.target.value);if(de&&(!temPreenchimento(m??{codigo:c.codigo,origem:null})||window.confirm(`Substituir a regra de ${c.codigo} pela de ${de.codigo}?`)))mudar(copiarRegra(de,m,c.codigo));}}><option value="">Copiar regra de outro campo…</option>{outros.map(o=><option key={o.codigo} value={o.codigo}>{o.codigo} · {tipoRegra(item(o.codigo))}</option>)}</select>}</div>
     <div className="min-w-0 text-xs">{m?.propostaIA&&!m.revisado&&<PropostaIA m={m} rastros={rastros} onAceitar={()=>{const {propostaIA:_,...r}=m;mudar({...r,revisado:true})}} onRejeitar={()=>{const {propostaIA:_p,confianca:_c,regra:_r,calculo:_k,...r}=m;mudar({...r,origem:null,justificativa:`Proposta da IA rejeitada. ${m.justificativa??''}`.slice(0,1000),revisado:false})}}/>}<label className="block">Justificativa<textarea className="mt-1 w-full rounded-md border border-input bg-background p-2 text-xs" aria-label={`Justificativa de ${c.codigo}`} value={m?.justificativa??''} onChange={e=>mudar({...m,codigo:c.codigo,origem:m?.origem??null,justificativa:e.target.value})}/></label><label className="mt-2 flex gap-2"><input type="checkbox" aria-label={`Revisado ${c.codigo}`} checked={m?.revisado??false} onChange={e=>mudar({...m,codigo:c.codigo,origem:m?.origem??null,revisado:e.target.checked})}/>Revisado · preservar nas sugestões</label></div>
    </li>})}</ul>}
  </section>})}
 </>;
}
export function EditorCalculo({ codigo, calculo, fontes, disabled, onChange }: { codigo: string; calculo: Calculo | null; fontes: Fonte[]; disabled: boolean; onChange: (c: Calculo | null) => void }) {
  const referencia = () => ({ fonte: fontes[0]?.id ?? "", coluna: fontes[0]?.colunas[0] ?? "", agregacao: "valor" as const, escopo: "ligacao" as const, filtros: [] });
  const atual: Calculo = calculo ?? { operacao: "soma", operandos: [referencia()] };
  const alterar = (indice: number, operando: Calculo["operandos"][number]) => onChange({ ...atual, operandos: atual.operandos.map((o, i) => i === indice ? operando : o) });
  return <fieldset disabled={disabled} className="mt-2 space-y-2 rounded-md border border-border p-2 text-xs">
    <p>Use apenas operações fundamentadas. Ausência de dados não equivale a zero.</p>
    <label>Operação<select aria-label={`Operação de ${codigo}`} className={sel} value={atual.operacao} onChange={(e) => { const operacao = calculoSchema.shape.operacao.parse(e.target.value); onChange({ ...atual, operacao }); }}>
      <option value="soma">Soma</option><option value="subtracao">Subtração</option><option value="multiplicacao">Multiplicação</option><option value="divisao">Divisão</option><option value="composicao">Composição de texto</option>
    </select></label>
    {atual.operacao === "composicao" && <label>Separador<Input aria-label={`Separador de ${codigo}`} value={atual.separador ?? " "} onChange={e=>onChange({...atual,separador:e.target.value})}/></label>}
    {atual.operandos.map((o, i) => <div key={i} className="space-y-1 rounded border border-border p-2">
      <label>Operando {i + 1}<select aria-label={`Tipo do operando ${i + 1} de ${codigo}`} className={sel} value={"constante" in o ? "constante" : "fonte"} onChange={(e) => alterar(i, e.target.value === "constante" ? { constante: 1 } : referencia())}><option value="fonte">Arquivo e coluna</option><option value="constante">Constante fundamentada</option></select></label>
      {"constante" in o ? <Input type="number" step="any" aria-label={`Constante ${i + 1} de ${codigo}`} value={o.constante} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) alterar(i, { constante: n }); }} /> : <>
        <select aria-label={`Fonte do operando ${i + 1} de ${codigo}`} className={sel} value={o.fonte} onChange={(e) => alterar(i, { ...o, fonte: e.target.value, coluna: fontes.find((f) => f.id === e.target.value)?.colunas[0] ?? "", filtros: [] })}>{fontes.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}</select>
        <select aria-label={`Coluna do operando ${i + 1} de ${codigo}`} className={sel} value={o.coluna} onChange={(e) => alterar(i, { ...o, coluna: e.target.value })}>{fontes.find((f) => f.id === o.fonte)?.colunas.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <select aria-label={`Agregação do operando ${i + 1} de ${codigo}`} className={sel} value={o.agregacao} onChange={(e) => alterar(i, { ...o, agregacao: e.target.value === "soma" ? "soma" : "valor" })}><option value="valor">Valor único (sem escolha arbitrária)</option><option value="soma">Somar todos os registros correspondentes</option></select>
        <select aria-label={`Escopo do operando ${i + 1} de ${codigo}`} className={sel} value={o.escopo} onChange={(e) => alterar(i, { ...o, escopo: e.target.value === "total" ? "total" : "ligacao" })}><option value="ligacao">Por chave de ligação / grupo da base</option><option value="total">Total da fonte (repete por linha de saída)</option></select>
        <label>Filtro de igualdade (opcional)<select aria-label={`Filtro do operando ${i + 1} de ${codigo}`} className={sel} value={o.filtros[0]?.coluna ?? ""} onChange={(e) => alterar(i, { ...o, filtros: e.target.value ? [{ coluna: e.target.value, valor: o.filtros[0]?.valor ?? "" }] : [] })}><option value="">Sem filtro</option>{fontes.find((f) => f.id === o.fonte)?.colunas.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        {o.filtros.map((f, n) => <Input key={n} aria-label={`Valor do filtro ${n + 1} do operando ${i + 1} de ${codigo}`} value={f.valor} onChange={(e) => alterar(i, { ...o, filtros: o.filtros.map((x, j) => j === n ? { ...x, valor: e.target.value } : x) })} />)}
      </>}
      {atual.operandos.length > 1 && <Button size="sm" variant="ghost" onClick={() => onChange({ ...atual, operandos: atual.operandos.filter((_, n) => n !== i) })}>Remover operando {i + 1}</Button>}
    </div>)}
    <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={atual.operandos.length >= 12} onClick={() => onChange({ ...atual, operandos: [...atual.operandos, referencia()] })}>Adicionar operando</Button>
      {!calculo && <Button size="sm" variant="outline" onClick={() => onChange(atual)}>Usar este cálculo</Button>}
      {calculo && <Button size="sm" variant="ghost" onClick={() => onChange(null)}>Remover cálculo</Button>}
    </div>
  </fieldset>;
}

const OPS:{v:FiltroBase['operador'];r:string}[]=[{v:'igual',r:'igual a'},{v:'diferente',r:'diferente de'},{v:'preenchido',r:'preenchido'},{v:'vazio',r:'vazio'},{v:'contem',r:'contém'}];
/** Filtros estruturados da base, ex.: somente obras encerradas no ROA. Valores múltiplos separados por ";". */
function FiltrosBase({base,juncao,onJuncao,excluidas}:{base:Fonte;juncao:Juncao;onJuncao:(j:Juncao)=>void;excluidas?:number[]}){
 const filtros=juncao.filtros??[];const set=(f:FiltroBase[])=>onJuncao({...juncao,filtros:f});
 return <div className="mt-3 space-y-2"><p className="text-xs font-medium">Filtro de linhas da base</p><p className="text-xs text-muted-foreground">Mantenha ou exclua linhas por condição (ex.: excluir codntz_lct_lct = 9). Vários valores: separe por ";".</p>
 {filtros.map((f,i)=><div key={i} className="grid gap-2 sm:grid-cols-[auto_1fr_1fr_1fr_auto]">
  <select aria-label={`Ação do filtro ${i+1}`} className={sel} value={f.acao??'manter'} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,acao:e.target.value==='excluir'?'excluir':'manter'}:x))}><option value="manter">Manter se</option><option value="excluir">Excluir se</option></select>
  <select aria-label={`Coluna do filtro ${i+1}`} className={sel} value={f.coluna} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,coluna:e.target.value}:x))}>{base.colunas.map(c=><option key={c}>{c}</option>)}</select>
  <select aria-label={`Condição do filtro ${i+1}`} className={sel} value={f.operador} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,operador:e.target.value as FiltroBase['operador']}:x))}>{OPS.map(o=><option key={o.v} value={o.v}>{o.r}</option>)}</select>
  {f.operador==='igual'||f.operador==='diferente'||f.operador==='contem'?<Input aria-label={`Valor do filtro ${i+1}`} value={f.valor??''} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,valor:e.target.value}:x))}/>:<span/>}
  <Button type="button" size="sm" variant="outline" onClick={()=>set(filtros.filter((_,j)=>j!==i))}>Remover</Button>{excluidas?.[i]!==undefined&&<p className="text-xs text-muted-foreground sm:col-span-5">{excluidas[i]} linha(s) excluída(s) por este filtro na prévia.</p>}</div>)}
 <Button type="button" size="sm" variant="outline" onClick={()=>set([...filtros,{coluna:base.colunas[0]??'',operador:'igual',valor:'',acao:'excluir'}])}>Adicionar filtro</Button></div>;
}

/** Ligação por uma ou mais colunas, em ordem, nos dois lados. */
function LigacaoFonte({fonte,base,juncao,onJuncao,resumo}:{fonte:Fonte;base:Fonte|undefined;juncao:Juncao;onJuncao:(j:Juncao)=>void;resumo?:ResumoLigacao|undefined}){
 const l=juncao.ligacoes.find(x=>x.fonte===fonte.id);const pares=l?paresLigacao(l):[];const linhas:[string,string][]=pares.length?pares:[['','']];
 const gravar=(ps:[string,string][])=>{const ok=ps.filter(([a,b])=>a&&b);const resto=juncao.ligacoes.filter(x=>x.fonte!==fonte.id);onJuncao({...juncao,ligacoes:[...resto,...(ok.length?[{fonte:fonte.id,chaveBase:ok[0]![0],chaveFonte:ok[0]![1],...(ok.length>1?{chavesBase:ok.map(p=>p[0]),chavesFonte:ok.map(p=>p[1])}:{})}]:[])]});};
 const [rasc,setRasc]=useState<[string,string][]|null>(null);const vis=rasc??linhas;
 const mudar=(i:number,lado:0|1,v:string)=>{const n=vis.map((p,k)=>k===i?(lado===0?[v,p[1]]:[p[0],v]) as [string,string]:p);setRasc(n);if(n.every(([a,b])=>a&&b)){gravar(n);setRasc(null);}};
 return <details className="mt-3"><summary className="cursor-pointer text-xs text-primary">{fonte.id} · {l?`Busca por ${pares.length} coluna(s)`:'Sem busca'}{resumo?` · ${resumo.casadas} casaram, ${resumo.naoCasadas} não casaram`:''}</summary>
 <div className="space-y-2 py-2">{vis.map(([a,b],i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2"><select aria-label={`Chave ${i+1} da base para ${fonte.id}`} className={sel} value={a} onChange={e=>mudar(i,0,e.target.value)}><option value="">Coluna da tabela base</option>{base?.colunas.map(c=><option key={c}>{c}</option>)}</select><select aria-label={`Chave ${i+1} em ${fonte.id}`} className={sel} value={b} onChange={e=>mudar(i,1,e.target.value)}><option value="">Coluna nesta tabela</option>{fonte.colunas.map(c=><option key={c}>{c}</option>)}</select><Button type="button" size="sm" variant="ghost" aria-label={`Remover chave ${i+1} de ${fonte.id}`} onClick={()=>{const n=vis.filter((_,k)=>k!==i);setRasc(null);gravar(n);}}>×</Button></div>)}
 <Button type="button" size="sm" variant="outline" onClick={()=>setRasc([...vis,['','']])}>Adicionar coluna à chave</Button>
 {resumo&&<p className={`text-xs ${resumo.naoCasadas?'text-destructive':'text-muted-foreground'}`}>Prévia: {resumo.casadas} registro(s) da base casaram e {resumo.naoCasadas} não casaram.</p>}</div></details>;
}
/** Coluna chave derivada: concatenação de textos fixos e colunas com zeros à esquerda. */
function ColunasDerivadas({fontes,derivadas,onChange}:{fontes:Fonte[];derivadas:ColunaDerivada[];onChange:(d:ColunaDerivada[])=>void}){
 const alt=(i:number,d:ColunaDerivada)=>onChange(derivadas.map((x,k)=>k===i?d:x));
 return <details className="mt-3" open={derivadas.length>0}><summary className="cursor-pointer text-xs text-primary">Colunas chave derivadas ({derivadas.length})</summary>
 <p className="py-1 text-xs text-muted-foreground">Monte uma chave juntando textos fixos e colunas completadas com zeros à esquerda. Se faltar um valor, a chave fica vazia.</p>
 {derivadas.map((d,i)=><div key={i} className="mb-2 space-y-2 rounded border border-border p-2 text-xs">
  <div className="grid gap-2 sm:grid-cols-2"><select aria-label={`Fonte da coluna derivada ${i+1}`} className={sel} value={d.fonte} onChange={e=>alt(i,{...d,fonte:e.target.value})}>{fontes.map(f=><option key={f.id} value={f.id}>{f.id}</option>)}</select><Input aria-label={`Nome da coluna derivada ${i+1}`} value={d.nome} onChange={e=>alt(i,{...d,nome:e.target.value})}/></div>
  {d.partes.map((p,k)=>{const setP=(np:ColunaDerivada['partes'][number])=>alt(i,{...d,partes:d.partes.map((x,m)=>m===k?np:x)});return <div key={k} className="grid grid-cols-[8rem_minmax(0,1fr)_6rem_auto] gap-2">
   <select aria-label={`Tipo da parte ${k+1} da coluna derivada ${i+1}`} className={sel} value={'texto' in p?'texto':'coluna'} onChange={e=>setP(e.target.value==='texto'?{texto:''}:{coluna:fontes.find(f=>f.id===d.fonte)?.colunas[0]??''})}><option value="coluna">Coluna</option><option value="texto">Texto fixo</option></select>
   {'texto' in p?<Input aria-label={`Texto da parte ${k+1} da coluna derivada ${i+1}`} value={p.texto} onChange={e=>setP({texto:e.target.value})}/>:<select aria-label={`Coluna da parte ${k+1} da coluna derivada ${i+1}`} className={sel} value={p.coluna} onChange={e=>setP({...p,coluna:e.target.value})}>{fontes.find(f=>f.id===d.fonte)?.colunas.map(c=><option key={c}>{c}</option>)}</select>}
   {'texto' in p?<span/>:<Input type="number" min={1} max={30} aria-label={`Dígitos da parte ${k+1} da coluna derivada ${i+1}`} placeholder="Dígitos" value={p.digitos??''} onChange={e=>{const n=Number(e.target.value);const {digitos:_d,...resto}=p;setP(n>0?{...resto,digitos:Math.min(30,Math.floor(n))}:resto);}}/>}
   <Button type="button" size="sm" variant="ghost" aria-label={`Remover parte ${k+1} da coluna derivada ${i+1}`} disabled={d.partes.length<2} onClick={()=>alt(i,{...d,partes:d.partes.filter((_,m)=>m!==k)})}>×</Button></div>;})}
  <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>alt(i,{...d,partes:[...d.partes,{coluna:fontes.find(f=>f.id===d.fonte)?.colunas[0]??''}]})}>Adicionar coluna</Button><Button type="button" size="sm" variant="outline" onClick={()=>alt(i,{...d,partes:[...d.partes,{texto:'-'}]})}>Adicionar texto</Button><Button type="button" size="sm" variant="ghost" onClick={()=>onChange(derivadas.filter((_,k)=>k!==i))}>Remover coluna derivada</Button></div>
 </div>)}
 {fontes.length>0&&<Button type="button" size="sm" variant="outline" onClick={()=>onChange([...derivadas,{fonte:fontes[0]!.id,nome:`chave_derivada_${derivadas.length+1}`,partes:[{coluna:fontes[0]!.colunas[0]??''}]}])}>Nova coluna chave derivada</Button>}
 </details>;
}

/** Proposta da IA pendente: confiança, exemplos reais antes → depois (calculados pelo motor) e aceitar/rejeitar. Editar = usar os campos ao lado. */
function PropostaIA({m,rastros,onAceitar,onRejeitar}:{m:ItemMapa;rastros:Rastro[]|undefined;onAceitar:()=>void;onRejeitar:()=>void}){
 const ex=exemplosAntesDepois(rastros,m.codigo);
 return <div className="mb-2 space-y-1 rounded border border-primary/40 bg-primary/5 p-2 text-xs"><p className="font-medium">Proposta da IA{m.confianca?` · confiança ${ROTULOS_CONFIANCA[m.confianca].toLowerCase()}`:''}</p>
 {ex.length?<ul>{ex.map((e,i)=><li key={i}>{exibirValor(e.antes,undefined)} → {exibirValor(e.depois,m.tipoSaida??(/^DT_/i.test(m.codigo)?'data':undefined))}</li>)}</ul>:<p className="text-muted-foreground">Exemplos aparecem quando a prévia é gerada com a base escolhida.</p>}
 <div className="flex gap-2"><Button type="button" size="sm" onClick={onAceitar}>Aceitar</Button><Button type="button" size="sm" variant="outline" onClick={onRejeitar}>Rejeitar</Button></div></div>;
}
