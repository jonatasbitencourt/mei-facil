# Atualizar tabelas legais

**Ação necessária em janeiro de 2027.** Em 22/12/2026 o decreto do salário mínimo de 2027 não havia sido publicado. O app recusa DAS e folha de 2027 até você cadastrar as tabelas oficiais. O DAS de dezembro de 2026, que vence em 20/01/2027, não é afetado.

| Tabela | Onde sai |
| --- | --- |
| `salarioMinimo` | Decreto do salário mínimo |
| `inssEmpregado` e `salarioFamilia` | Portaria Interministerial MPS/MF de janeiro |
| `irrf` | Receita Federal, tabelas do ano |

Já cadastrados para 2027: limites da LC 238/2026 (R$ 110.000 e 2 empregados) e CBS e IBS no DAS.

A API precisa estar rodando com `ADMIN_TOKEN` definido. Exemplo, com o valor a preencher:

```powershell
$corpo = @{ nome='salarioMinimo'; inicio='2027-01'; fim='2027-12'; fonte='Decreto nº ...'; url='https://www.planalto.gov.br/...'; dados=@{ valor=0 } } | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Put -Uri 'http://localhost:3333/v1/admin/tabelas' -Headers @{ 'x-admin-token'=$env:ADMIN_TOKEN } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($corpo))
```

`GET /v1/admin/tabelas` mostra as vigentes, com o formato de cada uma. Cadastros com vigência sobreposta são recusados.

Prazo prorrogado (calamidade, por exemplo) entra em `POST /v1/admin/prorrogacoes`, com `obrigacao` (`das`, `dae` ou `dasn`), `competencia`, `vencimento`, `uf` ou `municipio`, `fonte` e `url`.

O assistente usa textos próprios: revise `apps/api/src/conhecimento.ts` na mesma ocasião.
