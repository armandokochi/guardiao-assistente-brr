import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Fonte } from "@/lib/formatacao";
import type { DominioCarregado } from "@/lib/formatacao";
import type { AbaLayout } from "@/lib/layout-aneel";
import { CAMPO_ANEEL, OPERADORES_CONDICAO, ROTULOS_LIMPEZA, ROTULOS_OPERADOR, ROTULOS_PASSO, descreverRegra, type Condicao, type Operando, type Passo, type Regra } from "@/lib/regras-campo";

const sel = "min-h-8 w-full rounded-md border border-input bg-background px-2 text-xs";
const SEP = "|||";
type Ctx = { fontes: Fonte[]; destino: AbaLayout; codigo: string; dominios: DominioCarregado[] };

const passoVazio = (tipo: Passo["tipo"], ctx: Ctx): Passo => {
  const col: Operando = ctx.fontes[0]?.colunas[0] ? { tipo: "coluna", fonte: ctx.fontes[0].id, coluna: ctx.fontes[0].colunas[0] } : { tipo: "constante", valor: null };
  switch (tipo) {
    case "valor": return { tipo, de: col };
    case "constante": return { tipo, valor: null };
    case "sequencia": return { tipo, inicio: 1 };
    case "condicional": return { tipo, casos: [{ condicoes: [{ de: col, operador: "igual", valor: "" }], resultado: { tipo: "constante", valor: 1 } }], senao: { tipo: "constante", valor: null } };
    case "coalesce": return { tipo, opcoes: [col, { tipo: "atual" }] };
    case "regex": return { tipo, de: col, padrao: "^(\\d+)", grupo: 1 };
    case "dominio": { const d = ctx.dominios[0]; return { tipo, tabelaId: d?.id ?? "", tabelaNome: d?.nome ?? "", colunaResultado: d?.colunasResultado[0] ?? "", chaves: (d?.colunasChave ?? ["chave"]).map(() => col) }; }
    case "sinal": return { tipo, indicador: col, positivos: "D", negativos: "C" };
    case "data": return { tipo, ano: col, mes: col, dia: col };
    case "limpeza": return { tipo, operacao: "digitos" };
    case "existencia": return { tipo, em: { fonte: ctx.fontes[0]?.id ?? "", coluna: ctx.fontes[0]?.colunas[0] ?? "" }, chave: col };
  }
};

function EditorOperando({ rotulo, valor, onChange, ctx }: { rotulo: string; valor: Operando; onChange: (o: Operando) => void; ctx: Ctx }) {
  const atual = valor.tipo === "atual" ? "atual" : valor.tipo === "constante" ? "const" : `col${SEP}${valor.fonte}${SEP}${valor.coluna}`;
  return <span className="grid gap-1">
    <select aria-label={rotulo} className={sel} value={atual} onChange={(e) => { const v = e.target.value; if (v === "atual") onChange({ tipo: "atual" }); else if (v === "const") onChange({ tipo: "constante", valor: null }); else { const [, fonte = "", coluna = ""] = v.split(SEP); onChange({ tipo: "coluna", fonte, coluna }); } }}>
      <option value="atual">Valor atual do passo anterior</option>
      <option value="const">Constante</option>
      <optgroup label="Campos Aneel desta linha">{ctx.destino.colunas.filter((c) => c.codigo !== ctx.codigo).map((c) => <option key={c.codigo} value={`col${SEP}${CAMPO_ANEEL}${SEP}${c.codigo}`}>{c.codigo}</option>)}</optgroup>
      {ctx.fontes.map((f) => <optgroup key={f.id} label={f.id}>{f.colunas.map((c) => <option key={c} value={`col${SEP}${f.id}${SEP}${c}`}>{c}</option>)}</optgroup>)}
      {valor.tipo === "coluna" && !ctx.fontes.some((f) => f.id === valor.fonte && f.colunas.includes(valor.coluna)) && valor.fonte !== CAMPO_ANEEL && <option value={atual}>{valor.coluna} · Fonte ausente</option>}
    </select>
    {valor.tipo === "constante" && <Input aria-label={`${rotulo} · constante`} className="h-8 text-xs" placeholder="vazio" value={valor.valor === null ? "" : String(valor.valor)} onChange={(e) => onChange({ tipo: "constante", valor: e.target.value === "" ? null : e.target.value })} />}
  </span>;
}

