# MEI Fácil

App para MEI (Android, iOS e web), restrito ao SIMEI e ao eSocial Simplificado do MEI com empregado.

| Pasta | O que é |
| --- | --- |
| `packages/regras` | Regras fiscais e trabalhistas, sem dependências, com tabelas legais por vigência |
| `apps/api` | API REST (Fastify, PostgreSQL) |
| `apps/mobile` | App (Expo, React Native) |
| `docs` | Arquitetura, limites, atualização de tabelas e publicação |

## Rodar no computador

Requer Node 22.18 ou mais novo. Não precisa instalar banco: sem `DATABASE_URL`, a API usa um PostgreSQL embutido em `apps/api/dados`.

```powershell
npm install
npm --prefix apps/mobile install
npm run seed
npm run api
npm run app
```

Rode `npm run seed` só com a API parada, porque as duas usam o mesmo banco local. `npm run api` e `npm run app` ficam em terminais separados. O app abre em http://localhost:8081.

Para testar com uma empresa real, abra o app, digite o CNPJ e toque em "Entrar". Não há cadastro. Sem SMTP, o código do e-mail de recuperação aparece no terminal da API. A empresa fica gravada só no banco local.

Contas fictícias (em "Já usei em outro celular", "Minha conta tem senha"), senha `demonstracao-2026`:

- `ana@demo.meifacil.test`: sem empregado
- `bruno@demo.meifacil.test`: com empregado e um segundo CNPJ

Para usar no celular, rode a API com `HOST=0.0.0.0`, inicie o app com `npx expo start` em `apps/mobile` e abra em um build de desenvolvimento na mesma rede.

## Testes

```powershell
npm test
npm run typecheck
```

## Assistente com IA (opcional)

Defina `ANTHROPIC_API_KEY` no ambiente da API. Sem ela, o assistente responde só com os textos revisados de `apps/api/src/conhecimento.ts`. O modelo padrão, `claude-opus-5-6`, exige retenção de dados por 30 dias no provedor.

## Leia antes de publicar

- [Limites e o que ainda não foi testado](docs/LIMITES.md)
- [Atualização das tabelas de 2027](docs/TABELAS-LEGAIS.md)
- [Publicação nas lojas](docs/PUBLICACAO.md)
- [Arquitetura e segurança](docs/ARQUITETURA.md)
