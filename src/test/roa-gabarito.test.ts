/**
 * Teste ponta a ponta do ROA com o pacote oficial (Pacote_Lovable).
 * Fixtures esperadas em src/test/fixtures/pacote/:
 *   DE/movimento-obra-odi.xlsx, DE/materiais.xlsx, DE/origem-65.xlsx, DE/origem-86.xlsx, DE/origem-51.xlsx,
 *   REFERENCIAS/ref_natureza_gasto.xlsx, REFERENCIAS/ref_unidade_medida.xlsx,
 *   PARA/PARA_ROA_GABARITO.xlsx, PARA/PARA_ROA_TEMPLATE_vazio.xlsx,
 *   roa-configuracao.json ({ juncao, mapa } aprovado na Configuração DE × PARA, P2 + P3).
 * Enquanto o pacote não estiver no projeto, o teste é pulado (não passa falsamente).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { compararComGabarito, lerTabelaComChave } from "@/lib/comparar-gabarito";
import { consolidar, idFonte, type Fonte, type ItemMapa, type Juncao } from "@/lib/formatacao";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { preencherLayout } from "@/lib/preencher-layout";
import { lerPlanilhaDominio, tabelaNatureza, tabelaUnidade } from "@/lib/dominios";

const dir = join(__dirname, "fixtures", "pacote");
const arquivos = ["DE/movimento-obra-odi.xlsx", "DE/materiais.xlsx", "DE/origem-65.xlsx", "DE/origem-86.xlsx", "DE/origem-51.xlsx", "PARA/PARA_ROA_GABARITO.xlsx", "PARA/PARA_ROA_TEMPLATE_vazio.xlsx", "roa-configuracao.json"];
const pronto = arquivos.every((a) => existsSync(join(dir, a)));

function fontes(arquivo: string): Fonte[] {
  const wb = XLSX.read(readFileSync(join(dir, arquivo)), { cellDates: true });
  const nome = arquivo.split("/").pop()!;
  return wb.SheetNames.map((aba) => {
    const linhas = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[aba]!, { defval: null }) as Fonte["linhas"];
    return { id: idFonte(nome, aba), arquivo: nome, aba, colunas: [...new Set(linhas.flatMap((l) => Object.keys(l)))], linhas };
  });
}

describe.skipIf(!pronto)("ROA ponta a ponta com o gabarito oficial", () => {
  it("gera 2.786 linhas idênticas ao gabarito e exporta no layout oficial", async () => {
    const todas = arquivos.slice(0, 5).flatMap(fontes);
    const config = JSON.parse(readFileSync(join(dir, "roa-configuracao.json"), "utf8")) as { juncao: Juncao; mapa: ItemMapa[]; dominios?: Record<string, string> };
    const template = readFileSync(join(dir, "PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
    const layout = await lerLayoutArquivo(new File([template], "PARA_ROA_TEMPLATE_vazio.xlsx"));
    const destino = layout.find((a) => /ROA/i.test(a.aba))!;
    const natureza = tabelaNatureza(lerPlanilhaDominio(new Uint8Array(readFileSync(join(__dirname, "fixtures", "natureza.csv"))), "natureza.csv"), "Apoio - Classificação Natureza");
    const unidade = tabelaUnidade(lerPlanilhaDominio(new Uint8Array(readFileSync(join(__dirname, "fixtures", "unidade-medida.xlsb"))), "u.xlsb", "Planilha2"), "Apoio - Unidade de Medida");
    const ids = config.dominios ?? { natureza: "natureza", unidade: "unidade" };
    const r = consolidar(todas, config.juncao, config.mapa, destino, { dominios: [{ ...natureza, id: ids["natureza"]! }, { ...unidade, id: ids["unidade"]! }] });

    expect(r.linhas).toHaveLength(2786);
    const vl = r.linhas.map((l) => Number(l["VL_TOT"] ?? 0));
    expect(Math.round(vl.reduce((t, v) => t + v, 0) * 100) / 100).toBe(3774821.95);
    expect(vl.filter((v) => v < 0)).toHaveLength(87);
    expect(r.linhas.filter((l) => String(l["FLG_INCOR_OE"]) === "1")).toHaveLength(67);

    const gabarito = lerTabelaComChave(XLSX.read(readFileSync(join(dir, "PARA/PARA_ROA_GABARITO.xlsx")), { cellDates: true }), "TXT_DOC");
    const cmp = compararComGabarito(r.linhas, gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] });
    expect(cmp.soGerado).toEqual([]);
    expect(cmp.soEsperado).toEqual([]);
    expect(cmp.diferencas.slice(0, 20)).toEqual([]);
    expect(cmp.percentual).toBe(100);

    const exportado = preencherLayout(new Uint8Array(template), layout, { [destino.aba]: r.linhas });
    const relido = lerTabelaComChave(XLSX.read(exportado, { cellDates: true }), "TXT_DOC");
    expect(relido).toHaveLength(2786);
    expect(compararComGabarito(relido, gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
  });
});
