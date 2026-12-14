import { describe, expect, it, vi } from "vitest";
import { carregarFontes } from "./carregar-fontes";
import { consolidar, lerFontes, reaproveitarConfiguracoes, reaproveitarMapa, validarMapa, type Fonte } from "./formatacao";
import { lerEstrutura } from "./layout-aneel";

const destino = { aba: "AIS", titulo: "AIS", colunas: [{ nome: "Nº ODI", codigo: "Cd_ODI" }, { nome: "Valor", codigo: "Vl_VOC" }, { nome: "Descrição", codigo: "txt_Desc" }] };
const a: Fonte = { id: "a.xlsx › bens", arquivo: "a.xlsx", aba: "bens", colunas: ["ODI", "VALOR"], linhas: [{ ODI: "100", VALOR: "1.234,50" }, { ODI: "200", VALOR: 10 }] };
const b: Fonte = { id: "b.xlsx › obras", arquivo: "b.xlsx", aba: "obras", colunas: ["NUM_ODI", "DESC"], linhas: [{ NUM_ODI: 100, DESC: " Rede " }] };

function arquivoTexto(texto: string, nome = "extracao.txt"): File {
  const bytes = new TextEncoder().encode(texto);
  return { name: nome, arrayBuffer: async () => bytes.buffer } as File;
}

function arquivoUtf16(texto: string, bigEndian = false): File {
  const bytes = new Uint8Array(2 + texto.length * 2);
  bytes.set(bigEndian ? [0xfe, 0xff] : [0xff, 0xfe]);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < texto.length; i++) view.setUint16(2 + i * 2, texto.charCodeAt(i), !bigEndian);
  return { name: "utf16.txt", arrayBuffer: async () => bytes.buffer } as File;
}

describe("extrações TXT", () => {
  it("mantém todas as colunas encontradas nas linhas sem duplicar nomes", async () => {
    const [fonte] = await lerFontes(arquivoTexto("ODI;Descrição;Valor\n001;Rede;10\n002;;20"));
    expect(fonte?.colunas).toEqual(["ODI", "Descrição", "Valor"]);
    expect(fonte?.linhas).toHaveLength(2);
  });
  it.each([false, true])("lê UTF-16 com BOM preservando nomes e valores (bigEndian=%j)", async (bigEndian) => {
    const [fonte] = await lerFontes(arquivoUtf16("gerencia,Descrição,vallct_lct\r\n001,Rede elétrica,10\r\n", bigEndian));
    expect(fonte?.colunas).toEqual(["gerencia", "Descrição", "vallct_lct"]);
    expect(fonte?.linhas).toEqual([{ gerencia: "001", Descrição: "Rede elétrica", vallct_lct: "10" }]);
  });
  it.each(["utf8", "utf16le", "utf16be"])("ignora arquivo com apenas cabeçalhos em %s", async (encoding) => {
    const texto = "gerencia,anoctz_lct,mesctz_lct\r\n";
    const arquivo = encoding === "utf8" ? arquivoTexto(texto) : arquivoUtf16(texto, encoding === "utf16be");
    await expect(lerFontes(arquivo)).resolves.toEqual([]);
  });
  it("continua com o arquivo válido ao ignorar TXT vazio e só com cabeçalhos", async () => {
    const fontes = (await Promise.all([
      lerFontes(arquivoTexto("", "vazio.txt")),
      lerFontes(arquivoUtf16("gerencia,anoctz_lct\r\n")),
      lerFontes(arquivoTexto("gerencia,anoctz_lct\n001,2026", "valido.txt")),
    ])).flat();
    expect(fontes).toHaveLength(1);
    expect(fontes[0]?.arquivo).toBe("valido.txt");
    expect(fontes[0]?.linhas).toEqual([{ gerencia: "001", anoctz_lct: "2026" }]);
  });
  it.each([new Error("Arquivo inacessível"), "Arquivo inacessível", undefined])("identifica o arquivo quando a leitura falha (%j)", async (erro) => {
    const arquivo = { name: "extracao-com-falha.xlsx", arrayBuffer: async () => { throw erro; } } as unknown as File;
    await expect(lerFontes(arquivo)).rejects.toThrow(`Não foi possível ler o arquivo "extracao-com-falha.xlsx": ${erro === undefined ? "Falha de leitura sem detalhes disponíveis." : "Arquivo inacessível"}`);
  });
  it("identifica o TXT inválido entre vários arquivos", async () => {
    await expect(Promise.all([
      lerFontes(arquivoTexto("ODI;Descrição\n100;Rede", "valido.txt")),
      lerFontes(arquivoTexto("Texto livre", "invalido.txt")),
    ])).rejects.toThrow('Não foi possível ler o arquivo "invalido.txt":');
  });
  it.each(["\t", ";", ","])("lê cabeçalhos e dados separados por %j", async (sep) => {
    const fontes = await lerFontes(arquivoTexto(`ODI${sep}Descrição\r\n00100${sep}Rede elétrica\r\n00200${sep}Obra`));
    expect(fontes).toHaveLength(1);
    expect(fontes[0]?.arquivo).toBe("extracao.txt");
    expect(fontes[0]?.colunas).toEqual(["ODI", "Descrição"]);
    expect(fontes[0]?.linhas).toEqual([{ ODI: "00100", Descrição: "Rede elétrica" }, { ODI: "00200", Descrição: "Obra" }]);
  });
  it("preserva decimais brasileiros e separador dentro de aspas", async () => {
    const [fonte] = await lerFontes(arquivoTexto('\uFEFFODI;VALOR;DESC\n00100;1.234,50;"Rede; elétrica"', "EXTRACAO.TXT"));
    expect(fonte?.linhas).toEqual([{ ODI: "00100", VALOR: "1.234,50", DESC: "Rede; elétrica" }]);
    const r = consolidar([fonte!], { base: fonte!.id, ligacoes: [] }, [{ codigo: "Vl_VOC", origem: { fonte: fonte!.id, coluna: "VALOR" } }], destino);
    expect(r.linhas[0]?.["Vl_VOC"]).toBe(1234.5);
  });
  it("lê acentos em Windows-1252", async () => {
    const bytes = Uint8Array.from([..."ODI;Descri"].map((c) => c.charCodeAt(0)).concat([0xe7, 0xe3], [..."o\n100;Rede"].map((c) => c.charCodeAt(0))));
    const [fonte] = await lerFontes({ name: "legado.txt", arrayBuffer: async () => bytes.buffer } as File);
    expect(fonte?.colunas).toEqual(["ODI", "Descrição"]);
  });
  it.each(["", " \n"])("ignora TXT vazio ou só com espaços (%j)", async (texto) => {
    await expect(lerFontes(arquivoTexto(texto))).resolves.toEqual([]);
  });
  it("recusa texto livre sem colunas", async () => {
    await expect(lerFontes(arquivoTexto("Uma descrição\nSem dados tabulares"))).rejects.toThrow("deve ter cabeçalhos");
  });
});

