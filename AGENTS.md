<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# AGENTS.md

- Hosted access requires Lovable workspace identity; only the root UI session RPC may return a local placeholder in Vite development on exact loopback hostnames (`src/lib/local-access.ts`). AI/server authorization always re-checks the real `getSessionUser` — enables local UI work without opening hosted access or paid AI calls.
- AI calls go through `src/lib/ai.server.ts` (`@lovable.dev/ai-gateway`, streamed and collected server-side) and are exposed via `src/lib/ai.functions.ts` — keeps prompts/keys on the server.
- Assistant grounding uses the validated current browser rule snapshot and server-owned instructions in `src/lib/assistente.ts`, with no autonomous execution or normative-source claims — preserves user edits while making evidence and uncertainty explicit.
- Spreadsheet parsing, Aneel formatting and export run in the browser (`src/lib/planilha.ts`, `xlsx`) — files never leave the user's machine except the summary/sample sent to AI.
- Pilot stores rules and analysis history in browser localStorage (`src/lib/store.ts`); move to Lovable Cloud when shared history is needed.
- Rule catalog migrations are versioned in browser storage, replace only known seed examples and preserve custom entries and later deletions; extraction remains `tipo`, classification uses `categoria`, and pending rules carry a non-verifiable instruction in AI context.
- UI text is Portuguese (pt-BR).
- Shared application chrome belongs in the root route; visual tokens and shared workspace/table styles belong in `src/styles.css` — keeps all work pages consistent without changing domain logic.
