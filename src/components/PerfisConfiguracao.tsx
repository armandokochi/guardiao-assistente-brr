import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { avisarErro } from "@/lib/erros-ui";
import { compararPerfis, ROTULOS_PAPEL, type DefinicaoPerfil, type Perfil } from "@/lib/perfis";
import { listarPerfis, listarVersoesPerfil, salvarPerfil } from "@/lib/perfis.functions";
import { nomeAba } from "@/lib/siglas-aneel";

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
      <section aria-label="Histórico de versões"><h3 className="mb-1 font-semibold">Versões</h3>
        {versoes.isPending ? <p role="status">Carregando histórico…</p> : versoes.isError ? <p role="alert" className="text-destructive">Não foi possível ler o histórico.</p> :
          <ul className="space-y-1">{lista.map((v) => <li key={v.versao}>v{v.versao} · {v.criadoPor} · {new Date(v.criadoEm).toLocaleString("pt-BR")} · {v.motivo}</li>)}</ul>}
      </section>
      {lista.length > 1 && <section aria-label="Comparar versões"><h3 className="mb-1 font-semibold">Comparar versões</h3>
        <div className="flex gap-2"><select aria-label="Versão de origem" className={sel} value={va?.versao} onChange={(e) => setA(Number(e.target.value))}>{lista.map((v) => <option key={v.versao} value={v.versao}>v{v.versao}</option>)}</select><span className="self-center">→</span><select aria-label="Versão de destino" className={sel} value={vb?.versao} onChange={(e) => setB(Number(e.target.value))}>{lista.map((v) => <option key={v.versao} value={v.versao}>v{v.versao}</option>)}</select></div>
        {dif.length ? <ul className="mt-2 space-y-1">{dif.map((d) => <li key={`${d.area}${d.item}`} className="rounded border border-border p-2"><span className="font-medium">{d.area} · {d.item}</span><p className="break-all text-muted-foreground">Antes: {d.antes}</p><p className="break-all">Depois: {d.depois}</p></li>)}</ul> : <p className="mt-2 text-muted-foreground">Sem diferenças entre as versões escolhidas.</p>}
      </section>}
    </div>
  );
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
