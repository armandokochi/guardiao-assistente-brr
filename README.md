# Guardião Auxiliar BRR

Rotinas de apoio com IA para o **Guardião Informações BRR**, plataforma da Contabilidade Patrimonial que valida as extrações contábeis (Obras Encerradas/ODI, Obras em Curso, Incremental 6º Ciclo e AIS) das 9 distribuidoras, no modelo Aneel, para os laudos anuais, prévios e finais da área Regulatória (BRR, MCPSE, MCSE).

O objetivo é garantir qualidade e integridade dos dados, reduzir horas de trabalho manual e mitigar riscos de glosa.

- **Site publicado:** https://guardiao-assistente-brr.lovable.app (privado, só para quem está no workspace)
- **Editor:** https://lovable.dev/projects/83ac308c-516e-47c0-9ea7-fd0650d1ebf5

## Piloto

O projeto começa por uma etapa do processo, sugerida **Obras em Curso**. Depois de medir o ganho, ele será ampliado para os cerca de 38 a 40 relatórios que hoje não passam pelo Guardião.

| Pessoa | Papel |
|---|---|
| Mauro Celio Ferreira | Área de negócio |
| Gisele de Brito Ribeiro Barreiros | Área de negócio (autora das críticas e validações) |
| Willian Tomaz de Souza | Área de negócio |
| Luis Guilherme Guimarães Pereira Zanovello | Analista de desenvolvimento, responsável pelo sistema |
| Armando Shiguemi Kochi | Coordenador de desenvolvimento e Product Manager |

## Telas

| Tela | Função |
|---|---|
| **Painel** | Indicadores do piloto (distribuidoras, análises, regras e pendências), atalhos para as rotinas e últimas análises. |
| **Análise de planilhas** | Envio de Excel/CSV por tipo de extração e distribuidora. A IA aponta campos vazios, valores fora do padrão, duplicidades, o resultado de cada regra e os riscos de glosa. |
| **Formatação Aneel** | Padroniza cabeçalhos (maiúsculas, sem acento), datas (dd/mm/aaaa) e valores numéricos, e gera a planilha para download. O layout final depende do modelo oficial. |
| **Regras de negócio** | Os 65 itens de "Críticas e Validações" enviados pela Gisele, classificados como Crítica ou Conferência, com filtro e status Pendente. Itens incompletos são enviados à IA como "não verificáveis". É possível incluir, editar e excluir. |
| **Distribuidoras** | Cadastro com código (numérico e sem repetição), sigla e nome. Já vem com as 9 distribuidoras Energisa (códigos 1, 20, 27, 190, 191, 193, 218, 226 e 229). |
| **Documentos contábeis** | Cadastro de leis, resoluções, manuais e planilhas de referência (PDF, Word, Excel, CSV, texto), guardados no Lovable Cloud. Busca versões mais novas em sites oficiais (lista editável), mostra onde buscou e só substitui com **Aceitar**; a versão anterior fica no histórico. |
| **Assistente** | Chat com IA fundamentado nas regras cadastradas e nos documentos escolhidos, citando códigos e sinalizando pendências e informações insuficientes. |
| **Risco de glosa** | Relatório executivo por distribuidora, gerado pela IA a partir das análises salvas, com plano de ação. |

O visual segue o padrão do **Smart Cash Flow (oficial)**: menu lateral claro, barra superior branca, azul-petróleo e grafite, com a fonte IBM Plex Sans. Todos os textos estão em português.

### Assistente fundamentado nas regras

- Usa um LLM com **context grounding**: o catálogo completo atual é enviado junto com cada pergunta, incluindo alterações e regras próprias, sem restaurar regras excluídas. Não há banco vetorial, treinamento próprio ou agente autônomo.
- As instruções exigem códigos exatos das regras pertinentes, distinção entre orientação geral e regra interna, e reconhecimento de informações insuficientes.
- Regras pendentes são identificadas como **Não verificável**; regras provisórias são sinalizadas. O assistente não deve completar critérios ausentes nem inventar referências normativas.
- O servidor valida a estrutura do catálogo e da conversa antes da chamada. As últimas 30 mensagens são usadas como histórico; catálogos excessivos são rejeitados, não cortados silenciosamente.
- A conversa completa e os documentos selecionados ficam no **Lovable Cloud por usuário** e são recuperados ao atualizar, sair da tela ou acessar em outro navegador/computador. Somente as últimas 30 mensagens entram no contexto da IA; mensagens antigas continuam no histórico.
- **Novo chat** reinicia a conversa após confirmação, sem excluir documentos cadastrados ou desfazer a seleção. Não existe lista de conversas anteriores nesta versão.
- A pergunta é salva antes da chamada à IA e a resposta depois da conclusão. Falhas preservam a pergunta, sem repetir automaticamente chamadas. Se a resposta ficar em andamento após uma interrupção, não reenvie automaticamente: pode ter ocorrido consumo de créditos; atualize para conferir o resultado ou inicie Novo chat conscientemente.
- Atualizações simultâneas de abas são recusadas quando a versão mudou, evitando sobrescrever mensagens. Falhas na leitura do histórico bloqueiam o envio e o reinício até a recuperação, em vez de substituir a conversa por uma lista vazia.
- **Limitações:** o catálogo vem do navegador e não constitui uma base normativa oficial. Citações e instruções reduzem, mas não eliminam, erros do modelo. Não há garantia automática de correção ou validação contábil; a revisão humana é obrigatória.

