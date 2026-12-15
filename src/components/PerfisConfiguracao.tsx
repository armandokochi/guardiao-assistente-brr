import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { avisarErro } from "@/lib/erros-ui";
import { ativacaoT10Permitida, compararPerfis, ROTULOS_PAPEL, type DefinicaoPerfil, type Perfil, type VersaoPerfil } from "@/lib/perfis";
import { criarVersaoT10, listarPerfis, listarVersoesPerfil, salvarPerfil, selecionarVersaoPerfilT10, listarAtivacoesPerfil, selecionarVersaoPerfilRegistrada } from "@/lib/perfis.functions";
import { destinoRetornoRegistrado, type EventoPerfil } from "@/lib/perfis-ativacao";
import { nomeAba } from "@/lib/siglas-aneel";
import { descreverRegra } from "@/lib/regras-campo";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

export const CHAVE_PERFIS = ["perfis-configuracao"] as const;
const sel = "min-h-9 rounded-md border border-input bg-background px-2 text-xs";

export function usePerfis() {
  const listar = useServerFn(listarPerfis);
  return useQuery({ queryKey: CHAVE_PERFIS, queryFn: () => listar(), retry: false });
}

/** Lista perfis aprovados, histórico de versões e comparação entre versões (somente leitura). */
export function PerfisConfiguracao() {
  const perfis = usePerfis();
  const [id, setId] = useState("");
  const atual = perfis.data?.find((p) => p.id === id) ?? perfis.data?.[0];
  const listarV = useServerFn(listarVersoesPerfil);
  const versoes = useQuery({ queryKey: ["perfis-versoes", atual?.id], queryFn: () => listarV({ data: { perfilId: atual!.id } }), enabled: !!atual, retry: false });
  const listarEventos = useServerFn(listarAtivacoesPerfil);
  const eventos = useQuery({ queryKey: ["perfis-ativacoes", atual?.id], queryFn: () => listarEventos({ data: { perfilId: atual!.id } }), enabled: !!atual, retry: false });
  const [a, setA] = useState<number | null>(null), [b, setB] = useState<number | null>(null);
  if (perfis.isPending) return <p className="text-sm text-muted-foreground" role="status">Carregando perfis…</p>;
  if (perfis.isError) return <p className="text-sm text-destructive" role="alert">Não foi possível carregar os perfis. Recarregue a página; nenhuma configuração foi alterada.</p>;
  if (!atual) return <p className="text-sm text-muted-foreground">Nenhum perfil salvo. Use "Salvar esta configuração como perfil" na seção Campos DE × PARA.</p>;
  const lista = versoes.data ?? [];
  const va = lista.find((v) => v.versao === (a ?? lista[1]?.versao)), vb = lista.find((v) => v.versao === (b ?? lista[0]?.versao));
  const dif = va && vb ? compararPerfis(va.definicao, vb.definicao) : [];
  return (
    <div className="space-y-4 text-xs">
      <p className="text-muted-foreground">Perfis reúnem assinatura dos arquivos, papéis, base, ligações, filtros, regras dos campos, tabelas de domínio e sinônimos. Ao ler arquivos compatíveis na Formatação, o perfil é sugerido; nada é aplicado sem confirmação e os campos chegam como "Proposta do perfil".</p>
      <label className="block">Perfil<select aria-label="Perfil" className={`${sel} ml-2`} value={atual.id} onChange={(e) => { setId(e.target.value); setA(null); setB(null); }}>{perfis.data!.map((p) => <option key={p.id} value={p.id}>{p.nome} · {nomeAba(p.aba)} · v{p.versao}</option>)}</select></label>
      <ResumoPerfil perfil={atual} />
      {atual.nome === "ROA · padrão" && <>
        {eventos.isPending ? <p role="status">Conferindo histórico de ativações…</p> : eventos.isError ? <p role="alert">Não foi possível conferir as ativações. Controles indisponíveis; recarregue antes de confirmar.</p> : <>
          {!eventos.data.length && <ControleVersaoT10 perfil={atual} versoes={lista} />}
          <ControleVersaoRegistrada key={atual.id} perfil={atual} versoes={lista} eventos={eventos.data} />
        </>}
        <ControleVersaoT13 perfil={atual} versoes={lista} />
      </>}
      <section aria-label="Histórico de versões"><h3 className="mb-1 font-semibold">Versões</h3>
        {versoes.isPending ? <p role="status">Carregando histórico…</p> : versoes.isError ? <p role="alert" className="text-destructive">Não foi possível ler o histórico.</p> :
          <ul className="space-y-1">{lista.map((v) => <li key={v.versao}>v{v.versao} · {v.versao === atual.versao ? "Ativa" : v.estado === "rascunho_t10" ? "Não ativa (rascunho T10)" : v.estado === "rascunho_t13" ? "Não ativa (rascunho T13)" : v.estado === "rascunho_tipos" ? "Não ativa (rascunho de tipos)" : "Histórica"}{v.origemVersao ? ` · origem v${v.origemVersao}` : ""} · {v.criadoPor} · {new Date(v.criadoEm).toLocaleString("pt-BR")} · {v.motivo}</li>)}</ul>}
      </section>
      {lista.length > 1 && <section aria-label="Comparar versões"><h3 className="mb-1 font-semibold">Comparar versões</h3>
        <div className="flex gap-2"><select aria-label="Versão de origem" className={sel} value={va?.versao} onChange={(e) => setA(Number(e.target.value))}>{lista.map((v) => <option key={v.versao} value={v.versao}>v{v.versao}</option>)}</select><span className="self-center">→</span><select aria-label="Versão de destino" className={sel} value={vb?.versao} onChange={(e) => setB(Number(e.target.value))}>{lista.map((v) => <option key={v.versao} value={v.versao}>v{v.versao}</option>)}</select></div>
        {dif.length ? <ul className="mt-2 space-y-1">{dif.map((d) => <li key={`${d.area}${d.item}`} className="rounded border border-border p-2"><span className="font-medium">{d.area} · {d.item}</span><p className="break-all text-muted-foreground">Antes: {d.antes}</p><p className="break-all">Depois: {d.depois}</p></li>)}</ul> : <p className="mt-2 text-muted-foreground">Sem diferenças entre as versões escolhidas.</p>}
      </section>}
    </div>
  );
}

