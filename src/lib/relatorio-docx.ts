import type { RootContent, PhrasingContent } from "mdast";

export const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Converts the displayed Markdown locally; no inference, uploads or remote images. */
export async function gerarRelatorioDocx(texto: string): Promise<Blob> {
  const [{ unified }, { default: remarkParse }, { default: remarkGfm }, word] = await Promise.all([
    import("unified"), import("remark-parse"), import("remark-gfm"), import("docx"),
  ]);
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ExternalHyperlink, HeadingLevel, LevelFormat, AlignmentType, WidthType, ShadingType } = word;
  const tree = unified().use(remarkParse).use(remarkGfm).parse(texto);
  type Estilo = { bold?: boolean; italics?: boolean; strike?: boolean };
  function inline(nodes: PhrasingContent[], estilo: Estilo = {}): (InstanceType<typeof TextRun> | InstanceType<typeof ExternalHyperlink>)[] {
    return nodes.flatMap((node): (InstanceType<typeof TextRun> | InstanceType<typeof ExternalHyperlink>)[] => {
      if (node.type === "strong") return inline(node.children, { ...estilo, bold: true });
      if (node.type === "emphasis") return inline(node.children, { ...estilo, italics: true });
      if (node.type === "delete") return inline(node.children, { ...estilo, strike: true });
      if (node.type === "link") {
        const children = inline(node.children, estilo);
        return /^https?:\/\//i.test(node.url) ? [new ExternalHyperlink({ link: node.url, children })] : children;
      }
      if (node.type === "break") return [new TextRun({ break: 1 })];
      if (node.type === "image" || node.type === "imageReference") return [new TextRun({ text: node.alt ?? "", ...estilo })];
      if (node.type === "linkReference") return inline(node.children, estilo);
      if (node.type === "footnoteReference") return [new TextRun({ text: `[${node.identifier}]`, ...estilo })];
      if ("value" in node) return node.value.split("\n").flatMap((line, i) => [
        ...(i ? [new TextRun({ break: 1 })] : []),
        new TextRun({ text: line, ...estilo, ...(node.type === "inlineCode" ? { font: "Courier New" } : {}) }),
      ]);
      return [];
    });
  }
  const listas: import("docx").NumberingDefinition[] = [];
  let listId = 0;
  function blocks(nodes: RootContent[]): (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] {
    return nodes.flatMap((node): (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] => {
      if (node.type === "paragraph") return [new Paragraph({ children: inline(node.children), spacing: { after: 160 } })];
      if (node.type === "heading") {
        const headings = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
        return [new Paragraph({ heading: headings[node.depth - 1] ?? HeadingLevel.HEADING_1, children: inline(node.children) })];
      }
      if (node.type === "list") {
        const reference = `lista-${++listId}`;
        listas.push({ reference, levels: [{ level: 0, format: node.ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET, text: node.ordered ? "%1." : "•", start: node.start ?? 1, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] });
        return node.children.flatMap(item => item.children.flatMap((child, i) => child.type === "paragraph"
          ? [new Paragraph({ children: [...(item.checked === null || item.checked === undefined ? [] : [new TextRun(item.checked ? "[x] " : "[ ] ")]), ...inline(child.children)], ...(i === 0 ? { numbering: { reference, level: 0 } } : { indent: { left: 720 } }), spacing: { after: 100 } })]
          : blocks([child])));
      }
      if (node.type === "table") {
        const count = Math.max(1, ...node.children.map(row => row.children.length));
        const widths = Array.from({ length: count }, (_, i) => Math.floor(9026 / count) + (i === count - 1 ? 9026 % count : 0));
        return [new Table({ width: { size: 9026, type: WidthType.DXA }, columnWidths: widths, rows: node.children.map((row, rowIndex) => new TableRow({ tableHeader: rowIndex === 0, children: Array.from({ length: count }, (_, i) => new TableCell({ width: { size: widths[i] ?? 0, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 120, right: 120 }, ...(rowIndex === 0 ? { shading: { fill: "E8EFF3", type: ShadingType.CLEAR } } : {}), children: [new Paragraph({ children: inline(row.children[i]?.children ?? [], { bold: rowIndex === 0 }) })] })) })) })];
      }
      if (node.type === "blockquote") return blocks(node.children);
      if (node.type === "code" || node.type === "html") return node.value.split("\n").map(line => new Paragraph({ children: [new TextRun({ text: line, ...(node.type === "code" ? { font: "Courier New" } : {}) })] }));
      if (node.type === "thematicBreak") return [new Paragraph({ border: { bottom: { style: word.BorderStyle.SINGLE, size: 4, color: "CCCCCC" } } })];
      if (node.type === "footnoteDefinition") return blocks(node.children);
      return [];
    });
  }
  const children = blocks(tree.children);
  const doc = new Document({
    creator: "Guardião Auxiliar BRR", title: "Relatório executivo de risco de glosa da BRR",
    styles: { default: { document: { run: { font: "Arial", size: 22 } } }, paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 32, bold: true, color: "172333" }, paragraph: { spacing: { before: 240, after: 180 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 28, bold: true, color: "172333" }, paragraph: { spacing: { before: 200, after: 140 }, outlineLevel: 1 } },
    ] },
    numbering: { config: listas },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } }, children }],
  });
  return Packer.toBlob(doc);
}

export function baixarRelatorioDocx(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `risco-glosa-${nome.replace(/[^\p{L}\p{N}_-]+/gu, "_") || "relatorio"}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}