### Documentos como base de conhecimento (RAG)

- No Assistente e na Análise de planilhas, o botão **Documentos** escolhe quais documentos entram na pergunta.
- Se o total escolhido couber no limite (300 mil caracteres), os documentos vão **inteiros**. Acima disso, vão os trechos mais relevantes (busca por significado), e a IA avisa que leu só trechos.
- A busca de versões usa o Firecrawl, restrita aos domínios oficiais informados. A IA apenas sugere; a troca depende do aceite do usuário.
- PDFs digitalizados como imagem não têm texto legível e não podem ser usados.

## Acesso

- **Site publicado:** privado. Só abre para membros do workspace conectados ao Lovable; a identidade é conferida pelo próprio Lovable.
- **IA:** toda chamada confere novamente a identidade Lovable no servidor.
- **Desenvolvimento local:** as telas abrem sem login somente com `npm run dev` em `localhost`, `127.0.0.1` ou `[::1]`. O cabeçalho mostra "Usuário local", que não é uma conta nem uma sessão autenticada. As funções de IA (análise, assistente e relatórios) continuam exigindo identidade Lovable válida.

## Executar localmente (VS Code)

É preciso ter Node.js e npm ([instalação com nvm](https://github.com/nvm-sh/nvm#installing-and-updating)).

```sh
git clone <url-do-repositorio>
cd <pasta-do-repositorio>
npm i
npm run dev
```

Abra o endereço `http://localhost:<porta>` indicado pelo Vite. Use `npm run dev`, e não `npm run preview`.

Cadastros, leitura e formatação de planilhas funcionam localmente. Os dados ficam no navegador desse endereço.

## Dados e privacidade

- Os **documentos contábeis** ficam no Lovable Cloud, compartilhados pela equipe; só o servidor do app os acessa, após conferir a identidade Lovable. Permanecem cadastrados ao mudar de tela, atualizar ou iniciar Novo chat; saem da base somente por exclusão explícita. Substituições oficiais continuam dependendo de aceite e preservam a versão anterior.
- Regras, distribuidoras e histórico de análises ficam no **navegador de cada usuário** (localStorage). Cada pessoa tem a própria cópia.
- Leitura, formatação e exportação das planilhas acontecem no navegador. O arquivo não sai do computador; só um resumo estatístico e uma amostra são enviados à IA.
- No assistente, o catálogo atual de regras e as últimas mensagens da conversa são enviados à IA. O histórico completo é privado por usuário no Cloud, protegido pela identidade Lovable e por políticas de acesso; não integra o histórico de análises. A execução local sem identidade abre as telas, mas não pode ler ou salvar conversas no Cloud.
- As atualizações do catálogo de regras são versionadas: trocam apenas os exemplos antigos e preservam as regras criadas ou excluídas pelo usuário.

## Tecnologia

- TanStack Start (React 19, Vite 7), Tailwind CSS v4 e componentes shadcn/ui.
- IA pelo Lovable AI Gateway (`@lovable.dev/ai-gateway`), executada só no servidor.
- `xlsx` para Excel/CSV; `react-markdown` + `remark-gfm` para exibir as respostas da IA.

### Organização

| Caminho | Conteúdo |
|---|---|
| `src/routes/` | Telas (`index`, `analise`, `formatacao`, `regras`, `distribuidoras`, `assistente`, `relatorios`) e layout geral (`__root.tsx`). |
| `src/lib/ai.server.ts` / `ai.functions.ts` | Chamada à IA e funções de análise, chat e relatório, com verificação de usuário. |
| `src/lib/assistente.ts` | Validação dos dados, serialização do catálogo e instruções de fundamentação do assistente. |
| `src/lib/conversa.ts`, `conversa.server.ts`, `conversa.functions.ts` | Histórico contínuo por usuário, gravação com controle de versão e reinício explícito, sem cliente privilegiado. |
| `src/components/ai-elements/` | Controles de conversa, mensagens e entrada de perguntas. |
| `src/lib/planilha.ts` | Leitura, resumo, formatação Aneel e download de planilhas. |
| `src/lib/store.ts` | Regras (65 itens), distribuidoras, histórico e migrações no navegador. |
| `src/lib/session.ts`, `auth.server.ts`, `identity-jwt.ts`, `local-access.ts` | Identidade Lovable e liberação local de telas. |
| `src/styles.css` | Cores e estilos compartilhados. |
| `AGENTS.md` | Decisões técnicas do projeto. |

## Testes

```sh
npx vitest run
```

Cobrem a formatação de planilhas, o catálogo e a migração de regras, a validação das distribuidoras, as condições do acesso local e o contexto/validação do assistente. Os testes de contexto não comprovam a qualidade de respostas reais do LLM.

## Pendências

- Respostas da Gisele: a lista tem 65 itens, e não os 54 + 19 = 73 esperados; algumas descrições estão incompletas.
- Modelo oficial da Aneel para o layout final da formatação.
- Logotipo oficial para o menu.
- Histórico e cadastros compartilhados entre a equipe (futuro, no Lovable Cloud).
- Amostra real de planilha de Obras em Curso para validar o piloto.
