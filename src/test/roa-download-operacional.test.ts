import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import snapshots from "./fixtures/conformidade-roa-tipos-saida-casos.json";
import { aplicarPerfil, reconhecer, definicaoPerfilSchema } from "@/lib/perfis";
import { criarDefinicaoTiposSaida } from "@/lib/perfil-roa-padrao";
import { consolidar, lerFontes, type Fonte } from "@/lib/formatacao";
import { lerLayoutArquivo, type AbaLayout } from "@/lib/layout-aneel";
import { tabelaNatureza, tabelaUnidade, lerPlanilhaDominio } from "@/lib/dominios";
import { gerarArquivosLayout } from "@/lib/envio-processamento";
import { preencherLayout } from "@/lib/preencher-layout";
import { auditarTiposROA } from "@/lib/auditoria-tipos-roa";
import { compararComGabarito, lerTabelaComChave } from "@/lib/comparar-gabarito";

const fi = (p: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", p)));
const file = (p: string) => ({ name: p.split("/").pop()!, arrayBuffer: async () => fi(p).buffer }) as File;
let fontes: Fonte[], destino: AbaLayout, novas: Record<string, unknown>[];
beforeAll(async () => {
  fontes = (await Promise.all(["origem-65", "movimento-obra-odi", "materiais", "origem-86", "origem-51"].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
  // Match the real stored structure: no template-suggested types, and no profile type added to the map.
  const template = (await lerLayoutArquivo(file("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"))).find(a => a.aba === "ROA")!;
  destino = { ...template, colunas: template.colunas.map(({ tipo: _tipo, ...c }) => c) };
  const dominios = [{ ...tabelaNatureza(lerPlanilhaDominio(fi("natureza.csv"), "natureza.csv"), "natureza.csv"), id: "nat" }, { ...tabelaUnidade(lerPlanilhaDominio(fi("unidade-medida.xlsb"), "unidade-medida.xlsb", "Planilha2"), "unidade-medida.xlsb"), id: "um" }];
  const v4 = criarDefinicaoTiposSaida(definicaoPerfilSchema.parse(snapshots.versoes.find(v => v.versao === 3)!.definicao));
  const cfg = aplicarPerfil("Perfil de nome diferente", v4, reconhecer(v4, fontes, ["origem-51.xlsx"]), fontes, destino, dominios);
  novas = consolidar(fontes, cfg.juncao, cfg.mapa, destino, { dominios }).linhas;
});

describe("Download operacional ROA — arquivo do mesmo caminho do botão", () => {
  it.each(["salvo", "nova"])("%s: gerarArquivosLayout, releitura, 32 colunas e contagens completas", async modo => {
    const path = process.env["ROA_PROCESSAMENTO_SALVO"];
    const salvo = path ? JSON.parse(readFileSync(path, "utf8")) as { destino: AbaLayout; linhas: Record<string, unknown>[] } : null;
    // Default regression recreates the legacy numeric storage. The real snapshot is supplied in verification runs.
    const linhas: Record<string, unknown>[] = modo === "salvo" ? salvo?.linhas ?? novas.map(l => ({ ...l, CD_NG: l["CD_NG"] == null ? null : Number(l["CD_NG"]), CD_CA: l["CD_CA"] == null ? null : Number(l["CD_CA"]) })) : novas;
    const a = modo === "salvo" && salvo ? salvo.destino : destino;
    const modelo = modo === "salvo" && process.env["ROA_MODELO_SALVO"] ? new Uint8Array(readFileSync(process.env["ROA_MODELO_SALVO"]!)) : fi("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx");
    const imutavel = JSON.stringify(linhas);
    const gabarito = lerTabelaComChave(XLSX.read(fi("pacote/PARA/PARA_ROA_GABARITO.xlsx"), { cellDates: true }), "TXT_DOC");
    expect(linhas).toHaveLength(2786);
    expect(compararComGabarito(linhas.map(l => Object.fromEntries(a.colunas.map(c => [c.codigoOficial ?? c.codigo, l[c.codigo]]))), gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
    const arquivos = await gerarArquivosLayout(modelo, [a], { ROA: linhas }, `roa-${modo}`, []);
    expect(arquivos).toHaveLength(1);
    const bytes = arquivos[0]!.bytes;
    const wb = XLSX.read(bytes, { cellDates: false, cellNF: true });
    const tipos = auditarTiposROA(wb.Sheets["ROA"]!, a.colunas, linhas.length, modo);
    expect(tipos).toHaveLength(32); expect(tipos.every(t => t.status === "OK")).toBe(true);
    expect(tipos.every(t => t.total === 2786)).toBe(true);
    expect(tipos.find(t => t.campo === "CD_NG")).toMatchObject({ corretas: 2786, preenchidas: 2786, vazias: 0, divergentes: 0 });
    expect(tipos.find(t => t.campo === "CD_CA")).toMatchObject({ corretas: 581, preenchidas: 581, vazias: 2205, divergentes: 0 });
    for (const campo of ["QTD", "VL_TOT", "DT_LCMTO"]) expect(tipos.find(t => t.campo === campo)).toMatchObject({ corretas: 2786, divergentes: 0, status: "OK" });
    expect(compararComGabarito(lerTabelaComChave(XLSX.read(bytes, { cellDates: true }), "TXT_DOC"), gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
    expect(JSON.stringify(linhas)).toBe(imutavel);
    const dir = process.env["ROA_DOWNLOAD_OUTPUT"];
    if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, `roa-${modo}.xlsx`), bytes); writeFileSync(join(dir, `auditoria-${modo}.json`), JSON.stringify(tipos, null, 2)); writeFileSync(join(dir, `linhas-${modo}.json`), JSON.stringify(linhas)); writeFileSync(join(dir, `destino-${modo}.json`), JSON.stringify(a)); }
  });
  it("as duas formas de escrita preservam textos/zeros e bloqueiam valores inválidos com alerta", () => {
    const colunas = [{nome:"Natureza",codigo:"CD_NG"},{nome:"Tipo CA",codigo:"CD_CA"},{nome:"Quantidade",codigo:"QTD"},{nome:"Valor",codigo:"VL_TOT"}];
    const criarModelo = (aba: string) => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[aba],[],colunas.map(c=>c.nome),colunas.map(c=>c.codigo),[9,9,9,9]]),aba);
      return new Uint8Array(XLSX.write(wb,{type:"array",bookType:"xlsx"}));
    };
    const a = {aba:"ROA",titulo:"ROA",colunas};
    for (const valor of [1.5,-1,"ABC"]) {
      expect(()=>preencherLayout(criarModelo("ROA"),[a],{ROA:[{CD_NG:valor}]},[])).toThrow("Alerta em ROA!A5");
      expect(()=>preencherLayout(criarModelo("ROA"),[a],{ROA:[{CD_NG:"001"},{CD_NG:valor}]},[])).toThrow("Alerta em ROA!A6");
    }
    const dados = [{CD_NG:0,CD_CA:null,QTD:2,VL_TOT:3},{CD_NG:"001",CD_CA:"0"},{CD_NG:2,CD_CA:5}];
    const ws = XLSX.read(preencherLayout(criarModelo("ROA"),[a],{ROA:dados},[]),{type:"array"}).Sheets["ROA"]!;
    expect(ws["A5"]).toMatchObject({t:"s",v:"0"}); expect(ws["A6"]).toMatchObject({t:"s",v:"001"});
    expect(ws["A7"]).toMatchObject({t:"s",v:"2"}); expect(ws["B7"]).toMatchObject({t:"s",v:"5"});
    expect(ws["C5"]).toMatchObject({t:"n",v:2}); expect(ws["D5"]).toMatchObject({t:"n",v:3});
    const fora = XLSX.read(preencherLayout(criarModelo("AIS"),[{...a,aba:"AIS"}],{AIS:[{CD_NG:1,CD_CA:5}]},[]),{type:"array"}).Sheets["AIS"]!;
    expect(fora["A5"]).toMatchObject({t:"n",v:1}); expect(fora["B5"]).toMatchObject({t:"n",v:5});
  });
});