/** Registered events determine rollback; draft lineage never determines its target. */
export function ControleVersaoRegistrada({ perfil, versoes, eventos }: { perfil: Perfil; versoes: VersaoPerfil[]; eventos: EventoPerfil[] }) {
  const qc = useQueryClient();
  const selecionar = useServerFn(selecionarVersaoPerfilRegistrada);
  const [acao, setAcao] = useState<{ tipo: "ativar" | "retornar"; esperada: number; destino: number; eventoId?: string } | null>(null);
  const [confirmado, setConfirmado] = useState(false), [motivo, setMotivo] = useState("");
  const ultimo = eventos[0], anterior = destinoRetornoRegistrado(perfil.versao, ultimo);
  const alvo = versoes.find(v => v.versao === 5 && perfil.versao === 4 && v.validacaoSemValor) ?? versoes.find(v => v.versao === 4 && perfil.versao !== 5 && v.versao !== perfil.versao);
  const evid = alvo?.validacaoSemValor ?? alvo?.validacaoTipos;
  const evidenciaDisponivel = !!evid?.suiteVerde && evid.celulasV4.length === 32 && evid.gabaritos.some(g => g.versao === alvo?.versao && g.antes === 100 && g.relido === 100 && g.linhas === 2786);
  const mudanca = useMutation({ mutationFn: () => {
    if (!acao || !confirmado || motivo.trim().length < 3) throw new Error("Confirmação e motivo obrigatórios.");
    const base = { perfilId: perfil.id, versaoAnterior: acao.esperada, confirmado: true as const, motivo };
    return selecionar({ data: acao.tipo === "ativar" ? { ...base, acao: "ativar", destino: acao.destino } : { ...base, acao: "retornar", eventoId: acao.eventoId! } });
  }, onSuccess: () => {
    qc.invalidateQueries({ queryKey: CHAVE_PERFIS }); qc.invalidateQueries({ queryKey: ["perfis-versoes"] }); qc.invalidateQueries({ queryKey: ["perfis-ativacoes"] });
    setAcao(null); setConfirmado(false); setMotivo(""); toast.success("Mudança registrada somente para próximas gerações. Trabalhos existentes preservados.");
  }, onError: e => avisarErro(e instanceof Error ? e.message : "Não foi possível confirmar a versão.") });
  function abrir(tipo: "ativar" | "retornar", destino: number) {
    setConfirmado(false); setMotivo(""); setAcao({ tipo, esperada: perfil.versao, destino, ...(tipo === "retornar" && ultimo ? { eventoId: ultimo.id } : {}) });
  }
  return <section aria-label="Ativação e retorno registrados" className="space-y-3 rounded border border-border p-3">
    <h3 className="font-semibold">Ativação e retorno · versão vigente v{perfil.versao}</h3>
    <p>A origem do rascunho é sua linhagem. O retorno usa a versão vigente anterior registrada na ativação. Nenhum trabalho salvo será reprocessado.</p>
    {alvo && <><p>v{alvo.versao} · Não ativa · origem v{alvo.origemVersao}.</p><Button disabled={mudanca.isPending || !evidenciaDisponivel} onClick={() => abrir("ativar", alvo.versao)}>Ativar versão v{alvo.versao}</Button><p>O servidor confere hash, gabarito 100% e o contrato exato das 32 colunas antes de qualquer mudança.</p></>}
    {anterior !== null && <Button variant="outline" disabled={mudanca.isPending} onClick={() => abrir("retornar", anterior)}>Voltar para a versão anterior</Button>}
    <section aria-label="Histórico de ativações"><h4 className="font-semibold">Histórico de ativações e retornos</h4>
      {!eventos.length ? <p>Nenhuma ativação registrada neste histórico. O retorno T10 antigo continua disponível pela origem.</p> : <ul>{eventos.map(e => <li key={e.id}>v{e.versao_anterior} → v{e.versao_ativada} · {e.tipo === "ativacao" ? "Ativação" : "Retorno"} · {e.autor} · {new Date(e.created_at).toLocaleString("pt-BR")} · {e.motivo} · hash {e.hash_definicao}</li>)}</ul>}
    </section>
    <AlertDialog open={acao !== null} onOpenChange={aberto => { if (!aberto && !mudanca.isPending) { setAcao(null); setConfirmado(false); } }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{acao?.tipo === "retornar" ? `Retornar à v${acao.destino}, vigente antes da ativação da v${acao.esperada}` : `Confirmar ativação da v${acao?.destino}`}</AlertDialogTitle>
        <AlertDialogDescription>A versão vigente v{acao?.esperada} será substituída pela v{acao?.destino} somente nas próximas gerações. Autor, data e motivo serão registrados. Definições, validações e trabalhos anteriores permanecem intactos. Se a vigente mudar, a operação será recusada.</AlertDialogDescription></AlertDialogHeader>
        <label className="space-y-1 text-sm">Motivo da mudança<Input aria-label="Motivo da mudança" value={motivo} disabled={mudanca.isPending} onChange={e => setMotivo(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmado} onChange={e => setConfirmado(e.target.checked)} />Confirmo explicitamente esta ativação ou retorno</label>
        <AlertDialogFooter><AlertDialogCancel disabled={mudanca.isPending}>Cancelar</AlertDialogCancel><Button disabled={!confirmado || motivo.trim().length < 3 || mudanca.isPending} onClick={() => mudanca.mutate()}>Confirmar mudança registrada</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

/** Read-only T13 draft comparison: no activation or mutation control. */
export function ControleVersaoT13({ perfil, versoes }: { perfil: Perfil; versoes: VersaoPerfil[] }) {
  const t13 = versoes.find(v => v.estado === "rascunho_t13");
  if (!t13) return null;
  const origem = versoes.find(v => v.versao === t13.origemVersao);
  const dif = origem ? compararPerfis(origem.definicao, t13.definicao) : [];
  return <section aria-label="Versão T13" className="space-y-3 rounded border border-border p-3">
    <h3 className="font-semibold">T13 · Condição de aplicação</h3>
    <p>v{t13.versao} · Não ativa (rascunho T13) · origem v{t13.origemVersao}. Versão vigente: v{perfil.versao}.</p>
    <p>{t13.criadoPor} · {new Date(t13.criadoEm).toLocaleString("pt-BR")} · {t13.motivo}</p>
    <p>Sem ativação nesta etapa. Configurações e processamentos já salvos permanecem intactos.</p>
    <section aria-label="Comparação T13 com a origem"><h4 className="font-semibold">Antes × depois · condições T13</h4>
      {!origem ? <p role="alert">Versão de origem não disponível; recarregue o histórico.</p> : dif.map(d => {
        const a = origem.definicao.campos.find(c => c.codigo === d.item), b = t13.definicao.campos.find(c => c.codigo === d.item);
        return <div key={`${d.area}${d.item}`} className="rounded border border-border p-2"><p className="font-medium">{d.item}</p><p>Antes: {a?.regra ? descreverRegra(a.regra) : d.antes}</p><p>Depois: {b?.regra ? descreverRegra(b.regra) : d.depois}</p></div>;
      })}
    </section>
    <section aria-label="Resultados dos testes T13"><h4 className="font-semibold">Resultados das versões explicitamente selecionadas</h4>
      {t13.validacaoT13 ? <><p>{t13.validacaoT13.suite}</p>{t13.validacaoT13.gabaritos.map(g => <p key={g.perfil}>{g.perfil}: gabarito {g.percentual}% · exportação e releitura {g.relido}% · {g.linhas} linhas.</p>)}
        {t13.validacaoT13.campos.map(c => <details key={c.campo}><summary>{c.campo}: {c.statusAntes} → {c.statusDepois}</summary>{c.comparacoes.map(x => <p key={x.caso}>{x.caso}: {JSON.stringify(x.antes)} → {JSON.stringify(x.depois)} · esperado {JSON.stringify(x.esperado)} · {x.statusAntes} → {x.statusDepois}</p>)}</details>)}
        {t13.validacaoT13.dependencias.map(d => <p key={d}>{d}</p>)}</> : <p role="alert">Sem evidências associadas ao rascunho T13.</p>}
    </section>
  </section>;
}

/** Revisão explícita de T10; abrir, comparar e criar nunca ativam o perfil. */
export function ControleVersaoT10({ perfil, versoes }: { perfil: Perfil; versoes: VersaoPerfil[] }) {
  const qc = useQueryClient();
  const criar = useServerFn(criarVersaoT10), selecionar = useServerFn(selecionarVersaoPerfilT10);
  const [acao, setAcao] = useState<"ativar" | "retornar" | null>(null), [confirmado, setConfirmado] = useState(false);
  const t10 = versoes.find(v => ["rascunho_t10", "aprovada_t10"].includes(v.estado) && v.origemVersao === perfil.versao) ?? versoes.find(v => v.versao === perfil.versao && v.estado === "aprovada_t10");
  const origem = versoes.find(v => v.versao === t10?.origemVersao);
  const invalidar = () => { qc.invalidateQueries({ queryKey: CHAVE_PERFIS }); qc.invalidateQueries({ queryKey: ["perfis-versoes"] }); };
  const criacao = useMutation({ mutationFn: () => criar({ data: { perfilId: perfil.id, versaoAnterior: perfil.versao } }), onSuccess: () => { invalidar(); toast.success("Rascunho T10 criado sem ativação. A versão vigente foi preservada."); }, onError: e => avisarErro(e instanceof Error ? e.message : "Não foi possível criar T10.") });
  const mudanca = useMutation({ mutationFn: () => {
    if (!confirmado || !t10 || !acao) throw new Error("Confirmação explícita obrigatória.");
    return selecionar({ data: { perfilId: perfil.id, versaoAnterior: perfil.versao, destino: acao === "retornar" ? t10.origemVersao! : t10.versao, confirmado: true, retorno: acao === "retornar" } });
  }, onSuccess: () => { invalidar(); setAcao(null); setConfirmado(false); toast.success("Versão selecionada somente para próximas gerações; registros existentes preservados."); }, onError: e => avisarErro(e instanceof Error ? e.message : "Não foi possível selecionar a versão.") });
  const ativaT10 = t10?.versao === perfil.versao;
  return <section aria-label="Versão T10" className="space-y-3 rounded border border-border p-3">
    <h3 className="font-semibold">T10 · Tabelas de domínio</h3>
    <p>Versão vigente: v{perfil.versao}. Configurações e processamentos já salvos não serão reprocessados nem alterados.</p>
    {!t10 ? <Button variant="outline" disabled={criacao.isPending} onClick={() => criacao.mutate()}>Criar rascunho T10 não ativo</Button> : <>
      <p className="font-medium">v{t10.versao} · {ativaT10 ? "Ativa por confirmação explícita" : "Não ativa (rascunho T10)"} · origem v{t10.origemVersao}</p>
      <p>{t10.criadoPor} · {new Date(t10.criadoEm).toLocaleString("pt-BR")} · {t10.motivo}</p>
      <section aria-label="Comparação T10 com a origem" className="space-y-2">
        <h4 className="font-semibold">Comparação antes da ativação · campos 6, 7 e 10</h4>
        {['CD_NG', 'CD_CA', 'UNIDADE'].map(codigo => {
          const a = (origem?.definicao ?? perfil.definicao).campos.find(c => c.codigo === codigo), b = t10.definicao.campos.find(c => c.codigo === codigo);
          return <div key={codigo} className="rounded border border-border p-2"><p className="font-medium">{codigo}</p><p className="break-words">Antes: {a?.regra ? descreverRegra(a.regra) : a?.justificativa}</p><p className="break-words">Depois: {b?.regra ? descreverRegra(b.regra) : b?.justificativa}</p><p className="text-muted-foreground">{b?.justificativa}</p></div>;
        })}
        <p>Tabelas da origem: {(origem?.definicao ?? perfil.definicao).dominios.join(', ')}. Tabelas T10: {t10.definicao.dominios.join(', ')}. Nenhuma linha da tabela é substituída pela ativação.</p>
      </section>
      <section aria-label="Resultados dos testes T10" className="space-y-1">
        <h4 className="font-semibold">Resultados com versões explicitamente selecionadas</h4>
        {t10.validacao ? <><p>Data dos testes: {new Date(t10.validacao.data).toLocaleString('pt-BR')}</p><p>{t10.validacao.suite}</p>
          {t10.validacao.gabaritos.map(g => <p key={g.perfil}>{g.perfil}: gabarito {g.percentual}% · exportação e releitura {g.relido}% · {g.linhas} linhas.</p>)}
          {t10.validacao.campos.map(c => <div key={c.campo}><p className="font-medium">{c.campo}: {c.statusAntes} → {c.statusDepois}</p><details><summary>Valores obtidos × esperados de {c.campo}</summary>{c.comparacoes.map(x => <p key={x.caso} className="break-words">{x.caso}: {JSON.stringify(x.antes)} → {JSON.stringify(x.depois)} · esperado {JSON.stringify(x.esperado)} · {x.statusAntes} → {x.statusDepois}</p>)}</details></div>)}
          {!!t10.validacao.camposContratoLocal?.length && <div><p className="font-semibold">Contrato local com tipos anteriormente aprovados (não substitui a origem Cloud)</p>{t10.validacao.camposContratoLocal.map(c => <p key={c.campo}>{c.campo}: {c.statusAntes} → {c.statusDepois}</p>)}</div>}
          <p className="font-semibold">Premissas e dependências preservadas</p>{t10.validacao.dependencias.map(d => <p key={d}>{d}</p>)}
        </> : <p role="alert">Sem evidências de testes associadas. Ativação indisponível.</p>}
      </section>
      {ativaT10 ? <Button variant="outline" disabled={mudanca.isPending || !origem} onClick={() => { setConfirmado(false); setAcao('retornar'); }}>Voltar para a versão anterior</Button> : <Button disabled={mudanca.isPending || !ativacaoT10Permitida(perfil.versao, t10)} onClick={() => { setConfirmado(false); setAcao('ativar'); }}>Ativar versão T10</Button>}
    </>}
    <AlertDialog open={acao !== null} onOpenChange={aberto => { if (!aberto && !mudanca.isPending) { setAcao(null); setConfirmado(false); } }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{acao === 'retornar' ? 'Voltar para a versão anterior' : 'Confirmar ativação da versão T10'}</AlertDialogTitle><AlertDialogDescription>A versão {acao === 'retornar' ? t10?.origemVersao : t10?.versao} passa a ser usada nas próximas gerações. Configurações, arquivos e processamentos já salvos permanecem intactos. Nenhuma proposta é aplicada aos trabalhos existentes.</AlertDialogDescription></AlertDialogHeader>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmado} onChange={e => setConfirmado(e.target.checked)} />Confirmo explicitamente esta mudança de versão</label>
        <AlertDialogFooter><AlertDialogCancel disabled={mudanca.isPending}>Cancelar</AlertDialogCancel><Button disabled={!confirmado || mudanca.isPending} onClick={() => mudanca.mutate()}>Confirmar mudança de versão</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

function ResumoPerfil({ perfil }: { perfil: Perfil }) {
  const d = perfil.definicao;
  return <div className="rounded border border-border p-3">
    <p className="font-medium">{perfil.nome} v{perfil.versao} · {d.layoutNome} · aba {nomeAba(d.aba)} · {d.campos.length} campos · tabelas: {d.dominios.join(", ") || "nenhuma"}</p>
    <ul className="mt-2 space-y-0.5">{d.arquivos.map((a) => <li key={a.chave}>{ROTULOS_PAPEL[a.papel]} · {a.padraoNome}{a.obrigatorio ? "" : " (opcional)"}{a.colunas.length ? ` · colunas: ${a.colunas.join(", ")}` : ""}{a.observacao ? ` · ${a.observacao}` : ""}</li>)}</ul>
  </div>;
}

/** Diálogo simples para salvar a configuração atual como nova versão de perfil (exige motivo). */
export function SalvarComoPerfil({ definicao, desabilitado }: { definicao: () => DefinicaoPerfil | null; desabilitado?: boolean }) {
  const perfis = usePerfis(); const qc = useQueryClient();
  const [aberto, setAberto] = useState(false), [nome, setNome] = useState(""), [motivo, setMotivo] = useState("");
  const salvar = useServerFn(salvarPerfil);
  const gravar = useMutation({
    mutationFn: (d: DefinicaoPerfil) => { const existente = perfis.data?.find((p) => p.aba === d.aba && p.nome === nome.trim()); return salvar({ data: { ...(existente ? { id: existente.id } : {}), nome: nome.trim(), versaoAnterior: existente?.versao ?? 0, motivo, definicao: d } }); },
    onSuccess: (p) => { qc.invalidateQueries({ queryKey: CHAVE_PERFIS }); qc.invalidateQueries({ queryKey: ["perfis-versoes"] }); setAberto(false); setMotivo(""); toast.success(`Perfil ${p.nome} salvo · versão ${p.versao}.`); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Não foi possível salvar o perfil."),
  });
  function enviar() {
    const d = definicao(); if (!d) return;
    const existente = perfis.data?.find((p) => p.aba === d.aba && p.nome === nome.trim());
    if (existente && !window.confirm(`Criar a versão ${existente.versao + 1} do perfil ${existente.nome}? A versão ${existente.versao} continua no histórico.`)) return;
    gravar.mutate(d);
  }
  if (!aberto) return <Button variant="outline" disabled={desabilitado} onClick={() => setAberto(true)}>Salvar esta configuração como perfil</Button>;
  return <div className="w-full space-y-2 rounded border border-border p-3 text-xs" role="group" aria-label="Salvar como perfil">
    <label className="block">Nome do perfil<Input aria-label="Nome do perfil" list="perfis-existentes" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: ROA · padrão" /></label>
    <datalist id="perfis-existentes">{perfis.data?.map((p) => <option key={p.id} value={p.nome} />)}</datalist>
    <label className="block">Motivo da versão<Input aria-label="Motivo da versão" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
    <p className="text-muted-foreground">Mesmo nome na mesma aba cria nova versão; versões anteriores nunca são sobrescritas.</p>
    <div className="flex gap-2"><Button size="sm" disabled={gravar.isPending || !nome.trim() || motivo.trim().length < 3} onClick={enviar}>Salvar perfil</Button><Button size="sm" variant="outline" onClick={() => setAberto(false)}>Cancelar</Button></div>
  </div>;
}
