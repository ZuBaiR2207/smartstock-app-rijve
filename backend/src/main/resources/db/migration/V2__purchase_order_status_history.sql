-- R17 audit trail: every purchase-order status change records who made it and when.
-- Kept as its own append-only table so the order row stays small and the history survives.

CREATE TABLE purchase_order_status_history (
  id          BIGSERIAL PRIMARY KEY,
  po_id       BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  from_status VARCHAR(25),
  to_status   VARCHAR(25) NOT NULL,
  actor_id    BIGINT REFERENCES users(id),
  note        VARCHAR(255),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_history_from_status CHECK (from_status IS NULL OR from_status IN
    ('DRAFT','PENDING_APPROVAL','APPROVED','SENT','PARTIALLY_RECEIVED','RECEIVED','CANCELLED')),
  CONSTRAINT chk_history_to_status CHECK (to_status IN
    ('DRAFT','PENDING_APPROVAL','APPROVED','SENT','PARTIALLY_RECEIVED','RECEIVED','CANCELLED'))
);

CREATE INDEX idx_po_history_po ON purchase_order_status_history (po_id, id);

-- Orders that already exist get their current state recorded so the trail is complete.
INSERT INTO purchase_order_status_history (po_id, from_status, to_status, actor_id, note, created_at)
SELECT id, NULL, status, created_by, 'Backfilled from the order''s status when history was added',
       updated_at
FROM purchase_orders;
