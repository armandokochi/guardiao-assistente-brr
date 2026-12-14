import { avisarErro } from "@/lib/erros-ui";
import { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { listarTabelasDominio } from "@/lib/dominios.functions";
import { obterConfigCriticas, salvarConfigCriticas } from "@/lib/criticas.functions";
import { CATALOGO_ROA, type FonteAuxiliar, type OpcoesCriticasRoa, type ResultadoCriticasRoa } from "@/lib/criticas-roa";
import { descreverVazio, type ConfigCriticasAba, type VazioEsperado } from "@/lib/criticas-config";

/** Lê a primeira aba de um arquivo no navegador, guardando o cabeçalho mesmo sem linhas (ex.: origem-51 vazia). */
async function lerFonte(file: File): Promise<FonteAuxiliar> {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, codepage: 1252 });
  const ws = wb.Sheets[wb.SheetNames[0] ?? ""];
  if (!ws) return { arquivo: file.name, colunas: [], linhas: [] };
  const cab = (XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false })[0] ?? []).map((c) => String(c ?? "").trim()).filter(Boolean);
  return { arquivo: file.name, colunas: cab, linhas: XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null }) };
}

type Props = {
  layoutId: string | null;
  aba: string;
  colunas: string[];
  onChange: (op: OpcoesCriticasRoa, config: ConfigCriticasAba | undefined) => void;
  resultado: ResultadoCriticasRoa | null;
  mostrarConciliacao?: boolean;
};

