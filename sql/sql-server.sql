-- Execute no banco de demonstração com nível de compatibilidade 130 ou superior.
CREATE TABLE dbo.reconciliation_payments (
    payment_id INT IDENTITY(1,1) PRIMARY KEY,
    order_id INT NOT NULL,
    amount_cents INT NOT NULL CHECK (amount_cents >= 0)
);

CREATE INDEX ix_reconciliation_payment_order ON dbo.reconciliation_payments(order_id);

CREATE TABLE dbo.reconciliation_runs (
    id UNIQUEIDENTIFIER PRIMARY KEY,
    ran_at DATETIME2 NOT NULL,
    date_from DATE NOT NULL,
    date_to DATE NOT NULL,
    matched INT NOT NULL,
    missing INT NOT NULL,
    divergent INT NOT NULL,
    details NVARCHAR(MAX) NOT NULL CHECK (ISJSON(details) = 1),
    CHECK (date_from <= date_to)
);

INSERT INTO dbo.reconciliation_payments (order_id, amount_cents)
VALUES (1041, 248900), (1042, 130000), (1044, 45100), (1045, 30000), (1045, 32200);
