import { regraSchema } from "./regras-campo";

export const CONFIANCAS = ["alta", "media", "baixa"] as const;
export type Confianca = (typeof CONFIANCAS)[number];
export const ROTULOS_CONFIANCA: Record<Confianca, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

/** Guia compacto dos tipos de regra (P2), filtro de linhas e tabelas de domínio, para prompts de proposta. */
export const GUIA_REGRAS_IA = `Cada campo pode ter "origem" direta, "calculo" estruturado ou "regra" em passos: {"passos":[...],"aplicarSe":[COND]?,"senao":valor?}.
Passos: valor{de:OP} | constante{valor} | sequencia{inicio} | condicional{casos:[{condicoes:[COND],resultado:OP}],senao:OP} | coalesce{opcoes:[OP]} | regex{de:OP,padrao,grupo} (sem lookaround nem quantificador aninhado) | dominio{tabelaId,tabelaNome,colunaResultado,chaves:[OP],padrao?} | sinal{indicador:OP,positivos:"D",negativos:"C"} | data{ano:OP,mes:OP,dia:OP} | limpeza{operacao:"digitos"|"remover"|"zeros"|"truncar"|"maiusculas"|"arredondar"|"aparar",parametro?} | existencia{em:{fonte,coluna},chave:OP} (1/0). Cada passo aceita "quando":[COND] e "seVazio":true.
OP = {"tipo":"coluna","fonte":"<id ou 'Campo Aneel'>","coluna":"<coluna>"} | {"tipo":"constante","valor":...} | {"tipo":"atual"}. COND = {"de":OP,"operador":"igual"|"diferente"|"vazio"|"preenchido"|"contem","valor":"a;b"}.
Filtro de linhas da base: juncao.filtros [{coluna,operador:'igual'|'diferente'|'preenchido'|'vazio'|'contem',valor,acao:'manter'|'excluir'}].
Chaves compostas: chavesBase/chavesFonte em ordem; colunas derivadas: juncao.derivadas [{fonte,nome,partes:[{texto} ou {coluna,digitos}]}].
Para cada campo informe "confianca" ("alta"|"media"|"baixa") e uma justificativa curta (tipo de regra, colunas, parâmetros). Nunca escreva código livre. A proposta é revisada pelo usuário antes de valer.`;

type Bruto = Record<string, unknown>;
/** Normaliza a proposta da IA campo a campo: regra inválida vira pendente com motivo; confiança desconhecida é descartada; nada vem revisado. */
export function normalizarPropostaIA(mapa: unknown): unknown {
  if (!Array.isArray(mapa)) return mapa;
  return mapa.map((m: Bruto) => {
    if (!m || typeof m !== "object") return m;
    const out: Bruto = { ...m, revisado: false };
    if ("regra" in out && out["regra"] != null && !regraSchema.safeParse(out["regra"]).success) {
      delete out["regra"];
      out["justificativa"] = `Regra sugerida pela IA fora do formato e descartada. ${String(m["justificativa"] ?? "")}`.slice(0, 1000);
    }
    const c = String(out["confianca"] ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if ((CONFIANCAS as readonly string[]).includes(c)) out["confianca"] = c; else delete out["confianca"];
    const temProposta = !!(out["origem"] || out["calculo"] || out["regra"]);
    if (temProposta) out["propostaIA"] = true; else delete out["propostaIA"];
    return out;
  });
}

export type Rastro = Record<string, { origem?: unknown; valor?: unknown; regra?: string } | undefined>;
/** Até 3 exemplos "antes → depois" calculados pelo motor sobre os dados reais (nunca escritos pela IA). */
export function exemplosAntesDepois(rastros: Rastro[] | undefined, codigo: string, n = 3): { antes: unknown; depois: unknown }[] {
  const out: { antes: unknown; depois: unknown }[] = [];
  for (const r of rastros ?? []) { const x = r[codigo]; if (x) out.push({ antes: x.origem ?? null, depois: x.valor ?? null }); if (out.length >= n) break; }
  return out;
}
