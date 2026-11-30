# Painel de Conciliação

Projeto de portfólio para cruzar pedidos no Oracle Database e pagamentos no SQL Server. A API usa Node.js e NestJS. A interface usa React com Next.js (App Router), ícones Lucide e CSS responsivo. Os componentes usam HTML semântico, Grid para os indicadores, Flexbox para os controles e media queries para telas pequenas.

![Painel com os resultados da demonstração](preview.png)

## Rodar a demonstração

Com Node.js 22 ou superior, execute:

```sh
npm ci
npm start
```

Abra http://127.0.0.1:3017 e clique em **Executar conciliação**. A data de exemplo é **30/11/2026**. O resultado esperado é **3 conciliados, 2 sem pagamento e 1 divergente**. A taxa de conciliação é de 50%. Os indicadores filtram a tabela, a busca aceita o número do pedido e o CSV exporta as linhas visíveis. O pedido 1045 mostra a soma de dois pagamentos. O histórico de demonstração fica em `.data/runs.jsonl`.

Para recompilar apenas a interface, execute `npm run build`. O Next.js exporta os arquivos estáticos para `out/`, servidos pelo NestJS na mesma origem da API. Use `npm run serve` para iniciar o servidor com uma compilação já pronta.

## Conectar Oracle Database e SQL Server

1. Em um schema Oracle de desenvolvimento, execute [sql/oracle.sql](sql/oracle.sql).
2. Em um banco SQL Server de desenvolvimento, execute [sql/sql-server.sql](sql/sql-server.sql). As consultas usam `OPENJSON`, disponível com compatibilidade 130 ou superior.
3. Copie `.env.example` para `.env`, preencha as conexões e defina `DATA_MODE=database`. O driver Oracle usa o modo Thin. O driver SQL Server usa conexão criptografada e valida o certificado por padrão.
4. Reinicie o painel, selecione **30/11/2026** nos dois campos e execute a conciliação. Use as consultas abaixo para conferir as origens e o resultado persistido.

```sql
-- Oracle Database
SELECT order_id, order_date, amount_cents
FROM reconciliation_orders
ORDER BY order_id;

-- SQL Server
SELECT order_id, SUM(amount_cents) AS paid_cents
FROM dbo.reconciliation_payments
GROUP BY order_id
ORDER BY order_id;

SELECT TOP (10) ran_at, matched, missing, divergent
FROM dbo.reconciliation_runs
ORDER BY ran_at DESC;
```

A comparação usa centavos inteiros. O período seleciona a data dos pedidos no Oracle. O SQL Server retorna todos os pagamentos associados a esses pedidos, inclusive pagamentos parciais. A diferença exibida é o valor pago menos o valor do pedido.

## Validação com bancos reais

Em 30/11/2026, executei os scripts no Oracle Database Free 23.26.4 e no SQL Server 2022 Developer 16.0.4325.4, em contêineres locais de teste. A API leu os seis pedidos do Oracle e os cinco pagamentos do SQL Server e retornou três pedidos conciliados, dois sem pagamento e um divergente. Conferi os detalhes e o resumo persistidos em `dbo.reconciliation_runs`, a resposta de `GET /api/history` e um período sem pedidos. Todos os registros usados no teste eram fictícios.
