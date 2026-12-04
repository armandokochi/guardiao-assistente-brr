import * as XLSX from "xlsx";

/** Extrai todo o texto do arquivo no navegador (PDF, Word, Excel/CSV, texto). */
export async function extrairTexto(file: File): Promise<string> {
  const nome = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (nome.endsWith(".pdf")) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    return text.map((t, i) => `[Página ${i + 1}]\n${t}`).join("\n\n");
  }
  if (nome.endsWith(".docx")) {
    const mammoth = await import("mammoth/mammoth.browser");
    const r = await mammoth.extractRawText({ arrayBuffer: buf });
    return r.value;
  }
  if (/\.(xlsx|xls|xlsb|csv)$/.test(nome)) {
    const wb = XLSX.read(buf);
    return wb.SheetNames.map((n) => `[Planilha ${n}]\n${XLSX.utils.sheet_to_csv(wb.Sheets[n]!)}`).join("\n\n");
  }
  return new TextDecoder().decode(buf);
}

export async function paraBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
