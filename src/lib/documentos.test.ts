import { describe, expect, it } from "vitest";
import { consultaBusca, dividirTrechos, modoContexto, urlOficial } from "./documentos";

describe("documentos contábeis", () => {
  it("divide o texto sem perder conteúdo", () => {
    const texto = "abcdefghij".repeat(500);
    const trechos = dividirTrechos(texto, 1000, 100);
    expect(trechos[0]).toBe(texto.slice(0, 1000));
    expect(trechos.at(-1)!.endsWith(texto.slice(-50))).toBe(true);
    const cobertos = trechos.reduce((n, t, i) => n + (i === 0 ? t.length : t.length - 100), 0);
    expect(cobertos).toBe(texto.length);
  });

  it("envia documentos inteiros só quando cabem no limite", () => {
    expect(modoContexto(300_000)).toBe("integral");
    expect(modoContexto(300_001)).toBe("trechos");
  });

  it("aceita apenas URLs de domínios oficiais", () => {
    const sites = ["aneel.gov.br", "planalto.gov.br"];
    expect(urlOficial("https://www2.aneel.gov.br/cedoc/ren20211000.pdf", sites)).toBe(true);
    expect(urlOficial("https://aneel.gov.br/x", sites)).toBe(true);
    expect(urlOficial("https://aneel.gov.br.golpe.com/x", sites)).toBe(false);
    expect(urlOficial("https://blog.com/aneel.gov.br", sites)).toBe(false);
    expect(urlOficial("nao-e-url", sites)).toBe(false);
  });

  it("monta a consulta restrita aos sites informados", () => {
    expect(consultaBusca("REN 1.000", "Aneel", ["aneel.gov.br", "in.gov.br"])).toBe("REN 1.000 Aneel versão vigente (site:aneel.gov.br OR site:in.gov.br)");
  });
});
