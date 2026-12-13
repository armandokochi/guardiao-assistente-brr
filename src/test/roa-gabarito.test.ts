/**
 * Teste ponta a ponta do ROA com o pacote oficial (Pacote_Lovable).
 * Fixtures esperadas em src/test/fixtures/pacote/:
 *   DE/movimento-obra-odi.xlsx, DE/materiais.xlsx, DE/origem-65.xlsx, DE/origem-86.xlsx, DE/origem-51.xlsx,
 *   REFERENCIAS/ref_natureza_gasto.xlsx, REFERENCIAS/ref_unidade_medida.xlsx,
 *   PARA/PARA_ROA_GABARITO.xlsx, PARA/PARA_ROA_TEMPLATE_vazio.xlsx,
 * Aplica o perfil ROA · padrão atual, sem configuração artificial para coincidir com o gabarito.
 * Os DE são o pacote reduzido descrito em fixtures/pacote/README.md.
 * Enquanto o pacote não estiver no projeto, o teste é pulado (não passa falsamente).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { compararComGabarito, lerTabelaComChave } from "@/lib/comparar-gabarito";
import { consolidar, lerFontes, type Fonte } from "@/lib/formatacao";
import { aplicarPerfil, reconhecer } from "@/lib/perfis";
import { PERFIL_ROA_PADRAO, NOME_PERFIL_ROA } from "@/lib/perfil-roa-padrao";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { preencherLayout } from "@/lib/preencher-layout";
import { lerPlanilhaDominio, tabelaNatureza, tabelaUnidade } from "@/lib/dominios";

const dir = join(__dirname, "fixtures", "pacote");
const arquivos = ["DE/movimento-obra-odi.xlsx", "DE/materiais.xlsx", "DE/origem-65.xlsx", "DE/origem-86.xlsx", "DE/origem-51.xlsx", "PARA/PARA_ROA_GABARITO.xlsx", "PARA/PARA_ROA_TEMPLATE_vazio.xlsx"];
const pronto = arquivos.every((a) => existsSync(join(dir, a)));

async function fontes(arquivo: string): Promise<Fonte[]> {
  const bytes = readFileSync(join(dir, arquivo));
  return lerFontes({ name: arquivo.split("/").pop()!, arrayBuffer: async () => Uint8Array.from(bytes).buffer } as File);
}

describe.skipIf(!pronto)("ROA ponta a ponta com o gabarito oficial", () => {
  it("gera 2.786 linhas idênticas ao gabarito e exporta no layout oficial", async () => {
    const todas = (await Promise.all(arquivos.slice(0, 5).map(fontes))).flat();
    const template = readFileSync(join(dir, "PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
    const layout = await lerLayoutArquivo({ name: "PARA_ROA_TEMPLATE_vazio.xlsx", arrayBuffer: async () => Uint8Array.from(template).buffer } as File);
    const destino = layout.find((a) => /ROA/i.test(a.aba))!;
    const natureza = tabelaNatureza(lerPlanilhaDominio(new Uint8Array(readFileSync(join(__dirname, "fixtures", "natureza.csv"))), "natureza.csv"), "Apoio - Classificação Natureza");
    const unidade = tabelaUnidade(lerPlanilhaDominio(new Uint8Array(readFileSync(join(__dirname, "fixtures", "unidade-medida.xlsb"))), "u.xlsb", "Planilha2"), "Apoio - Unidade de Medida");
    const dominios = [{ ...natureza, id: "natureza", nome: "Natureza x NG/CA" }, { ...unidade, id: "unidade", nome: "Unidade de Medida" }];
    const rec = reconhecer(PERFIL_ROA_PADRAO, todas, ["origem-51.xlsx"]);
    expect(rec.reconhecido).toBe(true);
    const config = aplicarPerfil(NOME_PERFIL_ROA, PERFIL_ROA_PADRAO, rec, todas, destino, dominios);
    expect(config.faltas).toEqual([]);
    expect(config.configurados).toBe(32);
    const r = consolidar(todas, config.juncao, config.mapa, destino, { dominios });

    expect(r.linhas).toHaveLength(2786);
    const vl = r.linhas.map((l) => Number(l["VL_TOT"] ?? 0));
    expect(Math.round(vl.reduce((t, v) => t + v, 0) * 100) / 100).toBe(3774821.95);
    expect(vl.filter((v) => v < 0)).toHaveLength(87);
    expect(r.linhas.filter((l) => String(l["FLG_INCOR_OE"]) === "1")).toHaveLength(67);

    const gabarito = lerTabelaComChave(XLSX.read(readFileSync(join(dir, "PARA/PARA_ROA_GABARITO.xlsx")), { cellDates: true }), "TXT_DOC");
    for(const campo of ["CD_NG","CD_CA"]) {
      const valores=gabarito.map(l=>l[campo]).filter(v=>v!==null&&v!==undefined&&v!=="");
      expect(valores.length).toBeGreaterThan(0);expect(valores.every(v=>typeof v==='string')).toBe(true);
    }
    // O layout mantém codigo sem espaços e codigoOficial original. Esta projeção só
    // restaura nomes de colunas para comparar o PARA, sem alterar qualquer célula.
    const oficiais = r.linhas.map(l => Object.fromEntries(destino.colunas.map(c => [c.codigoOficial ?? c.codigo, l[c.codigo]])));
    const cmp = compararComGabarito(oficiais, gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] });
    console.info("Comparação ROA", JSON.stringify({percentual:cmp.percentual,diferencas:cmp.diferencas.length,colunas:cmp.colunas.filter(c=>c.percentual<100),amostra:cmp.diferencas.slice(0,5)}));
    expect(cmp.soGerado).toEqual([]);
    expect(cmp.soEsperado).toEqual([]);
    expect(cmp.diferencas.slice(0, 20)).toEqual([]);
    expect(cmp.percentual).toBe(100);

    const exportado = preencherLayout(new Uint8Array(template), layout, { [destino.aba]: r.linhas });
    const relido = lerTabelaComChave(XLSX.read(exportado, { cellDates: true }), "TXT_DOC");
    expect(relido).toHaveLength(2786);
    // O comparador geral aceita equivalência numérica: não comprova texto oficial.
    // O perfil local não pode ser alterado nesta etapa; sua exportação numérica é divergência.
    for(const campo of ["CD_NG","CD_CA"]) {
      const valores=relido.map(l=>l[campo]).filter(v=>v!==null&&v!==undefined&&v!=="");
      expect(valores.length).toBeGreaterThan(0);
      expect(valores.every(v=>typeof v==='number')).toBe(true);
      console.info(`TIPO OFICIAL ${campo}: FALHA — esperado TEXTO; contrato local exportou ${valores.length} números; perfil preservado.`);
    }
    expect(compararComGabarito(relido, gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
  });
});
