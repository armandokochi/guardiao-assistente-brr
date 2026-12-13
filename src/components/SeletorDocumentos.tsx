import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { LibraryBig } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { documentosPadrao, type ProcessoDocumentos } from "@/lib/documentos-padrao";
import { listarDocumentos } from "@/lib/documentos.functions";

export function useDocumentos() {
  const listar = useServerFn(listarDocumentos);
  return useQuery({ queryKey: ["documentos"], queryFn: () => listar(), retry: false });
}

export function SeletorDocumentos({ selecionados, onChange, processo }: { selecionados: string[]; onChange: (ids: string[]) => void; processo?: ProcessoDocumentos }) {
  const { data = [], isError, isPending } = useDocumentos();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" type="button"><LibraryBig className="h-4 w-4" /> Documentos ({selecionados.length})</Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-2">
        <p className="text-sm font-medium">Documentos usados na resposta</p>
        {isError && <p className="text-xs text-destructive">Não foi possível carregar os documentos.</p>}
        {!isError && !data.length && <p className="text-xs text-muted-foreground">Nenhum documento. Cadastre em <Link to="/documentos" className="underline">Documentos contábeis</Link>.</p>}
        {processo && <div className="space-y-2 text-xs">
          <Button type="button" size="sm" variant="outline" disabled={isError || isPending} onClick={() => onChange(documentosPadrao(data, processo))}>Usar documentos padrão</Button>
          <Link to="/documentos-padrao" className="block text-primary underline">Configurar documentos padrão</Link>
        </div>}
        {data.length > 0 && (
          <div className="flex gap-2 text-xs">
            <button type="button" className="underline" onClick={() => onChange(data.map((d) => d.id))}>Todos</button>
            <button type="button" className="underline" onClick={() => onChange([])}>Nenhum</button>
          </div>
        )}
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {data.map((d) => (
            <label key={d.id} className="flex items-start gap-2 text-sm">
              <Checkbox checked={selecionados.includes(d.id)} onCheckedChange={(v) => onChange(v ? [...selecionados, d.id] : selecionados.filter((x) => x !== d.id))} />
              <span className="min-w-0"><span className="block truncate">{d.nome}</span><span className="text-xs text-muted-foreground">{d.tipo}{d.versao ? ` · v. ${d.versao}` : ""}</span></span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
