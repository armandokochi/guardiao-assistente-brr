import { FaixaContexto } from "@/components/FaixaContexto";
import { createFileRoute } from '@tanstack/react-router';
import { FileCheck2, Download, Info } from 'lucide-react';
import { Cabecalho } from '@/components/Markdown';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import dados from '@/test/fixtures/conformidade-roa-relatorio.json';
import { CAMADAS, ROTULOS_CAMADA, mostrarValor, relatorioMarkdown, relatorioExcel, resumoConformidade, type RelatorioConformidade, type StatusConformidade } from '@/lib/conformidade-roa';

export const Route=createFileRoute('/conformidade-roa')({
  head:()=>({meta:[
    {title:'Conformidade do ROA | Guardião Auxiliar BRR'},
    {name:'description',content:'Auditoria somente leitura dos 32 campos do ROA e dos tipos de regra, com evidências e lacunas.'},
    {property:'og:title',content:'Conformidade do ROA | Guardião Auxiliar BRR'},
    {property:'og:description',content:'Conformidade por campo, suporte de regras e relatório exportável, sem alterar a operação.'},
    {property:'og:type',content:'website'},
    {name:'twitter:card',content:'summary'},
  ]}),
  component:ConformidadeRoa,
});
const relatorio=dados as unknown as RelatorioConformidade;
function Selo({status}:{status:StatusConformidade}) {return <Badge variant={status==='FALHA'?'destructive':status==='PARCIAL'?'outline':'secondary'}>{status}</Badge>;}
function baixar(blob:Blob,nome:string) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function ConformidadeRoa() {
  const r=relatorio,s=resumoConformidade(r);
  return <div className="workspace-page">
    <Cabecalho titulo="Conformidade do ROA" subtitulo="P12.1 · Auditoria somente leitura. Nenhuma regra ou configuração é alterada aqui." /><FaixaContexto nota="Auditoria do pacote oficial, independente do contexto" />
    <Card className="mb-5 space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0"><div className="flex items-center gap-2"><FileCheck2 className="size-5 shrink-0 text-primary" /><h2 className="font-semibold">32 campos e filtro de linhas</h2></div>
          <p className="mt-2 text-2xl font-semibold" aria-label="Resumo da conformidade">{s.ok} OK · {s.parcial} PARCIAL · {s.falha} FALHA</p>
          <p className="mt-1 text-sm text-muted-foreground">Casos C1–C12 e bordas · filtro T14: {r.filtro.status} · gabarito oficial: {r.gabarito.percentual}% pelo comparador existente.</p>
        </div>
        <div className="flex flex-wrap items-start gap-2"><Button variant="outline" onClick={()=>baixar(new Blob([relatorioMarkdown(r)],{type:'text/markdown;charset=utf-8'}),'conformidade-roa.md')}><Download className="mr-2 size-4" />Baixar Markdown</Button><Button onClick={()=>baixar(new Blob([relatorioExcel(r) as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'conformidade-roa.xlsx')}><Download className="mr-2 size-4" />Baixar Excel</Button></div>
      </div>
      <p className="text-xs text-muted-foreground">Auditoria de {r.data} · versão {r.versao.slice(0,12)}. Retrato dos arquivos testados, não uma leitura das configurações atuais do Lovable Cloud.</p>
      <div className="rounded-md border border-border bg-muted/40 p-3 text-sm"><Info className="mr-2 inline size-4 text-primary" />FALHA significa divergência do esperado original; testes verdes confirmam que ela foi reproduzida, não que foi corrigida. Nenhuma lacuna será corrigida nesta etapa.</div>
      <details><summary className="cursor-pointer text-sm font-medium text-primary">Metodologia e limites da evidência</summary><ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{r.metodologia.map(m=><li key={m}>{m}</li>)}</ul></details>
    </Card>
    <Card className="mb-5 space-y-3 p-5">
      <h2 className="font-semibold">IA simulada · verificação de suporte no prompt/contrato</h2>
      <p className="text-sm">{r.ia.suportados} de {r.ia.total} campos do perfil aceitos na validação simulada. Não é “acerto” de modelo. Nenhuma chamada de IA foi feita.</p>
      <p className="text-sm text-muted-foreground">{r.ia.contexto}</p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" role="switch" aria-label="Modo real de IA" checked={false} disabled readOnly />Modo real desligado · até 6 chamadas, somente após habilitação e confirmação de custo por Luis.</label>
      <p className="text-xs text-muted-foreground">Esta auditoria não habilita o modo real nem executa o P12.2.</p>
    </Card>
    <Card className="mb-5 p-5"><h2 className="mb-3 font-semibold">Tipos T1–T14 · seis camadas</h2>
      <div className="mb-3 grid gap-2 sm:grid-cols-3">{CAMADAS.map(c=>{const sim=r.tipos.filter(t=>t.camadas[c]==='Sim').length,parcial=r.tipos.filter(t=>t.camadas[c]==='Parcial').length;return <p key={c} className="text-sm"><strong>{ROTULOS_CAMADA[c]}</strong>: {sim} Sim · {parcial} Parcial · {14-sim-parcial} Não</p>;})}</div>
      <div className="overflow-x-auto"><Table aria-label="Suporte aos tipos de regra"><TableHeader><TableRow><TableHead>Tipo</TableHead>{CAMADAS.map(c=><TableHead key={c}>{ROTULOS_CAMADA[c]}</TableHead>)}<TableHead>Vínculo automático</TableHead><TableHead>Evidências</TableHead></TableRow></TableHeader><TableBody>{r.tipos.map(t=><TableRow key={t.id}><TableCell className="min-w-40 font-medium">{t.id} · {t.nome}</TableCell>{CAMADAS.map(c=><TableCell key={c}>{t.camadas[c]}</TableCell>)}<TableCell>{t.vinculo}</TableCell><TableCell className="min-w-64"><details><summary className="cursor-pointer text-primary">Ver evidências de {t.id}</summary><p className="mt-2 text-xs">{t.limite}</p><ul className="mt-2 space-y-2 text-xs">{CAMADAS.map(c=><li key={c}><strong>{ROTULOS_CAMADA[c]}:</strong> {t.evidencias[c]}</li>)}</ul></details></TableCell></TableRow>)}</TableBody></Table></div>
    </Card>
    <Card className="mb-5 p-5"><h2 className="mb-2 font-semibold">Conferência por campo</h2><p className="mb-3 text-sm text-muted-foreground">“Perfil aplica” indica configuração disponível; a execução correta é avaliada pelo status e pelos valores. “IA” indica suporte de representação, nunca proposta real.</p>
      <div className="overflow-x-auto"><Table aria-label="Conformidade dos 32 campos"><TableHeader><TableRow><TableHead>#</TableHead><TableHead>Campo / regras</TableHead><TableHead>Editor</TableHead><TableHead>IA (suporte)</TableHead><TableHead>Perfil aplica</TableHead><TableHead>Vínculo isolado</TableHead><TableHead>Status da execução</TableHead><TableHead>Obtido × esperado / trilha</TableHead></TableRow></TableHeader><TableBody>{r.campos.map(c=><TableRow key={c.campo}><TableCell>{c.numero}</TableCell><TableCell className="min-w-48"><p className="font-medium">{c.campo}</p><p className="text-xs text-muted-foreground">{c.tipos.join(' · ')}</p></TableCell><TableCell>{c.editor}</TableCell><TableCell>{c.ia}</TableCell><TableCell>{c.perfil}</TableCell><TableCell>{c.vinculo}</TableCell><TableCell><Selo status={c.status} /></TableCell><TableCell className="min-w-72"><details><summary className="cursor-pointer text-primary">Ver casos de {c.campo} ({c.comparacoes.length})</summary><p className="mt-2 text-xs">Regra atual: {c.descricao}</p><ul className="my-2 space-y-2 text-xs">{c.comparacoes.map((x,i)=><li key={`${x.caso}-${i}`}><strong>{x.caso} · {x.status}</strong>: {mostrarValor(x.obtido)} × {mostrarValor(x.esperado)}{x.nota&&<p className="text-muted-foreground">{x.nota}</p>}</li>)}</ul><p className="text-xs">Causa provável / limite: {c.causa}</p><p className="mt-1 break-words text-xs text-muted-foreground">Revisar, sem alterar agora: {c.ajustar}</p></details></TableCell></TableRow>)}</TableBody></Table></div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm"><strong>Filtro de linhas (T14) · C9</strong><Selo status={r.filtro.status} /><span>{mostrarValor(r.filtro.obtido)} × {mostrarValor(r.filtro.esperado)}. {r.filtro.nota}</span></div>
    </Card>
    <Card className="mb-5 space-y-3 p-5"><h2 className="font-semibold">Perfil e vínculo automático (P11)</h2><p className="text-sm">Perfil reconhecido: {r.p11.reconhecido?'Sim':'Não'} · {r.p11.configurados}/32 campos configurados · base: {r.p11.base}.</p><p className="text-sm text-muted-foreground">Vínculo isolado de confiança alta: {r.p11.camposAutomaticos.join(', ')}. Origem-65 enviada primeiro. O perfil contém as transformações que o vínculo isolado não sintetiza.</p><p className="text-sm">Gabarito: {r.gabarito.linhas.toLocaleString('pt-BR')} linhas · VL_TOT {r.gabarito.soma.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})} · {r.gabarito.negativos} negativos · {r.gabarito.flags} flags.</p><p className="text-xs text-muted-foreground">O comparador existente ignora IDE_RO_ANALITICO. A sequência 1..n foi conferida separadamente; o efeito dos identificadores históricos está na lista de lacunas.</p></Card>
    <Card className="mb-5 space-y-3 p-5"><h2 className="font-semibold">Casos de borda</h2>{r.bordas.map(b=><div key={b.nome} className="rounded-md border border-border p-3"><div className="flex items-center gap-2"><Selo status={b.status} /><h3 className="text-sm font-medium">{b.nome}</h3></div><p className="mt-2 text-sm text-muted-foreground">{b.evidencia}</p></div>)}</Card>
    <Card className="mb-5 space-y-3 p-5"><h2 className="font-semibold">Lacunas por impacto · nenhuma correção aplicada</h2><p className="text-sm text-muted-foreground">Ordenadas por quantidade de campos afetados. “Não afeta” significa que não mudou a comparação atual do pacote, não que nunca poderá afetar outro arquivo. Achados podem se sobrepor.</p>{r.lacunas.map(l=><details key={l.id} className="rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-medium"><span className="text-primary">{l.id}</span> · {l.titulo} · {l.campos.length} campo(s) · {l.impacto}</summary><div className="mt-3 space-y-2 text-sm"><p>Campos: {l.campos.join(', ')||'Filtro de linhas (fora dos 32 campos)'}</p><p>{l.evidencia}</p><p><strong>Sugestão não aplicada:</strong> {l.sugestao}</p><p className="text-muted-foreground">{l.situacao}</p></div></details>)}</Card>
    <Card className="space-y-3 p-5"><h2 className="font-semibold">Evidências e reprodução</h2><p className="break-words font-mono text-xs">{r.comando}</p><details><summary className="cursor-pointer text-sm text-primary">Saída bruta dos testes e rastros</summary><pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs">{r.bruto}</pre></details><details><summary className="cursor-pointer text-sm text-primary">Resultado da suíte completa</summary><pre className="mt-3 overflow-auto whitespace-pre-wrap text-xs">{r.suite}</pre></details><details><summary className="cursor-pointer text-sm text-primary">Arquivos auditados e SHA-256</summary><ul className="mt-3 space-y-2 text-xs">{Object.entries(r.fontes).map(([p,h])=><li className="break-all" key={p}>{p}: {h}</li>)}</ul></details></Card>
  </div>;
}
