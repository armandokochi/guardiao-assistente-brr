import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Globe, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Cabecalho } from "@/components/Markdown";
import { Selecao } from "@/components/Selecao";
import { useDocumentos } from "@/components/SeletorDocumentos";
import { buscarVersaoOficial, decidirSubstituicao, excluirDocumento, obterDocumento, prepararEnvioDocumento, salvarDocumento, iniciarIndexacaoDocumento, prepararBlocoDocumento, executarBlocoDocumento, listarIndexacoesDocumento, retomarIndexacaoDocumento } from "@/lib/documentos.functions";
import { MAX_ARQUIVO_DOCUMENTO, blocoDocumento, totalBlocosDocumento, validarTextoDocumento, LIMITE_INTEGRAL, SITES_OFICIAIS_PADRAO, TIPOS_DOCUMENTO, type Busca, type DocumentoResumo } from "@/lib/documentos";
import { extrairTexto } from "@/lib/extrair-texto";

export const Route = createFileRoute("/documentos")({
  head: () => ({
    meta: [
      { title: "Documentos contábeis | Guardião Auxiliar BRR" },
      { name: "description", content: "Controle de leis, resoluções e documentos de referência usados pelo assistente e pela análise." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Documentos contábeis | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Base de documentos de referência com busca de versões em sites oficiais." },
    ],
  }),
  component: Documentos,
});

type Form = { id?: string; nome: string; tipo: (typeof TIPOS_DOCUMENTO)[number]; orgao: string; versao: string; data_publicacao: string; url_origem: string };
const VAZIO: Form = { nome: "", tipo: "Resolução", orgao: "", versao: "", data_publicacao: "", url_origem: "" };

function Documentos() {
  const qc = useQueryClient();
  const { data: docs = [], isLoading, isError, error } = useDocumentos();
  const [form, setForm] = useState<Form>(VAZIO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [aberto, setAberto] = useState<DocumentoResumo | null>(null);
  const [andamento, setAndamento] = useState("");
  const preparar = useServerFn(prepararEnvioDocumento);
  const salvar = useServerFn(salvarDocumento);
  const excluir = useServerFn(excluirDocumento);
  const iniciar = useServerFn(iniciarIndexacaoDocumento);
  const assinar = useServerFn(prepararBlocoDocumento);
  const executar = useServerFn(executarBlocoDocumento);
  const retomar = useServerFn(retomarIndexacaoDocumento);
  const listarPendentes = useServerFn(listarIndexacoesDocumento);
  const pendentes = useQuery({ queryKey: ["documentos-indexacoes"], queryFn: () => listarPendentes() });
  async function indexar(id: string) {
    for (let chamadas = 0; chamadas < 668; chamadas++) {
      const r = await executar({ data: { id } });
      setAndamento(`Indexando texto: ${r.concluido} de ${r.total} blocos concluídos…`);
      if (r.pronto) return { id: r.id };
    }
    throw new Error("Limite de blocos atingido. Retome a indexação.");
  }
  const mRetomar = useMutation({
    mutationFn: async (id: string) => { await retomar({ data: { id } }); return indexar(id); },
    onSuccess: () => { toast.success("Documento indexado e disponível."); setForm(VAZIO); setArquivo(null); qc.invalidateQueries({ queryKey: ["documentos"] }); },
    onError: e => avisarErro(e instanceof Error ? e.message : "Falha na retomada."),
    onSettled: () => { setAndamento(""); qc.invalidateQueries({ queryKey: ["documentos-indexacoes"] }); },
  });

  const mSalvar = useMutation({
    mutationFn: async () => {
      if (!form.nome.trim()) throw new Error("Informe o nome do documento.");
      let texto: string | undefined;
      let arq: { nome: string; tipo: string; tamanho: number; path: string } | undefined;
      if (arquivo) {
        if (arquivo.size > MAX_ARQUIVO_DOCUMENTO) throw new Error("Arquivo acima de 50 MB.");
        setAndamento("Lendo o texto do arquivo…");
        texto = await extrairTexto(arquivo);
        if (!texto.trim()) throw new Error("Não foi possível ler texto do arquivo (PDF digitalizado sem texto?).");
        validarTextoDocumento(texto);
        setAndamento("Preparando envio privado…");
        const meta = { nome: arquivo.name, tipo: arquivo.type, tamanho: arquivo.size };
        const envio = await preparar({ data: meta });
        setAndamento("Enviando arquivo…");
        const resposta = await fetch(envio.url, { method: "PUT", headers: { "content-type": arquivo.type || "application/octet-stream", "x-upsert": "false" }, body: arquivo });
        if (!resposta.ok) throw new Error("Não foi possível concluir o envio privado. O arquivo não foi associado ao documento.");
        arq = { ...meta, path: envio.path };
      } else if (!form.id) throw new Error("Escolha o arquivo do documento.");
      const n = (v: string) => v.trim() || null;
      const metadados = { id: form.id, nome: form.nome, tipo: form.tipo, orgao: n(form.orgao), versao: n(form.versao), data_publicacao: n(form.data_publicacao), url_origem: n(form.url_origem) };
      if (texto !== undefined && arq) {
        const total = totalBlocosDocumento(texto.length);
        const hashes: string[] = [];
        for (let bloco = 0; bloco < total; bloco++) {
          const bytes = new TextEncoder().encode(JSON.stringify(blocoDocumento(texto, bloco)));
          hashes.push(Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), n => n.toString(16).padStart(2, "0")).join(""));
        }
        const job = await iniciar({ data: { ...metadados, arquivoEnviado: arq, caracteres: texto.length, hashes } });
        for (let bloco = 0; bloco < total; bloco++) {
          setAndamento(`Enviando texto integral: bloco ${bloco + 1} de ${total}…`);
          const envio = await assinar({ data: { id: job.id, bloco } });
          const resposta = await fetch(envio.url, { method: "PUT", headers: { "content-type": "application/json", "x-upsert": "false" }, body: JSON.stringify(blocoDocumento(texto, bloco)) });
          if (!resposta.ok) throw new Error("Falha no envio do texto. O documento atual permanece intacto; reenvie o arquivo.");
        }
        texto = undefined;
        return indexar(job.id);
      }
      setAndamento("Salvando documento…");
      return salvar({ data: { id: form.id, nome: form.nome, tipo: form.tipo, orgao: n(form.orgao), versao: n(form.versao), data_publicacao: n(form.data_publicacao), url_origem: n(form.url_origem), texto, arquivoEnviado: arq } });
    },
    onSuccess: () => { toast.success(form.id ? "Documento atualizado." : "Documento cadastrado e indexado."); setForm(VAZIO); setArquivo(null); qc.invalidateQueries({ queryKey: ["documentos"] }); if (form.id) qc.invalidateQueries({ queryKey: ["documento", form.id] }); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Erro ao salvar"),
    onSettled: () => { setAndamento(""); qc.invalidateQueries({ queryKey: ["documentos-indexacoes"] }); },
  });

  const mExcluir = useMutation({
    mutationFn: (id: string) => excluir({ data: { id } }),
    onSuccess: () => { toast.success("Documento excluído."); qc.invalidateQueries({ queryKey: ["documentos"] }); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Erro ao excluir"),
  });

  const total = docs.reduce((n, d) => n + d.caracteres, 0);
  const campo = (k: keyof Form) => ({ value: form[k] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <div className="workspace-page">
      <Cabecalho titulo="Documentos contábeis" subtitulo="Leis, resoluções, manuais e planilhas de referência usados pelo Assistente e pela Análise de planilhas." />

      <Card className="p-5">
        <p className="mb-3 text-sm font-medium">{form.id ? "Editar documento" : "Novo documento"}</p>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1 md:col-span-2"><p className="text-xs font-medium text-muted-foreground">Nome</p><Input aria-label="Nome" placeholder="Ex.: REN Aneel 1.000/2021" {...campo("nome")} /></div>
          <Selecao label="Tipo" valor={form.tipo} onChange={(v) => setForm({ ...form, tipo: v as Form["tipo"] })} opcoes={TIPOS_DOCUMENTO} />
          <div className="space-y-1"><p className="text-xs font-medium text-muted-foreground">Órgão</p><Input aria-label="Órgão" placeholder="Ex.: Aneel" {...campo("orgao")} /></div>
          <div className="space-y-1"><p className="text-xs font-medium text-muted-foreground">Versão</p><Input aria-label="Versão" {...campo("versao")} /></div>
          <div className="space-y-1"><p className="text-xs font-medium text-muted-foreground">Data de publicação</p><Input aria-label="Data de publicação" type="date" {...campo("data_publicacao")} /></div>
          <div className="space-y-1 md:col-span-2"><p className="text-xs font-medium text-muted-foreground">Link de origem (opcional)</p><Input aria-label="Link de origem" type="url" placeholder="https://www.aneel.gov.br/..." {...campo("url_origem")} /></div>
          <div className="space-y-1"><p className="text-xs font-medium text-muted-foreground">Arquivo {form.id && "(opcional: substitui o texto)"}</p><Input aria-label="Arquivo" type="file" accept=".pdf,.docx,.xlsx,.xls,.xlsb,.csv,.txt,.md" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => mSalvar.mutate()} disabled={mSalvar.isPending || mRetomar.isPending}>{mSalvar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {form.id ? "Salvar alterações" : "Cadastrar documento"}</Button>
          {form.id && <Button variant="outline" disabled={mSalvar.isPending || mRetomar.isPending} onClick={() => { setForm(VAZIO); setArquivo(null); }}><X className="h-4 w-4" /> Cancelar</Button>}
        </div>
        {(mSalvar.isPending || mRetomar.isPending) && <p role="status" className="mt-3 text-sm text-muted-foreground">{andamento}</p>}
        <p className="mt-3 text-xs text-muted-foreground">PDF, Word (.docx), Excel, CSV ou texto, até 50 MB. Limite separado: 60 milhões de caracteres extraídos, sem corte automático. O texto integral é enviado privadamente e indexado em blocos; só fica disponível ao concluir. A indexação usa IA e pode levar vários minutos e consumir créditos. PDFs digitalizados como imagem não têm texto legível.</p>
      </Card>

      {!!pendentes.data?.length && <Card className="mt-6 space-y-3 p-4">
        <p className="text-sm font-medium">Indexações pendentes</p>
        <p className="text-xs text-muted-foreground">Fechar a página interrompe os próximos blocos. A versão anterior continua disponível. Retomar pode repetir a cobrança de um pedido cuja resposta se perdeu; blocos registrados não são repetidos.</p>
        {pendentes.data.map(j => <div key={j.id} className="space-y-1">
          <p className="text-sm">{j.nome} · {j.concluido}/{j.total} blocos · {j.status}</p>
          {j.erro && <p className="text-xs text-destructive">{j.erro}</p>}
          <Button variant="outline" disabled={mSalvar.isPending || mRetomar.isPending} onClick={() => mRetomar.mutate(j.id)}>Retomar indexação de {j.nome}</Button>
        </div>)}
      </Card>}
      <Card className="mt-6 p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 p-4">
          <p className="text-sm font-medium">{docs.length} documento(s)</p>
          <p className="text-xs text-muted-foreground">
            {total <= LIMITE_INTEGRAL ? "Todos cabem inteiros na pergunta ao assistente." : "O total excede o limite: o assistente usará os trechos mais relevantes e avisará."}
          </p>
        </div>
        {isLoading && <p className="p-4 text-sm text-muted-foreground">Carregando…</p>}
        {isError && <p className="p-4 text-sm text-destructive">{error instanceof Error ? error.message : "Erro ao carregar."}</p>}
        {docs.length > 0 && (
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Tipo</TableHead><TableHead>Versão</TableHead><TableHead>Publicação</TableHead><TableHead>Tamanho</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {docs.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.nome}<div className="text-xs text-muted-foreground">{d.orgao}</div></TableCell>
                  <TableCell>{d.tipo}</TableCell>
                  <TableCell>{d.versao ?? "—"}</TableCell>
                  <TableCell>{d.data_publicacao ? d.data_publicacao.split("-").reverse().join("/") : "—"}</TableCell>
                  <TableCell>{d.caracteres.toLocaleString("pt-BR")} caract.</TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap text-right">
                    <Button size="sm" variant="outline" onClick={() => setAberto(d)}><Globe className="h-4 w-4" /> Versões</Button>
                    <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => setForm({ id: d.id, nome: d.nome, tipo: (TIPOS_DOCUMENTO as readonly string[]).includes(d.tipo) ? (d.tipo as Form["tipo"]) : "Outro", orgao: d.orgao ?? "", versao: d.versao ?? "", data_publicacao: d.data_publicacao ?? "", url_origem: d.url_origem ?? "" })}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => confirm(`Excluir "${d.nome}"?`) && mExcluir.mutate(d.id)}><Trash2 className="h-4 w-4" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {aberto && <PainelVersoes doc={aberto} onClose={() => setAberto(null)} />}
    </div>
  );
}

function PainelVersoes({ doc, onClose }: { doc: DocumentoResumo; onClose: () => void }) {
  const qc = useQueryClient();
  const [sites, setSites] = useState(SITES_OFICIAIS_PADRAO.join(", "));
  const obter = useServerFn(obterDocumento);
  const buscar = useServerFn(buscarVersaoOficial);
  const decidir = useServerFn(decidirSubstituicao);
  const det = useQuery({ queryKey: ["documento", doc.id], queryFn: () => obter({ data: { id: doc.id } }) });
  const atualizar = () => { qc.invalidateQueries({ queryKey: ["documento", doc.id] }); qc.invalidateQueries({ queryKey: ["documentos"] }); };

  const mBuscar = useMutation({
    mutationFn: () => buscar({ data: { id: doc.id, sites: sites.split(",").map((s) => s.trim()).filter(Boolean) } }),
    onSuccess: (b) => { toast[b.candidato ? "success" : "info"](b.candidato ? "Encontramos uma possível versão mais nova." : "Nenhuma versão mais nova encontrada."); atualizar(); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Erro na busca"),
  });
  const mDecidir = useMutation({
    mutationFn: (v: { buscaId: string; aceitar: boolean }) => decidir({ data: v }),
    onSuccess: (_r, v) => { toast.success(v.aceitar ? "Documento substituído. A versão anterior ficou no histórico." : "Sugestão recusada."); atualizar(); },
    onError: (e) => avisarErro(e instanceof Error ? e.message : "Erro"),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{doc.nome}</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Sites oficiais consultados (separados por vírgula)</p>
          <Input aria-label="Sites oficiais" value={sites} onChange={(e) => setSites(e.target.value)} />
          <Button onClick={() => mBuscar.mutate()} disabled={mBuscar.isPending}>{mBuscar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />} Buscar versão mais nova</Button>
          {det.data?.link && <a href={det.data.link} target="_blank" rel="noreferrer" className="ml-3 inline-flex items-center gap-1 text-sm underline">Abrir arquivo original <ExternalLink className="h-3 w-3" /></a>}
        </div>

        {det.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {det.data?.buscas.map((b) => <ItemBusca key={b.id} b={b} doc={doc} decidindo={mDecidir.isPending} onDecidir={(aceitar) => mDecidir.mutate({ buscaId: b.id, aceitar })} />)}

        {det.data && det.data.versoes.length > 0 && (
          <div>
            <p className="mb-1 text-sm font-medium">Versões anteriores</p>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {det.data.versoes.map((v) => <li key={v.id}>Versão {v.versao ?? "—"} · substituída em {new Date(v.created_at).toLocaleString("pt-BR")} por {v.substituido_por ?? "—"}</li>)}
            </ul>
          </div>
        )}
        {det.data && (
          <details>
            <summary className="cursor-pointer text-sm font-medium">Texto extraído ({doc.caracteres.toLocaleString("pt-BR")} caracteres)</summary>
            <p className="mt-2 text-xs text-muted-foreground">Exibição limitada aos primeiros 100 mil caracteres; documentos grandes mostram uma amostra dos trechos indexados. A indexação cobre o texto integral.</p>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted p-3 text-xs">{det.data.texto}</pre>
          </details>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ItemBusca({ b, doc, decidindo, onDecidir }: { b: Busca; doc: DocumentoResumo; decidindo: boolean; onDecidir: (aceitar: boolean) => void }) {
  const rotulo = { sem_novidade: "Sem versão mais nova", pendente: "Aguardando decisão", aceita: "Substituição aceita", recusada: "Substituição recusada" }[b.status];
  return (
    <Card className="space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Busca em {new Date(b.created_at).toLocaleString("pt-BR")}</p>
        <Badge variant={b.status === "pendente" ? "default" : "secondary"}>{rotulo}</Badge>
      </div>
      <p className="text-xs"><span className="font-medium">Onde buscamos:</span> {b.sites.join(", ")}</p>
      {b.candidato && (
        <div className="rounded border border-primary/40 bg-primary/5 p-3 text-sm">
          <p className="font-medium">Possível versão mais nova</p>
          <p className="text-xs">Atual: versão {doc.versao ?? "—"}, {doc.data_publicacao ?? "sem data"} → Encontrada: versão {b.candidato.versao ?? "—"}, {b.candidato.data_publicacao ?? "sem data"}</p>
          <a href={b.candidato.url} target="_blank" rel="noreferrer" className="break-all text-xs underline">{b.candidato.titulo}</a>
          <p className="mt-1 text-xs text-muted-foreground">{b.candidato.justificativa}</p>
          {b.status === "pendente" && (
            <div className="mt-2 flex gap-2">
              <Button size="sm" disabled={decidindo} onClick={() => onDecidir(true)}><Check className="h-4 w-4" /> Aceitar substituição</Button>
              <Button size="sm" variant="outline" disabled={decidindo} onClick={() => onDecidir(false)}><X className="h-4 w-4" /> Recusar</Button>
            </div>
          )}
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-xs">Resultados consultados ({b.resultados.length})</summary>
        <ul className="mt-1 space-y-1 text-xs">
          {b.resultados.map((r) => <li key={r.url} className="break-all"><a href={r.url} target="_blank" rel="noreferrer" className="underline">{r.titulo}</a> {r.oficial ? "" : <span className="text-muted-foreground">(fora dos sites oficiais — ignorado)</span>}</li>)}
        </ul>
      </details>
    </Card>
  );
}
