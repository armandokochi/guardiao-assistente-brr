import { describe, expect, it } from "vitest";
import { abrirProcessamento, lerLinhasSalvas } from "./carregar-processamento";
import { partesCompactadas, type LinhaSalva } from "./processamento-compacto";
import { checagensAutomaticas } from "./analise-aneel";

const CHAVE = "02026-00008-00055-0000000008-00060-00055";
function servidor(arquivos: Record<string, Uint8Array>): typeof fetch {
  return (async (u: string) => { const b = arquivos[u]; return b ? new Response(b as BlobPart) : new Response("", { status: 400 }); }) as unknown as typeof fetch;
}
const grande = (n: number): LinhaSalva[] => Array.from({ length: n }, (_, i) => ({ IDE_RO_ANALITICO: i + 1, CD_ODI: 5, DT_LCMTO: 46265, TXT_DOC: i === 2029 ? CHAVE : `DOC-${i + 1}`, VL_TOT: i === 2029 ? 0 : 10 }));

describe("abrir processamento a partir do arquivo salvo", () => {
  it("abre 41.728 linhas com IDs 1..41.728 e VL_TOT 0 da linha decidida", async () => {
    const linhas = grande(41_728);
    const [parte] = partesCompactadas(linhas);
    const r = await abrirProcessamento({ fonte: { url: "m", partes: ["p1"], linhas: 41_728 } }, servidor({ p1: parte! }));
    expect(r.linhas).toHaveLength(41_728);
    expect(r.linhas.every((l, i) => l["IDE_RO_ANALITICO"] === i + 1)).toBe(true);
    expect(r.linhas.find((l) => l["TXT_DOC"] === CHAVE)?.["VL_TOT"]).toBe(0);
  });
  it("processamento antigo (JSON único ou linhas já recebidas) abre como antes", async () => {
    const antigas = grande(2_786);
    const r = await abrirProcessamento({ fonte: { url: "j" } }, servidor({ j: new TextEncoder().encode(JSON.stringify(antigas)) }));
    expect(r.linhas).toEqual(antigas);
    expect((await abrirProcessamento({ linhas: antigas })).linhas).toBe(antigas);
  });
  it("arquivo ausente, ilegível ou incompleto mostra o motivo", async () => {
    await expect(lerLinhasSalvas({ url: "m", partes: ["x"] }, servidor({}))).rejects.toThrow("não foi encontrado (parte 1 de 1)");
    await expect(lerLinhasSalvas({ url: "m", partes: ["p"] }, servidor({ p: new Uint8Array([1, 2, 3]) }))).rejects.toThrow("ilegível (parte 1 de 1)");
    const [parte] = partesCompactadas(grande(10));
    await expect(lerLinhasSalvas({ url: "m", partes: ["p"], linhas: 11 }, servidor({ p: parte! }))).rejects.toThrow("10 de 11 linhas");
  });
  it("aplicar as regras no processamento aberto aponta ROA-VALOR-ZERO na linha com 0", async () => {
    const [parte] = partesCompactadas(grande(41_728));
    const { linhas } = await abrirProcessamento({ fonte: { url: "m", partes: ["p1"], linhas: 41_728 } }, servidor({ p1: parte! }));
    const achados = checagensAutomaticas(linhas, ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO", "TXT_DOC"]);
    expect(achados.some((a) => a.regra_codigo === "ROA-VALOR-ZERO" && a.linha === 2029 && a.coluna === "VL_TOT")).toBe(true);
  });
});
