import * as XLSX from "xlsx";
import { z } from "zod";

export const colunaLayoutSchema = z.object({ nome: z.string().max(300), codigo: z.string().max(120) });
export const abaLayoutSchema = z.object({
  aba: z.string().max(120),
  titulo: z.string().max(300),
  colunas: z.array(colunaLayoutSchema).max(400),
});
export const estruturaSchema = z.array(abaLayoutSchema).max(200);
export type ColunaLayout = z.infer<typeof colunaLayoutSchema>;
export type AbaLayout = z.infer<typeof abaLayoutSchema>;

const texto = (v: unknown) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());
/** Código técnico: um só "token" sem espaços (ex.: Cd_ODI, Vl_UC/UAR). */
const ehCodigo = (s: string) => /^[A-Za-z][\w/.%-]*$/.test(s);
const TIPOS_DADO = /^(inteiro|varchar|duplo|data|texto|decimal|numero)/i;

/** Lê abas e colunas do layout: título na 1ª linha, nomes na 1ª linha "larga", códigos na linha seguinte (quando houver). */
export function lerEstrutura(linhasPorAba: Array<{ aba: string; linhas: unknown[][] }>): AbaLayout[] {
  return linhasPorAba.map(({ aba, linhas }) => {
    const titulo = texto(linhas[0]?.find((c) => texto(c))) || aba;
    const cheias = (r: unknown[] | undefined) => (r ?? []).filter((c) => texto(c)).length;
    let iNome = linhas.findIndex((r, i) => i > 0 && cheias(r) >= 2);
    if (iNome < 0) return { aba, titulo, colunas: [] };
    // Pula linhas de numeração (1, 2, 3...) usadas em algumas abas.
    if ((linhas[iNome] ?? []).every((c) => !texto(c) || /^\d+$/.test(texto(c))) && cheias(linhas[iNome + 1]) >= 2) iNome++;
    const nomes = linhas[iNome] ?? [];
    let cod = linhas[iNome + 1] ?? [];
    if (cod.filter((c) => texto(c)).every((c) => TIPOS_DADO.test(texto(c)))) cod = linhas[iNome + 2] ?? [];
    const preenchidosCod = cod.filter((c) => texto(c));
    // Linha de códigos quando a maioria das células parece código técnico (algumas têm espaço por erro de digitação).
    const usaCodigo = preenchidosCod.length >= 2 && preenchidosCod.filter((c) => ehCodigo(texto(c))).length >= preenchidosCod.length * 0.7;
    const colunas: ColunaLayout[] = [];
    const vistos = new Set<string>();
    nomes.forEach((n, j) => {
      const nome = texto(n);
      if (!nome) return;
      let codigo = usaCodigo && texto(cod[j]) ? texto(cod[j]).replace(/\s+/g, "") : nome;
      while (vistos.has(codigo)) codigo = `${codigo}_${j}`;
      vistos.add(codigo);
      colunas.push({ nome, codigo });
    });
    return { aba, titulo, colunas };
  });
}

export async function lerLayoutArquivo(file: File): Promise<AbaLayout[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  return lerEstrutura(
    wb.SheetNames.map((aba) => ({
      aba,
      linhas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba]!, { header: 1, defval: null, range: 0 }).slice(0, 12),
    })),
  );
}
