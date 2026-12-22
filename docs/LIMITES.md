# Limites

## Como cada operação acontece

| Operação | Hoje | Com Integra Contador contratado |
| --- | --- | --- |
| Gerar DAS | Portal PGMEI, com CNPJ copiado | Direta |
| CCMEI | Portal da Receita | Direta |
| Dados e situação do CNPJ | Dados abertos da Receita, atualizados cerca de uma vez por mês | Consulta direta |
| Pagamentos de DAS, dívida ativa, parcelamentos, situação fiscal | Portal | Automático, sem anexo |
| Declarações já enviadas | Portal, com recibo anexado | O app mostra se falta alguma, pelo relatório fiscal. Recibo e valores continuam no portal |
| Enviar a declaração anual | Preparada aqui, enviada no portal | Igual: o serviço da DASN no Serpro está em construção |
| Pedir parcelamento ou restituição | Portal; acompanhamento aqui | Igual |
| Demais serviços da aba MEI e funções do eSocial | Portal, a partir de "Todos os serviços" | Igual |
| Admissão, férias, afastamento, desligamento | Preparados aqui, registrados no eSocial | Igual |
| Fechamento da folha | Conferido aqui, encerrado no eSocial | Igual |
| Guia DAE | eSocial | Igual |

O módulo simplificado do eSocial não aceita procuração e não mostra eventos enviados por Web Service. Por isso o app não envia eventos: misturar os dois caminhos geraria guia errada.

## Login gov.br

O app não pode usar o login gov.br como conta própria: a integração é exclusiva de órgãos públicos. A pessoa entra no gov.br dentro do portal, no navegador seguro que o app abre. O app não lê a senha nem o que aparece no portal.

Pelo mesmo motivo, o app não descobre os CNPJs de um CPF. Cada CNPJ é informado uma vez. Quem tem mais de um escolhe ao entrar e troca pelo topo do Início ou em Mais.

## Atualização automática com a Receita

Depende do Integra Contador, do Serpro, contratado por quem opera o app, com e-CNPJ. É pago por consulta. Passos em `docs/PUBLICACAO.md`.

- Roda ao autorizar, ao abrir o app e em segundo plano, a cada 7 dias (`INTEGRA_DIAS`). "Atualizar agora" aceita um pedido por hora.
- O app abre com qualquer CNPJ, então os dados fiscais exigem prova do titular: código no e-mail que consta na Receita e CPF igual ao do CCMEI. Sem e-mail na Receita, não há liberação.
- Um DAS é confirmado quando tipo, mês e valor batem. Sem pagamento algum, fica em aberto 5 dias após o vencimento. Com pagamento de valor estranho, o app não conclui.
- "Sem pendência na Receita" quer dizer que o relatório oficial não aponta falta da declaração. Não é o recibo.
- MEI diferente do contratante precisa dar procuração no e-CAC: 00004 (pagamentos), 00002 (situação fiscal), 00134, 00133, 00152, 10012, 00209 e 10035 (parcelamentos).
- O eSocial não entra: folha e DAE continuam no portal.

## Dados públicos do MEI

BrasilAPI e Minha Receita escondem rua, número, telefone e e-mail de MEI. O app completa com CNPJá e CNPJ.ws e, para a rua, com o CEP. As consultas gratuitas têm limite por minuto (3 na CNPJ.ws), contado para o servidor inteiro. Antes de publicar, confira os termos de uso das duas e contrate um plano. O que não vier, a pessoa preenche.

## Entrada sem cadastro

A pessoa digita o CNPJ e entra, sem e-mail nem senha. O app não confirma que ela é dona do CNPJ: mostra só dados públicos e o que ela mesma lançar. O acesso fica preso ao aparelho.

- Perder, trocar ou formatar o celular sem ter cadastrado e-mail de recuperação significa perder o acesso.
- O bloqueio do celular liga sozinho na primeira entrada, se o aparelho tiver um. Sem bloqueio de tela, quem pegar o celular abre o app.
- Dados sem e-mail são apagados cerca de um ano após o último uso.
- O e-mail de recuperação depende de SMTP configurado. Sem ele, o código só aparece no terminal da API.

## Catálogo de serviços

`apps/api/src/servicos.ts` repete os 43 serviços da aba MEI do portal da Receita, lidos em 22/12/2026, e 17 funções do eSocial Simplificado. O governo muda endereços sem aviso: revise a lista a cada versão. Para o eSocial, o app mostra o caminho no menu, porque não há link direto por função. Os destinos que exigem login não foram abertos com uma conta real.

## Ainda não testado

- Aparelho ou emulador Android e iOS: compilam, mas não foram executados
- Biometria (agora protege também baixar e apagar dados), notificação no aparelho, compartilhar PDF pelo celular
- PostgreSQL externo (os testes usam o PostgreSQL embutido)
- Integra Contador com credencial real. O formato foi conferido no ambiente de demonstração do Serpro (`npm run receita:demo`), que não tem exemplo de DAS pago nem de relatório com declaração em falta
- Assistente com IA: nunca chamado com chave real
- Envio de e-mail por SMTP
- Teste de invasão e teste de usabilidade com MEIs

## Precisa de revisão por contador antes de publicar

- Rescisão: guia do FGTS rescisório. O manual do eSocial cita GRRF e outras páginas citam FGTS Digital. O app pede para confirmar
- Tabela do IRRF 2026: conferir número a número com a página da Receita
- Média de horas extras em férias e 13º: a pessoa informa; o app não calcula
- Piso, adicional noturno e hora extra de convenção coletiva: o app usa os mínimos da CLT
- Encerramento antecipado de contrato com prazo: o app avisa e não calcula a indenização
- Textos do assistente e política de privacidade
- Feriados estaduais e municipais não entram no cálculo de prazos
