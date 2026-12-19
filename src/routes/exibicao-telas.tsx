import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Cabecalho } from "@/components/Markdown";
import { CHAVE_EXIBICAO, useExibicaoTelas } from "@/components/ExibicaoTelas";
import { salvarExibicaoTelas } from "@/lib/exibicao-telas.functions";
import { PASSOS_OCULTAVEIS, telasConfiguraveis, type ExibicaoTelas } from "@/lib/exibicao-telas";
import { PASSOS } from "@/lib/passos-formatacao";
import { avisarErro } from "@/lib/erros-ui";

export const Route = createFileRoute("/exibicao-telas")({
  head: () => ({
    meta: [
      { title: "Exibição de telas | Guardião Auxiliar BRR" },
      { name: "description", content: "Escolha quais telas aparecem no menu e no Painel para toda a equipe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Exibição de telas | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Ocultar ou exibir telas sem desligar o que elas fazem." },
    ],
  }),
  component: ExibicaoTelasPage,
});

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

function ExibicaoTelasPage() {
  const { consulta } = useExibicaoTelas();
  return (
    <div className="workspace-page">
      <Cabecalho titulo="Exibição de telas" subtitulo="Escolha quais telas aparecem no menu e nos atalhos do Painel. A escolha vale para toda a equipe." />
      <p role="note" className="mb-5 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        Ocultar é só exibição: nada do que a tela faz é desligado. Regras, críticas, processamentos, entregas, perfis e documentos continuam valendo. Quem abrir uma tela oculta pelo endereço ou por um botão interno vê o aviso “Esta tela está oculta”.
      </p>
      {consulta.isPending && <p role="status" className="text-sm">Carregando a exibição de telas…</p>}
      {consulta.isError && (
        <div role="alert" className="work-panel space-y-3 text-sm">
          <p>Não foi possível carregar a exibição de telas. Enquanto isso, todas as telas continuam exibidas.</p>
          <Button variant="outline" onClick={() => void consulta.refetch()}>Tentar novamente</Button>
        </div>
      )}
      {consulta.data && <Editor key={consulta.data.versao} dados={consulta.data} />}
    </div>
  );
}

