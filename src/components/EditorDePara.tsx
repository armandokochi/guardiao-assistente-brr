import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from '@/components/ui/table';
import {calculoSchema,descreverCalculo,type Calculo} from '@/lib/calculos-formatacao';
import {fontesAusentes,type CampoCatalogo} from '@/lib/configuracao-de-para';
import {type FiltroBase,type Fonte,type ItemMapa,type Juncao} from '@/lib/formatacao';
import type {AbaLayout} from '@/lib/layout-aneel';
const sel='min-h-9 w-full rounded-md border border-input bg-background px-2 text-xs';
const SEP='|||';
export function EditorDePara({destino,fontes,atuais,mapa,juncao,onMapa,onJuncao}:{destino:AbaLayout;fontes:Fonte[];atuais:Fonte[];mapa:ItemMapa[];juncao:Juncao;onMapa:(m:ItemMapa[])=>void;onJuncao:(j:Juncao)=>void}){
 const [busca,setBusca]=useState('');const base=fontes.find(f=>f.id===juncao.base);
 const mudar=(m:ItemMapa)=>onMapa([...mapa.filter(x=>x.codigo!==m.codigo),m]);
 return <div className="space-y-5">
 <div className="rounded-md border border-border p-4"><h2 className="text-sm font-semibold">DE · grupo de tabelas e buscas por chave</h2><p className="my-2 text-xs text-muted-foreground">Escolha a tabela que define as linhas de saída e relacione as demais por chave. Fontes históricas podem ser configuradas antes de reenviar os arquivos.</p>
 <label className="text-xs">Tabela que define as linhas<select aria-label="Tabela que define as linhas" className={sel} value={juncao.base} onChange={e=>onJuncao({base:e.target.value,ligacoes:[]})}><option value="">Selecione uma tabela fundamentada</option>{fontes.map(f=><option key={f.id} value={f.id}>{f.id}{atuais.some(a=>a.id===f.id)?'':' · Fonte ausente'}</option>)}</select></label>
 {base&&<label className="mt-3 block text-xs">Agrupar por colunas<select aria-label="Agrupar por colunas" multiple className={sel} value={juncao.agrupamento??[]} onChange={e=>onJuncao({...juncao,agrupamento:[...e.target.selectedOptions].map(x=>x.value)})}>{base.colunas.map(c=><option key={c}>{c}</option>)}</select></label>}
 {base&&<FiltrosBase base={base} juncao={juncao} onJuncao={onJuncao}/>}
 {fontes.filter(f=>f.id!==juncao.base).map(f=>{const l=juncao.ligacoes.find(x=>x.fonte===f.id);const mudarLig=(a:string,b:string)=>onJuncao({...juncao,ligacoes:[...juncao.ligacoes.filter(x=>x.fonte!==f.id),...(a&&b?[{fonte:f.id,chaveBase:a,chaveFonte:b}]:[])]});return <details key={f.id} className="mt-3"><summary className="cursor-pointer text-xs text-primary">{f.id} · {l?'Busca configurada':'Sem busca'}</summary><div className="grid gap-2 py-2 sm:grid-cols-2"><select aria-label={`Chave da base para ${f.id}`} className={sel} value={l?.chaveBase??''} onChange={e=>mudarLig(e.target.value,l?.chaveFonte??e.target.value)}><option value="">Chave da tabela base</option>{base?.colunas.map(c=><option key={c}>{c}</option>)}</select><select aria-label={`Chave em ${f.id}`} className={sel} value={l?.chaveFonte??''} onChange={e=>mudarLig(l?.chaveBase??e.target.value,e.target.value)}><option value="">Chave nesta tabela</option>{f.colunas.map(c=><option key={c}>{c}</option>)}</select></div></details>})}
 </div>
 <h2 className="text-sm font-semibold">PARA · {destino.aba} · campos do layout</h2><Input aria-label="Pesquisar campos de origem" placeholder="Pesquisar campos de origem" value={busca} onChange={e=>setBusca(e.target.value)}/>
 <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Campo Aneel</TableHead><TableHead>DE · origem / composição / cálculo</TableHead><TableHead>Fundamentação e revisão</TableHead></TableRow></TableHeader><TableBody>{destino.colunas.map(c=>{const m=mapa.find(x=>x.codigo===c.codigo);const ausentes=m?fontesAusentes(m,atuais):[];return <TableRow key={c.codigo}><TableCell className="min-w-36">{c.codigo}<span className="block text-xs text-muted-foreground">{c.nome}</span></TableCell><TableCell className="min-w-72"><select aria-label={`Origem de ${c.codigo}`} className={sel} value={m?.calculo?'__calculo__':m?.origem?`${m.origem.fonte}${SEP}${m.origem.coluna}`:''} onChange={e=>{if(e.target.value==='__calculo__')return;const [fonte,coluna]=e.target.value.split(SEP);mudar({codigo:c.codigo,origem:fonte&&coluna?{fonte,coluna}:null,justificativa:m?.justificativa??'Definido manualmente.',revisado:true})}}>{m?.calculo&&<option value="__calculo__">Composição / cálculo / somatório</option>}<option value="">Deixar pendente</option>{fontes.map(f=><optgroup key={f.id} label={f.id}>{f.colunas.filter(col=>!busca||col.toLowerCase().includes(busca.toLowerCase())||m?.origem?.coluna===col).map(col=><option key={col} value={`${f.id}${SEP}${col}`}>{col}{atuais.some(a=>a.id===f.id&&a.colunas.includes(col))?'':' · Fonte ausente'}</option>)}</optgroup>)}</select>
 <details className="mt-3"><summary className="cursor-pointer text-xs text-primary">Composição e cálculo de {c.codigo}</summary><EditorCalculo codigo={c.codigo} fontes={fontes} calculo={m?.calculo??null} disabled={false} onChange={calculo=>mudar({codigo:c.codigo,origem:null,calculo,justificativa:m?.justificativa??'Definido manualmente.',revisado:true})}/></details>{m?.calculo&&<p className="mt-2 text-xs">{descreverCalculo(m.calculo)}</p>}{ausentes.map(a=><p key={a} className="mt-2 text-xs text-destructive">Fonte ausente · {a}</p>)}</TableCell><TableCell className="min-w-56"><textarea className="w-full rounded-md border border-input bg-background p-2 text-xs" aria-label={`Justificativa de ${c.codigo}`} value={m?.justificativa??''} onChange={e=>mudar({...m,codigo:c.codigo,origem:m?.origem??null,justificativa:e.target.value})}/><label className="mt-2 flex gap-2 text-xs"><input type="checkbox" aria-label={`Revisado ${c.codigo}`} checked={m?.revisado??false} onChange={e=>mudar({...m,codigo:c.codigo,origem:m?.origem??null,revisado:e.target.checked})}/>Revisado · preservar nas sugestões</label></TableCell></TableRow>})}</TableBody></Table></div></div>;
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

const OPS:{v:FiltroBase['operador'];r:string}[]=[{v:'igual',r:'igual a'},{v:'diferente',r:'diferente de'},{v:'preenchido',r:'preenchido'},{v:'vazio',r:'vazio'}];
/** Filtros estruturados da base, ex.: somente obras encerradas no ROA. Valores múltiplos separados por ";". */
function FiltrosBase({base,juncao,onJuncao}:{base:Fonte;juncao:Juncao;onJuncao:(j:Juncao)=>void}){
 const filtros=juncao.filtros??[];const set=(f:FiltroBase[])=>onJuncao({...juncao,filtros:f});
 return <div className="mt-3 space-y-2"><p className="text-xs font-medium">Filtrar linhas da base</p><p className="text-xs text-muted-foreground">Ex.: no ROA, manter só obras encerradas (coluna de situação igual a ENCERRADA). Vários valores: separe por ";".</p>
 {filtros.map((f,i)=><div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
  <select aria-label={`Coluna do filtro ${i+1}`} className={sel} value={f.coluna} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,coluna:e.target.value}:x))}>{base.colunas.map(c=><option key={c}>{c}</option>)}</select>
  <select aria-label={`Condição do filtro ${i+1}`} className={sel} value={f.operador} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,operador:e.target.value as FiltroBase['operador']}:x))}>{OPS.map(o=><option key={o.v} value={o.v}>{o.r}</option>)}</select>
  {f.operador==='igual'||f.operador==='diferente'?<Input aria-label={`Valor do filtro ${i+1}`} value={f.valor??''} onChange={e=>set(filtros.map((x,j)=>j===i?{...x,valor:e.target.value}:x))}/>:<span/>}
  <Button type="button" size="sm" variant="outline" onClick={()=>set(filtros.filter((_,j)=>j!==i))}>Remover</Button></div>)}
 <Button type="button" size="sm" variant="outline" onClick={()=>set([...filtros,{coluna:base.colunas[0]??'',operador:'igual',valor:''}])}>Adicionar filtro</Button></div>;
}
