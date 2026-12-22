# Arquitetura e segurança

```
App (Expo) ── HTTPS ── API (Fastify) ── PostgreSQL
                          ├── regras (cálculos puros, testáveis)
                          ├── BrasilAPI / Minha Receita / CNPJá / CNPJ.ws (dados públicos do CNPJ)
                          ├── Integra Contador / Serpro (opcional)
                          ├── Claude API (opcional)
                          └── Expo Push e SMTP
```

A API não guarda estado em memória além do limite de requisições, então pode rodar em várias instâncias. Nesse caso, mova o limite de requisições para um armazenamento compartilhado e deixe a rotina de lembretes (`rodarLembretes`, a cada 6 horas) em uma só.

## Decisões que valem manter

- **Cálculo sem tabela é recusado.** Se não houver tabela legal para o mês, a API responde 422 em vez de usar a do ano anterior.
- **Pago informado não é pago confirmado.** São campos distintos. A confirmação exige extrato oficial anexado ou retorno da integração (`sincronizacao.ts`). O app não verifica a autenticidade do arquivo anexado.
- **Folha não fecha duas vezes** e não fecha se houver evento pendente ou envio por outro sistema. A folha confirmada guarda os valores daquele momento; só reabrindo ela muda.
- **O app nunca transmite** declaração nem evento do eSocial. Ele prepara, abre o portal e registra o recibo.
- **Conferência no PGMEI** marcada como "sem débito" aparece como informação da pessoa usuária, sem data nem valor inventados.
- **Cancelar o plano não bloqueia** nada que já foi gerado.

## Dados pessoais

| Medida | Como |
| --- | --- |
| Cifra | AES-256-GCM por registro para cadastro, folha, declarações, conversas e arquivos |
| Busca por CPF e CNPJ | Índice HMAC, sem o número em texto aberto |
| Entrada | Só com o CNPJ. A conta nasce sem e-mail e sem senha, presa ao token do aparelho |
| Recuperação | E-mail opcional, confirmado por código de 6 números, 15 minutos e 5 tentativas |
| Senha | Só em contas antigas e de teste: scrypt com sal |
| Sessão | Token opaco, revogável, renovado a cada uso: 30 dias, ou 365 sem e-mail. No celular fica no cofre do sistema |
| Acesso | Toda rota confere se a empresa é da conta autenticada |
| Rastro | Tabela `auditoria`, sem dados pessoais no detalhe |
| LGPD | Exportar, excluir, consentimento separado para IA, política no app |
| Senha gov.br | Nunca pedida. O portal abre no navegador do sistema |

Na versão web o token fica no armazenamento do navegador. A web serve para desenvolvimento; para produção na web, troque por cookie `HttpOnly`.

Ficam sem cifra na aplicação, e dependem da cifra de disco do banco: nome e e-mail da conta, datas, competências, valores e situações de DAS, valor da DAE, restituições, parcelamentos e nomes dos arquivos.
