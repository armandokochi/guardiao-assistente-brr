import { HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Definições curtas (rascunho para revisão da área de negócio). */
export const GLOSSARIO = {
  "DE": "Dados de origem: as planilhas extraídas dos sistemas legados que alimentam o quadro.",
  "PARA": "Destino: o quadro do layout oficial da Aneel que será preenchido.",
  "Extração": "Arquivo exportado de um sistema (xlsx, xls, xlsb, csv ou txt) usado como DE.",
  "Frente": "Parte de uma aba do layout com cabeçalho próprio; cada frente tem seu DE × PARA.",
  "TUC": "Tipo de Unidade de Cadastro, código do Manual de Controle Patrimonial do Setor Elétrico.",
  "ODI": "Ordem de Imobilização: a obra que acumula os custos até a unitização.",
  "NG/CA": "NG é a natureza do gasto (ex.: material, serviço); CA é o componente adicional associado.",
  "Natureza": "Código da natureza do lançamento contábil, convertido em NG/CA pela tabela de domínio.",
  "Premissa": "Regra ou linha ainda não validada pela área de negócio; aparece como \"Premissa (validar)\".",
  "Gabarito": "PARA esperado, preenchido manualmente, usado para medir o acerto célula a célula.",
} as const;
export type TermoGlossario = keyof typeof GLOSSARIO;

/** Botão "?" acessível por teclado que mostra a definição do termo. */
export function Glossario({ termo }: { termo: TermoGlossario }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`O que é ${termo}?`} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"><HelpCircle className="h-3.5 w-3.5" aria-hidden /></button>
      </PopoverTrigger>
      <PopoverContent className="w-72 text-xs" role="note"><p className="font-semibold">{termo}</p><p className="mt-1">{GLOSSARIO[termo]}</p></PopoverContent>
    </Popover>
  );
}
