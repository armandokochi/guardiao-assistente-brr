import { Fragment, useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { GRUPOS_MENU, grupoDe, itemAtivo, migalhas } from "@/lib/navegacao";
import { filtrarMenu } from "@/lib/exibicao-telas";
import { useExibicaoTelas } from "@/components/ExibicaoTelas";

function useLocalAtual() {
  return useRouterState({ select: (s) => ({ caminho: s.location.pathname, secao: typeof (s.location.search as Record<string, unknown>)["secao"] === "string" ? ((s.location.search as Record<string, unknown>)["secao"] as string) : undefined }) });
}

/** Menu lateral em grupos recolhíveis; no menu recolhido cada ícone tem dica com o nome (mouse e teclado). */
export function MenuLateral({ recolhido, aoNavegar }: { recolhido: boolean; aoNavegar: () => void }) {
  const { caminho, secao } = useLocalAtual();
  const { ocultas } = useExibicaoTelas();
  const grupos = filtrarMenu(GRUPOS_MENU, ocultas);
  const ativo = grupoDe(caminho, secao)?.id;
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() => Object.fromEntries(GRUPOS_MENU.map((g) => [g.id, true])));
  useEffect(() => { if (ativo) setAbertos((a) => (a[ativo] ? a : { ...a, [ativo]: true })); }, [ativo]);
  return (
    <TooltipProvider delayDuration={200}>
      <nav aria-label="Menu principal" className="flex-1 space-y-1 overflow-y-auto p-2">
        {grupos.map((g) => {
          const aberto = recolhido || abertos[g.id];
          const idLista = `menu-grupo-${g.id}`;
          return (
            <div key={g.id} className="pb-1">
              <button type="button" aria-expanded={aberto} aria-controls={idLista} onClick={() => setAbertos({ ...abertos, [g.id]: !abertos[g.id] })}
                className={`flex w-full items-center gap-2 rounded-md px-3 pb-1.5 pt-4 text-[10px] font-semibold uppercase text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring ${recolhido ? "md:hidden" : ""}`}>
                <g.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-left">{g.label}</span>
                <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${aberto ? "" : "-rotate-90"}`} aria-hidden />
              </button>
              {recolhido && <div className="mx-3 my-2 hidden border-t border-sidebar-border md:block" aria-hidden />}
              <ul id={idLista} className={`space-y-0.5 ${aberto ? "" : "hidden"}`}>
                {g.itens.map((i) => {
                  const atual = itemAtivo(i, caminho, secao);
                  const link = (
                    <Link to={i.to} search={i.search as never} onClick={aoNavegar} aria-label={i.label} aria-current={atual ? "page" : undefined}
                      className={`flex min-h-10 items-center gap-3 rounded-md px-3 py-2.5 text-xs font-medium transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${recolhido ? "md:justify-center md:px-0" : ""} ${atual ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""}`}>
                      <i.icon className="h-4 w-4 shrink-0" aria-hidden />
                      <span className={recolhido ? "md:hidden" : ""}>{i.label}</span>
                    </Link>
                  );
                  return (
                    <li key={`${i.to}-${i.label}`}>
                      {recolhido ? <Tooltip><TooltipTrigger asChild>{link}</TooltipTrigger><TooltipContent side="right">{g.label} · {i.label}</TooltipContent></Tooltip> : link}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </TooltipProvider>
  );
}

/** Breadcrumb da tela atual (não aparece no Painel). */
export function Migalhas() {
  const { caminho, secao } = useLocalAtual();
  const itens = migalhas(caminho, secao);
  if (!itens.length) return null;
  return (
    <Breadcrumb className="mb-4">
      <BreadcrumbList>
        {itens.map((m, k) => (
          <Fragment key={k}>
            {k > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {k === itens.length - 1 ? <BreadcrumbPage>{m.label}</BreadcrumbPage> : m.to ? <BreadcrumbLink asChild><Link to={m.to} search={m.search as never}>{m.label}</Link></BreadcrumbLink> : <span>{m.label}</span>}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
