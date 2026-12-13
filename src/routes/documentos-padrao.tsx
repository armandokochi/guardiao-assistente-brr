import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute, Link, useBlocker, type ErrorComponentProps } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { queryOptions, useSuspenseQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Cabecalho } from '@/components/Markdown';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { listarDocumentosPadrao, salvarDocumentosPadrao } from '@/lib/documentos-padrao.functions';
import { itensPadrao, PROCESSOS_DOCUMENTOS, ROTULOS_PROCESSOS, type ItemPadraoDocumento, type ProcessoDocumentos } from '@/lib/documentos-padrao';
const options = () => queryOptions({ queryKey: ['documentos'], queryFn: () => listarDocumentosPadrao(), retry: false, refetchOnWindowFocus: false });
export const Route = createFileRoute('/documentos-padrao')({
  validateSearch: (s: Record<string, unknown>): { busca?: string } => typeof s['busca'] === 'string' ? { busca: s['busca'] } : {},
  loader: ({ context }) => context.queryClient.ensureQueryData(options()),
  head: () => ({ meta: [
    { title: 'Documentos padrão | Guardião Auxiliar BRR' },
    { name: 'description', content: 'Escolha os documentos padrão da equipe para Formatação, Análise e Assistente.' },
    { property: 'og:title', content: 'Documentos padrão | Guardião Auxiliar BRR' },
    { property: 'og:description', content: 'Referências independentes por processo, com escolhas manuais preservadas.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: DocumentosPadrao,
  errorComponent: ({ error }: ErrorComponentProps) => <div className="workspace-page"><Cabecalho titulo="Documentos padrão" subtitulo="Configuração compartilhada pela equipe interna." /><Card className="p-5"><p role="alert">{error instanceof Error ? error.message : 'Não foi possível carregar os padrões.'}</p><Button asChild variant="outline" className="mt-4"><Link to="/documentos-padrao" reloadDocument>Reabrir configuração</Link></Button></Card></div>,
  notFoundComponent: () => <p>Configuração de documentos não encontrada.</p>,
});
function DocumentosPadrao() {
  const { data: docs } = useSuspenseQuery(options()), qc = useQueryClient();
  const search = Route.useSearch(), navigate = Route.useNavigate();
  const [rascunho, setRascunho] = useState<ItemPadraoDocumento[] | null>(null);
  const salvar = useServerFn(salvarDocumentosPadrao);
  const itens = rascunho ?? itensPadrao(docs);
  const gravar = useMutation({ mutationFn: () => salvar({ data: { itens } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['documentos'] }); setRascunho(null); toast.success('Padrões salvos para toda a equipe. Seleções manuais e conversas existentes foram preservadas.'); },
    onError: e => avisarErro(e.message),
  });
  useBlocker({ shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname && rascunho !== null && !window.confirm('Sair sem salvar as marcações de documentos padrão?'), enableBeforeUnload: rascunho !== null });
  function marcar(id: string, processo: ProcessoDocumentos, checked: boolean) {
    setRascunho(itens.map(i => i.id === id ? { ...i, processos: checked ? [...new Set([...i.processos, processo])] : i.processos.filter(p => p !== processo) } : i));
  }
  const busca = (search.busca ?? '').slice(0, 200);
  const visiveis = docs.filter(d => `${d.nome} ${d.tipo} ${d.arquivo_nome ?? ''}`.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR')));
  return <div className="workspace-page"><Cabecalho titulo="Documentos padrão" subtitulo="Escolha as referências iniciais de cada processo. Um documento pode fazer sentido em uma área e não em outra. Os padrões são compartilhados por toda a equipe interna." />
    <Card className="space-y-5 p-5">
      <p className="text-sm text-muted-foreground">As marcações definem a seleção inicial, não uma restrição de uso. Você pode ajustar os documentos durante o trabalho ou usar a ação Usar documentos padrão. Conversas existentes mantêm a seleção, inclusive ao iniciar Novo chat.</p>
      <div className="grid gap-3 sm:grid-cols-3">{PROCESSOS_DOCUMENTOS.map(p => <div key={p} className="rounded-md border border-border p-3"><p className="text-sm font-medium">{ROTULOS_PROCESSOS[p]}</p><p className="mt-1 text-sm text-muted-foreground">{itens.filter(i => i.processos.includes(p)).length} documento(s) padrão</p></div>)}</div>
      <label className="block space-y-2 text-sm"><span>Buscar documento</span><Input aria-label="Buscar documento" value={busca} placeholder="Nome, tipo ou arquivo" onChange={e => navigate({ to: '.', replace: true, search: e.target.value ? { busca: e.target.value } : {} })} /></label>
      <Table><TableHeader><TableRow><TableHead>Documento de referência</TableHead>{PROCESSOS_DOCUMENTOS.map(p => <TableHead key={p} className="text-center">{ROTULOS_PROCESSOS[p]}</TableHead>)}</TableRow></TableHeader><TableBody>
        {visiveis.map(d => <TableRow key={d.id}><TableCell><p className="font-medium">{d.nome}</p><p className="mt-1 text-xs text-muted-foreground">{d.tipo}{d.versao ? ` · v. ${d.versao}` : ''}{d.arquivo_nome ? ` · ${d.arquivo_nome}` : ''}</p></TableCell>{PROCESSOS_DOCUMENTOS.map(p => <TableCell key={p} className="text-center"><input type="checkbox" className="h-4 w-4 accent-primary" aria-label={`${ROTULOS_PROCESSOS[p]} · ${d.nome}`} disabled={gravar.isPending} checked={itens.find(i => i.id === d.id)?.processos.includes(p) ?? false} onChange={e => marcar(d.id, p, e.target.checked)} /></TableCell>)}</TableRow>)}
        {!visiveis.length && <TableRow><TableCell colSpan={4}>{docs.length ? 'Nenhum documento corresponde à busca.' : 'Nenhum documento cadastrado. Cadastre os arquivos em Documentos contábeis.'}</TableCell></TableRow>}
      </TableBody></Table>
      <p className="text-xs text-muted-foreground">Novos documentos começam sem marcações. Nenhum arquivo ou template DE/PARA é alterado. Sem marcações em um processo, ele começa sem documentos selecionados.</p>
      <div className="flex flex-wrap gap-2"><Button disabled={!rascunho || gravar.isPending} onClick={() => gravar.mutate()}>{gravar.isPending ? 'Salvando padrões…' : 'Salvar padrões'}</Button><Button variant="outline" disabled={gravar.isPending} onClick={() => { if (rascunho && !window.confirm('Descartar marcações não salvas e recarregar os padrões?')) return; setRascunho(null); void qc.invalidateQueries({ queryKey: ['documentos'] }); }}>Recarregar padrões</Button><Button asChild variant="outline"><Link to="/documentos">Gerenciar documentos</Link></Button></div>
      {rascunho && <p role="status" className="text-sm text-warning">Há marcações não salvas.</p>}
      {gravar.isError && <p role="alert" className="text-sm text-destructive">{gravar.error.message}</p>}
    </Card>
  </div>;
}