function EditorCondicoes({ rotulo, condicoes, onChange, ctx }: { rotulo: string; condicoes: Condicao[]; onChange: (c: Condicao[]) => void; ctx: Ctx }) {
  return <div className="space-y-1">
    {condicoes.map((c, i) => <div key={i} className="grid gap-1 sm:grid-cols-[2fr_1fr_1fr_auto]">
      <EditorOperando rotulo={`${rotulo} ${i + 1} · coluna`} valor={c.de} ctx={ctx} onChange={(de) => onChange(condicoes.map((x, j) => (j === i ? { ...x, de } : x)))} />
      <select aria-label={`${rotulo} ${i + 1} · operador`} className={sel} value={c.operador} onChange={(e) => onChange(condicoes.map((x, j) => (j === i ? { ...x, operador: e.target.value as Condicao["operador"] } : x)))}>{OPERADORES_CONDICAO.map((o) => <option key={o} value={o}>{ROTULOS_OPERADOR[o]}</option>)}</select>
      {c.operador === "vazio" || c.operador === "preenchido" ? <span /> : <Input aria-label={`${rotulo} ${i + 1} · valor`} className="h-8 text-xs" placeholder="valor; outro" value={c.valor ?? ""} onChange={(e) => onChange(condicoes.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} />}
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange(condicoes.filter((_, j) => j !== i))}>Remover</Button>
    </div>)}
    <Button type="button" size="sm" variant="outline" onClick={() => onChange([...condicoes, { de: ctx.fontes[0]?.colunas[0] ? { tipo: "coluna", fonte: ctx.fontes[0].id, coluna: ctx.fontes[0].colunas[0] } : { tipo: "atual" }, operador: "igual", valor: "" }])}>Adicionar condição</Button>
  </div>;
}