function Editor({ dados }: { dados: ExibicaoTelas }) {
  const qc = useQueryClient();
  const salvar = useServerFn(salvarExibicaoTelas);
  const telas = useMemo(() => telasConfiguraveis(), []);
  const [ocultas, setOcultas] = useState<string[]>(dados.ocultas);
  const [passosOcultos, setPassosOcultos] = useState<number[]>(dados.passosOcultos ?? []);
  const grupos = useMemo(() => [...new Set(telas.map((t) => t.grupo))], [telas]);
  const alterado = passosOcultos.length !== (dados.passosOcultos ?? []).length || passosOcultos.some(p => !dados.passosOcultos?.includes(p)) || ocultas.length !== dados.ocultas.length || ocultas.some((c) => !dados.ocultas.includes(c));
  const gravar = useMutation({
    mutationFn: () => salvar({ data: { ocultas, passosOcultos, versao: dados.versao } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: CHAVE_EXIBICAO }); toast.success("Exibição de telas salva para toda a equipe. Nada do que as telas fazem foi desligado."); },
    onError: (e) => avisarErro(e.message),
  });
  const exibidas = telas.length - ocultas.length;
  const mudar = (chave: string, exibir: boolean) => setOcultas((s) => (exibir ? s.filter((c) => c !== chave) : [...s, chave]));
  return (
    <div className="space-y-5">
      <section className="work-panel space-y-4" aria-labelledby="telas-titulo">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h2 id="telas-titulo" className="text-base font-semibold">Telas do menu</h2>
            <p className="mt-1 text-sm">{exibidas} de {telas.length} telas exibidas</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">O Painel, Entregas Aneel e esta tela ficam sempre visíveis. O acesso a Exibição de telas fica dentro de Entregas Aneel.</p>
        <fieldset disabled={gravar.isPending} className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {grupos.map((g) => (
            <div key={g} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase text-muted-foreground">{g}</h3>
              <ul className="space-y-2">
                {telas.filter((t) => t.grupo === g).map((t) => {
                  const exibida = !ocultas.includes(t.chave);
                  return (
                    <li key={t.chave} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border p-3 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{t.label}</span>
                        <span className={`text-xs ${exibida ? "text-muted-foreground" : "text-warning"}`}>{exibida ? "Exibida" : "Oculta"}</span>
                      </span>
                      <Switch aria-label={`Exibir ${t.label}`} checked={exibida} onCheckedChange={(v) => mudar(t.chave, v)} className="shrink-0" />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </fieldset>
        <section aria-labelledby="passos-titulo" className="space-y-3 border-t border-border pt-4">
          <h2 id="passos-titulo" className="text-base font-semibold">Passos da Formatação Aneel</h2>
          <p className="text-xs text-muted-foreground">Os passos 2, 5 e 7 ficam sempre visíveis. Ocultar mantém os efeitos: contexto e ROA, padrão reconhecido completo, sem prévia visual e TXT_DOC. No Passo 5, “Aprovar, salvar e avançar” só salva após seu clique e as confirmações necessárias. Uma decisão pendente reexibe o passo com o motivo.</p>
          <fieldset disabled={gravar.isPending} className="grid gap-2 md:grid-cols-2">
            {PASSOS.map((nome, i) => {
              const numero = i + 1, configuravel = (PASSOS_OCULTAVEIS as readonly number[]).includes(numero);
              return <label key={nome} className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm">
                <span>Passo {numero} · {nome}<span className="block text-xs text-muted-foreground">{configuravel ? (passosOcultos.includes(numero) ? "Oculto · efeitos preservados" : "Exibido") : "Sempre visível"}</span></span>
                <Switch aria-label={`Exibir Passo ${numero} · ${nome}`} disabled={!configuravel} checked={!passosOcultos.includes(numero)} onCheckedChange={v => setPassosOcultos(p => v ? p.filter(n => n !== numero) : [...p, numero])} />
              </label>;
            })}
          </fieldset>
          <Button variant="outline" disabled={gravar.isPending} onClick={() => setPassosOcultos([1,3,4,6])}>Manter somente passos 2, 5 e 7</Button>
        </section>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!alterado || gravar.isPending} onClick={() => gravar.mutate()}>{gravar.isPending ? "Salvando…" : "Salvar exibição"}</Button>
          <Button variant="outline" disabled={(!ocultas.length && !passosOcultos.length) || gravar.isPending} onClick={() => { setOcultas([]); setPassosOcultos([]); }}>Exibir todas</Button>
          <Button variant="outline" disabled={!alterado || gravar.isPending} onClick={() => { setOcultas(dados.ocultas); setPassosOcultos(dados.passosOcultos ?? []); }}>Desfazer alterações</Button>
        </div>
        {alterado && <p role="status" className="text-xs text-warning">Há alterações não salvas.</p>}
      </section>
      <section className="work-panel space-y-3" aria-labelledby="historico-titulo">
        <h2 id="historico-titulo" className="text-base font-semibold">Últimas alterações</h2>
        {!dados.eventos.length ? <p className="text-sm text-muted-foreground">Nenhuma alteração registrada. Todas as telas estão exibidas.</p> : (
          <ul className="space-y-2 text-sm">
            {dados.eventos.map((e) => (
              <li key={e.versao} className="rounded-md border border-border p-3">
                <span className="font-medium">{e.autor}</span> <span className="text-muted-foreground">· {dataHora(e.quando)} · versão {e.versao}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{e.ocultas.length ? `Ocultas: ${e.ocultas.map((c) => telas.find((t) => t.chave === c)?.label ?? c).join(", ")}` : "Todas as telas exibidas"}</span>
              <span className="block text-xs text-muted-foreground">{e.passosOcultos?.length ? `Passos ocultos: ${e.passosOcultos.join(", ")}` : "Todos os passos exibidos"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
