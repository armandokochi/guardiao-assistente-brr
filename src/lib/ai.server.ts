import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";

const MODEL = "openai/gpt-6-astra" as const;

export const CONTEXTO_BRR = `Você é o Guardião Auxiliar BRR, assistente da área de Contabilidade Patrimonial.
Contexto: o Guardião Informações BRR valida extrações contábeis (Obras Encerradas/ODI, Obras em Curso, Incremental 6º Ciclo, AIS)
de 9 distribuidoras, formatadas no modelo Aneel, para os laudos da área Regulatória (Base de Remuneração Regulatória - BRR, MCPSE, MCSE).
O objetivo é garantir qualidade e integridade dos dados e mitigar riscos de glosa. Responda sempre em português do Brasil, de forma objetiva,
usando markdown (títulos curtos, listas e tabelas quando útil). Não invente números: use apenas os dados fornecidos.`;

/** Chama a IA em modo streaming e devolve o texto final. */
export async function perguntarIA(input: Array<{ role: "user" | "assistant"; content: string }>, instrucoes = CONTEXTO_BRR, saidaMapeamento?: Record<string, unknown>) {
  try {
    const stream = await streamResponse({
      model: MODEL,
      instructions: instrucoes,
      input,
      reasoning: { effort: saidaMapeamento ? "high" : "low" },
      ...(saidaMapeamento ? { text: { format: { type: "json_schema" as const, name: "mapeamento", schema: saidaMapeamento, strict: true } } } : {}),
    });
    let texto = "";
    for await (const ev of stream as AsyncIterable<{ type: string; delta?: string }>) {
      if (ev.type === "response.output_text.delta" && ev.delta) texto += ev.delta;
    }
    if (!texto.trim()) throw new Error("A IA não retornou resposta.");
    return texto;
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("AI gateway error", e.code, e.httpStatus, e.message);
      if (saidaMapeamento && e.code === "timeout") throw new Error("Tempo esgotado na IA. O resultado da chamada é incerto; não houve nova tentativa automática.");
      if (e.httpStatus === 402) throw new Error("Créditos de IA esgotados no workspace.");
      if (e.httpStatus === 429) throw new Error("Muitas solicitações. Aguarde alguns instantes.");
      if (!saidaMapeamento) throw new Error(`Falha na IA: ${e.message}`);
      throw new Error(`Falha na IA (${e.code}). Não houve nova tentativa automática; verifique os registros antes de solicitar novamente.`);
    }
    throw e;
  }
}
