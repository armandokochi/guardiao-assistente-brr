import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Send, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Cabecalho, Markdown } from "@/components/Markdown";
import { chatAssistenteIA } from "@/lib/ai.functions";
import { useRegras } from "@/lib/store";
import { SeletorDocumentos } from "@/components/SeletorDocumentos";

export const Route = createFileRoute("/assistente")({
  head: () => ({
    meta: [
      { title: "Assistente | Guardião Auxiliar BRR" },
      { name: "description", content: "Assistente de IA fundamentado nas regras internas da BRR, com referências e indicação de pendências." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Assistente | Guardião Auxiliar BRR" },
      { property: "og:description", content: "Respostas sobre BRR com referências às regras cadastradas e ressalvas para informações insuficientes." },
    ],
  }),
  component: Assistente,
});

type Msg = { role: "user" | "assistant"; content: string };

function Assistente() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [regras] = useRegras();
  const [documentos, setDocumentos] = useState<string[]>([]);
  const chat = useServerFn(chatAssistenteIA);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!carregando) ref.current?.focus();
  }, [carregando]);

  async function enviar() {
    if (!texto.trim() || carregando) return;
    const pergunta = texto.trim();
    const novas = [...msgs, { role: "user" as const, content: pergunta }];
    setMsgs(novas);
    setTexto("");
    setCarregando(true);
    try {
      const r = await chat({ data: { mensagens: novas.slice(-30), regras, documentos } });
      setMsgs([...novas, { role: "assistant", content: r.texto }]);
    } catch (e) {
      setMsgs(msgs);
      setTexto(pergunta);
      toast.error(e instanceof Error ? e.message : "Erro no assistente");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="workspace-page flex min-h-[calc(100dvh-8rem)] flex-col">
      <Cabecalho titulo="Assistente de dúvidas" subtitulo="Pergunte sobre BRR, MCPSE, obras em curso, unitização e riscos de glosa." />
      <Card className="min-h-64 flex-1 space-y-4 overflow-y-auto p-5">
        {msgs.length === 0 && <p className="text-sm text-muted-foreground">Ex.: "Quais os principais motivos de glosa em obras em curso?"</p>}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto max-w-[80%] break-words rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">{m.content}</div>
          ) : (
            <div key={i} className="flex min-w-0 gap-3">
              <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-primary" />
              <Markdown>{m.content}</Markdown>
            </div>
          ),
        )}
        {carregando && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Pensando…</div>}
      </Card>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <SeletorDocumentos selecionados={documentos} onChange={setDocumentos} />
        <Textarea
          ref={ref}
          value={texto}
          disabled={carregando}
          aria-label="Pergunta ao assistente"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              enviar();
            }
          }}
          placeholder="Digite sua pergunta…"
          className="min-h-12 flex-1"
        />
        <Button onClick={enviar} disabled={carregando || !texto.trim()} aria-label="Enviar"><Send className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}
