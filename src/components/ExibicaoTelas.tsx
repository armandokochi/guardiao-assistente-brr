import type { ReactNode } from "react";
import { Link, useHydrated, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lerExibicaoTelas } from "@/lib/exibicao-telas.functions";
import { telaOcultaAtual } from "@/lib/exibicao-telas";

export const CHAVE_EXIBICAO = ["exibicao-telas"] as const;

/**
 * Escolha da equipe; enquanto carrega, se falhar ou durante a hidratação, nada é ocultado
 * (ocultar é só exibição, e a primeira renderização precisa ser igual à do servidor).
 */
export function useExibicaoTelas() {
  const ler = useServerFn(lerExibicaoTelas);
  const hidratado = useHydrated();
  const consulta = useQuery({ queryKey: CHAVE_EXIBICAO, queryFn: () => ler(), retry: false, staleTime: 60_000 });
  return { consulta, passosOcultos: hidratado ? consulta.data?.passosOcultos ?? [] : [], ocultas: hidratado ? consulta.data?.ocultas ?? [] : [] };
}

/** Mostra aviso no lugar de uma tela oculta aberta pelo endereço ou por um botão interno. */
export function PortaoTelaOculta({ children }: { children: ReactNode }) {
  const { ocultas } = useExibicaoTelas();
  const { caminho, secao } = useRouterState({ select: (st) => { const v = (st.location.search as Record<string, unknown>)["secao"]; return { caminho: st.location.pathname, secao: typeof v === "string" ? v : undefined }; } });
  const oculta = telaOcultaAtual(caminho, secao, ocultas);
  if (!oculta) return <>{children}</>;
  return (
    <section aria-labelledby="tela-oculta-titulo" className="workspace-page">
      <div className="work-panel mx-auto max-w-xl text-center">
        <EyeOff className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
        <h1 id="tela-oculta-titulo" className="mt-3 text-lg font-semibold">Esta tela está oculta</h1>
        <p className="mt-2 text-sm text-muted-foreground">A tela “{oculta.label}” foi ocultada para toda a equipe em Exibição de telas.</p>
        <p className="mt-2 text-xs text-muted-foreground">Ocultar não desliga o que a tela faz: regras, críticas, processamentos, entregas e documentos continuam valendo.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button asChild><Link to="/">Voltar ao Painel</Link></Button>
          {caminho === "/entregas" ? (
            <Button asChild variant="outline"><Link to="/exibicao-telas">Exibição de telas</Link></Button>
          ) : (
            <Button asChild variant="outline"><Link to="/entregas">Abrir Entregas Aneel</Link></Button>
          )}
        </div>
      </div>
    </section>
  );
}
