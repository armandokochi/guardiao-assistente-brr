import { useRef, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const CHAVE = "guardiao-ia-confirmada";
export const MENSAGEM_IA = "Esta ação consome créditos de IA e envia apenas uma amostra dos dados. Continuar?";

/** Confirmação obrigatória antes de qualquer chamada de IA, com opção de lembrar só nesta sessão do navegador. */
export function useConfirmarIA() {
  const [aberto, setAberto] = useState(false);
  const [detalhes, setDetalhes] = useState("");
  const [lembrar, setLembrar] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  function confirmar(resumo = ""): Promise<boolean> {
    if (typeof window !== "undefined" && window.sessionStorage.getItem(CHAVE) === "1") return Promise.resolve(true);
    return new Promise((r) => { resolver.current = r; setDetalhes(resumo); setLembrar(false); setAberto(true); });
  }
  function responder(ok: boolean) {
    if (ok && lembrar) { try { window.sessionStorage.setItem(CHAVE, "1"); } catch { /* sem armazenamento: pergunta de novo */ } }
    setAberto(false); resolver.current?.(ok); resolver.current = null;
  }
  const dialogo = (
    <AlertDialog open={aberto} onOpenChange={(v) => { if (!v) responder(false); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Usar a IA?</AlertDialogTitle>
          <AlertDialogDescription>{MENSAGEM_IA}{detalhes && <span className="mt-3 block">{detalhes}</span>}</AlertDialogDescription>
        </AlertDialogHeader>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} /> Lembrar minha escolha nesta sessão</label>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => responder(false)}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => responder(true)}>Continuar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { confirmar, dialogo };
}
