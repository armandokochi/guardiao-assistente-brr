import { z } from "zod";

export const TIPOS_DOCUMENTO = ["Lei", "Resolução", "Decreto", "Manual / Procedimento", "Planilha de referência", "Outro"] as const;

export const SITES_OFICIAIS_PADRAO = ["aneel.gov.br", "gov.br", "planalto.gov.br", "in.gov.br", "cpc.org.br"];

/** Limites separados para o arquivo privado e o texto extraído. */
export const MAX_ARQUIVO_DOCUMENTO = 50 * 1024 * 1024;
export const MAX_TEXTO_DOCUMENTO = 60_000_000;
export const envioDocumentoSchema = z.object({
  nome: z.string().min(1).max(300),
  tipo: z.string().max(200),
  tamanho: z.number().int().positive().max(MAX_ARQUIVO_DOCUMENTO, "Arquivo acima de 50 MB."),
});
export const arquivoEnviadoSchema = envioDocumentoSchema.extend({
  path: z.string().regex(/^envios\/[^/]+\/[0-9a-f-]{36}\/original$/),
});

export function validarTextoDocumento(texto: string) {
  if (texto.length > MAX_TEXTO_DOCUMENTO) throw new Error("O texto extraído excede 60 milhões de caracteres. O conteúdo não foi cortado nem enviado.");
}

export function validarArquivoEnviado(path: string, userId: string, tamanho: number, tamanhoReal: number) {
  if (!path.startsWith(`envios/${userId}/`) || !arquivoEnviadoSchema.shape.path.safeParse(path).success) throw new Error("Envio não autorizado para este usuário.");
  if (!envioDocumentoSchema.shape.tamanho.safeParse(tamanhoReal).success || tamanhoReal !== tamanho) throw new Error("Arquivo enviado ausente, incompleto ou acima de 50 MB.");
}

/** Acima deste total de caracteres, o contexto usa trechos relevantes. */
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
  texto: z.string().max(5_000_000, "Use o envio em blocos para textos grandes.").optional(),
  arquivoEnviado: arquivoEnviadoSchema.optional(),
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

/** 50 trechos por chamada; arquivos JSON preservam inclusive pares UTF-16 nas bordas. */
export const CARACTERES_BLOCO_DOCUMENTO = 90_000;
export function totalBlocosDocumento(caracteres: number) { return Math.ceil(caracteres / CARACTERES_BLOCO_DOCUMENTO); }
export function blocoDocumento(texto: string, bloco: number) {
  return texto.slice(bloco * CARACTERES_BLOCO_DOCUMENTO, (bloco + 1) * CARACTERES_BLOCO_DOCUMENTO + SOBREPOSICAO_TRECHO);
}
export function trechosDoBloco(texto: string, caracteres: number, bloco: number) {
  const restantes = caracteres - bloco * CARACTERES_BLOCO_DOCUMENTO;
  const esperado = Math.min(CARACTERES_BLOCO_DOCUMENTO + SOBREPOSICAO_TRECHO, restantes);
  if (restantes <= 0 || texto.length !== esperado) throw new Error("Texto do bloco ausente ou incompleto.");
  return Array.from({ length: Math.min(50, Math.ceil(restantes / 1800)) }, (_, i) => {
    let inicio = i * 1800, fim = Math.min(texto.length, inicio + TAMANHO_TRECHO);
    if (inicio > 0 && /[\uDC00-\uDFFF]/.test(texto.charAt(inicio)) && /[\uD800-\uDBFF]/.test(texto.charAt(inicio - 1))) inicio++;
    if (fim < texto.length && /[\uDC00-\uDFFF]/.test(texto.charAt(fim)) && /[\uD800-\uDBFF]/.test(texto.charAt(fim - 1))) fim--;
    return texto.slice(inicio, fim);
  });
}
export const iniciarIndexacaoSchema = documentoSchema.omit({ texto: true, arquivo: true }).extend({
  arquivoEnviado: arquivoEnviadoSchema,
  caracteres: z.number().int().min(1).max(MAX_TEXTO_DOCUMENTO),
  hashes: z.array(z.string().regex(/^[a-f0-9]{64}$/)).min(1).max(667),
}).refine(d => d.hashes.length === totalBlocosDocumento(d.caracteres), "Manifesto de texto incompleto.");
export type IndexacaoDocumento = { id: string; nome: string; concluido: number; total: number; status: string; erro: string | null };
