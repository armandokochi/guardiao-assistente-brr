import { useId, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SeletorOrigem } from './SeletorOrigem';
import { descreverItem } from '@/lib/editor-de-para-vista';
import type { Fonte, ItemMapa } from '@/lib/formatacao';
import { VAZIO_JUSTIFICADO, type resumirConfiguracao } from '@/lib/configuracao-passo3';
type Campo = ReturnType<typeof resumirConfiguracao>['campos'][number];
function Decisao({campo, fontes, onDecidir}: {campo: Campo; fontes: Fonte[]; onDecidir: (m: ItemMapa) => void}) {
  const [escolher, setEscolher] = useState(false), [justificar, setJustificar] = useState(false), [motivo, setMotivo] = useState('');
  const s = campo.sugestao;
  const sequenciaSugerida = campo.codigo.toUpperCase() === 'IDE_RO_ANALITICO';
  const escolherSequencia = () => { onDecidir({codigo:campo.codigo,origem:null,regra:{passos:[{tipo:'sequencia'}]},revisado:true,justificativa:'Gerado pelo sistema: sequência 1..n, conforme a ordem das linhas geradas após os filtros.'}); setEscolher(false); };

  return <Card className="space-y-2 p-3" role="region" aria-label={`Decisão de ${campo.codigo}`}>
    <p className="text-sm font-medium">{campo.codigo} · {campo.nome} · {campo.atencao ? 'Precisa de atenção' : 'Pendente'}</p>
    <p className="break-words text-xs">{sequenciaSugerida ? 'Sugestão: Sequência automática · 1..n. O sistema numera as linhas geradas, sem coluna de origem.' : s?.fonte && s.coluna ? `Sugestão: ${s.fonte} · ${s.coluna}` : 'Nenhuma origem segura foi encontrada. Escolha uma coluna ou justifique o vazio.'}</p>
    <p className="break-words text-xs text-muted-foreground">{s?.evidencia ?? campo.item?.justificativa}</p>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={!sequenciaSugerida && (!s?.fonte || !s.coluna)} onClick={() => { if(sequenciaSugerida) { escolherSequencia(); return; } if(s?.fonte && s.coluna) onDecidir({codigo:campo.codigo,origem:{fonte:s.fonte,coluna:s.coluna},revisado:true,justificativa:`Vínculo aceito: ${s.evidencia}`.slice(0,1000)}); }}>Aceitar</Button>
      <Button size="sm" variant="outline" aria-expanded={escolher} onClick={()=>setEscolher(!escolher)}>Escolher outra</Button>
      <Button size="sm" variant="ghost" aria-expanded={justificar} onClick={()=>setJustificar(!justificar)}>Deixar pendente</Button>
    </div>
    {escolher && <SeletorOrigem codigo={campo.codigo} fontes={fontes} atuais={fontes} valor={campo.item?.origem ?? null} temCalculo={false} onSequencia={escolherSequencia} onChange={v=>{onDecidir({codigo:campo.codigo,origem:v,revisado:!!v,justificativa:v?'Origem escolhida na conferência do passo 3.':'Pendente por decisão do usuário.'});setEscolher(false);}}/>}
    {justificar && <div className="space-y-2"><p className="text-xs">O campo ficará vazio, nunca zero. Para avançar com este vazio, registre o motivo; sem justificativa ele continua pendente.</p><Input aria-label={`Justificativa do vazio de ${campo.codigo}`} value={motivo} onChange={e=>setMotivo(e.target.value)} placeholder="Por que este campo deve ficar vazio?" maxLength={900}/><Button size="sm" disabled={motivo.trim().length<3} onClick={()=>onDecidir({codigo:campo.codigo,origem:null,revisado:true,justificativa:VAZIO_JUSTIFICADO+motivo.trim()})}>Confirmar vazio justificado</Button></div>}
  </Card>;
}
export function ResumoConfiguracao({resumo,fontes,onDecidir}: {resumo: ReturnType<typeof resumirConfiguracao>; fontes: Fonte[]; onDecidir:(m:ItemMapa)=>void}) {
  const [aberto, setAberto] = useState(false);
  const listaId = useId();
  const automaticos = resumo.campos.filter(c=>c.vinculado && !c.item?.revisado && (c.item?.propostaPerfil || c.item?.justificativa?.startsWith("Vínculo automático:"))).length;
  return <div className="my-3 space-y-3">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <p role="status" className="min-w-0 text-sm font-semibold">{resumo.vinculados} de {resumo.campos.length} campos vinculados{automaticos === resumo.vinculados && automaticos > 0 ? " automaticamente" : ""} · {resumo.atencao} precisam de atenção · {resumo.pendentes} pendentes{resumo.vazios ? ` · ${resumo.vazios} vazios justificados` : ''}</p>
      <Button type="button" variant="outline" size="sm" className="shrink-0" aria-expanded={aberto} aria-controls={listaId} onClick={()=>setAberto(!aberto)}>
        {aberto ? <Minimize2 className="h-4 w-4" aria-hidden="true"/> : <Maximize2 className="h-4 w-4" aria-hidden="true"/>}
        {aberto ? 'Reduzir' : 'Maximizar'}
      </Button>
    </div>
    <div id={listaId} hidden={!aberto} className="space-y-3">
      <p className="text-xs text-muted-foreground">Perfil e vínculo automático não consomem IA. As propostas permanecem disponíveis para a revisão final antes de aprovar e salvar.</p>
      {resumo.faltam.map(c=><Decisao key={c.codigo} campo={c} fontes={fontes} onDecidir={onDecidir}/>)}
      <details><summary className="cursor-pointer text-xs text-primary">Ver campos vinculados e justificativas</summary><ul className="mt-2 space-y-2 text-xs">{resumo.campos.filter(c=>c.resolvido).map(c=><li key={c.codigo}><strong>{c.codigo}</strong> · {c.vazio?'Vazio justificado':descreverItem(c.item)}<p className="text-muted-foreground">{c.item?.justificativa}</p></li>)}</ul></details>
    </div>
  </div>;
}
