import { avisarErro } from "@/lib/erros-ui";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDocumentos } from "@/components/SeletorDocumentos";
import { ROTULOS_STATUS, lerPlanilhaDominio, tabelaGenerica, validarTabela, type LinhaDominio, type TabelaDominio, type TabelaDominioEntrada } from "@/lib/dominios";
import { importarTabelaDominio, listarTabelasDominio, listarVersoesDominio, salvarTabelaDominio } from "@/lib/dominios.functions";

const sel = "min-h-9 rounded-md border border-input bg-background px-2 text-xs";
export const CHAVE_DOMINIOS = ["tabelas-dominio"] as const;
type Edicao = TabelaDominioEntrada & { id?: string; versao: number };
const lista = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function useTabelasDominio() {
  const listar = useServerFn(listarTabelasDominio);
  return useQuery({ queryKey: CHAVE_DOMINIOS, queryFn: () => listar(), retry: false });
}

export function TabelasDominio() {
  const qc = useQueryClient();
  const tabelas = useTabelasDominio();
  const docs = useDocumentos();
  const importar = useServerFn(importarTabelaDominio), salvar = useServerFn(salvarTabelaDominio), versoes = useServerFn(listarVersoesDominio);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [motivo, setMotivo] = useState(""), [filtro, setFiltro] = useState("");
  const [doc, setDoc] = useState(""), [modelo, setModelo] = useState<"natureza" | "unidade" | "generica">("natureza"), [aba, setAba] = useState(""), [nome, setNome] = useState(""), [chaves, setChaves] = useState(""), [resultados, setResultados] = useState("");
  const historico = useQuery({ queryKey: ["tabelas-dominio-versoes", edicao?.id], queryFn: () => versoes({ data: { tabelaId: edicao!.id! } }), enabled: !!edicao?.id, retry: false });
  const abrir = (t: TabelaDominio) => { setEdicao({ id: t.id, versao: t.versao, nome: t.nome, descricao: t.descricao, colunasChave: t.colunasChave, colunasResultado: t.colunasResultado, linhas: t.linhas }); setMotivo(""); };
  const receber = (t: TabelaDominioEntrada) => {
    const existente = tabelas.data?.find((x) => x.nome === t.nome);
    setEdicao({ ...t, ...(existente ? { id: existente.id, versao: existente.versao } : { versao: 0 }) });
    setMotivo(existente ? "Reimportação a partir do documento oficial" : "Importação inicial a partir do documento oficial");
    toast.info(`${t.linhas.length} linhas lidas. Revise e salve para criar uma nova versão.`);
  };
  const leitura = useMutation({ mutationFn: () => importar({ data: { documentoId: doc, modelo, ...(aba ? { aba } : {}), ...(modelo === "generica" ? { nome, colunasChave: lista(chaves), colunasResultado: lista(resultados) } : {}) } }), onSuccess: (r) => receber(r.tabela), onError: (e) => avisarErro(e.message) });
  const gravar = useMutation({
    mutationFn: () => salvar({ data: { ...(edicao!.id ? { id: edicao!.id } : {}), versaoAnterior: edicao!.versao, nome: edicao!.nome, descricao: edicao!.descricao, colunasChave: edicao!.colunasChave, colunasResultado: edicao!.colunasResultado, linhas: edicao!.linhas, motivo } }),
    onSuccess: (t) => { abrir(t); qc.invalidateQueries({ queryKey: CHAVE_DOMINIOS }); qc.invalidateQueries({ queryKey: ["tabelas-dominio-versoes"] }); toast.success(`Tabela salva · versão ${t.versao}.`); },
    onError: (e) => avisarErro(e.message),
  });
  const colunas = edicao ? [...edicao.colunasChave, ...edicao.colunasResultado] : [];
  const visiveis = useMemo(() => (edicao?.linhas ?? []).map((l, i) => ({ l, i })).filter(({ l }) => !filtro || Object.values(l.valores).some((v) => String(v ?? "").toUpperCase().includes(filtro.toUpperCase()))).slice(0, 150), [edicao, filtro]);
  const erros = edicao ? validarTabela(edicao) : [];
  const mudarLinha = (i: number, l: LinhaDominio) => setEdicao(edicao && { ...edicao, linhas: edicao.linhas.map((x, j) => (j === i ? l : x)) });

  return <div className="space-y-4">
    <p className="text-xs text-muted-foreground">Tabelas DE → PARA compartilhadas pela equipe e versionadas. Nas colunas de chave, "*" vale para qualquer valor; a linha exata tem prioridade. Linhas "Premissa (validar)" aparecem destacadas.</p>
    {tabelas.isError && <p className="text-xs text-destructive">Não foi possível carregar as tabelas de domínio.</p>}
    <div className="flex flex-wrap gap-2">{tabelas.data?.map((t) => <Button key={t.id} size="sm" variant={edicao?.id === t.id ? "default" : "outline"} onClick={() => abrir(t)}>{t.nome} · v{t.versao} · {t.linhas.length} linhas</Button>)}{tabelas.data?.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma tabela cadastrada.</p>}</div>

    <details className="rounded-md border border-border p-3"><summary className="cursor-pointer text-xs font-medium text-primary">Importar de Documentos contábeis ou de planilha</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <label className="text-xs">Documento já cadastrado<select aria-label="Documento para importar" className={`${sel} w-full`} value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">Selecione</option>{docs.data?.filter((d) => /\.(csv|txt|xlsx?|xlsb)$/i.test(d.arquivo_nome ?? "")).map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>
        <label className="text-xs">Modelo de leitura<select aria-label="Modelo de leitura" className={`${sel} w-full`} value={modelo} onChange={(e) => setModelo(e.target.value as typeof modelo)}><option value="natureza">Natureza x NG/CA</option><option value="unidade">Unidade de Medida</option><option value="generica">Outra tabela (indicar colunas)</option></select></label>
        <label className="text-xs">Aba (opcional)<Input aria-label="Aba do arquivo" value={aba} onChange={(e) => setAba(e.target.value)} placeholder={modelo === "unidade" ? "Planilha2" : "primeira aba"} /></label>
        {modelo === "generica" && <><label className="text-xs">Nome da tabela<Input aria-label="Nome da nova tabela" value={nome} onChange={(e) => setNome(e.target.value)} /></label><label className="text-xs">Colunas de chave (separadas por vírgula)<Input aria-label="Colunas de chave" value={chaves} onChange={(e) => setChaves(e.target.value)} /></label><label className="text-xs">Colunas de resultado<Input aria-label="Colunas de resultado" value={resultados} onChange={(e) => setResultados(e.target.value)} /></label></>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" disabled={!doc || leitura.isPending || (modelo === "generica" && (!nome || !lista(chaves).length || !lista(resultados).length))} onClick={() => leitura.mutate()}>{leitura.isPending ? "Lendo documento…" : "Ler documento"}</Button>
        <label className="text-xs">Ou planilha local (usa as colunas acima)<input aria-label="Planilha de domínio" type="file" accept=".csv,.txt,.xlsx,.xls,.xlsb" className="block text-xs" disabled={!nome || !lista(chaves).length || !lista(resultados).length} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { receber(tabelaGenerica(nome, lerPlanilhaDominio(new Uint8Array(await f.arrayBuffer()), f.name, aba || undefined), lista(chaves), lista(resultados), f.name)); } catch { avisarErro("Não foi possível ler a planilha."); } e.target.value = ""; }} /></label>
        <Button size="sm" variant="outline" onClick={() => { setEdicao({ nome: "Nova tabela", descricao: "", colunasChave: ["CHAVE"], colunasResultado: ["RESULTADO"], linhas: [], versao: 0 }); setMotivo("Criação manual"); }}>Criar tabela vazia</Button></div>
    </details>

    {edicao && <div className="space-y-3 rounded-md border border-border p-3">
      <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs">Nome<Input aria-label="Nome da tabela de domínio" value={edicao.nome} onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })} /></label><label className="text-xs">Descrição<Input aria-label="Descrição da tabela de domínio" value={edicao.descricao} onChange={(e) => setEdicao({ ...edicao, descricao: e.target.value })} /></label>
        {edicao.versao === 0 && <><label className="text-xs">Colunas de chave<Input aria-label="Colunas de chave da tabela" value={edicao.colunasChave.join(", ")} onChange={(e) => setEdicao({ ...edicao, colunasChave: lista(e.target.value) })} /></label><label className="text-xs">Colunas de resultado<Input aria-label="Colunas de resultado da tabela" value={edicao.colunasResultado.join(", ")} onChange={(e) => setEdicao({ ...edicao, colunasResultado: lista(e.target.value) })} /></label></>}</div>
      <p className="text-xs text-muted-foreground">{edicao.linhas.length} linhas · {edicao.linhas.filter((l) => l.status === "premissa").length} premissa(s) · {edicao.versao ? `versão ${edicao.versao}` : "não salva"}</p>
      <Input aria-label="Filtrar linhas da tabela" placeholder="Filtrar linhas" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      <div className="max-h-[28rem] overflow-auto"><table className="w-full text-xs"><thead className="sticky top-0 bg-background"><tr className="text-left">{colunas.map((c) => <th key={c} className="px-1">{c}{edicao.colunasChave.includes(c) ? " 🔑" : ""}</th>)}<th className="px-1">Status</th><th className="px-1">Fonte</th><th /></tr></thead>
        <tbody>{visiveis.map(({ l, i }) => <tr key={i} data-status={l.status} className={l.status === "premissa" ? "bg-amber-100/70 dark:bg-amber-900/30" : "border-t border-border"}>
          {colunas.map((c) => <td key={c} className="px-1"><Input aria-label={`Linha ${i + 1} · ${c}`} className="h-7 min-w-16 text-xs" value={l.valores[c] === null || l.valores[c] === undefined ? "" : String(l.valores[c])} onChange={(e) => mudarLinha(i, { ...l, valores: { ...l.valores, [c]: e.target.value === "" ? null : e.target.value } })} /></td>)}
          <td className="px-1"><select aria-label={`Linha ${i + 1} · status`} className={sel} value={l.status} onChange={(e) => mudarLinha(i, { ...l, status: e.target.value === "premissa" ? "premissa" : "validado" })}><option value="validado">{ROTULOS_STATUS.validado}</option><option value="premissa">{ROTULOS_STATUS.premissa}</option></select></td>
          <td className="max-w-48 truncate px-1" title={l.fonte}>{l.fonte}</td>
          <td><Button size="sm" variant="ghost" onClick={() => setEdicao({ ...edicao, linhas: edicao.linhas.filter((_, j) => j !== i) })}>Remover</Button></td></tr>)}</tbody></table></div>
      {(edicao.linhas.length > visiveis.length) && <p className="text-xs text-muted-foreground">Mostrando {visiveis.length} linhas; use o filtro para encontrar as demais.</p>}
      <Button size="sm" variant="outline" onClick={() => setEdicao({ ...edicao, linhas: [...edicao.linhas, { valores: Object.fromEntries(colunas.map((c) => [c, null])), status: "premissa", fonte: "Inclusão manual" }] })}>Adicionar linha</Button>
      {erros.map((e) => <p key={e} className="text-xs text-destructive">{e}</p>)}
      <div className="flex flex-wrap items-end gap-2"><label className="min-w-64 flex-1 text-xs">Motivo da alteração<Input aria-label="Motivo da alteração" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label><Button disabled={gravar.isPending || !!erros.length || motivo.trim().length < 3} onClick={() => gravar.mutate()}>Salvar nova versão</Button></div>
      {historico.data && <details><summary className="cursor-pointer text-xs text-primary">Histórico de versões</summary>{historico.data.map((v) => <p key={v.versao} className="border-b border-border py-1 text-xs">v{v.versao} · {v.criadoPor} · {new Date(v.criadoEm).toLocaleString("pt-BR")} · {v.linhas} linhas · {v.motivo}</p>)}</details>}
    </div>}
  </div>;
}