describe("leitura sequencial em worker", () => {
  function preparar(respostas: ({ fontes: Fonte[] } | { erro: string })[]) {
    const postMessage = vi.fn();
    const terminate = vi.fn();
    class Leitor {
      onmessage: ((evento: { data: unknown }) => void) | null = null;
      onerror: unknown = null;
      terminate = terminate;
      postMessage(arquivo: File) {
        postMessage(arquivo);
        const resposta = respostas.shift();
        if (resposta) queueMicrotask(() => this.onmessage?.({ data: resposta }));
      }
    }
    vi.stubGlobal("Worker", Leitor);
    return { postMessage, terminate };
  }
  it("ignora vazio e continua sequencialmente com o válido", async () => {
    const worker = preparar([{ fontes: [] }, { fontes: [a] }]);
    const atualizar = vi.fn();
    try {
      const arquivos = [arquivoTexto("", "vazio.txt"), arquivoTexto("ODI;Valor\n001;10")];
      const resultado = await carregarFontes(arquivos, atualizar, new AbortController().signal);
      expect(resultado).toEqual([a]);
      expect(worker.postMessage.mock.calls.map(([f]) => f.name)).toEqual(["vazio.txt", "extracao.txt"]);
      expect(atualizar.mock.calls.map(([i, estado]) => [i, estado.situacao])).toEqual([[0, "Lendo"], [0, "Ignorado"], [1, "Lendo"], [1, "Lido"]]);
      expect(worker.terminate).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });
  it("um arquivo com erro não interrompe os demais", async () => {
    const worker = preparar([{ fontes: [a] }, { erro: 'Não foi possível ler o arquivo "invalido.txt".' }, { fontes: [] }]);
    const atualizar = vi.fn();
    try {
      const r = await carregarFontes([arquivoTexto("", "valido.txt"), arquivoTexto("", "invalido.txt"), arquivoTexto("", "posterior.txt")], atualizar, new AbortController().signal);
      expect(r).toEqual([a]);
      expect(worker.postMessage).toHaveBeenCalledTimes(3);
      expect(atualizar).toHaveBeenCalledWith(1, { situacao: "Erro", detalhe: 'Não foi possível ler o arquivo "invalido.txt".' });
      expect(atualizar).toHaveBeenLastCalledWith(2, expect.objectContaining({ situacao: "Ignorado" }));
    } finally { vi.unstubAllGlobals(); }
  });
  it("termina o worker quando a página cancela a leitura", async () => {
    const worker = preparar([]);
    const controle = new AbortController();
    try {
      const pendente = carregarFontes([arquivoTexto("ODI;Valor\n1;2")], vi.fn(), controle.signal);
      controle.abort();
      await expect(pendente).rejects.toMatchObject({ name: "AbortError" });
      expect(worker.terminate).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("formatação Aneel", () => {
  it("junta pela chave e normaliza valores", () => {
    const mapa = [
      { codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "ODI" } },
      { codigo: "Vl_VOC", origem: { fonte: a.id, coluna: "VALOR" } },
      { codigo: "txt_Desc", origem: { fonte: b.id, coluna: "DESC" } },
    ];
    const r = consolidar([a, b], { base: a.id, ligacoes: [{ fonte: b.id, chaveBase: "ODI", chaveFonte: "NUM_ODI" }] }, mapa, destino);
    expect(r.linhas).toEqual([{ Cd_ODI: "100", Vl_VOC: 1234.5, txt_Desc: "Rede" }, { Cd_ODI: "200", Vl_VOC: 10, txt_Desc: null }]);
    expect(r.semLigacao).toBe(1);
  });
  it("descarta origem inventada pela IA", () => {
    const m = validarMapa([{ codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "NAO_EXISTE" } }], [a], destino);
    expect(m.find((x) => x.codigo === "Cd_ODI")?.origem).toBeNull();
  });
  it("reaproveita mapeamento aprovado com outro nome de arquivo", () => {
    const novo = { ...a, id: "a_dez.xlsx › bens", arquivo: "a_dez.xlsx" };
    const m = reaproveitarMapa([{ codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "ODI" } }], [novo], destino);
    expect(m[0]?.origem).toEqual({ fonte: novo.id, coluna: "ODI" });
  });
  it("lê nomes e códigos técnicos do layout", () => {
    const [aba] = lerEstrutura([{ aba: "AIS", linhas: [["AIS"], [], ["Identificador", "Nº ODI"], ["Ide_AIS", "Cd_ODI"]] }]);
    expect(aba?.colunas).toEqual([{ nome: "Identificador", codigo: "Ide_AIS" }, { nome: "Nº ODI", codigo: "Cd_ODI" }]);
  });
});

import { sugerirAbas } from "./formatacao";
describe("sugestão de abas de destino", () => {
  const abas = [
    { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "Cd_ODI", nome: "ODI" }, { codigo: "Vl_Total", nome: "Valor" }] },
    { aba: "ODC", titulo: "ODC", colunas: [{ codigo: "Nr_Compra", nome: "Compra" }, { codigo: "Dt_Compra", nome: "Data" }, { codigo: "Fornecedor", nome: "Fornecedor" }] },
  ];
  it("ordena por cobertura e ignora acentos/maiúsculas", () => {
    expect(sugerirAbas([{ colunas: ["cd odi", "VL_TOTAL", "Fornecedor"] }], abas as never)).toEqual([{ aba: "AIS", cobertura: 1 }, { aba: "ODC", cobertura: 1 / 3 }]);
  });
  it("descarta abas abaixo do mínimo", () => expect(sugerirAbas([{ colunas: ["x"] }], abas as never)).toEqual([]));
});

 describe("configurações de processamento antigo", () => {
  it("exige reenvio das extrações", () => {
    expect(() => reaproveitarConfiguracoes({ juncao: { base: a.id, ligacoes: [] }, mapa: [] }, [], destino)).toThrow("Reenvie as extrações");
  });
  it("reaproveita base, ligação e mapeamento com novos nomes sem alterar o antigo", () => {
    const anterior = { juncao: { base: a.id, ligacoes: [{ fonte: b.id, chaveBase: "ODI", chaveFonte: "NUM_ODI" }] }, mapa: [{ codigo: "Cd_ODI", origem: { fonte: a.id, coluna: "ODI" } }, { codigo: "txt_Desc", origem: { fonte: b.id, coluna: "DESC" } }] };
    const copia = structuredClone(anterior);
    const novas = [{ ...a, id: "novo.xlsx › bens" }, { ...b, id: "novo2.xlsx › obras" }];
    const resultado = reaproveitarConfiguracoes(anterior, novas, destino);
    expect(resultado.juncao).toEqual({ base: novas[0]!.id, ligacoes: [{ fonte: novas[1]!.id, chaveBase: "ODI", chaveFonte: "NUM_ODI" }] });
    expect(resultado.mapa.find((m) => m.codigo === "txt_Desc")?.origem?.fonte).toBe(novas[1]!.id);
    expect(anterior).toEqual(copia);
  });
 });
