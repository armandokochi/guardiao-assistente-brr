import { FileSpreadsheet } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MAX_CRITICAS_CELULA, MAX_CRITICAS_CONJUNTO, MOTIVOS_NAO_LOCALIZADA, type CriticasFormatacaoInfo, type MotivoNaoLocalizada } from "@/lib/criticas-formatacao";
import { baixarPlanilha } from "@/lib/planilha";

const mostrar = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const motivo = (m: string) => MOTIVOS_NAO_LOCALIZADA[m as MotivoNaoLocalizada] ?? m;
const n = (x: number) => x.toLocaleString("pt-BR");

/** Linhas da exportação: críticas de conjunto, sem célula correspondente e não executadas. */
export function linhasCriticasFormatacao(info: CriticasFormatacaoInfo) {
  if (!info.registrada) return [];
  return [
    ...info.conjunto.map((c) => ({ Tipo: "Conjunto", Regra: c.codigo, Severidade: c.sev, Escopo: c.escopo === "arquivo" ? "Arquivo" : "Obra", Identificação: c.identificacao, Coluna: null, Chave: null, "Linha na Formatação": null, "Valor apontado": null, Comentário: c.com, Situação: "Somente consulta" })),
    ...(info.resolucao?.exemplos ?? []).map((e) => ({ Tipo: "Célula sem correspondência", Regra: e.codigo, Severidade: e.sev, Escopo: "Linha", Identificação: null, Coluna: e.coluna, Chave: e.chave, "Linha na Formatação": e.linhaFormatacao + 1, "Valor apontado": e.vo, Comentário: e.com, Situação: motivo(e.motivo) })),
    ...info.naoExecutadas.map((x) => ({ Tipo: "Não executada", Regra: x.codigo, Severidade: null, Escopo: null, Identificação: null, Coluna: null, Chave: null, "Linha na Formatação": null, "Valor apontado": null, Comentário: x.motivo, Situação: "Não executada" })),
  ];
}

/** Texto para o relatório executivo (dados, não instruções). */
export function textoCriticasFormatacao(info: CriticasFormatacaoInfo | undefined) {
  if (!info?.registrada) return "Críticas da Formatação: não registradas para este processamento.";
  const r = info.resolucao;
  return [
    `Críticas da Formatação (Passo 5, aprovadas no salvamento): ${info.celulas} de célula, ${info.conjunto.length} de conjunto, ${info.naoExecutadas.length} não executadas${info.situacao === "acima_limite" ? "; acima do limite de registro, as de célula não foram registradas" : ""}.`,
    r ? `Na última aplicação da Análise: ${r.incluidas} incluídas para decisão, ${r.repetidas} já apontadas pela Análise, ${r.naoLocalizadas} sem célula correspondente.` : "Ainda não incluídas numa aplicação da Análise.",
    ...info.conjunto.slice(0, 150).map((c) => `- Conjunto ${c.codigo} | ${c.sev} | ${c.escopo} ${c.identificacao} | ${c.com}`),
    ...info.naoExecutadas.slice(0, 30).map((x) => `- Não executada ${x.codigo} | ${x.motivo}`),
  ].join("\n");
}

