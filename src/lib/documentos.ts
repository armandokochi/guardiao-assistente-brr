import { z } from "zod";

export const TIPOS_DOCUMENTO = ["Lei", "Resolução", "Decreto", "Manual / Procedimento", "Planilha de referência", "Outro"] as const;

export const SITES_OFICIAIS_PADRAO = ["aneel.gov.br", "gov.br", "planalto.gov.br", "in.gov.br", "cpc.org.br"];

/** Acima deste total de caracteres, os documentos deixam de ir inteiros e passam a ir por trechos relevantes. */
export const LIMITE_INTEGRAL = 300_000;
export const TAMANHO_TRECHO = 2000;
export const SOBREPOSICAO_TRECHO = 200;

export type DocumentoResumo = {
  id: string; nome: string; tipo: string; orgao: string | null; versao: string | null;
  data_publicacao: string | null; url_origem: string | null; arquivo_nome: string | null;
  caracteres: number; updated_at: string;
  padroes_processos?: string[]; padroes_versao?: number;
};

export type ResultadoBusca = { url: string; titulo: string; descricao: string; oficial: boolean };
export type Candidato = { url: string; titulo: string; versao: string | null; data_publicacao: string | null; justificativa: string };
export type Busca = {
  id: string; documento_id: string; consulta: string; sites: string[]; resultados: ResultadoBusca[];
  candidato: Candidato | null; status: "sem_novidade" | "pendente" | "aceita" | "recusada"; created_at: string;
};

const dominio = z.string().trim().toLowerCase().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Domínio inválido");

export const documentoSchema = z.object({
  id: z.string().uuid().optional(),
  nome: z.string().trim().min(1).max(300),
  tipo: z.enum(TIPOS_DOCUMENTO),
  orgao: z.string().trim().max(200).nullable(),
  versao: z.string().trim().max(100).nullable(),
  data_publicacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  url_origem: z.string().trim().url().max(1000).nullable(),
  texto: z.string().max(5_000_000).optional(),
  arquivo: z.object({ nome: z.string().max(300), tipo: z.string().max(200), base64: z.string().max(14_000_000) }).optional(),
});

export const buscaSchema = z.object({ id: z.string().uuid(), sites: z.array(dominio).min(1).max(15) });

/** Divide o texto em trechos com sobreposição, sem perder nenhum caractere. */
export function dividirTrechos(texto: string, tamanho = TAMANHO_TRECHO, sobreposicao = SOBREPOSICAO_TRECHO): string[] {
  const limpo = texto.trim();
  if (!limpo) return [];
  const passo = Math.max(1, tamanho - sobreposicao);
  const out: string[] = [];
  for (let i = 0; i < limpo.length; i += passo) {
    out.push(limpo.slice(i, i + tamanho));
    if (i + tamanho >= limpo.length) break;
  }
  return out;
}

/** Inteiro quando o total cabe no limite; caso contrário, busca por trechos. */
export function modoContexto(totalCaracteres: number, limite = LIMITE_INTEGRAL): "integral" | "trechos" {
  return totalCaracteres <= limite ? "integral" : "trechos";
}

/** A URL pertence a um dos domínios oficiais (o próprio domínio ou um subdomínio). */
export function urlOficial(url: string, sites: string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return sites.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export function consultaBusca(nome: string, orgao: string | null, sites: string[]) {
  const filtro = sites.map((s) => `site:${s}`).join(" OR ");
  return `${nome}${orgao ? ` ${orgao}` : ""} versão vigente (${filtro})`;
}
