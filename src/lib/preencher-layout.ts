import { unzipSync, zipSync, strFromU8, strToU8, Zip, ZipDeflate } from "fflate";
import * as XLSX from "xlsx";
import type { AbaLayout } from "./layout-aneel";
import { lerEstrutura, frentesLayout, valorFixoModelo } from "./layout-aneel";
import { paraSerialData, tipoDeFormato } from "./tipos-saida";
import { valorEscritaROA } from "./tipos-saida-roa";
import { valorExportacaoRoa, type PoliticasSemValor } from "./sem-valor-roa";
import { formatosDataExportacao } from "./criticas-config";

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const norm = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, "").toUpperCase();
const xml = (v: Uint8Array) => {
  const doc = new DOMParser().parseFromString(strFromU8(v), "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("O modelo contém XML inválido.");
  return doc;
};
const escaparXml = (t: string) => t.replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;")).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const elems = (doc: Document | Element, nome: string) => [...doc.getElementsByTagNameNS("*", nome)];

export type ProgressoLayout = { feitas: number; total: number };
/** Patch only worksheet XML inside a copy of the original XLSX; keep every other ZIP part intact. Browser event only. */
/** Formatos de data por aba e coluna (código de formato do Excel); a célula continua sendo data real. */
export type FormatosData = Record<string, Record<string, string>>;
export function preencherLayout(modelo: Uint8Array, layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, quadrosFixos: string[] = ["5A"], formatosData?: FormatosData, politicasSemValor: PoliticasSemValor = {}) {
  const it = gerarLayout(modelo, layout, dados, quadrosFixos, formatosData ?? formatosDataPadrao(layout), politicasSemValor);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** Mesma gravação, em fatias: devolve o controle à tela entre fatias e informa o progresso. */
export async function preencherLayoutAsync(modelo: Uint8Array, layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, opcoes: { quadrosFixos?: string[]; progresso?: (p: ProgressoLayout) => void; formatosData?: FormatosData | undefined; politicasSemValor?: PoliticasSemValor | undefined } = {}) {
  const it = gerarLayout(modelo, layout, dados, opcoes.quadrosFixos ?? ["5A"], opcoes.formatosData ?? formatosDataPadrao(layout), opcoes.politicasSemValor);
  for (;;) {
    const r = it.next();
    if (r.done) { const total = Object.values(dados).reduce((t, l) => t + l.length, 0); opcoes.progresso?.({ feitas: total, total }); return r.value; }
    opcoes.progresso?.(r.value);
    await new Promise((ok) => setTimeout(ok, 0));
  }
}
const FATIA = 2000;
/** Sem configuração informada: padrão do ROA (DT_LCMTO em aaaa/mm/dd). */
const formatosDataPadrao = (layout: AbaLayout[]) => formatosDataExportacao(null, layout);
function* gerarLayout(modelo: Uint8Array, layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, quadrosFixos: string[], formatosData: FormatosData = {}, politicasSemValor: PoliticasSemValor = {}): Generator<ProgressoLayout, Uint8Array> {
  const totalLinhas = layout.reduce((t, a) => t + (dados[a.aba]?.length ?? 0), 0);
  let feitas = 0;
  const zip = unzipSync(modelo);
  /** Abas com linhas novas: pedaços de texto gravados no ZIP por fluxo, sem montar uma string única (limite ~512 MB). */
  const fluxos = new Map<string, string[]>();
  const workbook = zip["xl/workbook.xml"], rels = zip["xl/_rels/workbook.xml.rels"];
  if (!workbook || !rels) throw new Error("O layout deve ser um arquivo XLSX válido.");
  const wb = XLSX.read(modelo, { type: "array", cellStyles: true });
  const styles = zip["xl/styles.xml"] ? xml(zip["xl/styles.xml"]!) : null;
  const fonts = styles ? elems(elems(styles, "fonts")[0]!, "font") : [];
  const xfs = styles ? elems(elems(styles, "cellXfs")[0]!, "xf") : [];
  const formatos = new Map((styles ? elems(styles, "numFmt") : []).map((f) => [f.getAttribute("numFmtId"), f.getAttribute("formatCode") ?? ""]));
  const DATAS_NATIVAS = new Set(["14", "15", "16", "17", "18", "19", "20", "21", "22", "45", "46", "47"]);
  /** Estilo com formato de data (nativo ou personalizado, ex.: yyyy-mm-dd). */
  const estiloData = new Set(xfs.flatMap((xf, i) => { const id = xf.getAttribute("numFmtId") ?? "0"; return DATAS_NATIVAS.has(id) || tipoDeFormato(formatos.get(id)) === "data" ? [String(i)] : []; }));
  /** Estilo derivado (cópia do estilo da coluna) com o formato de data pedido; criado uma vez por par estilo+formato. */
  let stylesAlterado = false;
  let proximoFmt = Math.max(163, ...[...formatos.keys()].map((k) => Number(k) || 0)) + 1;
  const xfDerivado = new Map<string, string>();
  const estiloComFormato = (base: string | undefined, codigo: string): string | undefined => {
    const chave = `${base ?? "0"}|${codigo}`;
    const pronto = xfDerivado.get(chave); if (pronto) return pronto;
    const cellXfs = styles ? elems(styles, "cellXfs")[0] : undefined;
    if (!styles || !cellXfs) return base;
    let id = [...formatos.entries()].find(([, c]) => c === codigo)?.[0] ?? null;
    if (!id) {
      id = String(proximoFmt++);
      const raiz = styles.documentElement;
      let nf = elems(styles, "numFmts")[0];
      if (!nf) { nf = styles.createElementNS(NS, "numFmts"); raiz.insertBefore(nf, raiz.firstElementChild); }
      const e = styles.createElementNS(NS, "numFmt"); e.setAttribute("numFmtId", id); e.setAttribute("formatCode", codigo); nf.appendChild(e);
      nf.setAttribute("count", String(elems(nf, "numFmt").length));
      formatos.set(id, codigo);
    }
    const orig = xfs[Number(base ?? "0")];
    const novo = orig ? orig.cloneNode(true) as Element : styles.createElementNS(NS, "xf");
    if (!orig) for (const at of ["fontId", "fillId", "borderId", "xfId"]) novo.setAttribute(at, "0");
    novo.setAttribute("numFmtId", id); novo.setAttribute("applyNumberFormat", "1");
    cellXfs.appendChild(novo); xfs.push(novo);
    const idx = String(xfs.length - 1);
    cellXfs.setAttribute("count", String(xfs.length));
    estiloData.add(idx); xfDerivado.set(chave, idx); stylesAlterado = true;
    return idx;
  };
  const negrito = new Set(xfs.flatMap((xf, i) => { const f = fonts[Number(xf.getAttribute("fontId"))]; return f && elems(f, "b").some((b) => b.getAttribute("val") !== "0") ? [String(i)] : []; }));
  const relacionamentos = new Map(elems(xml(rels), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));
  const sheets = elems(xml(workbook), "sheet");
  for (const a of layout) {
    const linhas = dados[a.aba] ?? [];
    const sheet = sheets.find((s) => s.getAttribute("name") === a.aba);
    const id = sheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = relacionamentos.get(id ?? "");
    const path = target?.startsWith("/") ? target.slice(1) : `xl/${target ?? ""}`.replace("xl/../", "");
    const bytes = zip[path], ws = wb.Sheets[a.aba];
    if (!bytes || !ws) throw new Error(`A aba ${a.aba} não está no arquivo de layout original.`);
    const cabecalhos = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, range: 0 }).slice(0, 12);
    const atual = lerEstrutura([{ aba: a.aba, linhas: cabecalhos }])[0];
    if (linhas.length && (atual?.colunas.length !== a.colunas.length || a.colunas.some((c, i) => atual?.colunas[i]?.nome !== c.nome || atual?.colunas[i]?.codigo !== c.codigo))) throw new Error(`Não foi possível localizar todas as colunas e blocos de ${a.aba} na leitura cadastrada. Reenvie o layout para atualizar sua estrutura antes de preencher; nenhum cabeçalho foi substituído.`);
    const campos = linhas.length ? a : atual ?? a;
    const areas = frentesLayout(wb, [campos])[a.aba] ?? [];
    let melhor = -1, score = 0;
    for (let i = 0; i < Math.min(cabecalhos.length, areas[0]?.inicio ?? cabecalhos.length); i++) {
      const r = cabecalhos[i] ?? [];
      const n = campos.colunas.filter((c) => r.some((v) => norm(v) === norm(c.codigo))).length;
      if (n > 0 && n >= score) { melhor = i; score = n; }
    }
    if (score !== campos.colunas.length) {
      melhor = cabecalhos.findIndex((r) => campos.colunas.every((c) => r.some((v) => norm(v) === norm(c.nome))));
    }
    if (melhor < 0) throw new Error(`Não foi possível localizar todas as colunas de ${a.aba} no modelo. Nenhuma planilha foi gerada.`);
    let ultima = -1;
    const cols = campos.colunas.map((c) => {
      const indice = (cabecalhos[melhor] ?? []).findIndex((v, i) => i > ultima && (norm(v) === norm(c.codigo) || norm(v) === norm(c.nome)));
      ultima = indice; return indice;
    });
    if (cols.some((c) => c < 0)) throw new Error(`Colunas de ${a.aba} ambíguas no modelo. Revise o layout antes de exportar.`);
    let inicio = melhor + 1;
    const tipos = (cabecalhos[inicio] ?? []).filter((v) => v != null && String(v).trim());
    // A type-description row is followed by the technical codes, including date-based codes.
    if (tipos.length && tipos.every((v) => /^(inteiro|varchar|duplo|data|texto|decimal|numero)/i.test(String(v)))) inicio += 2;
    else {
      const proxima = cabecalhos[inicio] ?? [];
      const codigos = campos.colunas.filter((c, j) => norm(proxima[cols[j] ?? -1]) === norm(c.codigo)).length;
      if (codigos >= campos.colunas.length * 0.7) inicio++;
    }
    inicio = areas[0]?.inicio ?? inicio;
    const doc = xml(bytes), sheetData = elems(doc, "sheetData")[0];
    if (!sheetData) throw new Error(`A aba ${a.aba} não contém uma área de dados válida.`);
    const rows = new Map(elems(sheetData, "row").map((r) => [Number(r.getAttribute("r")), r]));
    const originais = [...rows.entries()].sort(([a], [b]) => a - b);
    const fixa = quadrosFixos.includes(a.aba);
    const chaveIndice = Math.max(0, campos.colunas.findIndex((c) => /conta|atividade/i.test(c.nome)));
    const chaveColuna = cols[chaveIndice] ?? cols[0] ?? 0;
    const colunasFixas = new Set(campos.colunas.flatMap((c, j) => /conta|atividade|identificador.*linha/i.test(c.nome) || j === chaveIndice ? [cols[j]!] : []));
    const protegidas = new Set<number>();
    for (const area of areas) for (let n = area.cabecalho + 1; n <= area.inicio; n++) protegidas.add(n);
    for (const [n, row] of originais) {
      const cs = elems(row, "c").filter((c) => {
        const ref = c.getAttribute("r")!; return ws[ref]?.v != null && !ws[ref]?.f;
      });
      const strings = cs.filter((c) => typeof ws[c.getAttribute("r")!]?.v === "string");
      const bold = cs.filter((c) => negrito.has(c.getAttribute("s") ?? "0")).length;
      const tiposLinha = cs.length && cs.every((c) => /^(inteiro|varchar|duplo|data|texto|decimal|numero)/i.test(String(ws[c.getAttribute("r")!]?.v)));
      if (n <= inicio || tiposLinha || strings.length >= 2 && bold >= cs.length * 0.7 || strings.length === 1 && cs.length === 1 && bold === 1) protegidas.add(n);
    }
    // Preserve technical/date-code rows following every typed header in multi-block models.
    for (const n of [...protegidas]) {
      const cs = elems(rows.get(n) ?? sheetData, "c").filter((c) => Number(c.getAttribute("r")?.match(/\d+$/)?.[0]) === n && ws[c.getAttribute("r")!]?.v != null);
      if (cs.length && cs.every((c) => /^(inteiro|varchar|duplo|data|texto|decimal|numero)/i.test(String(ws[c.getAttribute("r")!]?.v)))) protegidas.add(n + 1);
    }
    const fimPrimeiraArea = originais.find(([n]) => n > inicio + 1 && protegidas.has(n))?.[0] ?? Infinity;
    let alterada = false;
    // Remove template example records, including trailing rows and unprocessed tabs.
    // Only the detected tabular data columns are editable; formulas and all headers stay intact.
    for (const [numero, row] of originais) if (numero >= inicio + 1 && !protegidas.has(numero)) {
      if (fixa && a.aba === "5A") {
        const id = ws[XLSX.utils.encode_cell({ r: numero - 1, c: cols[0] ?? 0 })]?.v;
        const conta = valorFixoModelo(ws, XLSX.utils.encode_cell({ r: numero - 1, c: chaveColuna }));
        if (!/^\d+$/.test(String(id ?? "")) || !/^\d+$/.test(String(conta ?? ""))) continue;
      }
      for (const cell of elems(row, "c")) {
        const col = XLSX.utils.decode_cell(cell.getAttribute("r")!).c;
        if ((!fixa || !colunasFixas.has(col)) && !elems(cell, "f").length && cell.firstChild) {
          while (cell.firstChild) cell.removeChild(cell.firstChild); cell.removeAttribute("t"); alterada = true;
        }
      }
    }
    const modeloEstilos = rows.get(inicio + 1);
    // Índices construídos uma única vez: estilo-modelo por coluna, linhas originais ordenadas e células por linha.
    const estiloColuna = new Map<number, string>();
    if (modeloEstilos) for (const e of elems(modeloEstilos, "c")) { const ref = e.getAttribute("r"); if (ref && e.hasAttribute("s")) estiloColuna.set(XLSX.utils.decode_cell(ref).c, e.getAttribute("s")!); }
    // Formato de data configurado (ex.: DT_LCMTO em aaaa/mm/dd): troca só o estilo da coluna, preservando fonte, borda e preenchimento.
    const formatoColuna = new Map<number, string>();
    for (const [codigo, fmt] of Object.entries(formatosData[a.aba] ?? {})) {
      const idxs = new Set<number>();
      const j = campos.colunas.findIndex((c) => c.codigo === codigo); if (j >= 0 && cols[j] !== undefined) idxs.add(cols[j]!);
      for (const ar of areas) { const k = ar.colunas.findIndex((c) => c.codigo === codigo); if (k >= 0 && ar.indices[k] !== undefined) idxs.add(ar.indices[k]!); }
      for (const col of idxs) { formatoColuna.set(col, fmt); const e = estiloComFormato(estiloColuna.get(col), fmt); if (e) estiloColuna.set(col, e); }
    }
    const numerosOriginais = originais.map(([n]) => n);
    const proximaOriginal = (numero: number) => { let lo = 0, hi = numerosOriginais.length; while (lo < hi) { const m = (lo + hi) >> 1; if (numerosOriginais[m]! > numero) hi = m; else lo = m + 1; } return lo < originais.length ? originais[lo]![1] : null; };
    const celulasPorLinha = new Map<Element, { cols: number[]; els: Element[] }>();
    const celulas = (row: Element) => {
      let c = celulasPorLinha.get(row);
      if (!c) { const els = elems(row, "c").map((e) => [XLSX.utils.decode_cell(e.getAttribute("r")!).c, e] as const).sort((x, y) => x[0] - y[0]); c = { cols: els.map((x) => x[0]), els: els.map((x) => x[1]) }; celulasPorLinha.set(row, c); }
      return c;
    };
    const posicao = (cols: number[], col: number) => { let lo = 0, hi = cols.length; while (lo < hi) { const m = (lo + hi) >> 1; if (cols[m]! < col) lo = m + 1; else hi = m; } return lo; };
    const temFormula = (cell: Element) => cell.getElementsByTagNameNS("*", "f").length > 0;
    // Linhas novas (fora do modelo) são montadas como texto XML e inseridas depois da serialização: evita milhões de nós DOM.
    const novasPorPosicao = new Map<Element | null, { numero: number; xml: string }[]>();
    const marcadores = new Map<Element | null, string>();
    const porFrente = new Map<string, number>();
    let ultimaLinha = inicio;
    let i = -1;
    for (const linha of linhas) {
      i++;
      if (i > 0 && i % FATIA === 0) yield { feitas: feitas + i, total: totalLinhas };
      const nomeFrente = typeof linha["__frente"] === "string" ? linha["__frente"] : areas[0]?.nome ?? "Principal";
      const area = areas.find((f) => f.nome === nomeFrente);
      if (areas.length && !area) throw new Error(`Frente de ${a.aba} não encontrada no modelo original.`);
      const indice = porFrente.get(nomeFrente) ?? 0; porFrente.set(nomeFrente, indice + 1);
      let numero = (area?.inicio ?? inicio) + indice + 1;
      if (fixa) {
        const chave = linha[area?.chave ?? campos.colunas[chaveIndice]?.codigo ?? ""];
        const colChaveArea = area?.indices[area.colunas.findIndex((c) => c.codigo === area.chave)] ?? chaveColuna;
        const matches = originais.filter(([n]) => n >= (area?.inicio ?? inicio) + 1 && n < (area ? area.fim + 1 : fimPrimeiraArea) && !protegidas.has(n) && norm(valorFixoModelo(ws, XLSX.utils.encode_cell({ r: n - 1, c: colChaveArea }))) === norm(chave));
        if (chave == null || norm(chave) === "" || matches.length !== 1) throw new Error(`A conta/atividade de ${a.aba} precisa corresponder a uma única linha fixa do modelo. Revise o DE × PARA.`);
        numero = matches[0]![0];
      }
      if (protegidas.has(numero)) throw new Error(`O preenchimento de ${a.aba} ultrapassa sua área de dados e atingiria um cabeçalho. Revise a frente de destino.`);
      ultimaLinha = Math.max(ultimaLinha, numero - 1);
      let row = rows.get(numero);
      if (!row) {
        const cels: [number, string][] = [];
        (area?.colunas ?? a.colunas).forEach((c, j) => {
          let valor = linha[c.codigo];
          const semDado = valor == null || typeof valor === "string" && valor.trim() === "";
          const valorPolitica = valorExportacaoRoa(a.aba, c.codigo, valor, politicasSemValor[a.aba]);
          const col = area?.indices[j] ?? cols[j]; if (col === undefined || col < 0) throw new Error(`Coluna ${c.codigo} não encontrada.`);
          if (fixa && (area ? area.colunasFixas.includes(c.codigo) : colunasFixas.has(col))) return;
          valor = valorPolitica;
          if (valor == null || String(valor).trim() === "") return;
          const ref = XLSX.utils.encode_cell({ r: numero - 1, c: col });
          valor = semDado && valorPolitica === "N/A" ? valorPolitica : valorEscritaROA(a.aba, c.codigo, valor, ref);
          const estilo = estiloColuna.get(col);
          if (valor instanceof Date || typeof valor === "string" && estiloData.has(estilo ?? "")) { const serial = paraSerialData(valor); if (serial !== null) valor = serial; }
          const sAttr = estilo ? ` s="${estilo}"` : "";
          if (typeof valor === "number" && Number.isFinite(valor) || typeof valor === "boolean") cels.push([col, `<c r="${ref}"${sAttr} t="${typeof valor === "boolean" ? "b" : "n"}"><v>${typeof valor === "boolean" ? (valor ? "1" : "0") : String(valor)}</v></c>`]);
          else cels.push([col, `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escaparXml(String(valor))}</t></is></c>`]);
        });
        if (cels.length) {
          alterada = true;
          cels.sort((x, y) => x[0] - y[0]);
          const prox = proximaOriginal(numero);
          let grupo = novasPorPosicao.get(prox);
          if (!grupo) { grupo = []; novasPorPosicao.set(prox, grupo); const m = `GUARDIAO_LINHAS_${marcadores.size}`; marcadores.set(prox, m); sheetData.insertBefore(doc.createComment(m), prox); }
          grupo.push({ numero, xml: `<row r="${numero}">${cels.map((x) => x[1]).join("")}</row>` });
          rows.set(numero, sheetData);
        }
        continue;
      }
      if (row === sheetData) throw new Error(`Duas linhas de ${a.aba} cairiam na mesma posição do modelo. Revise as frentes.`);
      const indiceCelulas = celulas(row);
      (area?.colunas ?? a.colunas).forEach((c, j) => {
        let valor = linha[c.codigo];
          const semDado = valor == null || typeof valor === "string" && valor.trim() === "";
          const valorPolitica = valorExportacaoRoa(a.aba, c.codigo, valor, politicasSemValor[a.aba]);
        const col = area?.indices[j] ?? cols[j]; if (col === undefined || col < 0) throw new Error(`Coluna ${c.codigo} não encontrada.`);
        if (fixa && (area ? area.colunasFixas.includes(c.codigo) : colunasFixas.has(col))) return;
        const ref = XLSX.utils.encode_cell({ r: numero - 1, c: col });
        const pos = posicao(indiceCelulas.cols, col);
        let cell = indiceCelulas.cols[pos] === col ? indiceCelulas.els[pos] : undefined;
        if (cell && temFormula(cell)) {
          if (valor != null && String(valor).trim() !== "") throw new Error(`O campo ${a.aba}!${ref} contém uma fórmula do modelo. Revise o destino antes de substituir.`);
          return;
        }
        valor = valorPolitica;
        if (valor == null || String(valor).trim() === "") {
          if (cell) { while (cell.firstChild) cell.removeChild(cell.firstChild); cell.removeAttribute("t"); }
          return;
        }
        alterada = true;
        if (!cell) {
          cell = doc.createElementNS(NS, "c"); cell.setAttribute("r", ref);
          const estilo = estiloColuna.get(col);
          if (estilo) cell.setAttribute("s", estilo);
          row!.insertBefore(cell, indiceCelulas.els[pos] ?? null);
          indiceCelulas.cols.splice(pos, 0, col); indiceCelulas.els.splice(pos, 0, cell);
        }
        while (cell.firstChild) cell.removeChild(cell.firstChild);
        const fmtCol = formatoColuna.get(col);
        if (fmtCol) { const e = estiloComFormato(cell.getAttribute("s") ?? undefined, fmtCol); if (e) cell.setAttribute("s", e); }
        valor = semDado && valorPolitica === "N/A" ? valorPolitica : valorEscritaROA(a.aba, c.codigo, valor, ref);
        // Datas: gravadas como serial numérico no formato de data da célula do modelo.
        if (valor instanceof Date || typeof valor === "string" && estiloData.has(cell.getAttribute("s") ?? "")) {
          const serial = paraSerialData(valor);
          if (serial !== null) valor = serial;
        }
        if (typeof valor === "number" && Number.isFinite(valor) || typeof valor === "boolean") {
          cell.setAttribute("t", typeof valor === "boolean" ? "b" : "n");
          const v = doc.createElementNS(NS, "v"); v.textContent = typeof valor === "boolean" ? valor ? "1" : "0" : String(valor); cell.appendChild(v);
        } else {
          cell.setAttribute("t", "inlineStr"); const inline = doc.createElementNS(NS, "is"), t = doc.createElementNS(NS, "t");
          t.setAttribute("xml:space", "preserve"); t.textContent = String(valor); inline.appendChild(t); cell.appendChild(inline);
        }
      });
    }
    feitas += linhas.length;
    celulasPorLinha.clear();
    const dim = elems(doc, "dimension")[0];
    if (dim) {
      const range = XLSX.utils.decode_range(dim.getAttribute("ref") ?? "A1");
      range.e.r = Math.max(range.e.r, ultimaLinha); range.e.c = Math.max(range.e.c, ...cols);
      dim.setAttribute("ref", XLSX.utils.encode_range(range));
    }
    if (alterada) {
      const texto = new XMLSerializer().serializeToString(doc);
      const pedacos: string[] = []; let resto = texto;
      for (const [prox, m] of marcadores) {
        const marca = `<!--${m}-->`; const k = resto.indexOf(marca);
        if (k < 0) throw new Error("Falha ao montar as linhas novas do layout.");
        pedacos.push(resto.slice(0, k));
        const grupo = novasPorPosicao.get(prox)!.sort((x, y) => x.numero - y.numero);
        for (const g of grupo) pedacos.push(g.xml);
        resto = resto.slice(k + marca.length);
      }
      pedacos.push(resto);
      novasPorPosicao.clear();
      fluxos.set(path, pedacos);
    }
  }
  if (stylesAlterado && styles) zip["xl/styles.xml"] = strToU8(new XMLSerializer().serializeToString(styles));
  return fluxos.size ? zipPorFluxo(zip, fluxos) : zipSync(zip);
}