/** Resumo das críticas do Passo 5 guardadas com o processamento; nada aqui decide ou altera dados. */
export function CriticasFormatacao({ info, carregando, erro, rodadaAtual, contexto, nomeArquivo, recolhivel = false }: {
  info: CriticasFormatacaoInfo | undefined; carregando: boolean; erro: boolean; rodadaAtual: string | undefined; contexto: "analise" | "relatorio"; nomeArquivo: string; recolhivel?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const conteudoId = useId();
  const titulo = <p className="text-sm font-medium">Críticas da Formatação (Passo 5)</p>;
  if (carregando) return <Card className="mt-6 p-4">{titulo}<p className="mt-1 text-xs text-muted-foreground">Carregando as críticas registradas na aprovação…</p></Card>;
  if (erro) return <Card className="mt-6 p-4">{titulo}<p role="alert" className="mt-1 text-xs text-destructive">Não foi possível ler as críticas da Formatação deste processamento. Nada foi alterado.</p></Card>;
  if (!info) return null;
  if (!info.registrada) return <Card className="mt-6 p-4">{titulo}<p className="mt-1 text-xs text-muted-foreground">Nenhuma crítica da Formatação registrada para este processamento. Processamentos salvos antes desta melhoria, ou abas sem críticas do ROA, não têm esse registro.</p></Card>;
  const r = info.resolucao;
  const atual = r && rodadaAtual && r.rodada === rodadaAtual ? r : null;
  return (
    <Card className="mt-6 p-4" role="region" aria-label="Críticas da Formatação (Passo 5)">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          {titulo}
          <p className="mt-1 text-xs text-muted-foreground">{n(info.celulas)} de célula · {n(info.conjunto.length)} de conjunto · {n(info.naoExecutadas.length)} não executada(s) · registradas em {new Date(info.criadoEm).toLocaleString("pt-BR")}{info.herdadoDe ? " · inclui as dos grupos anteriores da entrega" : ""}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {contexto === "relatorio" && <Button size="sm" variant="outline" disabled={!linhasCriticasFormatacao(info).length} onClick={() => baixarPlanilha(linhasCriticasFormatacao(info), nomeArquivo)}><FileSpreadsheet className="h-4 w-4" /> Exportar críticas da Formatação</Button>}
          {recolhivel && <Button size="sm" variant="outline" aria-expanded={aberto} aria-controls={conteudoId} onClick={() => setAberto(v => !v)}>{aberto ? "Reduzir" : "Maximizar"}</Button>}
        </div>
      </div>
      {info.situacao === "acima_limite" && <p role="alert" className="mt-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs">As críticas passaram do limite de registro ({n(MAX_CRITICAS_CELULA)} de célula ou {n(MAX_CRITICAS_CONJUNTO)} de conjunto). As que passaram do limite não foram registradas e não entram na Análise; consulte-as na Formatação.</p>}
      <div id={conteudoId} hidden={recolhivel && !aberto}>
      {contexto === "analise" && info.situacao === "registrada" && info.celulas > 0 && <p className="mt-2 text-xs">{atual ? "Incluídas na última aplicação, marcadas como Formatação. Aceitar corrige a célula; recusar mantém o valor." : "As críticas de célula entram quando você clicar em Aplicar regras, marcadas como Formatação."}</p>}
      {atual && <div className="mt-2 flex flex-wrap gap-2 text-xs"><Badge variant="outline">Incluídas: {n(atual.incluidas)}</Badge><Badge variant="outline">Já apontadas pela Análise: {n(atual.repetidas)}</Badge><Badge variant="outline">Sem célula correspondente: {n(atual.naoLocalizadas)}</Badge></div>}
      {atual && atual.naoLocalizadas > 0 && <details className="mt-3 rounded-md border p-3 text-xs"><summary className="cursor-pointer font-medium">Sem célula correspondente ({n(atual.naoLocalizadas)}) · somente consulta</summary>
        <p className="mt-2 text-muted-foreground">Não viram correção de célula porque a linha não foi localizada com certeza ou o valor mudou.{atual.naoLocalizadas > atual.exemplos.length ? ` Mostrando ${n(atual.exemplos.length)}.` : ""}</p>
        <ul className="mt-2 space-y-1">{atual.exemplos.slice(0, 200).map((e, i) => <li key={i}><b>{e.codigo}</b> · {e.sev} · {e.coluna} · linha {e.linhaFormatacao + 1} na Formatação{e.chave ? ` · chave ${e.chave}` : ""} · valor {mostrar(e.vo)} — {motivo(e.motivo)}</li>)}</ul>
      </details>}
      {info.conjunto.length > 0 && <details className="mt-3 rounded-md border p-3 text-xs"><summary className="cursor-pointer font-medium">Críticas de conjunto ({n(info.conjunto.length)}) · somente consulta</summary>
        <p className="mt-2 text-muted-foreground">Apontam obras, ODIs ou arquivos inteiros; não têm célula para aceitar ou recusar.</p>
        <ul className="mt-2 space-y-1">{info.conjunto.slice(0, 300).map((c, i) => <li key={i}><b>{c.codigo}</b> · {c.sev} · {c.escopo === "arquivo" ? "Arquivo" : "Obra"} {c.identificacao} — {c.com}</li>)}</ul>
        {info.conjunto.length > 300 && <p className="mt-2 text-muted-foreground">Mostrando 300 de {n(info.conjunto.length)}{contexto === "relatorio" ? "; a exportação traz todas." : "; o Risco de glosa exporta todas."}</p>}
      </details>}
      {info.naoExecutadas.length > 0 && <details className="mt-3 rounded-md border p-3 text-xs"><summary className="cursor-pointer font-medium">Não executadas ({n(info.naoExecutadas.length)})</summary>
        <ul className="mt-2 space-y-1">{info.naoExecutadas.map((x, i) => <li key={i}><b>{x.codigo}</b> — {x.motivo}</li>)}</ul>
      </details>}
      </div>
    </Card>
  );
}
