-- SmartStock V1: core schema + stretch tables
-- Money: NUMERIC(12,2). Quantities: NUMERIC(12,3) (kg, packs, pieces).

CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('OWNER','MANAGER','STAFF')),
  active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id   BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE suppliers (
  id         BIGSERIAL PRIMARY KEY,
  name       VARCHAR(150) NOT NULL,
  phone      VARCHAR(40),
  email      VARCHAR(150),
  address    VARCHAR(255),
  active     BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE items (
  id            BIGSERIAL PRIMARY KEY,
  sku           VARCHAR(60)  NOT NULL UNIQUE,
  name_en       VARCHAR(200) NOT NULL,
  name_ms       VARCHAR(200),
  unit          VARCHAR(20)  NOT NULL,
  category_id   BIGINT REFERENCES categories(id),
  perishable    BOOLEAN      NOT NULL DEFAULT FALSE,
  quantity      NUMERIC(12,3) NOT NULL DEFAULT 0,
  safety_stock  NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (safety_stock >= 0),
  target_level  NUMERIC(12,3) CHECK (target_level IS NULL OR target_level >= 0),
  review_days   INT          NOT NULL DEFAULT 7 CHECK (review_days > 0),
  active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  version       BIGINT       NOT NULL DEFAULT 0,
  CONSTRAINT items_qty_non_negative CHECK (quantity >= 0)
);
CREATE INDEX idx_items_name_en ON items (lower(name_en));
CREATE INDEX idx_items_name_ms ON items (lower(name_ms));
CREATE INDEX idx_items_category ON items (category_id);

CREATE TABLE supplier_items (
  id             BIGSERIAL PRIMARY KEY,
  supplier_id    BIGINT NOT NULL REFERENCES suppliers(id),
  item_id        BIGINT NOT NULL REFERENCES items(id),
  unit_price     NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  lead_time_days INT           NOT NULL DEFAULT 1 CHECK (lead_time_days >= 0),
  pack_size      NUMERIC(12,3) NOT NULL DEFAULT 1 CHECK (pack_size > 0),
  min_order_qty  NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (min_order_qty >= 0),
  preferred      BOOLEAN       NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_supplier_item UNIQUE (supplier_id, item_id)
);

CREATE TABLE purchase_orders (
  id           BIGSERIAL PRIMARY KEY,
  po_number    VARCHAR(30) NOT NULL UNIQUE,
  supplier_id  BIGINT NOT NULL REFERENCES suppliers(id),
  status       VARCHAR(25) NOT NULL DEFAULT 'DRAFT' CHECK (status IN
    ('DRAFT','PENDING_APPROVAL','APPROVED','SENT','PARTIALLY_RECEIVED','RECEIVED','CANCELLED')),
  expected_date DATE,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  notes        VARCHAR(500),
  created_by   BIGINT NOT NULL REFERENCES users(id),
  approved_by  BIGINT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_po_status ON purchase_orders (status);

CREATE TABLE po_items (
  id           BIGSERIAL PRIMARY KEY,
  po_id        BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  item_id      BIGINT NOT NULL REFERENCES items(id),
  qty_ordered  NUMERIC(12,3) NOT NULL CHECK (qty_ordered > 0),
  qty_received NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  unit_price   NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX idx_po_items_po ON po_items (po_id);

CREATE TABLE stock_movements (
  id             BIGSERIAL PRIMARY KEY,
  item_id        BIGINT NOT NULL REFERENCES items(id),
  type           VARCHAR(10) NOT NULL CHECK (type IN ('IN','USAGE','WASTE','ADJUST')),
  quantity       NUMERIC(12,3) NOT NULL CHECK (quantity <> 0),
  quantity_after NUMERIC(12,3) NOT NULL CHECK (quantity_after >= 0),
  reason_code    VARCHAR(30),
  note           VARCHAR(255),
  expiry_date    DATE,
  po_item_id     BIGINT REFERENCES po_items(id),
  user_id        BIGINT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_reason_required CHECK (type NOT IN ('WASTE','ADJUST') OR reason_code IS NOT NULL)
);
CREATE INDEX idx_movements_item_date ON stock_movements (item_id, created_at DESC);
CREATE INDEX idx_movements_type_date ON stock_movements (type, created_at DESC);

-- R3: movements are permanent. Block UPDATE and DELETE at database level.
CREATE FUNCTION forbid_movement_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements rows are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_movements_immutable
  BEFORE UPDATE OR DELETE ON stock_movements
  FOR EACH ROW EXECUTE FUNCTION forbid_movement_change();

-- Stretch: forecasting support
CREATE TABLE daily_usage (
  id         BIGSERIAL PRIMARY KEY,
  item_id    BIGINT NOT NULL REFERENCES items(id),
  usage_date DATE   NOT NULL,
  usage_qty  NUMERIC(12,3) NOT NULL CHECK (usage_qty >= 0),
  weekday    SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  CONSTRAINT uq_daily_usage UNIQUE (item_id, usage_date)
);

CREATE TABLE forecast_evaluations (
  id          BIGSERIAL PRIMARY KEY,
  item_id     BIGINT NOT NULL REFERENCES items(id),
  method      VARCHAR(20) NOT NULL,
  mae         NUMERIC(12,4),
  mape        NUMERIC(8,4),
  period_from DATE NOT NULL,
  period_to   DATE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Single-row settings
CREATE TABLE settings (
  id                  SMALLINT PRIMARY KEY CHECK (id = 1),
  approval_threshold  NUMERIC(12,2) NOT NULL DEFAULT 500.00,
  forecast_days       INT NOT NULL DEFAULT 7 CHECK (forecast_days > 0),
  default_safety_days INT NOT NULL DEFAULT 2 CHECK (default_safety_days >= 0)
);
INSERT INTO settings (id) VALUES (1);
