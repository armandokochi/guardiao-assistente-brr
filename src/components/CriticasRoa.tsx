import { avisarErro } from "@/lib/erros-ui";
import { useEffect, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { listarTabelasDominio, obterPartesTabelaDominio } from "@/lib/dominios.functions";
import { compativelOrigem65, compativelMateriais, totalLinhasDominio, type TabelaDominio } from "@/lib/dominios";
import { carregarPartesDominio } from "@/lib/dominios-partes";
import { obterConfigCriticas, salvarConfigCriticas } from "@/lib/criticas.functions";
import { CATALOGO_ROA, reconhecerColunas65, subtotaisOdi, type FonteAuxiliar, type OpcoesCriticasRoa, type ResultadoCriticasRoa } from "@/lib/criticas-roa";
import { descreverVazio, FORMATO_DATA_ROA_PADRAO, FORMATOS_DATA, type ConfigCriticasAba, type FormatoData, type VazioEsperado } from "@/lib/criticas-config";

/** Reutiliza todos os valores cadastrados, sem editar, filtrar ou agregar a tabela. */
function fonteDaTabela(tabela: TabelaDominio | undefined): FonteAuxiliar | undefined {
  if (!tabela) return undefined;
  return { arquivo: `${tabela.nome} (v${tabela.versao})`, colunas: [...new Set([...tabela.colunasChave, ...tabela.colunasResultado])], linhas: tabela.linhas.map(l => l.valores) };
}

const FONTES_VAZIAS: FonteAuxiliar[] = [];

type Props = {
  layoutId: string | null;
  aba: string;
  colunas: string[];
  onChange: (op: OpcoesCriticasRoa, config: ConfigCriticasAba | undefined) => void;
  resultado: ResultadoCriticasRoa | null;
  mostrarConciliacao?: boolean;
  fontes?: FonteAuxiliar[];
  arquivosIgnorados?: string[];
};

export function CriticasRoa({ layoutId, aba, colunas, onChange, resultado, mostrarConciliacao = true, fontes = FONTES_VAZIAS, arquivosIgnorados = [] }: Props) {
  const [aberto, setAberto] = useState(false);
  const conteudoId = useId();
  const listar = useServerFn(listarTabelasDominio);
  const obterPartes = useServerFn(obterPartesTabelaDominio);
  const obter = useServerFn(obterConfigCriticas);
  const salvar = useServerFn(salvarConfigCriticas);
  const tabelas = useQuery({ queryKey: ["tabelas-dominio"], queryFn: () => listar(), retry: false });
  const cfg = useQuery({ queryKey: ["config-criticas", layoutId, aba], queryFn: () => obter({ data: { layoutId: layoutId!, aba, colunas } }), enabled: !!layoutId, retry: false });
  // null indica que a equipe ainda não escolheu; "" preserva a opção manual Nenhuma.
  const [origem65Escolha, setOrigem65Id] = useState<string | null>(null);
  const [materiaisEscolha, setMateriaisId] = useState<string | null>(null);
  const origensCompativeis = tabelas.data?.filter(t => compativelOrigem65(t)) ?? [];
  const materiaisCompativeis = tabelas.data?.filter(compativelMateriais) ?? [];
  const origem65Id = origem65Escolha ?? (origensCompativeis.length === 1 ? origensCompativeis[0]!.id : "");
  const materiaisId = materiaisEscolha ?? (materiaisCompativeis.length === 1 ? materiaisCompativeis[0]!.id : "");
  const origemSelecionada = tabelas.data?.find(t => t.id === origem65Id);
  const materialSelecionado = tabelas.data?.find(t => t.id === materiaisId);
  const origemPartes = useQuery({ queryKey: ["dominio-partes", origemSelecionada?.id, origemSelecionada?.versao], enabled: !!origemSelecionada?.referenciaPartes, retry: false, gcTime: 0, queryFn: async () => carregarPartesDominio(origemSelecionada!, await obterPartes({ data: { id: origemSelecionada!.id, versao: origemSelecionada!.versao } })) });
  const materialPartes = useQuery({ queryKey: ["dominio-partes", materialSelecionado?.id, materialSelecionado?.versao], enabled: !!materialSelecionado?.referenciaPartes, retry: false, gcTime: 0, queryFn: async () => carregarPartesDominio(materialSelecionado!, await obterPartes({ data: { id: materialSelecionado!.id, versao: materialSelecionado!.versao } })) });
  const erroReferencia = tabelas.isSuccess && ((origem65Id && !origemSelecionada) || (materiaisId && !materialSelecionado)) ? "A base selecionada não está mais disponível. Selecione outra tabela antes de executar as críticas." : origemSelecionada?.referenciaPartes && !origemPartes.data ? (origemPartes.isError ? "Falha ao ler Origem-65. Selecione a base novamente; nenhuma parte incompleta foi usada." : "Aguarde a leitura completa da Origem-65 antes de executar as críticas.") : materialSelecionado?.referenciaPartes && !materialPartes.data ? (materialPartes.isError ? "Falha ao ler Materiais. Selecione a base novamente; nenhuma parte incompleta foi usada." : "Aguarde a leitura completa de Materiais antes de executar as críticas.") : undefined;
  const o65 = useMemo(() => fonteDaTabela(origemSelecionada?.referenciaPartes ? origemPartes.data : origemSelecionada), [origemSelecionada, origemPartes.data]);
  const mat = useMemo(() => fonteDaTabela(materialSelecionado?.referenciaPartes ? materialPartes.data : materialSelecionado), [materialSelecionado, materialPartes.data]);
  const recebidos = useMemo(() => {
    const arquivos = new Map<string, Set<string>>();
    for (const fonte of fontes) {
      const cabecalho = arquivos.get(fonte.arquivo) ?? new Set<string>();
      fonte.colunas.forEach(coluna => cabecalho.add(coluna));
      arquivos.set(fonte.arquivo, cabecalho);
    }
    return [...arquivos].map(([arquivo, colunas]) => ({ arquivo, colunas: [...colunas] }));
  }, [fontes]);
  const [tabelaId, setTabelaId] = useState("");
  const [rascunho, setRascunho] = useState<ConfigCriticasAba | null>(null);
  const [salvando, setSalvando] = useState(false);
  const config = rascunho ?? cfg.data?.config;
  useEffect(() => { setRascunho(null); }, [layoutId, aba]);
  useEffect(() => {
    if (!tabelaId && tabelas.data) { const n = tabelas.data.find((t) => /natureza/i.test(t.nome)); if (n) setTabelaId(n.id); }
  }, [tabelas.data, tabelaId]);
  const natureza = tabelas.data?.find((t) => t.id === tabelaId);
  const referencias = config?.referenciasRoa ?? {};
  const fontesLocais = fontes;
  const candidatas = referencias.movimento ? fontesLocais.filter(f => f.arquivo === referencias.movimento) : fontesLocais.filter(f => f.colunas.includes("chave_primaria") && f.colunas.includes("dsccpm_his_lct"));
  const movimento = candidatas.length === 1 ? candidatas[0] : undefined;
  const colunas65 = reconhecerColunas65(o65?.colunas ?? [], { ...(referencias.odi65 ? { odi: referencias.odi65 } : {}), ...(referencias.obra65 ? { obra: referencias.obra65 } : {}), ...(referencias.valor65 ? { valor: referencias.valor65 } : {}), ...(referencias.natureza65 ? { natureza: referencias.natureza65 } : {}), ...(referencias.data65 ? { data: referencias.data65 } : {}), ...(referencias.ano65 ? { ano: referencias.ano65 } : {}), ...(referencias.mes65 ? { mes: referencias.mes65 } : {}), ...(referencias.dia65 ? { dia: referencias.dia65 } : {}) });
  const colunas65Efetivas = Object.fromEntries(Object.entries(colunas65).filter(([, v]) => v)) as OpcoesCriticasRoa["colunas65"];
  const chaveMovimento = referencias.chaveMovimento ?? "chave_primaria", chaveRoa = referencias.chaveRoa ?? "TXT_DOC", complemento = referencias.complemento ?? "dsccpm_his_lct";
  const assinatura = JSON.stringify({ colunas65Efetivas, chaveMovimento, chaveRoa, complemento });
  useEffect(() => {
    onChange({ ...(erroReferencia ? { erroReferencia } : {}), ...(o65 ? { origem65: o65 } : {}), ...(mat ? { materiais: mat } : {}), ...(natureza ? { natureza } : {}), ...(movimento ? { movimento } : {}), ...(colunas65Efetivas ? { colunas65: colunas65Efetivas } : {}), referenciasMovimento: { chave: chaveMovimento, chaveRoa, complemento }, ...(recebidos.length ? { arquivosRecebidos: recebidos.map((r) => ({ arquivo: r.arquivo, colunas: r.colunas })) } : {}) }, config);
  }, [o65, mat, recebidos, natureza, config, movimento, assinatura, erroReferencia]);

  const vazios = config?.vaziosEsperados ?? [];
  const setVazios = (v: VazioEsperado[]) => setRascunho({ ...(config ?? {}), vaziosEsperados: v });
  function selecionarReferencia(campo: keyof NonNullable<ConfigCriticasAba["referenciasRoa"]>, valor: string) {
    const novo = { ...referencias }; if (valor) novo[campo] = valor; else delete novo[campo];
    setRascunho({ ...(config ?? {}), referenciasRoa: novo });
  }
  const seletor = (titulo: string, campo: keyof NonNullable<ConfigCriticasAba["referenciasRoa"]>, opcoes: string[], efetivo?: string) => <label className="space-y-1 text-xs" key={campo}>{titulo}<select aria-label={titulo} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs" value={referencias[campo] ?? ""} onChange={e => selecionarReferencia(campo, e.target.value)}><option value="">Automático{efetivo ? `: ${efetivo}` : " (não reconhecido)"}</option>{opcoes.map(c => <option key={c}>{c}</option>)}</select></label>;
  async function gravar() {
    if (!layoutId || !config) return;
    setSalvando(true);
    try { await salvar({ data: { layoutId, aba, config } }); await cfg.refetch(); setRascunho(null); toast.success("Configuração das críticas salva. A cobertura passa a usar estes vazios esperados."); }
    catch (e) { avisarErro(e instanceof Error ? e.message : "Falha ao salvar."); }
    finally { setSalvando(false); }
  }

  return (
    <Card className="mt-6 space-y-4 p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div>
        <p className="text-sm font-medium">Críticas do ROA</p>
        <p className="text-xs text-muted-foreground">Rodam sobre todas as linhas ao aplicar as regras. As bases comparativas são selecionadas das Tabelas de domínio.</p>
        </div>
        <Button type="button" size="sm" variant="outline" aria-expanded={aberto} aria-controls={conteudoId} onClick={() => setAberto(!aberto)}>
          {aberto ? "Reduzir" : "Maximizar"}
        </Button>
      </div>
      {tabelas.isError && <p className="text-xs text-destructive">Não foi possível carregar as tabelas de domínio. As bases comparativas não estão disponíveis.</p>}
      {erroReferencia && <p role="status" className="text-xs text-destructive">{erroReferencia}</p>}
      <p className="text-xs text-muted-foreground">Selecione bases salvas compatíveis. Natureza e Unidade de Medida não substituem Origem-65 ou Materiais.</p>
      {tabelas.isSuccess && !tabelas.data?.length && <p className="text-xs text-muted-foreground">Nenhuma tabela de domínio cadastrada. Cadastre as bases em Tabelas de domínio para selecioná-las aqui.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-xs">Origem-65 (conciliação C1)
          <select aria-label="Origem-65 (conciliação C1)" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={origem65Id} disabled={tabelas.isPending || tabelas.isError} onChange={e => setOrigem65Id(e.target.value)}>
            <option value="">{tabelas.isPending ? "Carregando tabelas…" : "Nenhuma"}</option>
            {tabelas.data?.filter(t => compativelOrigem65(t, colunas65Efetivas)).map(t => <option key={t.id} value={t.id}>{t.nome} (v{t.versao}) · {totalLinhasDominio(t)} linhas</option>)}
          </select>
          {o65 && <span className="text-muted-foreground">{o65.arquivo}: {o65.linhas.length} linhas</span>}
          {origemSelecionada?.referenciaPartes && !o65 && <span className={origemPartes.isError ? "text-destructive" : "text-muted-foreground"}>{origemPartes.isError ? "Falha ao ler Origem-65. Nenhuma parte incompleta foi usada." : "Carregando Origem-65… Aguarde a leitura completa."}</span>}
          {origem65Id && !origemSelecionada && tabelas.isSuccess && <span className="text-destructive">A tabela selecionada não está mais disponível. Selecione outra base.</span>}
        </label>
        <label className="space-y-1 text-xs">Cadastro de materiais (C5)
          <select aria-label="Cadastro de materiais (C5)" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={materiaisId} disabled={tabelas.isPending || tabelas.isError} onChange={e => setMateriaisId(e.target.value)}>
            <option value="">{tabelas.isPending ? "Carregando tabelas…" : "Nenhuma"}</option>
            {tabelas.data?.filter(compativelMateriais).map(t => <option key={t.id} value={t.id}>{t.nome} (v{t.versao}) · {totalLinhasDominio(t)} linhas</option>)}
          </select>
          {mat && <span className="text-muted-foreground">{mat.arquivo}: {mat.linhas.length} linhas</span>}
          {materialSelecionado?.referenciaPartes && !mat && <span className={materialPartes.isError ? "text-destructive" : "text-muted-foreground"}>{materialPartes.isError ? "Falha ao ler Materiais. Nenhuma parte incompleta foi usada." : "Carregando Materiais… Aguarde a leitura completa."}</span>}
          {materiaisId && !materialSelecionado && tabelas.isSuccess && <span className="text-destructive">A tabela selecionada não está mais disponível. Selecione outra base.</span>}
        </label>
        <div className="space-y-1 text-xs" role="region" aria-label="Arquivos DE recebidos (C10)">
          <p className="font-medium">Arquivos DE recebidos (C10)</p>
          <p className="text-muted-foreground">Utilizados automaticamente do passo 2 · Arquivos (DE). Não é necessário reenviar.</p>
          {recebidos.length ? <ul className="list-disc pl-4">{recebidos.map(r => <li key={r.arquivo}>{r.arquivo} · {r.colunas.length} colunas</li>)}</ul> : <p>Nenhum arquivo DE carregado. Envie os arquivos no passo 2.</p>}
          {!!arquivosIgnorados.length && <p className="text-muted-foreground">Ignorados por não conterem registros: {arquivosIgnorados.join(", ")}. Não exigem reenvio.</p>}
        </div>
        <label className="space-y-1 text-xs">Tabela de natureza (C4)
          <select aria-label="Tabela de natureza" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={tabelaId} onChange={(e) => setTabelaId(e.target.value)}>
            <option value="">Nenhuma</option>
            {tabelas.data?.filter(t => !t.referenciaPartes).map((t) => <option key={t.id} value={t.id}>{t.nome} (v{t.versao})</option>)}
          </select>
        </label>
      </div>

      <div id={conteudoId} hidden={!aberto} className="space-y-4">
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
            <label className="space-y-1 text-xs">Formato da data de lançamento (DT_LCMTO) no Excel
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={config.formatoDataLancamento ?? FORMATO_DATA_ROA_PADRAO} onChange={(e) => setRascunho({ ...config, formatoDataLancamento: e.target.value as FormatoData })}>
                {Object.keys(FORMATOS_DATA).map((f) => <option key={f} value={f}>{f}{f === FORMATO_DATA_ROA_PADRAO ? " (padrão)" : ""}</option>)}
              </select>
              <span className="block text-muted-foreground">A célula continua sendo data; muda só a exibição. Vale para novas cópias e downloads.</span>
            </label>
            <label className="space-y-1 text-xs">Linhas por arquivo no download em partes (padrão 500.000; máximo 1.000.000)
              <Input type="number" min={1} max={1000000} value={config.linhasPorArquivo ?? 500000} onChange={(e) => { const n = Math.trunc(Number(e.target.value)); setRascunho({ ...config, linhasPorArquivo: Math.min(1_000_000, Math.max(1, Number.isFinite(n) ? n : 500_000)) }); }} />
              <span className="block text-muted-foreground">As conferências de IDE contínuo, contagem e soma de VL_TOT continuam antes de gerar.</span>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">Referências das críticas: alterações locais; persistem somente ao clicar em Salvar configuração.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {seletor("ODI da origem-65 (C1)", "odi65", o65?.colunas ?? [], colunas65.odi)}
            {seletor("Obra da origem-65 (C1)", "obra65", o65?.colunas ?? [], colunas65.obra)}
            {seletor("Valor assinado da origem-65 (C1)", "valor65", o65?.colunas ?? [], colunas65.valor)}
            {seletor("Natureza da origem-65 (saldo C1)", "natureza65", o65?.colunas ?? [], colunas65.natureza)}
            {seletor("Arquivo do movimento (C7)", "movimento", [...new Set(fontesLocais.map(f => f.arquivo))], movimento?.arquivo)}
            {seletor("Chave do movimento (C7)", "chaveMovimento", movimento?.colunas ?? [], movimento?.colunas.includes(chaveMovimento) ? chaveMovimento : undefined)}
            {seletor("Chave do resultado ROA (C7)", "chaveRoa", colunas, colunas.includes(chaveRoa) ? chaveRoa : undefined)}
            {seletor("Complemento do movimento (C7)", "complemento", movimento?.colunas ?? [], movimento?.colunas.includes(complemento) ? complemento : undefined)}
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
          {resultado.achados.filter(a => a.linha === null).map((a, i) => <p key={i} className="text-xs text-destructive">{a.escopo === "arquivo" ? "Arquivo" : "Sub-obra"} {a.identificacao}: {a.comentario} (somente leitura; não é correção de célula)</p>)}
          <p className="text-xs">{resultado.registrosSemObra ?? 0} registros da origem-65 sem obra, fora da conciliação.</p>
          {subtotaisOdi(resultado.obras).map(g => <details key={g.odi} className="text-xs"><summary>ODI {g.odi}: {g.subobras.filter(o => o.fechada).length}/{g.subobras.length} sub-obras conciliadas · diferença {g.diferenca.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</summary>{g.subobras.map(o => <p key={o.obra}>{o.obra}: diferença {o.diferenca.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}; referência assinada {(o.referenciaAssinada ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}; saldo com nat. 9 {o.saldo === null ? "não verificável" : o.saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}{o.mistoDC ? " · D e C misturados" : ""}</p>)}</details>)}
          {!!resultado.obras.length && (
            <div className="max-h-72 overflow-auto">
              <p className="mb-1 text-xs font-medium">C1 — conciliação por obra: {resultado.obras.filter((o) => o.fechada).length} de {resultado.obras.length} fecham</p>
              <table className="text-xs">
                <thead className="bg-muted"><tr>{["Sub-obra", "ROA", "Absoluto do líquido origem-65", "Diferença", "Referência assinada", "Saldo com nat. 9", ""].map((h) => <th key={h} className="border px-2 py-1 text-left">{h}</th>)}</tr></thead>
                <tbody>{[...resultado.obras].sort((a, b) => Number(a.fechada) - Number(b.fechada) || Math.abs(b.diferenca) - Math.abs(a.diferenca)).map((o) => (
                  <tr key={o.obra} className={o.fechada ? "" : "bg-destructive/10"}>
                    <td className="border px-2 py-1">{o.obra}</td>
                    {[o.roa, o.origem, o.diferenca].map((n, i) => <td key={i} className={`border px-2 py-1 text-right ${i === 2 && !o.fechada ? "font-semibold text-destructive" : ""}`}>{n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>)}
                    <td className="border px-2 py-1 text-right">{(o.referenciaAssinada ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}{o.mistoDC ? " · D/C misturados" : ""}</td>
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
      </div>
    </Card>
  );
}