export function CriticasRoa({ layoutId, aba, colunas, onChange, resultado, mostrarConciliacao = true }: Props) {
  const listar = useServerFn(listarTabelasDominio);
  const obter = useServerFn(obterConfigCriticas);
  const salvar = useServerFn(salvarConfigCriticas);
  const tabelas = useQuery({ queryKey: ["tabelas-dominio"], queryFn: () => listar(), retry: false });
  const cfg = useQuery({ queryKey: ["config-criticas", layoutId, aba], queryFn: () => obter({ data: { layoutId: layoutId!, aba, colunas } }), enabled: !!layoutId, retry: false });
  const [o65, setO65] = useState<FonteAuxiliar>();
  const [mat, setMat] = useState<FonteAuxiliar>();
  const [recebidos, setRecebidos] = useState<FonteAuxiliar[]>([]);
  const [tabelaId, setTabelaId] = useState("");
  const [rascunho, setRascunho] = useState<ConfigCriticasAba | null>(null);
  const [salvando, setSalvando] = useState(false);
  const config = rascunho ?? cfg.data?.config;
  useEffect(() => { setRascunho(null); }, [layoutId, aba]);
  useEffect(() => {
    if (!tabelaId && tabelas.data) { const n = tabelas.data.find((t) => /natureza/i.test(t.nome)); if (n) setTabelaId(n.id); }
  }, [tabelas.data, tabelaId]);
  const natureza = tabelas.data?.find((t) => t.id === tabelaId);
  useEffect(() => {
    onChange({ ...(o65 ? { origem65: o65 } : {}), ...(mat ? { materiais: mat } : {}), ...(natureza ? { natureza } : {}), ...(recebidos.length ? { arquivosRecebidos: recebidos.map((r) => ({ arquivo: r.arquivo, colunas: r.colunas })) } : {}) }, config);
  }, [o65, mat, recebidos, natureza, config]);

  async function abrir(files: FileList | null, fazer: (f: FonteAuxiliar[]) => void) {
    if (!files?.length) return;
    try { fazer(await Promise.all([...files].map(lerFonte))); } catch { avisarErro("Não foi possível ler o arquivo."); }
  }
  const vazios = config?.vaziosEsperados ?? [];
  const setVazios = (v: VazioEsperado[]) => setRascunho({ ...(config ?? {}), vaziosEsperados: v });
  async function gravar() {
    if (!layoutId || !config) return;
    setSalvando(true);
    try { await salvar({ data: { layoutId, aba, config } }); await cfg.refetch(); setRascunho(null); toast.success("Configuração das críticas salva. A cobertura passa a usar estes vazios esperados."); }
    catch (e) { avisarErro(e instanceof Error ? e.message : "Falha ao salvar."); }
    finally { setSalvando(false); }
  }

  return (
    <Card className="mt-6 space-y-4 p-4">
      <div>
        <p className="text-sm font-medium">Críticas do ROA</p>
        <p className="text-xs text-muted-foreground">Rodam sobre todas as linhas ao aplicar as regras. Os arquivos ficam só no navegador.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-xs">Origem-65 (conciliação C1 e datas C8)
          <Input type="file" accept=".xlsx,.xls,.xlsb,.csv" onChange={(e) => abrir(e.target.files, (f) => setO65(f[0]))} />
          {o65 && <span className="text-muted-foreground">{o65.arquivo}: {o65.linhas.length} linhas</span>}
        </label>
        <label className="space-y-1 text-xs">Cadastro de materiais (C5)
          <Input type="file" accept=".xlsx,.xls,.xlsb,.csv" onChange={(e) => abrir(e.target.files, (f) => setMat(f[0]))} />
          {mat && <span className="text-muted-foreground">{mat.arquivo}: {mat.linhas.length} linhas</span>}
        </label>
        <label className="space-y-1 text-xs">Arquivos DE recebidos (C10)
          <Input type="file" multiple accept=".xlsx,.xls,.xlsb,.csv" onChange={(e) => abrir(e.target.files, setRecebidos)} />
          {!!recebidos.length && <span className="text-muted-foreground">{recebidos.map((r) => r.arquivo).join(", ")}</span>}
        </label>
        <label className="space-y-1 text-xs">Tabela de natureza (C4)
          <select aria-label="Tabela de natureza" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={tabelaId} onChange={(e) => setTabelaId(e.target.value)}>
            <option value="">Nenhuma</option>
            {tabelas.data?.map((t) => <option key={t.id} value={t.id}>{t.nome} (v{t.versao})</option>)}
          </select>
        </label>
      </div>

      {config && (
        <div className="space-y-2 rounded border p-3">
          <p className="text-xs font-medium">Configuração desta aba {cfg.data?.salva ? "(salva no layout)" : "(padrão do ROA)"}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-xs">Colunas em que negativo é permitido (separadas por vírgula)
              <Input value={(config.negativosPermitidos ?? []).join(", ")} onChange={(e) => setRascunho({ ...config, negativosPermitidos: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
            </label>
            <label className="space-y-1 text-xs">Coluna do indicador D/C (opcional)
              <Input value={config.colunaDC ?? ""} onChange={(e) => { const { colunaDC: _, ...resto } = config; setRascunho(e.target.value.trim() ? { ...resto, colunaDC: e.target.value.trim() } : resto); }} />
            </label>
          </div>
          <p className="text-xs font-medium">Vazios esperados (contam como cobertos)</p>
          {vazios.map((v, i) => (
            <div key={i} className="grid gap-2 rounded border p-2 text-xs md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Input aria-label="Campos" value={v.campos.join(", ")} onChange={(e) => setVazios(vazios.map((x, k) => k === i ? { ...x, campos: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } : x))} />
              <Input aria-label="Coluna da condição" placeholder="Sempre" value={v.quando?.coluna ?? ""} onChange={(e) => setVazios(vazios.map((x, k) => { if (k !== i) return x; const { quando: _, ...resto } = x; return e.target.value.trim() ? { ...resto, quando: { operador: x.quando?.operador ?? "igual", ...(x.quando?.valores ? { valores: x.quando.valores } : {}), coluna: e.target.value.trim() } } : resto; }))} />
              <select aria-label="Operador" disabled={!v.quando} className="h-9 rounded-md border border-input bg-background px-2" value={v.quando?.operador ?? "igual"} onChange={(e) => setVazios(vazios.map((x, k) => k === i && x.quando ? { ...x, quando: { ...x.quando, operador: e.target.value as "igual" } } : x))}>
                <option value="igual">é</option><option value="diferente">não é</option><option value="vazio">está vazio</option><option value="preenchido">está preenchido</option>
              </select>
              <Input aria-label="Valores" disabled={!v.quando || v.quando.operador === "vazio" || v.quando.operador === "preenchido"} value={(v.quando?.valores ?? []).join(", ")} onChange={(e) => setVazios(vazios.map((x, k) => k === i && x.quando ? { ...x, quando: { ...x.quando, valores: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } } : x))} />
              <Button size="sm" variant="ghost" aria-label="Remover vazio esperado" onClick={() => setVazios(vazios.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button>
              <span className="text-muted-foreground md:col-span-5">{v.campos.length ? descreverVazio(v) : "Informe os campos."}</span>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setVazios([...vazios, { campos: [], motivo: "" }])}><Plus className="h-4 w-4" /> Adicionar vazio esperado</Button>
            <Button size="sm" onClick={gravar} disabled={!layoutId || !rascunho || salvando || vazios.some((v) => !v.campos.length)}>Salvar configuração</Button>
          </div>
        </div>
      )}

      {resultado && mostrarConciliacao && (
        <div className="space-y-2">
          {!!resultado.naoExecutadas.length && <ul className="list-disc pl-5 text-xs text-muted-foreground">{resultado.naoExecutadas.map((n, i) => <li key={i}><b>{n.codigo}</b>: {n.motivo}</li>)}</ul>}
          {!!resultado.obras.length && (
            <div className="max-h-72 overflow-auto">
              <p className="mb-1 text-xs font-medium">C1 — conciliação por obra: {resultado.obras.filter((o) => o.fechada).length} de {resultado.obras.length} fecham</p>
              <table className="text-xs">
                <thead className="bg-muted"><tr>{["Obra", "ROA", "Origem-65", "Diferença", "Saldo com nat. 9", ""].map((h) => <th key={h} className="border px-2 py-1 text-left">{h}</th>)}</tr></thead>
                <tbody>{[...resultado.obras].sort((a, b) => Number(a.fechada) - Number(b.fechada) || Math.abs(b.diferenca) - Math.abs(a.diferenca)).map((o) => (
                  <tr key={o.obra} className={o.fechada ? "" : "bg-destructive/10"}>
                    <td className="border px-2 py-1">{o.obra}</td>
                    {[o.roa, o.origem, o.diferenca].map((n, i) => <td key={i} className={`border px-2 py-1 text-right ${i === 2 && !o.fechada ? "font-semibold text-destructive" : ""}`}>{n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>)}
                    <td className="border px-2 py-1 text-right">{o.saldo === null ? "—" : o.saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                    <td className="border px-2 py-1">{o.fechada ? "✓ Fecha" : "⚠ Diferença"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <details className="text-xs">
        <summary className="cursor-pointer font-medium">Catálogo das críticas do ROA</summary>
        <ul className="mt-2 space-y-1">{CATALOGO_ROA.map((c) => (
          <li key={c.codigo} className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{c.codigo}</Badge>
            <Badge variant={c.situacao === "Automática" ? "default" : "secondary"}>{c.situacao}</Badge>
            <span>{c.titulo}{c.oficial ? ` (oficial ${c.oficial})` : ""}{c.motivo ? ` — ${c.motivo}` : ""}</span>
          </li>
        ))}</ul>
      </details>
    </Card>
  );
}
