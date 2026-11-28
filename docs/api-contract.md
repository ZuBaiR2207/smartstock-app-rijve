# Frozen API contract

Source of truth: the Java controllers and DTO records in `backend/src/main/java/com/smartstock/smartstock_api`
and the consumer types in `frontend/src/api/types.ts`. This document is generated from
the code, not from the migration assessment; where the two disagree, the code wins.

The React app is finished. **Every path, status code and JSON field name below must stay
identical in the Node port.** Anything not listed here is free to change.

- Base path: `/api` for business routes, `/actuator/health` for the health probe.
- Auth: `Authorization: Bearer <JWT>`. `AUTH` below means any valid token.
- Roles are enforced on the server. `OWNER, MANAGER` means either role is accepted.
- Numeric money/quantity fields are JSON **numbers** (Jackson writes `BigDecimal` as a
  number). The port must keep them numbers on the wire, computed as decimals internally.

## Route table

46 routes. The assessment said 43; `refresh`, `change-password` and `/{id}/history` were
added to the Spring app after it was written.

| # | Method | Path | Access | Success | Request body / query |
|---|---|---|---|---|---|
| 1 | POST | `/api/auth/login` | public | 200 | `{email, password}` |
| 2 | POST | `/api/auth/refresh` | AUTH | 200 | – |
| 3 | POST | `/api/auth/change-password` | AUTH | 204 | `{currentPassword, newPassword}` |
| 4 | GET | `/api/auth/me` | AUTH | 200 | – |
| 5 | GET | `/api/items` | AUTH | 200 | `q`, `active=true`, `page=0`, `size=20` (clamped 1..100) |
| 6 | GET | `/api/items/{id}` | AUTH | 200 | – |
| 7 | POST | `/api/items` | OWNER, MANAGER | 201 | `CreateItemRequest` |
| 8 | PUT | `/api/items/{id}` | OWNER, MANAGER | 200 | `UpdateItemRequest` (no quantity) |
| 9 | POST | `/api/items/import` | OWNER, MANAGER | 200 | multipart, part name `file` |
| 10 | DELETE | `/api/items/{id}` | OWNER, MANAGER | 204 | soft delete |
| 11 | GET | `/api/categories` | AUTH | 200 | – |
| 12 | POST | `/api/categories` | OWNER, MANAGER | 201 | `{name}` |
| 13 | POST | `/api/stock-movements` | AUTH | 201 | `{itemId, type, quantity, reasonCode, note, expiryDate}` |
| 14 | GET | `/api/stock-movements` | AUTH | 200 | `itemId`, `type`, `mine=false`, `limit=50` (1..200) |
| 15 | POST | `/api/stock-counts` | OWNER, MANAGER | 201 | `{itemId, countedQuantity, reasonCode, note}` |
| 16 | GET | `/api/suppliers` | AUTH | 200 | – |
| 17 | POST | `/api/suppliers` | OWNER, MANAGER | 201 | `{name, phone, email, address}` |
| 18 | PUT | `/api/suppliers/{id}` | OWNER, MANAGER | 200 | same as create |
| 19 | DELETE | `/api/suppliers/{id}` | OWNER, MANAGER | 204 | soft delete |
| 20 | GET | `/api/supplier-items` | AUTH | 200 | optional `itemId` |
| 21 | POST | `/api/supplier-items` | OWNER, MANAGER | 201 | `{supplierId, itemId, unitPrice, leadTimeDays, packSize, minOrderQty, preferred}` |
| 22 | PUT | `/api/supplier-items/{id}` | OWNER, MANAGER | 200 | same as create |
| 23 | GET | `/api/reports/summary` | AUTH | 200 | – |
| 24 | GET | `/api/reports/waste` | AUTH | 200 | `from`, `to` (ISO dates; default month start → today, KL) |
| 25 | GET | `/api/reports/expiring` | AUTH | 200 | next 3 days |
| 26 | GET | `/api/reports/forecast-evaluation` | AUTH | 200 | – |
| 27 | POST | `/api/reports/forecast-evaluation` | OWNER, MANAGER | 200 | – |
| 28 | GET | `/api/settings` | AUTH | 200 | – |
| 29 | PUT | `/api/settings` | OWNER | 200 | `{approvalThreshold, forecastDays, defaultSafetyDays}` |
| 30 | GET | `/api/users` | OWNER | 200 | – |
| 31 | POST | `/api/users` | OWNER | 201 | `{name, email, password, role}` |
| 32 | PATCH | `/api/users/{id}` | OWNER | 200 | `{role?, active?}` |
| 33 | GET | `/api/reorder` | OWNER, MANAGER | 200 | only `suggestedQuantity > 0` |
| 34 | GET | `/api/reorder/overview` | AUTH | 200 | every active item |
| 35 | GET | `/api/purchase-orders` | AUTH | 200 | optional `status` |
| 36 | GET | `/api/purchase-orders/{id}` | AUTH | 200 | – |
| 37 | GET | `/api/purchase-orders/{id}/history` | AUTH | 200 | – |
| 38 | POST | `/api/purchase-orders` | OWNER, MANAGER | 201 | `{supplierId, expectedDate, notes, lines:[{itemId, quantity}]}` |
| 39 | POST | `/api/purchase-orders/from-suggestions` | OWNER, MANAGER | 201 | `{itemIds:[...]}` |
| 40 | POST | `/api/purchase-orders/auto-draft` | OWNER, MANAGER | 200 | – |
| 41 | POST | `/api/purchase-orders/{id}/submit` | OWNER, MANAGER | 200 | – |
| 42 | POST | `/api/purchase-orders/{id}/approve` | OWNER | 200 | – |
| 43 | POST | `/api/purchase-orders/{id}/reject` | OWNER | 200 | – |
| 44 | POST | `/api/purchase-orders/{id}/send` | OWNER, MANAGER | 200 | – |
| 45 | POST | `/api/purchase-orders/{id}/cancel` | OWNER, MANAGER | 200 | – |
| 46 | POST | `/api/purchase-orders/{id}/receive` | AUTH | 200 | `{lines:[{poItemId, quantity, expiryDate}]}` |

