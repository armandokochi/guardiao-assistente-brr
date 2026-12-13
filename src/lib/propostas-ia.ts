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
Tipo de saída: "tipoSaida" é opcional no item do mapa, fora de "regra"; valores "texto"|"inteiro"|"decimal"|"data". A conversão ocorre depois da regra e prevalece sobre o tipo sugerido pelo layout. Sem tipo explícito, preserve a configuração existente e o comportamento do layout. Texto preserva zeros já presentes, sem inventar zeros perdidos na origem; inteiro exige número inteiro válido; vazio permanece vazio, nunca vira zero. Não transforme o número do código em quantidade.
No perfil aprovado ROA · padrão, COD_ITEM e NR_TUC têm tipoSaida:"texto"; CD_NG e CD_CA têm tipoSaida:"inteiro". Preserve as condições, a busca de domínio e os passos aprovados; declarar o tipo não autoriza mudar a regra ou preencher ausências.
Exemplo aprovado C1 (somente tipos): cod_material=90283, tuc=190, natureza=11 e local_quantidade="UC" → COD_ITEM="90283", NR_TUC="190", CD_NG=1 e CD_CA=null. Item JSON para NR_TUC: {"codigo":"NR_TUC","origem":null,"regra":{"passos":[{"tipo":"valor","de":{"tipo":"coluna","fonte":"<id de movimento-obra-odi>","coluna":"tuc"}}]},"tipoSaida":"texto","confianca":"alta","justificativa":"C1: tuc=190 resulta em texto 190, sem alterar a regra de origem."}.
Exemplo aprovado C11 (somente tipos): cod_material=90442, natureza=11 e local_quantidade="COM" → COD_ITEM="90442" e CD_NG=2. Fragmentos JSON a combinar com as regras já aprovadas: [{"codigo":"COD_ITEM","tipoSaida":"texto"},{"codigo":"CD_NG","tipoSaida":"inteiro"}]. Estes fragmentos não são um mapa completo; mantenha origem/regra e substitua identificadores lógicos pelos IDs disponíveis. Os exemplos ensinam o contrato, não fornecem valores para outras linhas.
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
