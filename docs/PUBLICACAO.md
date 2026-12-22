# Publicação

## Antes

1. Defina a empresa responsável e preencha "Quem trata os dados" em `apps/mobile/src/app/privacidade.tsx`.
2. Verifique se o nome "MEI Fácil" está livre no INPI e nas lojas. É provisório.
3. Troque `br.com.meifacil.app` em `apps/mobile/app.json` se não for dono do domínio. Depois da primeira publicação ele não muda.
4. Peça a revisão contábil e jurídica listada em [LIMITES.md](LIMITES.md).
5. Publique a API com HTTPS, PostgreSQL com backup e cópia segura de `CHAVE_DADOS`. Modelo em `apps/api/.env.example`.
6. Cadastre as tabelas de 2027 ([TABELAS-LEGAIS.md](TABELAS-LEGAIS.md)).

## Gerar os apps

Precisa de conta Expo. Dentro de `apps/mobile`:

```powershell
npx eas-cli@latest init
npx eas-cli@latest env:create --name EXPO_PUBLIC_API_URL --value https://api.seudominio.com.br --environment production --visibility plaintext
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform all
```

O `init` grava o `projectId`, exigido pelas notificações. Android também precisa das credenciais do Firebase (FCM) no EAS.

## Testar em aparelho

- Cadastro, login, bloqueio por biometria ao voltar ao app
- Anexar, abrir e compartilhar PDF
- Notificação com o app fechado abrindo a tela certa
- Letra grande do sistema, TalkBack e VoiceOver
- Celular pequeno, tablet e rotação
- Sem internet e com internet lenta

## Lojas

| Item | Google Play | App Store |
| --- | --- | --- |
| Conta | Play Console | Apple Developer |
| Teste prévio | Contas pessoais novas exigem teste fechado; veja a regra atual no Console | TestFlight |
| Dados | Formulário "Segurança dos dados" | "Privacidade do app" |
| Exclusão de conta | No app e por página na web | No app |
| Acesso do revisor | Conta de teste, em "Já usei em outro celular", "Minha conta tem senha" | Igual |

Dados a declarar: nome, e-mail, telefone, endereço, CPF e CNPJ, dados financeiros, arquivos e, com empregado, dados de saúde pelo motivo de afastamento. Finalidade: funcionamento do app. Sem publicidade nem venda.

As lojas cobram clareza de apps ligados a serviços do governo. Deixe na descrição que o app é privado, sem vínculo oficial, e aponte as fontes (gov.br).

**Descrição curta:** Prazos, DAS, declaração anual e folha do empregado do MEI, passo a passo.

## Cobrança

`COBRANCA_ATIVA=false` libera tudo. A base de planos e do período de teste existe, mas não há compra integrada. Para vender no app, integre Google Play Billing e a compra da Apple.

## Ligar a atualização automática com a Receita

1. Tenha um e-CNPJ A1 (arquivo `.pfx`) da empresa que vai contratar.
2. Contrate em https://loja.serpro.gov.br/integracontador. As chaves aparecem na Área do Cliente.
3. Crie ou edite `apps/api/.env`. Nunca envie esse arquivo nem o certificado a ninguém:

```
INTEGRA_CONSUMER_KEY=
INTEGRA_CONSUMER_SECRET=
INTEGRA_CERT_PFX=C:/caminho/certificado.pfx
INTEGRA_CERT_SENHA=
INTEGRA_CNPJ=
INTEGRA_DIAS=7
```

4. Rode `npm run receita:testar`. Ele mostra o que respondeu, sem exibir dados. As consultas são cobradas.
5. Reinicie a API, abra o app e toque em "Autorizar e receber código". Sem SMTP, o código aparece no terminal da API.
6. Se o MEI não for a empresa contratante, ele cadastra no e-CAC a procuração para o CNPJ contratante. Os códigos estão em `docs/LIMITES.md`.