Health: `GET /actuator/health` is public and must stay. The Node port also answers
`GET /health`, `/actuator/health/liveness` and `/actuator/health/readiness`.

## Response shapes

### Auth

```jsonc
// POST /api/auth/login and /refresh
{ "token": "eyJ...", "expiresIn": 3600 }          // expiresIn is seconds

// GET /api/auth/me
{ "id": 1, "name": "Owner", "email": "owner@smartstock.local", "role": "OWNER" }
```

`role` is `OWNER | MANAGER | STAFF`.

### Items

```jsonc
// GET /api/items — note "items", not "content"
{
  "items": [ Item ],
  "page": 0, "size": 20, "totalElements": 42, "totalPages": 3
}

// Item
{
  "id": 1, "sku": "RICE-01", "nameEn": "Rice", "nameMs": "Beras",
  "unit": "kg", "categoryId": 2, "categoryName": "Dry goods",
  "perishable": false, "quantity": 12.5, "safetyStock": 5,
  "targetLevel": null, "reviewDays": 7, "active": true
}
```

`CreateItemRequest` / `UpdateItemRequest` take the same fields minus `id`, `categoryName`,
`quantity` and `active`. `perishable` and `reviewDays` default when omitted.

```jsonc
// POST /api/items/import
{ "imported": 12, "errors": [ { "line": 4, "message": "..." } ] }
```

CSV header is exactly `sku,name_en,name_ms,unit,category,perishable,safety_stock,target_level,review_days`.
A bad header is a 409; per-row problems come back in `errors` with a 200.

### Stock

