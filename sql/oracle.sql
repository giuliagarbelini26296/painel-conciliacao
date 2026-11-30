-- Execute no schema de demonstração do Oracle.
CREATE TABLE reconciliation_orders (
    order_id NUMBER(10) PRIMARY KEY,
    order_date DATE NOT NULL,
    amount_cents NUMBER(10) NOT NULL CHECK (amount_cents >= 0)
);

CREATE INDEX ix_reconciliation_order_date ON reconciliation_orders (order_date);

INSERT ALL
    INTO reconciliation_orders VALUES (1041, DATE '2026-11-30', 248900)
    INTO reconciliation_orders VALUES (1042, DATE '2026-11-30', 137500)
    INTO reconciliation_orders VALUES (1043, DATE '2026-11-30', 32900)
    INTO reconciliation_orders VALUES (1044, DATE '2026-11-30', 45100)
    INTO reconciliation_orders VALUES (1045, DATE '2026-11-30', 62200)
    INTO reconciliation_orders VALUES (1046, DATE '2026-11-30', 18500)
SELECT 1 FROM dual;

COMMIT;
