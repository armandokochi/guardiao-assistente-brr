import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-brr text-sm text-foreground">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}

export function Cabecalho({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-xl font-semibold text-foreground">{titulo}</h1>
      <p className="mt-1.5 text-xs text-muted-foreground">{subtitulo}</p>
    </header>
  );
}