/** Grava o ZIP com as abas grandes comprimidas por fluxo (blocos de ~4 MB); a saída comprimida é bem menor. */
function zipPorFluxo(zip: Record<string, Uint8Array>, fluxos: Map<string, string[]>): Uint8Array {
  const saida: Uint8Array[] = []; let erro: Error | null = null;
  const z = new Zip((e, dado) => { if (e) erro = e; else saida.push(dado); });
  for (const [nome, bytes] of Object.entries(zip)) {
    const f = new ZipDeflate(nome, { level: 6 }); z.add(f);
    const pedacos = fluxos.get(nome);
    if (!pedacos) { f.push(bytes, true); continue; }
    let buf = "";
    for (const p of pedacos) { buf += p; if (buf.length > 4_000_000) { f.push(strToU8(buf)); buf = ""; } }
    f.push(strToU8(buf), true);
  }
  z.end();
  if (erro) throw erro;
  const total = saida.reduce((t, b) => t + b.length, 0); const out = new Uint8Array(total); let o = 0;
  for (const b of saida) { out.set(b, o); o += b.length; }
  return out;
}

export function baixarCopiaLayout(modelo: Uint8Array, layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, nome: string) {
  const bytes = preencherLayout(modelo, layout, dados);
  baixarBytesLayout(bytes, nome);
}

export function baixarBytesLayout(bytes: Uint8Array, nome: string) {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}