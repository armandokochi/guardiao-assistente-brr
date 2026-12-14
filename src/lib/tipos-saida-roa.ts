import { CONTRATO_TIPOS_ROA } from "./auditoria-tipos-roa";

/** Only the two approved operational fields; their type comes from the audit contract. */
export function temContratoSaidaROA(aba: string, campo: string): boolean {
  return aba.trim().toUpperCase() === "ROA" && ["CD_NG", "CD_CA"].includes(campo)
    && CONTRATO_TIPOS_ROA.some(c => c.campo === campo && c.tipo === "texto");
}

/** Preserve existing strings/zeros/nulls. Never round, truncate or silently coerce bad codes. */
export function converterCodigoROA(aba: string, campo: string, valor: unknown): { valor: unknown; alerta?: string } {
  if (!temContratoSaidaROA(aba, campo) || valor == null || valor === "") return { valor };
  if (typeof valor === "number" && Number.isSafeInteger(valor) && valor >= 0) return { valor: String(valor) };
  if (typeof valor === "string" && /^\d+$/.test(valor)) return { valor };
  return { valor, alerta: `${campo}: valor ${JSON.stringify(valor)} fora do esperado (código inteiro não negativo). Não foi arredondado nem convertido; revise o valor antes de baixar.` };
}

/** An invalid legacy value prevents producing a silently misleading workbook. UI catches the alert. */
export function valorEscritaROA(aba: string, campo: string, valor: unknown, celula: string): unknown {
  const r = converterCodigoROA(aba, campo, valor);
  if (r.alerta) throw new Error(`Alerta em ${aba}!${celula}: ${r.alerta}`);
  return r.valor;
}