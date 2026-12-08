@AGENTS.md

# Padrão visual

Antes de criar ou mudar qualquer tela, leia `docs/DESIGN.md` (padrão Apple e minimalista do Marcon, decidido pelo dono). Siga as peças e regras de lá; telas fora do padrão são retrabalho.

- Design system único: cores só em `src/design/tokens.css` (app e extensão usam o mesmo arquivo). Peças só do kit listado em `docs/DESIGN.md` (`ui.tsx`, `ajustes.tsx`, `search-input.tsx`, `modal.tsx`; na extensão, as classes de `painel.css`). Proibido criar classe de input, wrapper de rótulo, cartão ou lista local. PR que toca tela ou `painel.css` confere 375 e 1280 (ou 372 e 52 na extensão), claro e escuro.

# Ambientes (Staging e produção)

Leia `docs/AMBIENTES.md` antes de mexer em deploy, migration, variável de ambiente ou banco.

- **Tudo é feito primeiro no Staging e depois passado à produção** (código, migration, configuração). Branch `staging` = projeto Vercel `marcon-staging` + Supabase `Marcon Staging`. Branch `main` = produção.
- Só fazer direto em produção se o dono pedir explicitamente. Nesse caso, levar a mesma mudança ao Staging logo depois, para os dois ficarem no mesmo nível.
- PRs de trabalho abrem contra `staging`. A produção recebe por PR de `staging` para `main`, depois de testado.
- Migration: `node scripts/run-migrations.mjs .env.staging` primeiro, produção depois, mesma ordem. Conferir o `ref` impresso (`odgvhqwqyxtnaxgqiynb` é o Staging, `ouvxsfebfegqcvwmdume` é a produção). Nunca criar objeto no banco sem migration.
- Nunca colocar chave ou URL de produção no `.env.staging` nem o contrário. Nunca colar senhas e chaves no chat.

# Revisão e autonomia

Leia `docs/REVISAO.md` (checklist e trava de risco) antes de abrir ou mergear PR e `docs/CONTINUIDADE.md` quando for tocar o projeto sem o dono por perto.

- Todo PR passa por `/revisar-marcon` (agente `revisor-marcon`) e pelo CI (lint, typecheck, build, risco).
- `npm run risco` classifica o PR. **ALTO** (banco, migration, dinheiro, plano, auth, segurança, WhatsApp, cron, dependências, env) nunca vai à produção sem o OK do dono. **BAIXO** (texto, visual) pode ir depois de testado no Staging.
- Tarefas vivem no Notion (área UseMarcon). Decisão de negócio no vault. Nada de TODO no repositório.
