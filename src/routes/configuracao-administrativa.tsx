import { createFileRoute, Link, type ErrorComponentProps } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { queryOptions, useSuspenseQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Cabecalho } from '@/components/Markdown';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TemplatesDePara } from '@/components/TemplatesDePara';
import { listarLayouts, listarFrentesLayout, type LayoutResumo } from '@/lib/formatacao.functions';
import { salvarAbasHabilitadas } from '@/lib/configuracao-administrativa.functions';
import { abasPermitidas } from '@/lib/configuracao-administrativa';
import { nomeAba } from '@/lib/siglas-aneel';
const layoutsOptions = () => queryOptions({ queryKey: ['layouts-aneel'], queryFn: () => listarLayouts(), retry: false });
export const Route = createFileRoute('/configuracao-administrativa')({
  validateSearch: (s: Record<string, unknown>): { layout?: string; aba?: string; frente?: number } => ({ ...(typeof s['layout'] === 'string' ? { layout: s['layout'] } : {}), ...(typeof s['aba'] === 'string' ? { aba: s['aba'] } : {}), ...(s['frente'] != null && Number.isFinite(Number(s['frente'])) ? { frente: Math.max(0, Math.floor(Number(s['frente']))) } : {}) }),
  loader: ({ context }) => context.queryClient.ensureQueryData(layoutsOptions()),
  head: () => ({ meta: [{ title: 'Configuração administrativa | Guardião Auxiliar BRR' }, { name: 'description', content: 'Habilite abas e configure templates DE e PARA com correlações revisadas por frente.' }, { property: 'og:title', content: 'Configuração administrativa | Guardião Auxiliar BRR' }, { property: 'og:description', content: 'Controle da evolução das abas e referências privadas para o preenchimento Aneel.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: Administracao,
  errorComponent: ({ error }: ErrorComponentProps) => <div className="workspace-page"><Cabecalho titulo="Configuração administrativa" subtitulo="Acesso exclusivo da equipe interna autenticada." /><Card className="p-5"><p role="alert">{error instanceof Error ? error.message : 'Não foi possível carregar o painel.'}</p><Button asChild variant="outline" className="mt-4"><Link to="/configuracao-administrativa" reloadDocument>Reabrir painel</Link></Button></Card></div>,
  notFoundComponent: () => <p>Configuração não encontrada.</p>,
});
const sel = 'min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
function Administracao() {
  const { data: layouts } = useSuspenseQuery(layoutsOptions()), search = Route.useSearch(), navigate = Route.useNavigate();
  const layout = layouts.find(l => l.id === search.layout) ?? layouts.find(l => l.atual) ?? layouts[0];
  const [busy, setBusy] = useState(false);
  const getFrentes = useServerFn(listarFrentesLayout);
  const frentes = useQuery({ queryKey: ['frentes-layout', layout?.id], queryFn: () => getFrentes({ data: { id: layout!.id } }), enabled: !!layout, retry: false });
  const aba = layout?.estrutura.find(a => a.aba === search.aba && a.colunas.length) ?? layout?.estrutura.find(a => a.colunas.length);
  const fs = aba ? frentes.data?.[aba.aba] ?? [] : [], indice = Math.min(search.frente ?? 0, Math.max(0, fs.length - 1)), frente = fs[indice];
  return <div className="workspace-page"><Cabecalho titulo="Configuração administrativa" subtitulo="Toda a equipe interna pode habilitar abas e preparar referências DE × PARA. Configurar não altera entregas já abertas nem o arquivo original." />
    {!layout ? <Card className="p-5">Cadastre primeiro o <Link to="/layout-aneel" className="text-primary underline">Layout Aneel</Link>.</Card> : <>
      <Card className="mb-5 p-5"><label className="block space-y-2 text-sm"><span>Layout administrado</span><select aria-label="Layout administrado" className={sel} disabled={busy} value={layout.id} onChange={e => navigate({ to: '.', search: { layout: e.target.value } })}>{layouts.map(l => <option key={l.id} value={l.id}>{l.nome}{l.atual ? ' · atual' : ''}</option>)}</select></label></Card>
      <Habilitacao key={`${layout.id}/${layout.versao_configuracao ?? 0}`} layout={layout} busy={busy} />
      <Card className="my-5 p-5"><div className="grid gap-4 sm:grid-cols-2"><label className="block space-y-2 text-sm"><span>Aba dos templates</span><select aria-label="Aba dos templates" className={sel} disabled={busy} value={aba?.aba ?? ''} onChange={e => navigate({ to: '.', search: { layout: layout.id, aba: e.target.value, frente: 0 } })}>{layout.estrutura.filter(a => a.colunas.length).map(a => <option key={a.aba} value={a.aba}>{nomeAba(a.aba)}</option>)}</select></label><label className="block space-y-2 text-sm"><span>Frente dos templates</span><select aria-label="Frente dos templates" className={sel} disabled={busy || frentes.isPending || frentes.isError} value={indice} onChange={e => navigate({ to: '.', search: { layout: layout.id, aba: aba!.aba, frente: Number(e.target.value) } })}>{fs.map((f, i) => <option key={i} value={i}>{f.nome}</option>)}</select></label></div>{frentes.isPending && <p className="mt-3 text-sm">Conferindo frentes do layout…</p>}{frentes.isError && <p role="alert" className="mt-3 text-sm text-destructive">Não foi possível carregar as frentes do modelo.</p>}</Card>
      {aba && frente && <TemplatesDePara key={`${layout.id}/${aba.aba}/${indice}`} layoutId={layout.id} destino={{ ...aba, colunas: frente.colunas }} frente={indice} habilitada={abasPermitidas(layout.estrutura, layout.abas_habilitadas).some(a => a.aba === aba.aba)} onBusy={setBusy} />}
    </>}
  </div>;
}
function Habilitacao({ layout, busy }: { layout: LayoutResumo; busy: boolean }) {
  const qc = useQueryClient(), salvar = useServerFn(salvarAbasHabilitadas);
  const [abas, setAbas] = useState(() => abasPermitidas(layout.estrutura, layout.abas_habilitadas).map(a => a.aba));
  const gravar = useMutation({ mutationFn: () => salvar({ data: { layoutId: layout.id, abas, versao: layout.versao_configuracao ?? 0 } }), onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['layouts-aneel'] }); toast.success('Abas habilitadas atualizadas. Entregas existentes foram preservadas.'); }, onError: e => toast.error(e.message) });
  return <Card className="space-y-4 p-5"><h2 className="text-base font-semibold">Abas habilitadas · evolução do produto</h2><p className="text-sm text-muted-foreground">Novas entregas usam somente as abas habilitadas na abertura. Entregas anteriores mantêm seu escopo; uma aba desabilitada continua disponível para completar uma entrega que já a exigia.</p><p className="text-sm font-medium">{abas.length} de {layout.estrutura.length} abas selecionadas</p><fieldset disabled={busy || gravar.isPending} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{layout.estrutura.map(a => <label key={a.aba} className="flex items-start gap-2 rounded-md border border-border p-3 text-sm"><input type="checkbox" aria-label={`Habilitar ${a.aba}`} checked={abas.includes(a.aba)} onChange={e => setAbas(s => e.target.checked ? [...s, a.aba] : s.filter(x => x !== a.aba))} /><span>{nomeAba(a.aba)}</span></label>)}</fieldset><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || gravar.isPending} onClick={() => setAbas(layout.estrutura.map(a => a.aba))}>Selecionar todas as abas</Button><Button variant="outline" disabled={busy || gravar.isPending} onClick={() => setAbas([])}>Desmarcar todas as abas</Button><Button disabled={busy || gravar.isPending} onClick={() => gravar.mutate()}>Salvar abas habilitadas</Button></div>{!abas.length && <p className="text-sm text-destructive">Sem abas habilitadas, não será possível abrir novas entregas nem preencher sem entrega.</p>}</Card>;
}
