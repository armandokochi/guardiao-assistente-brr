import { avisarErro } from "@/lib/erros-ui";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { consolidar, type DominioCarregado, type Fonte, type ItemMapa, type Juncao } from "@/lib/formatacao";
import type { AbaLayout } from "@/lib/layout-aneel";
import { compararComGabarito, type ResultadoComparacao } from "@/lib/comparar-gabarito";
import { anomalias, divergencias, inferirTabela, paraLinhasDominio, PRESETS_INFERENCIA, type TabelaInferida } from "@/lib/inferir-dominios";
import { salvarTabelaDominio } from "@/lib/dominios.functions";
import { CHAVE_DOMINIOS } from "@/components/TabelasDominio";

type Props = { destino: AbaLayout; atuais: Fonte[]; mapa: ItemMapa[]; juncao: Juncao; dominios: DominioCarregado[] };
const lista = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

/** PARA de exemplo (só no navegador): mede % de acerto por campo e infere tabelas de domínio por contagem. */
export function ExemploPara({ destino, atuais, mapa, juncao, dominios }: Props) {
  const qc = useQueryClient();
  const salvar = useServerFn(salvarTabelaDominio);
  const [exemplo, setExemplo] = useState<{ arquivo: string; linhas: Record<string, unknown>[]; colunas: string[] } | null>(null);
  const [chave, setChave] = useState("TXT_DOC");
  const [acerto, setAcerto] = useState<ResultadoComparacao | null>(null);
  const [preset, setPreset] = useState<keyof typeof PRESETS_INFERENCIA>("natureza");
  const [chaves, setChaves] = useState<string>(PRESETS_INFERENCIA.natureza.colunasChave.join(", "));
  const [resultados, setResultados] = useState<string>(PRESETS_INFERENCIA.natureza.colunasResultado.join(", "));
  const [inferida, setInferida] = useState<TabelaInferida | null>(null);
  const [gerado, setGerado] = useState<Record<string, unknown>[] | null>(null);

  async function abrir(f: File | undefined) {
    if (!f) return;
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const aba = wb.SheetNames.find((n) => n.trim().toUpperCase() === destino.aba.toUpperCase()) ?? wb.SheetNames[0] ?? "";
      const ws = wb.Sheets[aba]!;
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, blankrows: false });
      const codigos = new Set(destino.colunas.map((c) => c.codigo.toUpperCase()));
      const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, "").toUpperCase();
      const h = Math.max(0, matriz.findIndex((r) => r.filter((v) => codigos.has(norm(v))).length >= Math.min(3, codigos.size)));
      const cab = (matriz[h] ?? []).map((v) => { const n = norm(v); return destino.colunas.find((c) => c.codigo.toUpperCase() === n)?.codigo ?? String(v ?? "").trim(); });
      const linhas = matriz.slice(h + 1).map((r) => Object.fromEntries(cab.map((c, i) => [c, r[i] ?? null]))).filter((l) => Object.values(l).some((v) => v !== null && String(v).trim() !== ""));
      setExemplo({ arquivo: f.name, linhas, colunas: cab.filter(Boolean) }); setAcerto(null); setInferida(null);
    } catch { avisarErro("Não foi possível ler o PARA de exemplo."); }
  }
  function gerar() {
    const r = consolidar(atuais, juncao, mapa, destino, { dominios });
    setGerado(r.linhas); return r.linhas;
  }
  function medir() {
    if (!exemplo) return;
    try { setAcerto(compararComGabarito(gerado ?? gerar(), exemplo.linhas, { chave, ignorar: ["IDE_RO_ANALITICO"] })); }
    catch (e) { avisarErro(e instanceof Error ? e.message : "Não foi possível gerar a saída para comparar."); }
  }
  function inferir() {
    if (!exemplo) return;
    setInferida(inferirTabela(exemplo.linhas, lista(chaves), lista(resultados)));
    if (!gerado) { try { gerar(); } catch { /* anomalias ficam sem dados gerados */ } }
  }
  const anom = useMemo(() => (inferida && gerado ? anomalias(gerado.map((l) => inferida.colunasChave.map((c) => l[c])), inferida) : []), [inferida, gerado]);
  const atual = dominios.find((d) => d.colunasChave.join("|").toUpperCase() === (inferida?.colunasChave ?? []).join("|").toUpperCase());
  const div = useMemo(() => (inferida ? divergencias(atual, inferida) : []), [inferida, atual]);
  async function criarTabela() {
    if (!inferida || !exemplo) return;
    const motivo = window.prompt("Motivo da criação da tabela (registrado na versão):", `Inferida de ${exemplo.arquivo}`);
    if (!motivo || motivo.trim().length < 3) return;
    try {
      await salvar({ data: { nome: PRESETS_INFERENCIA[preset].nome, descricao: `Inferida por contagem a partir de ${exemplo.arquivo}. Conflitos não incluídos: ${inferida.conflitos.length}.`, colunasChave: inferida.colunasChave, colunasResultado: inferida.colunasResultado, linhas: paraLinhasDominio(inferida, exemplo.arquivo), versaoAnterior: 0, motivo } });
      qc.invalidateQueries({ queryKey: CHAVE_DOMINIOS });
      toast.success("Tabela criada com as linhas como Premissa (validar).");
    } catch (e) { avisarErro(e instanceof Error ? e.message : "Falha ao criar a tabela."); }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Envie um PARA preenchido de exemplo (ex.: gabarito). O arquivo fica só no navegador e não é enviado à IA.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs">PARA de exemplo<Input type="file" accept=".xlsx,.xls" onChange={(e) => abrir(e.target.files?.[0])} /></label>
        <label className="space-y-1 text-xs">Coluna-chave<Input value={chave} onChange={(e) => setChave(e.target.value.trim())} className="w-40" /></label>
        <Button size="sm" disabled={!exemplo || !juncao.base} onClick={medir}>Medir acerto</Button>
      </div>
      {exemplo && <p className="text-xs">{exemplo.arquivo}: {exemplo.linhas.length} linhas</p>}
      {acerto && (
        <div className="space-y-1">
          <p className="text-sm font-medium">{acerto.percentual.toFixed(2)}% das células iguais · só no gerado {acerto.soGerado.length} · só no exemplo {acerto.soEsperado.length}</p>
          <div className="max-h-64 overflow-auto"><table className="text-xs"><thead className="bg-muted"><tr><th className="border px-2 py-1 text-left">Campo</th><th className="border px-2 py-1">Acerto</th><th className="border px-2 py-1">Iguais</th></tr></thead>
            <tbody>{acerto.colunas.map((c) => <tr key={c.coluna} className={c.percentual < 100 ? "bg-warning/20" : ""}><td className="border px-2 py-1">{c.coluna}</td><td className="border px-2 py-1 text-right">{c.percentual.toFixed(2)}%</td><td className="border px-2 py-1 text-right">{c.iguais}/{c.total}</td></tr>)}</tbody></table></div>
        </div>
      )}
      <div className="space-y-2 rounded border p-3">
        <p className="text-xs font-medium">Inferir tabela de domínio do exemplo</p>
        <div className="flex flex-wrap items-end gap-3">
          <select aria-label="Modelo de tabela" className="h-9 rounded-md border border-input bg-background px-2 text-xs" value={preset} onChange={(e) => { const p = e.target.value as keyof typeof PRESETS_INFERENCIA; setPreset(p); setChaves(PRESETS_INFERENCIA[p].colunasChave.join(", ")); setResultados(PRESETS_INFERENCIA[p].colunasResultado.join(", ")); }}>
            <option value="natureza">Natureza → NG/CA</option><option value="unidade">TUC/TB/A2 → unidade</option>
          </select>
          <label className="space-y-1 text-xs">Chaves<Input value={chaves} onChange={(e) => setChaves(e.target.value)} /></label>
          <label className="space-y-1 text-xs">Resultados<Input value={resultados} onChange={(e) => setResultados(e.target.value)} /></label>
          <Button size="sm" variant="outline" disabled={!exemplo} onClick={inferir}>Inferir</Button>
        </div>
        {inferida && (
          <div className="space-y-2 text-xs">
            <p>{inferida.linhas.length} chaves consistentes · <span className={inferida.conflitos.length ? "text-destructive" : ""}>{inferida.conflitos.length} conflitos</span> · {anom.length} anomalias · {div.length} divergências com a tabela atual{atual ? ` (${atual.nome})` : ""}</p>
            {!!inferida.conflitos.length && <ul className="text-destructive">{inferida.conflitos.slice(0, 30).map((c, i) => <li key={i}>{c.chave.join(" / ")}: {c.saidas.map((s) => `${s.saida.join(" / ")} (${s.ocorrencias})`).join(" × ")}</li>)}</ul>}
            {!!anom.length && <ul>{anom.slice(0, 30).map((a, i) => <li key={i}><Badge variant="outline">Anomalia</Badge> {a.chave.join(" / ")} aparece em {a.linhas} linha(s) geradas e não no exemplo</li>)}</ul>}
            {!!div.length && <ul>{div.slice(0, 30).map((d, i) => <li key={i}><Badge variant="secondary">Divergência</Badge> {d.chave.join(" / ")}: tabela {d.atual.join(" / ")} × exemplo {d.exemplo.join(" / ")}</li>)}</ul>}
            <div className="max-h-56 overflow-auto"><table><thead className="bg-muted"><tr>{[...inferida.colunasChave, ...inferida.colunasResultado, "Ocorrências"].map((h) => <th key={h} className="border px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{inferida.linhas.slice(0, 300).map((l, i) => <tr key={i}>{[...l.chave, ...l.saida].map((v, k) => <td key={k} className="border px-2 py-1">{v}</td>)}<td className="border px-2 py-1 text-right">{l.ocorrencias}</td></tr>)}</tbody></table></div>
            <Button size="sm" disabled={!inferida.linhas.length} onClick={criarTabela}>Criar tabela de domínio (premissas a validar)</Button>
          </div>
        )}
      </div>
    </div>
  );
}