```jsonc
// POST /api/stock-movements, /api/stock-counts, and each GET /api/stock-movements row
{
  "id": 9, "itemId": 1, "itemNameEn": "Rice", "itemNameMs": "Beras", "unit": "kg",
  "type": "USAGE", "quantity": 2.5, "quantityBefore": 12.5, "quantityAfter": 10,
  "reasonCode": null, "note": null, "expiryDate": null,
  "userId": 1, "userName": "Owner", "createdAt": "2026-11-28T09:00:00Z"
}
```

`type` is `IN | USAGE | WASTE | ADJUST`. The public endpoint rejects `ADJUST`; counts are
the only way to adjust.

### Suppliers

```jsonc
{ "id": 1, "name": "Fresh Co", "phone": null, "email": null, "address": null, "active": true }

{
  "id": 1, "supplierId": 1, "supplierName": "Fresh Co",
  "itemId": 4, "itemNameEn": "Tomato", "unit": "kg",
  "unitPrice": 3.5, "leadTimeDays": 2, "packSize": 1,
  "minOrderQty": 0, "preferred": true
}
```

### Reorder

```jsonc
// GET /api/reorder
{
  "itemId": 4, "sku": "TOM-01", "nameEn": "Tomato", "nameMs": "Tomato", "unit": "kg",
  "quantity": 2, "safetyStock": 3, "targetLevel": null,
  "averageDailyUsage": 1.25, "reorderPoint": 5.5, "usageDays": 7, "enoughData": true,
  "suggestedQuantity": 4, "supplierId": 1, "supplierName": "Fresh Co",
  "unitPrice": 3.5, "leadTimeDays": 2, "packSize": 1, "onOrder": 0, "hasSupplier": true
}

// GET /api/reorder/overview
{
  "itemId": 4, "averageDailyUsage": 1.25, "reorderPoint": 5.5, "onOrder": 0,
  "suggestedQuantity": 4, "enoughData": true,
  "nextExpiry": "2026-12-02", "expiringSoon": false
}
```

### Purchase orders

```jsonc
{
  "id": 7, "poNumber": "PO-2026-0007", "supplierId": 1, "supplierName": "Fresh Co",
  "status": "PENDING_APPROVAL", "expectedDate": "2026-12-01",
  "totalAmount": 42.5, "notes": null,
  "createdByName": "Owner", "approvedByName": null,
  "createdAt": "2026-11-28T09:00:00Z",
  "items": [
    {
      "id": 11, "itemId": 4, "nameEn": "Tomato", "nameMs": "Tomato", "unit": "kg",
      "perishable": true, "qtyOrdered": 10, "qtyReceived": 0,
      "unitPrice": 3.5, "lineTotal": 35
    }
  ]
}

// POST /{id}/receive
{ "order": PurchaseOrder, "warnings": ["Over-received Tomato: 12 of 10"] }

// POST /from-suggestions
{ "orders": [PurchaseOrder], "skippedItems": ["Tomato: no supplier"] }

// POST /auto-draft
{ "drafted": [PurchaseOrder], "skipped": ["..."] }

// GET /{id}/history
{ "id": 3, "fromStatus": "DRAFT", "toStatus": "PENDING_APPROVAL",
  "actorName": "Owner", "note": null, "createdAt": "2026-11-28T09:00:00Z" }
```

### Reports and settings

