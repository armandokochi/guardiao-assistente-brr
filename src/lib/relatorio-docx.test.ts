import { afterEach, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { baixarRelatorioDocx, gerarRelatorioDocx, MIME_DOCX } from "./relatorio-docx";

async function partes(texto: string) {
  const blob = await gerarRelatorioDocx(texto);
  const bytes = await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
  return { blob, arquivos: unzipSync(bytes) };
}
afterEach(() => vi.restoreAllMocks());
describe("relatório executivo DOCX editável", () => {
  it("gera um pacote Word real com conteúdo e acentos preservados", async () => {
    const { blob, arquivos } = await partes("# Risco de glosa\n\nDistribuidora: ENERGISAMR\n\n2 aceitos, 0 recusados e 2 pendentes. VL_TOT: 100,00.");
    expect(blob.type).toBe(MIME_DOCX);
    const xml = strFromU8(arquivos["word/document.xml"]!);
    expect(new DOMParser().parseFromString(xml, "application/xml").querySelector("parsererror")).toBeNull();
    expect(xml).toContain("ENERGISAMR");
    expect(xml).toContain("2 aceitos, 0 recusados e 2 pendentes. VL_TOT: 100,00.");
    expect(arquivos["[Content_Types].xml"]).toBeDefined();
    expect(arquivos["word/styles.xml"]).toBeDefined();
  });
  it("converte títulos, negrito e itálico sem manter os marcadores Markdown", async () => {
    const { arquivos } = await partes("# Relatório executivo\n\n## Sumário\n\n**Recomendação:** manter *revisão humana*.");
    const xml = strFromU8(arquivos["word/document.xml"]!);
    expect(xml).toContain('w:pStyle w:val="Heading1"');
    expect(xml).toContain('w:pStyle w:val="Heading2"');
    expect(xml).toContain("<w:b/>");
    expect(xml).toContain("<w:i/>");
    expect(xml).not.toContain("**Recomendação");
  });
  it("gera listas nativas e mantém a numeração inicial", async () => {
    const { arquivos } = await partes("- Primeiro item\n- Segundo item\n\n3. Revisar\n4. Confirmar");
    const xml = strFromU8(arquivos["word/document.xml"]!);
    expect(xml.match(/<w:numPr>/g)).toHaveLength(4);
    expect(strFromU8(arquivos["word/numbering.xml"]!)).toContain('w:start w:val="3"');
  });
  it("preserva tabelas, valores e cabeçalhos como células editáveis", async () => {
    const { arquivos } = await partes("| Regra | Valor |\n| --- | --- |\n| RN-01 | R$ 1.234,56 |\n| RN-02 | — |");
    const xml = strFromU8(arquivos["word/document.xml"]!);
    expect(xml).toContain("<w:tbl>");
    expect(xml.match(/<w:tr>/g)).toHaveLength(3);
    expect(xml).toContain("R$ 1.234,56");
    expect(xml).toContain('w:tblW w:type="dxa" w:w="9026"');
  });
  it("não busca imagens externas nem cria links executáveis", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const { arquivos } = await partes("![Fonte citada](https://example.org/privado.png)\n\n[Texto seguro](javascript:alert(1))");
    expect(fetch).not.toHaveBeenCalled();
    expect(strFromU8(arquivos["word/document.xml"]!)).toContain("Fonte citada");
    expect(strFromU8(arquivos["word/_rels/document.xml.rels"]!)).not.toContain("javascript:");
    expect(Object.keys(arquivos).some(k => k.startsWith("word/media/"))).toBe(false);
  });
  it("entrega um arquivo .docx e revoga o endereço após o download", () => {
    vi.useFakeTimers();
    const create = vi.fn(() => "blob:word"), revoke = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
    let nome = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    baixarRelatorioDocx(new Blob(["teste"], { type: MIME_DOCX }), "ROA / 14:12:2026");
    expect(nome).toBe("risco-glosa-ROA_14_12_2026.docx");
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30000);
    expect(revoke).toHaveBeenCalledWith("blob:word");
    vi.useRealTimers();
  });
});