function CamposPasso({ p, set, ctx, n }: { p: Passo; set: (p: Passo) => void; ctx: Ctx; n: number }) {
  const r = `Passo ${n}`;
  switch (p.tipo) {
    case "valor": return <EditorOperando rotulo={`${r} · origem`} valor={p.de} ctx={ctx} onChange={(de) => set({ ...p, de })} />;
    case "constante": return <Input aria-label={`${r} · constante`} className="h-8 text-xs" placeholder="vazio" value={p.valor === null ? "" : String(p.valor)} onChange={(e) => set({ ...p, valor: e.target.value === "" ? null : e.target.value })} />;
    case "sequencia": return <label className="text-xs">Começar em<Input aria-label={`${r} · início`} type="number" className="h-8 text-xs" value={p.inicio ?? 1} onChange={(e) => set({ ...p, inicio: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></label>;
    case "condicional": return <div className="space-y-2">
      {p.casos.map((c, i) => <div key={i} className="rounded border border-border p-2"><p className="text-xs font-medium">Se (todas):</p>
        <EditorCondicoes rotulo={`${r} · caso ${i + 1} · condição`} condicoes={c.condicoes} ctx={ctx} onChange={(condicoes) => set({ ...p, casos: p.casos.map((x, j) => (j === i ? { ...x, condicoes: condicoes.length ? condicoes : x.condicoes } : x)) })} />
        <p className="mt-1 text-xs font-medium">Então:</p><EditorOperando rotulo={`${r} · caso ${i + 1} · resultado`} valor={c.resultado} ctx={ctx} onChange={(resultado) => set({ ...p, casos: p.casos.map((x, j) => (j === i ? { ...x, resultado } : x)) })} />
        {p.casos.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => set({ ...p, casos: p.casos.filter((_, j) => j !== i) })}>Remover caso</Button>}</div>)}
      <Button type="button" size="sm" variant="outline" onClick={() => set({ ...p, casos: [...p.casos, { condicoes: p.casos[0]!.condicoes, resultado: { tipo: "constante", valor: null } }] })}>Adicionar caso</Button>
      <p className="text-xs font-medium">Senão:</p><EditorOperando rotulo={`${r} · senão`} valor={p.senao} ctx={ctx} onChange={(senao) => set({ ...p, senao })} />
    </div>;
    case "coalesce": return <div className="space-y-1">{p.opcoes.map((o, i) => <div key={i} className="flex gap-1"><EditorOperando rotulo={`${r} · opção ${i + 1}`} valor={o} ctx={ctx} onChange={(x) => set({ ...p, opcoes: p.opcoes.map((y, j) => (j === i ? x : y)) })} />{p.opcoes.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => set({ ...p, opcoes: p.opcoes.filter((_, j) => j !== i) })}>Remover</Button>}</div>)}<Button type="button" size="sm" variant="outline" onClick={() => set({ ...p, opcoes: [...p.opcoes, { tipo: "atual" }] })}>Adicionar opção</Button></div>;
    case "regex": return <div className="grid gap-1 sm:grid-cols-3"><EditorOperando rotulo={`${r} · texto`} valor={p.de ?? { tipo: "atual" }} ctx={ctx} onChange={(de) => set({ ...p, de })} /><Input aria-label={`${r} · expressão`} className="h-8 font-mono text-xs" value={p.padrao} onChange={(e) => set({ ...p, padrao: e.target.value.slice(0, 200) })} /><label className="text-xs">Grupo<Input aria-label={`${r} · grupo`} type="number" className="h-8 text-xs" value={p.grupo ?? 1} onChange={(e) => set({ ...p, grupo: Math.min(9, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} /></label></div>;
    case "dominio": { const t = ctx.dominios.find((d) => d.id === p.tabelaId); return <div className="space-y-1">
      <p className="text-xs text-muted-foreground">As chaves são consultadas na ordem da tabela. "*" é curinga; a linha mais exata tem prioridade. Sem correspondência, o campo fica vazio, salvo padrão explícito já configurado. A tabela prevalece sobre a unidade do sistema.</p>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={p.rastrearPremissa ?? false} onChange={(e) => set({ ...p, rastrearPremissa: e.target.checked })} />Rastrear premissas das linhas da tabela</label>
      <select aria-label={`${r} · tabela`} className={sel} value={p.tabelaId} onChange={(e) => { const d = ctx.dominios.find((x) => x.id === e.target.value); if (d) set({ ...p, tabelaId: d.id, tabelaNome: d.nome, colunaResultado: d.colunasResultado[0] ?? "", chaves: d.colunasChave.map((_, i) => p.chaves[i] ?? { tipo: "atual" }) }); }}><option value="">Selecione a tabela de domínio</option>{ctx.dominios.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}{!t && p.tabelaId && <option value={p.tabelaId}>{p.tabelaNome} · não encontrada</option>}</select>
      {(t?.colunasChave ?? p.chaves.map((_, i) => `chave ${i + 1}`)).map((k, i) => <label key={k} className="block text-xs">Chave {k}<EditorOperando rotulo={`${r} · chave ${k}`} valor={p.chaves[i] ?? { tipo: "atual" }} ctx={ctx} onChange={(o) => { const chaves = [...p.chaves]; chaves[i] = o; set({ ...p, chaves }); }} /></label>)}
      <label className="block text-xs">Resultado<select aria-label={`${r} · coluna de resultado`} className={sel} value={p.colunaResultado} onChange={(e) => set({ ...p, colunaResultado: e.target.value })}>{(t?.colunasResultado ?? [p.colunaResultado]).map((c) => <option key={c}>{c}</option>)}</select></label>
      <Input aria-label={`${r} · padrão sem correspondência`} className="h-8 text-xs" placeholder="Padrão quando não houver correspondência (vazio = deixar em branco)" value={p.padrao === undefined || p.padrao === null ? "" : String(p.padrao)} onChange={(e) => { const { padrao: _, ...resto } = p; set(e.target.value === "" ? resto : { ...resto, padrao: e.target.value }); }} />
    </div>; }
    case "sinal": return <div className="grid gap-1 sm:grid-cols-3"><EditorOperando rotulo={`${r} · indicador`} valor={p.indicador} ctx={ctx} onChange={(indicador) => set({ ...p, indicador })} /><Input aria-label={`${r} · positivos`} className="h-8 text-xs" placeholder="+1 (ex.: D)" value={p.positivos} onChange={(e) => set({ ...p, positivos: e.target.value })} /><Input aria-label={`${r} · negativos`} className="h-8 text-xs" placeholder="−1 (ex.: C)" value={p.negativos} onChange={(e) => set({ ...p, negativos: e.target.value })} /></div>;
    case "data": return <div className="grid gap-1 sm:grid-cols-3">{(["ano", "mes", "dia"] as const).map((k) => <EditorOperando key={k} rotulo={`${r} · ${k === "mes" ? "mês" : k}`} valor={p[k]} ctx={ctx} onChange={(o) => set({ ...p, [k]: o })} />)}</div>;
    case "limpeza": return <div className="grid gap-1 sm:grid-cols-2"><select aria-label={`${r} · limpeza`} className={sel} value={p.operacao} onChange={(e) => set({ ...p, operacao: e.target.value as typeof p.operacao })}>{Object.entries(ROTULOS_LIMPEZA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>{["remover", "zeros", "truncar", "arredondar"].includes(p.operacao) && <Input aria-label={`${r} · parâmetro`} className="h-8 text-xs" placeholder={p.operacao === "remover" ? "caracteres (ex.: +)" : "quantidade"} value={p.parametro ?? ""} onChange={(e) => set({ ...p, parametro: p.operacao === "remover" ? e.target.value : Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />}</div>;
    case "existencia": return <div className="grid gap-1 sm:grid-cols-2"><select aria-label={`${r} · procurar em`} className={sel} value={`${p.em.fonte}${SEP}${p.em.coluna}`} onChange={(e) => { const [fonte = "", coluna = ""] = e.target.value.split(SEP); set({ ...p, em: { fonte, coluna } }); }}>{ctx.fontes.map((f) => <optgroup key={f.id} label={f.id}>{f.colunas.map((c) => <option key={c} value={`${f.id}${SEP}${c}`}>{c}</option>)}</optgroup>)}</select><EditorOperando rotulo={`${r} · chave do registro`} valor={p.chave} ctx={ctx} onChange={(chave) => set({ ...p, chave })} /></div>;
  }
}

export function EditorRegra({ regra, onChange, ...ctx }: Ctx & { regra: Regra | null; onChange: (r: Regra | null) => void }) {
  const passos = regra?.passos ?? [];
  const setPassos = (ps: Passo[]) => onChange(ps.length ? { ...(regra ?? {}), passos: ps } : null);
  const mover = (i: number, d: number) => { const ps = [...passos]; const [x] = ps.splice(i, 1); ps.splice(i + d, 0, x!); setPassos(ps); };
  return <div className="space-y-2 text-xs">
    {passos.map((p, i) => <div key={i} className="rounded-md border border-border p-2">
      <div className="mb-1 flex flex-wrap items-center gap-2"><strong>{i + 1}. {ROTULOS_PASSO[p.tipo]}</strong>
        <label className="flex items-center gap-1"><input type="checkbox" aria-label={`Passo ${i + 1} · somente se vazio`} checked={!!p.seVazio} onChange={(e) => { const novo = { ...p, seVazio: e.target.checked }; setPassos(passos.map((x, j) => (j === i ? (novo as Passo) : x))); }} />somente se vazio</label>
        <Button type="button" size="sm" variant="ghost" disabled={i === 0} onClick={() => mover(i, -1)}>Subir</Button>
        <Button type="button" size="sm" variant="ghost" disabled={i === passos.length - 1} onClick={() => mover(i, 1)}>Descer</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setPassos(passos.filter((_, j) => j !== i))}>Remover passo</Button></div>
      <CamposPasso p={p} n={i + 1} ctx={ctx} set={(np) => setPassos(passos.map((x, j) => (j === i ? np : x)))} />
      <details className="mt-1"><summary className="cursor-pointer text-primary">Executar este passo somente quando… ({p.quando?.length ?? 0})</summary><EditorCondicoes rotulo={`Passo ${i + 1} · quando`} condicoes={p.quando ?? []} ctx={ctx} onChange={(quando) => { const { quando: _, ...resto } = p; setPassos(passos.map((x, j) => (j === i ? (quando.length ? { ...resto, quando } : resto) as Passo : x))); }} /></details>
    </div>)}
    <select aria-label={`Adicionar passo em ${ctx.codigo}`} className={sel} value="" onChange={(e) => { if (e.target.value) setPassos([...passos, passoVazio(e.target.value as Passo["tipo"], ctx)]); }}><option value="">+ Adicionar passo…</option>{Object.entries(ROTULOS_PASSO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    {regra && <details><summary className="cursor-pointer text-primary">Condição de aplicação do campo ({regra.aplicarSe?.length ?? 0})</summary>
      <EditorCondicoes rotulo={`Aplicar ${ctx.codigo} se`} condicoes={regra.aplicarSe ?? []} ctx={ctx} onChange={(aplicarSe) => { const { aplicarSe: _, ...resto } = regra; onChange(aplicarSe.length ? { ...resto, aplicarSe } : resto); }} />
      <label className="mt-1 block">Tipo do valor quando a condição não for atendida<select aria-label={`Tipo do senão de ${ctx.codigo}`} className={sel} value={regra.senao == null ? "vazio" : typeof regra.senao === "number" ? "numero" : "texto"} onChange={(e) => {
        const { senao: _, ...resto } = regra;
        onChange(e.target.value === "vazio" ? resto : { ...resto, senao: e.target.value === "numero" ? 0 : "0" });
      }}><option value="vazio">Vazio</option><option value="numero">Número (0)</option><option value="texto">Texto (preservar)</option></select></label>
      <label className="mt-1 block">Valor quando a condição não for atendida<Input aria-label={`Senão de ${ctx.codigo}`} className="h-8 text-xs" placeholder="vazio" value={regra.senao === undefined || regra.senao === null ? "" : String(regra.senao)} onChange={(e) => {
        const { senao: _, ...resto } = regra;
        if (e.target.value === "") onChange(resto);
        else if (typeof regra.senao === "number") { const n = Number(e.target.value); if (Number.isFinite(n)) onChange({ ...resto, senao: n }); }
        else onChange({ ...resto, senao: e.target.value });
      }} /></label>
    </details>}
    {regra && <p className="text-muted-foreground">{descreverRegra(regra)}</p>}
  </div>;
}
