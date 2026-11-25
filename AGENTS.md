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

- Zernio webhook failures use allowlisted provider codes and fixed Portuguese messages with HTTP status; never forward provider response bodies, to protect connection credentials.
- Content routes define their own social metadata through the shared route metadata helper, so each area has an explicit title and description without exposing private content.
- Demonstration database tests apply the generated migration in isolated PGlite with minimal dependency fixtures; remixes lack earlier migration files, and production data must never be changed by tests.
- Screen demonstrations use authenticated admin-only functions, immutable company snapshots and separate persisted sessions from WhatsApp; reserve each turn before AI inference and never automatically replay unknown outcomes, to prevent real customer effects and duplicate generation.
- WhatsApp demonstrations intercept verified inbox events before ordinary contacts, reuse admin-only demo RPCs and the configured response model without tools or SDK retries, and renew the motor for pending demo reservations; this isolates customers and prevents ambiguous generation or send replay.

## Login

- O acesso é só e-mail e senha (Supabase Auth do Lovable Cloud), sem tabela de perfil nesta fase. As telas são as do onboarding da Nina, desenhadas no quadro de design: `/entrar` e `/criar-conta`, em `src/features/conta/`. Não crie outra tela de login (`/auth`) nem a pasta `src/routes/_authenticated/`.
- As rotas protegidas (`/onboarding` e `/app/*`) conferem a sessão no `beforeLoad` com `exigirSessao`, de `src/routes/-sessao.ts`. A rota `/` não tem tela: `redirecionarDaRaiz` manda para entrar, onboarding ou plataforma.
- Ouvintes de sessão: o `__root.tsx` avisa o roteador quando alguém entra ou sai, e a plataforma (`src/features/plataforma/Layout.tsx`) acompanha a troca de conta para o nome e o e-mail do topo. Não acrescente outro ouvinte sem necessidade.
- Toda mensagem de erro de login passa pelo tradutor `traduzirErroConta`, de `src/features/conta/erros.ts`: o backend responde em inglês e o usuário só vê português, com a indicação do campo a corrigir.
