import { avisarErro } from "@/lib/erros-ui";
import { createFileRoute, useLoaderData } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MessageSquarePlus, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Cabecalho } from "@/components/Markdown";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { chatAssistenteIA } from "@/lib/ai.functions";
import { useRegras } from "@/lib/store";
import { SeletorDocumentos } from "@/components/SeletorDocumentos";
import { obterConversa, novoChat, salvarDocumentosConversa } from "@/lib/conversa.functions";
import { mensagemTexto, type Conversa, type MensagemConversa } from "@/lib/conversa";

export const Route = createFileRoute("/assistente")({
  head: () => ({
    meta: [
      { title: "Assistente | Guardião Auxiliar BRR" },
      {
        name: "description",
        content:
          "Assistente de IA fundamentado nas regras internas da BRR, com referências e indicação de pendências.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Assistente | Guardião Auxiliar BRR" },
      {
        property: "og:description",
        content:
          "Respostas sobre BRR com referências às regras cadastradas e ressalvas para informações insuficientes.",
      },
    ],
  }),
  component: Assistente,
});

function Assistente() {
  const qc = useQueryClient();
  const user = useLoaderData({ from: "__root__" });
  const chaveConversa = ["assistente-conversa", user?.userId];
  const obter = useServerFn(obterConversa);
  const reiniciar = useServerFn(novoChat);
  const selecionar = useServerFn(salvarDocumentosConversa);
  const historico = useQuery({
    queryKey: chaveConversa,
    queryFn: () => obter(),
    retry: false,
    refetchOnMount: "always",
    refetchInterval: (q) => (q.state.data?.pendente ? 3000 : false),
  });
  const conversa = historico.data;
  const [otimista, setOtimista] = useState<MensagemConversa | null>(null);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [regras] = useRegras();
  const chat = useServerFn(chatAssistenteIA);
  const ref = useRef<HTMLTextAreaElement>(null);
  const receber = (c: Conversa) => qc.setQueryData(chaveConversa, c);
  const falha = (e: Error) => {
    avisarErro(e.message);
    void historico.refetch();
  };
  const mDocumentos = useMutation({
    mutationFn: async (documentos: string[]) => {
      if (!conversa) throw new Error("Aguarde o histórico carregar.");
      return selecionar({
        data: { geracao: conversa.geracao, revisao: conversa.revisao, documentos },
      });
    },
    onSuccess: receber,
    onError: falha,
  });
  const mNovo = useMutation({
    mutationFn: async () => {
      if (!conversa) throw new Error("Aguarde o histórico carregar.");
      return reiniciar({ data: { geracao: conversa.geracao, revisao: conversa.revisao } });
    },
    onSuccess: (c) => {
      receber(c);
      setTexto("");
      setOtimista(null);
      ref.current?.focus();
    },
    onError: falha,
  });
  const ocupado =
    carregando || Boolean(conversa?.pendente) || mDocumentos.isPending || mNovo.isPending;
  const bloqueado = ocupado || !conversa || historico.isError || historico.isFetching;
  const msgs = [
    ...(conversa?.mensagens ?? []),
    ...(otimista && !conversa?.mensagens.some((m) => m.id === otimista.id) ? [otimista] : []),
  ];

  useEffect(() => {
    if (!bloqueado) ref.current?.focus();
  }, [bloqueado]);

  async function enviar() {
    if (!texto.trim() || bloqueado || !conversa) return;
    const pergunta = texto.trim();
    const requestId = crypto.randomUUID();
    setOtimista(mensagemTexto(requestId, "user", pergunta));
    setTexto("");
    setCarregando(true);
    try {
      const r = await chat({
        data: {
          geracao: conversa.geracao,
          revisao: conversa.revisao,
          requestId,
          pergunta,
          regras,
          documentos: conversa.documentos,
        },
      });
      receber(r.conversa);
      if (r.conversa.erro) avisarErro(r.conversa.erro);
    } catch (e) {
      setTexto(pergunta);
      avisarErro(e instanceof Error ? e.message : "Erro no assistente");
      await historico.refetch();
    } finally {
      setOtimista(null);
      setCarregando(false);
    }
  }

  return (
    <div className="workspace-page flex h-[calc(100dvh-12rem)] min-h-[32rem] flex-col">
      <Cabecalho
        titulo="Assistente de dúvidas"
        subtitulo="Pergunte sobre BRR, MCPSE, obras em curso, unitização e riscos de glosa."
      />
      <div className="mb-3 flex shrink-0 justify-end">
        <Button
          variant="outline"
          disabled={
            !conversa || historico.isError || carregando || mNovo.isPending || mDocumentos.isPending
          }
          onClick={() => {
            if (
              confirm(
                "Iniciar novo chat? O histórico desta conversa será apagado. Os documentos cadastrados e selecionados serão mantidos.",
              )
            )
              mNovo.mutate();
          }}
        >
          <MessageSquarePlus className="h-4 w-4" /> Novo chat
        </Button>
      </div>
      {historico.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Carregando conversa…
        </p>
      )}
      {historico.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          <p>{historico.error.message}</p>
          <Button variant="outline" onClick={() => historico.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {conversa?.erro && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {conversa.erro}
        </p>
      )}
      <Conversation
        className="min-h-0 flex-1 rounded-md border bg-background"
        key={conversa?.geracao}
      >
        <ConversationContent className="gap-4 p-5">
          {conversa && msgs.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Ex.: "Quais os principais motivos de glosa em obras em curso?"
            </p>
          )}
          {msgs.map((m) => (
            <Message key={m.id} from={m.role}>
              <div className="flex min-w-0 gap-3">
                {m.role === "assistant" && (
                  <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-primary" />
                )}
                <MessageContent
                  className={
                    m.role === "user"
                      ? "break-words group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground"
                      : "min-w-0 break-words"
                  }
                >
                  {m.parts.map((p, i) =>
                    m.role === "assistant" ? (
                      <MessageResponse key={i}>{p.text}</MessageResponse>
                    ) : (
                      <span key={i} className="whitespace-pre-wrap">
                        {p.text}
                      </span>
                    ),
                  )}
                </MessageContent>
              </div>
            </Message>
          ))}
          {(carregando || conversa?.pendente) && (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />{" "}
              {carregando
                ? "Pensando…"
                : "Resposta em andamento. A pergunta está salva; não a reenvie."}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton aria-label="Ir para a última mensagem" />
      </Conversation>
      <PromptInput className="mt-4 shrink-0" onSubmit={() => enviar()}>
        <PromptInputTextarea
          ref={ref}
          value={texto}
          disabled={bloqueado}
          aria-label="Pergunta ao assistente"
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Digite sua pergunta…"
          className="min-h-16"
        />
        <PromptInputFooter>
          <fieldset disabled={bloqueado} className="min-w-0">
            <SeletorDocumentos
              processo="assistente"
              selecionados={conversa?.documentos ?? []}
              onChange={(ids) => mDocumentos.mutate(ids)}
            />
          </fieldset>
          <PromptInputSubmit
            status={carregando || conversa?.pendente ? "submitted" : "ready"}
            disabled={bloqueado || !texto.trim()}
            aria-label="Enviar"
          />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}