```jsonc
// GET /api/reports/summary
{
  "stockValue": 1200.5, "wasteQtyThisMonth": 4.25, "wasteValueThisMonth": 18.9,
  "lowStockCount": 2, "pendingApprovalCount": 1, "openOrderCount": 3,
  "expiringSoonCount": 1,
  "lowStock": [
    { "itemId": 4, "sku": "TOM-01", "nameEn": "Tomato", "unit": "kg",
      "quantity": 2, "safetyStock": 3 }
  ],
  "wasteByReason": [ { "reasonCode": "SPOILED", "quantity": 4.25 } ]
}

// GET /api/reports/waste
{
  "from": "2026-11-01", "to": "2026-11-28", "totalQty": 4.25, "totalValue": 18.9,
  "byReason": [ { "reasonCode": "SPOILED", "quantity": 4.25 } ],
  "byDay": [ { "date": "2026-11-20", "quantity": 2, "value": 7 } ]
}

// GET /api/reports/expiring
{ "itemId": 4, "nameEn": "Tomato", "nameMs": "Tomato", "unit": "kg",
  "quantity": 2, "expiryDate": "2026-11-30" }

// GET /api/reports/forecast-evaluation
{ "itemId": 4, "itemName": "Tomato", "method": "MOVING_AVERAGE",
  "mae": 0.42, "mape": 12.5, "periodFrom": "2026-11-01", "periodTo": "2026-11-28" }

// GET /api/settings
{ "approvalThreshold": 500, "forecastDays": 7, "defaultSafetyDays": 2 }

// GET /api/users
{ "id": 1, "name": "Owner", "email": "owner@smartstock.local",
  "role": "OWNER", "active": true, "createdAt": "2026-11-01T08:00:00Z" }
```

`mape` may be `null` (division by zero when actual usage is zero).

## Error envelope

Every non-2xx response is this JSON shape — never an HTML error page:

```jsonc
{
  "status": 409,
  "error": "Conflict",
  "message": "Not enough stock: 2.5 kg left",
  "path": "/api/stock-movements",
  "timestamp": "2026-11-28T09:00:00.123Z",
  "requestId": "0f8e...",           // present when the request-id filter ran
  "fields": { "sku": "must not be blank" }   // validation failures only
}
```

| Status | When | Notes |
|---|---|---|
| 400 | validation or business rule | `message` is rendered verbatim by the UI |
| 401 | missing/expired token, bad credentials | message is `Authentication required` for token problems, `Invalid email or password` for a failed sign-in |
| 403 | wrong role | `You do not have permission to access this resource` |
| 404 | unknown id | message includes the id |
| 409 | duplicate SKU, illegal transition, insufficient stock, inactive item | message says what is left / what is allowed |
| 423 | account locked after failed sign-ins | message says how many minutes remain |
| 500 | anything unhandled | generic message, stack only in the log |

`X-Request-Id` is echoed on every response and exposed through CORS.

## Behaviour that is contract, not implementation detail

1. **Stock is mutable only through movements.** The service locks the item row
   (`SELECT ... FOR UPDATE`), validates the reason and perishable-expiry rules, computes
   `quantityAfter`, and refuses a negative result with the remaining quantity in the message.
2. **Stock counts** take the counted quantity; the delta is derived. A zero delta is a 400.
3. **Reorder maths**: average daily usage over `forecast_days`; reorder point =
   `average × lead_time + safety_stock`; target = `average × (lead_time + review_days) +
   safety_stock` unless `target_level` is set; then round up to `pack_size` and
   `min_order_qty`. `enoughData` needs a full window of `daily_usage` rows.
4. **PO numbers** are `PO-YYYY-####`, assigned after insert (a temporary `TMP-<uuid12>`
   satisfies the unique NOT NULL in between). Totals are recomputed from lines.
5. **Submit** self-approves at or below `settings.approval_threshold`, otherwise moves to
   `PENDING_APPROVAL` for an OWNER.
6. **Receiving** writes one movement per line, sorted by item id, and reports over-receipt
   as a warning, not an error.
7. **Dates** that represent a day are Kuala Lumpur dates; timestamps are instants.
8. **JWTs** are HS256, issuer `smartstock-api`, claims `sub` (user id as string), `role`,
   `name`, `jti`, 60-minute expiry. The Node port must verify tokens issued by the Spring
   app with the same `JWT_SECRET`.
9. **A valid token is not enough**: the user must still exist and be `active`, checked on
   every request.
