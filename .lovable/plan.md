# Adaptação visual — padrão Smart Cash Flow (oficial)

## Referência
Os quatro prints enviados serão a referência visual. A adaptação será aplicada ao **Guardião Auxiliar BRR**, mantendo seu nome, suas rotinas e o acesso interno atual.

## O que será alterado
- **Menu lateral claro:** fundo cinza suave, ícones discretos, grupos de rotinas e cadastros, item selecionado em azul-petróleo suave e opção de recolher o menu.
- **Barra superior branca:** identificação do usuário conectado, com separação discreta da área de conteúdo. Não serão criados alertas ou saída de conta fictícios.
- **Cores:** azul-petróleo nos botões e destaques, grafite nos títulos, cinza nas informações secundárias, verde para indicadores positivos e âmbar para atenção. Valores aproximados dos prints: azul `#287F9C`, fundo `#F8F9FA`, menu `#F4F4F6`, títulos `#172333`, bordas `#E2E5E9`.
- **Tipografia:** IBM Plex Sans em títulos e textos, removendo os títulos serifados atuais para aproximar a aparência dos prints; a fonte exata do Smart Cash Flow não pode ser confirmada pelas imagens.
- **Painel:** substituir o destaque em degradê por saudação e indicadores separados, com blocos brancos, bordas finas e cantos discretos. Usar somente números já disponíveis, sem dados financeiros ou gráficos inventados.
- **Telas de trabalho:** uniformizar títulos, espaçamentos, campos, botões, resultados e tabelas; cabeçalhos de tabela cinza e linhas compactas. As regras passarão a ser apresentadas em tabela, preservando adicionar e excluir.
- **Telas menores:** adaptar menu e conteúdo sem cortar campos ou ações.

Os prints serão usados somente como referência, não como imagens dentro da ferramenta. Logotipos da Energisa não serão recriados a partir das capturas; para usar a marca oficial será necessário receber o arquivo original.

## Arquivos previstos e descrição
| Arquivo | Alteração |
|---|---|
| `src/styles.css` | Cores, fontes, bordas e estilos compartilhados. |
| `src/routes/__root.tsx` | Menu claro recolhível, barra superior e disposição geral. |
| `src/routes/index.tsx` | Saudação, indicadores e apresentação das últimas análises. |
| `src/components/Markdown.tsx` | Padronização dos títulos e resultados. |
| `src/components/Selecao.tsx` | Ajuste visual e largura dos seletores. |
| `src/routes/analise.tsx` | Apresentação dos campos, indicadores e resultado da análise. |
| `src/routes/formatacao.tsx` | Apresentação do envio, download e tabela de prévia. |
| `src/routes/regras.tsx` | Apresentação do cadastro e listagem em tabela. |
| `src/routes/assistente.tsx` | Ajuste da área de conversa e envio ao novo layout. |
| `src/routes/relatorios.tsx` | Apresentação da seleção e do relatório. |
| `roadmap.md` | Checklist da execução e verificação. |
| `AGENTS.md` | Registrar a organização visual compartilhada, se houver mudança estrutural. |
| Memória do projeto | Registrar os prints oficiais como nova referência visual aprovada. |

## O que permanece igual
Login Lovable, chamadas de IA, leitura e exportação de planilhas, regras de validação e armazenamento atual. Nenhuma integração ou nova regra de negócio será adicionada.

## Detalhes técnicos e verificação
- Usar as cores como tokens semânticos no CSS global e manter os controles existentes do projeto.
- Manter os títulos e descrições próprios de cada página e completar os metadados de compartilhamento nas seis páginas.
- Verificar a navegação, o recolhimento do menu, a apresentação das tabelas e a formatação/download de uma planilha de teste.
- Executar os testes existentes afetados e verificar as telas em tamanhos de computador e celular; se não houver sessão interna disponível, informar a limitação sem alterar o acesso.

## Aprovação
Ao aprovar, você autoriza a adaptação visual acima nos arquivos listados. Ao concluir, será apresentada a relação dos arquivos efetivamente alterados.