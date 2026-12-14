import { lerParte, type LinhaSalva } from "./processamento-compacto";

/** Referência ao arquivo salvo: manifesto + partes compactadas, ou JSON antigo. */
export type FonteSalva = { url: string; partes?: string[]; linhas?: number };

/**
 * Lê no navegador as linhas de um processamento salvo, parte por parte, sem passar o conteúdo
 * pela resposta do servidor. Somente leitura: nada é gravado. Erros informam o motivo.
 */
export async function lerLinhasSalvas(f: FonteSalva, buscar: typeof fetch = fetch): Promise<LinhaSalva[]> {
  const ler = async (u: string, rotulo: string) => {
    let r: Response;
    try { r = await buscar(u); } catch { throw new Error(`Não foi possível baixar ${rotulo} do processamento salvo (falha de conexão). Tente abrir novamente.`); }
    if (r.status === 400 || r.status === 404) throw new Error(`O arquivo salvo deste processamento não foi encontrado (${rotulo}). Nenhum dado foi alterado.`);
    if (!r.ok) throw new Error(`Não foi possível baixar ${rotulo} do processamento salvo (código ${r.status}).`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const out: LinhaSalva[] = [];
  if (f.partes?.length) {
    for (const [i, p] of f.partes.entries()) {
      const bytes = await ler(p, `parte ${i + 1} de ${f.partes.length}`);
      let linhas: LinhaSalva[];
      try { linhas = lerParte(bytes); } catch { throw new Error(`O arquivo salvo deste processamento está ilegível (parte ${i + 1} de ${f.partes.length}). Nenhum dado foi alterado.`); }
      for (const l of linhas) out.push(l);
    }
  } else {
    const bytes = await ler(f.url, "o arquivo");
    try {
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) out.push(...lerParte(bytes));
      else { const j = JSON.parse(new TextDecoder().decode(bytes)) as unknown; if (!Array.isArray(j)) throw new Error(); out.push(...(j as LinhaSalva[])); }
    } catch { throw new Error("O arquivo salvo deste processamento está ilegível. Nenhum dado foi alterado."); }
  }
  if (f.linhas !== undefined && out.length !== f.linhas) throw new Error(`O arquivo salvo deste processamento está incompleto: ${out.length} de ${f.linhas} linhas lidas. Nenhum dado foi alterado.`);
  return out;
}

/** Une os dados do processamento às linhas: usa as já recebidas (formato antigo) ou baixa do arquivo salvo. */
export async function abrirProcessamento<T extends { linhas?: Record<string, string | number | boolean | null>[]; fonte?: FonteSalva }>(r: T, buscar: typeof fetch = fetch) {
  const linhas = r.linhas ?? (r.fonte ? await lerLinhasSalvas(r.fonte, buscar) : []);
  return { ...r, linhas };
}
