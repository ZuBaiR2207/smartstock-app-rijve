import { createRequire } from 'node:module';

const require = createRequire(
  'C:/Users/zjuba/OneDrive/Desktop/smartstock-starter/backend-node/package.json',
);
const { Client } = require('pg');
const { readFileSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { fileURLToPath } = require('node:url');

// Fall back to the repository .env so the script runs without hand-exported
// DB_* variables, like the server itself does.
if (!process.env.DB_HOST) {
  try {
    const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env');
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
      if (match && !line.trim().startsWith('#') && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].trim().replace(/^"(.*)"$/, '$1');
      }
    }
  } catch {
    // No .env; the caller must have exported everything.
  }
}

const base = (process.env.SMOKE_BASE_URL ?? 'http://localhost:18089').replace(/\/$/, '');
const email = process.env.SMOKE_EMAIL;
const password = process.env.SMOKE_PASSWORD;

let pass = 0;
let fail = 0;
function check(name, condition, detail) {
  if (condition) {
    pass++;
    console.log(`ok   ${name}`);
  } else {
    fail++;
    console.log(`FAIL ${name}${detail === undefined ? '' : ' -> ' + JSON.stringify(detail)}`);
  }
}

async function call(method, path, token, body) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + path, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, body: json, text };
}

const stamp = Date.now();
const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
const addDays = (date, days) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);

const login = await call('POST', '/api/auth/login', null, { email, password });
check('owner login 200', login.status === 200, login.body);
const token = login.body?.token;

const staffLogin = await call('POST', '/api/auth/login', null, {
  email: 'staff@smoke.local',
  password: 'StaffPass123!',
});
check('staff login 200', staffLogin.status === 200, staffLogin.body);
const staffToken = staffLogin.body?.token;

// A manager, so the role split between approve (OWNER) and send (MANAGER) is real.
const managerEmail = `manager-${stamp}@smoke.local`;
const managerCreate = await call('POST', '/api/users', token, {
  name: 'Smoke Manager',
  email: managerEmail,
  password: 'ManagerPass123!',
  role: 'MANAGER',
});
check('manager created', managerCreate.status === 201, managerCreate.body);
const managerLogin = await call('POST', '/api/auth/login', null, {
  email: managerEmail,
  password: 'ManagerPass123!',
});
check('manager login 200', managerLogin.status === 200, managerLogin.body);
const managerToken = managerLogin.body?.token;

// Settings pinned so the approval threshold is predictable.
await call('PUT', '/api/settings', token, {
  approvalThreshold: 500,
  forecastDays: 7,
  defaultSafetyDays: 2,
});

async function makeItem(suffix, overrides = {}) {
  const res = await call('POST', '/api/items', token, {
    sku: `PO-${suffix}-${stamp}`,
    nameEn: `Order ${suffix}`,
    nameMs: null,
    unit: 'kg',
    categoryId: null,
    perishable: false,
    safetyStock: 0,
    targetLevel: null,
    reviewDays: 7,
    ...overrides,
  });
  return res.body;
}

const supplier = await call('POST', '/api/suppliers', token, {
  name: `PO Supplier ${stamp}`,
  phone: null,
  email: null,
  address: null,
});
check('supplier created', supplier.status === 201, supplier.body);

const itemA = await makeItem('A');
const itemB = await makeItem('B');
const outsider = await makeItem('OUT');

for (const [item, price, lead, pack] of [
  [itemA, 3.5, 2, 1],
  [itemB, 7.25, 3, 2],
]) {
  const link = await call('POST', '/api/supplier-items', token, {
    supplierId: supplier.body.id,
    itemId: item.id,
    unitPrice: price,
    leadTimeDays: lead,
    packSize: pack,
    minOrderQty: 0,
    preferred: true,
  });
  check(`supplier link for ${item.sku}`, link.status === 201, link.body);
}

// --- Create ---------------------------------------------------------------
const created = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  expectedDate: addDays(today, 2),
  notes: '  weekly order  ',
  lines: [
    { itemId: itemA.id, quantity: 10 },
    { itemId: itemB.id, quantity: 5 },
  ],
});
check('create 201', created.status === 201, created.body);
check('poNumber shape', /^PO-\d{4}-\d{4,}$/.test(created.body?.poNumber ?? ''), created.body?.poNumber);
check('poNumber uses the KL year', (created.body?.poNumber ?? '').startsWith(`PO-${today.slice(0, 4)}-`), created.body?.poNumber);
check('status DRAFT', created.body?.status === 'DRAFT', created.body?.status);
check('supplier name', created.body?.supplierName === supplier.body.name, created.body?.supplierName);
check('expected date kept', created.body?.expectedDate === addDays(today, 2), created.body?.expectedDate);
check('notes trimmed', created.body?.notes === 'weekly order', created.body?.notes);
check('createdByName owner', created.body?.createdByName === 'Owner', created.body?.createdByName);
check('approvedByName null', created.body?.approvedByName === null, created.body?.approvedByName);
check('two lines', created.body?.items?.length === 2, created.body?.items);
check('total = 10*3.5 + 5*7.25', created.body?.totalAmount === 71.25, created.body?.totalAmount);
const lineA = created.body?.items?.find((line) => line.itemId === itemA.id);
check('line A ordered 10', lineA?.qtyOrdered === 10, lineA);
check('line A received 0', lineA?.qtyReceived === 0, lineA);
check('line A price snapshot 3.5', lineA?.unitPrice === 3.5, lineA);
check('line A line total 35', lineA?.lineTotal === 35, lineA);
check('line A item name', lineA?.nameEn === itemA.nameEn, lineA?.nameEn);
check('line A perishable false', lineA?.perishable === false, lineA?.perishable);

// Price snapshot must not follow the supplier's later price.
await call('PUT', `/api/supplier-items/${(
  await call('GET', `/api/supplier-items?itemId=${itemA.id}`, token)
).body[0].id}`, token, {
  supplierId: supplier.body.id,
  itemId: itemA.id,
  unitPrice: 99.99,
  leadTimeDays: 2,
  packSize: 1,
  minOrderQty: 0,
  preferred: true,
});
const afterPriceChange = await call('GET', `/api/purchase-orders/${created.body.id}`, token);
check(
  'R16 price snapshot unchanged',
  afterPriceChange.body?.items?.find((line) => line.itemId === itemA.id)?.unitPrice === 3.5,
  afterPriceChange.body?.items,
);
// Put the price back for the rest of the run.
await call('PUT', `/api/supplier-items/${(
  await call('GET', `/api/supplier-items?itemId=${itemA.id}`, token)
).body[0].id}`, token, {
  supplierId: supplier.body.id,
  itemId: itemA.id,
  unitPrice: 3.5,
  leadTimeDays: 2,
  packSize: 1,
  minOrderQty: 0,
  preferred: true,
});

const getById = await call('GET', `/api/purchase-orders/${created.body.id}`, token);
check('get by id 200', getById.status === 200, getById.body);
check('get returns the same number', getById.body?.poNumber === created.body.poNumber, getById.body?.poNumber);
check('createdAt is an ISO string', typeof getById.body?.createdAt === 'string' && getById.body.createdAt.includes('T'), getById.body?.createdAt);

const missing = await call('GET', '/api/purchase-orders/999999', token);
check('unknown order 404', missing.status === 404, missing.body);
check('unknown order message', missing.body?.message === 'Purchase order not found: 999999', missing.body?.message);

const missingHistory = await call('GET', '/api/purchase-orders/999999/history', token);
check('unknown order history 404', missingHistory.status === 404, missingHistory.body);

// --- Create validation ----------------------------------------------------
const duplicate = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [
    { itemId: itemA.id, quantity: 1 },
    { itemId: itemA.id, quantity: 2 },
  ],
});
check('duplicate item 400', duplicate.status === 400, duplicate.body);
check('duplicate item message', duplicate.body?.message === 'Each item can appear only once in an order.', duplicate.body?.message);

const notSupplied = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: outsider.id, quantity: 1 }],
});
check('item not supplied 400', notSupplied.status === 400, notSupplied.body);
check(
  'item not supplied message',
  notSupplied.body?.message === `${outsider.nameEn} is not supplied by ${supplier.body.name}`,
  notSupplied.body?.message,
);

const unknownSupplier = await call('POST', '/api/purchase-orders', token, {
  supplierId: 999999,
  lines: [{ itemId: itemA.id, quantity: 1 }],
});
check('unknown supplier 404', unknownSupplier.status === 404, unknownSupplier.body);
check('unknown supplier message', unknownSupplier.body?.message === 'Supplier not found: 999999', unknownSupplier.body?.message);

const unknownItem = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: 999999, quantity: 1 }],
});
check('unknown item 404', unknownItem.status === 404, unknownItem.body);

const emptyLines = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [],
});
check('empty lines 400', emptyLines.status === 400, emptyLines.body);
check('empty lines field', emptyLines.body?.fields?.lines === 'An order needs at least one line', emptyLines.body?.fields);

const zeroQuantity = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: itemA.id, quantity: 0 }],
});
check('zero quantity 400', zeroQuantity.status === 400, zeroQuantity.body);
check(
  'zero quantity field',
  zeroQuantity.body?.fields?.['lines[0].quantity'] === 'Quantity must be greater than zero',
  zeroQuantity.body?.fields,
);

const staffCreate = await call('POST', '/api/purchase-orders', staffToken, {
  supplierId: supplier.body.id,
  lines: [{ itemId: itemA.id, quantity: 1 }],
});
check('staff create 403', staffCreate.status === 403, staffCreate.body);

const inactiveSupplier = await call('POST', '/api/suppliers', token, {
  name: `Dead Supplier ${stamp}`,
  phone: null,
  email: null,
  address: null,
});
await call('DELETE', `/api/suppliers/${inactiveSupplier.body.id}`, token);
const inactiveOrder = await call('POST', '/api/purchase-orders', token, {
  supplierId: inactiveSupplier.body.id,
  lines: [{ itemId: itemA.id, quantity: 1 }],
});
check('inactive supplier 400', inactiveOrder.status === 400, inactiveOrder.body);
check(
  'inactive supplier message',
  inactiveOrder.body?.message === `Supplier is not active: ${inactiveSupplier.body.name}`,
  inactiveOrder.body?.message,
);

// --- State machine --------------------------------------------------------
const approveDirect = await call('POST', `/api/purchase-orders/${created.body.id}/approve`, token);
check('approve draft 200', approveDirect.status === 200, approveDirect.body);
check('approve sets APPROVED', approveDirect.body?.status === 'APPROVED', approveDirect.body?.status);
check('approve records approver', approveDirect.body?.approvedByName === 'Owner', approveDirect.body?.approvedByName);

const managerApprove = await call('POST', `/api/purchase-orders/${created.body.id}/approve`, managerToken);
check('manager approve 403', managerApprove.status === 403, managerApprove.body);

const sent = await call('POST', `/api/purchase-orders/${created.body.id}/send`, managerToken);
check('manager send 200', sent.status === 200, sent.body);
check('send sets SENT', sent.body?.status === 'SENT', sent.body?.status);

const sendAgain = await call('POST', `/api/purchase-orders/${created.body.id}/send`, token);
check('send twice 409', sendAgain.status === 409, sendAgain.body);
check('send twice message', sendAgain.body?.message === 'Cannot change an order from sent to sent', sendAgain.body?.message);

const receiveOnSent = await call('POST', `/api/purchase-orders/${created.body.id}/receive`, staffToken, {
  lines: [{ poItemId: lineA.id, quantity: 4 }],
});
check('staff receive 200', receiveOnSent.status === 200, receiveOnSent.body);
check('partial receive status', receiveOnSent.body?.order?.status === 'PARTIALLY_RECEIVED', receiveOnSent.body?.order?.status);
check('partial receive warnings empty', Array.isArray(receiveOnSent.body?.warnings) && receiveOnSent.body.warnings.length === 0, receiveOnSent.body?.warnings);
check(
  'partial receive qty',
  receiveOnSent.body?.order?.items?.find((line) => line.id === lineA.id)?.qtyReceived === 4,
  receiveOnSent.body?.order?.items,
);

const itemAAfterPartial = await call('GET', `/api/items/${itemA.id}`, token);
check('stock increased by 4', itemAAfterPartial.body?.quantity === 4, itemAAfterPartial.body?.quantity);

const movement = await call('GET', `/api/stock-movements?itemId=${itemA.id}&limit=1`, token);
check('movement note names the PO', movement.body?.[0]?.note === `Received on ${created.body.poNumber}`, movement.body?.[0]?.note);
check('movement type IN', movement.body?.[0]?.type === 'IN', movement.body?.[0]?.type);
check('movement quantity 4', movement.body?.[0]?.quantity === 4, movement.body?.[0]?.quantity);

const completeReceive = await call('POST', `/api/purchase-orders/${created.body.id}/receive`, token, {
  lines: [
    { poItemId: lineA.id, quantity: 6 },
    { poItemId: created.body.items.find((line) => line.itemId === itemB.id).id, quantity: 5 },
  ],
});
check('complete receive 200', completeReceive.status === 200, completeReceive.body);
check('complete receive status RECEIVED', completeReceive.body?.order?.status === 'RECEIVED', completeReceive.body?.order?.status);
check(
  'all lines fully received',
  completeReceive.body?.order?.items?.every((line) => line.qtyReceived === line.qtyOrdered),
  completeReceive.body?.order?.items,
);

const receiveOnReceived = await call('POST', `/api/purchase-orders/${created.body.id}/receive`, token, {
  lines: [{ poItemId: lineA.id, quantity: 1 }],
});
check('receive on received 409', receiveOnReceived.status === 409, receiveOnReceived.body);
check('receive on received message', receiveOnReceived.body?.message === 'A received order cannot be received', receiveOnReceived.body?.message);

const itemAAfterAll = await call('GET', `/api/items/${itemA.id}`, token);
check('stock increased by 10 total', itemAAfterAll.body?.quantity === 10, itemAAfterAll.body?.quantity);

// Over-receipt warns but succeeds (R18).
const overOrder = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: itemA.id, quantity: 2 }],
});
await call('POST', `/api/purchase-orders/${overOrder.body.id}/submit`, managerToken);
await call('POST', `/api/purchase-orders/${overOrder.body.id}/send`, managerToken);
const overReceive = await call('POST', `/api/purchase-orders/${overOrder.body.id}/receive`, token, {
  lines: [{ poItemId: overOrder.body.items[0].id, quantity: 3 }],
});
check('over-receipt 200', overReceive.status === 200, overReceive.body);
check('over-receipt warns', overReceive.body?.warnings?.[0] === `Received more than ordered for ${itemA.nameEn}`, overReceive.body?.warnings);
check('over-receipt status RECEIVED', overReceive.body?.order?.status === 'RECEIVED', overReceive.body?.order?.status);
check('over-receipt qty 3', overReceive.body?.order?.items?.[0]?.qtyReceived === 3, overReceive.body?.order?.items);

// A line from another order is rejected.
const otherOrder = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: itemB.id, quantity: 1 }],
});
await call('POST', `/api/purchase-orders/${otherOrder.body.id}/submit`, managerToken);
await call('POST', `/api/purchase-orders/${otherOrder.body.id}/send`, managerToken);
const foreignLine = await call('POST', `/api/purchase-orders/${otherOrder.body.id}/receive`, token, {
  lines: [{ poItemId: overOrder.body.items[0].id, quantity: 1 }],
});
check('foreign line 400', foreignLine.status === 400, foreignLine.body);
check('foreign line message', foreignLine.body?.message === 'That line does not belong to this order.', foreignLine.body?.message);

// Submit under the threshold self-approves; above it waits for an owner.
const under = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: itemA.id, quantity: 10 }],
});
const underSubmit = await call('POST', `/api/purchase-orders/${under.body.id}/submit`, managerToken);
check('submit under threshold 200', underSubmit.status === 200, underSubmit.body);
check('submit under threshold APPROVED', underSubmit.body?.status === 'APPROVED', underSubmit.body?.status);
check('self approval leaves approver null', underSubmit.body?.approvedByName === null, underSubmit.body?.approvedByName);

const over = await call('POST', '/api/purchase-orders', token, {
  supplierId: supplier.body.id,
  lines: [{ itemId: itemB.id, quantity: 200 }],
});
const overSubmit = await call('POST', `/api/purchase-orders/${over.body.id}/submit`, managerToken);
check('submit over threshold 200', overSubmit.status === 200, overSubmit.body);
check('submit over threshold PENDING_APPROVAL', overSubmit.body?.status === 'PENDING_APPROVAL', overSubmit.body?.status);
check('over threshold total > 500', overSubmit.body?.totalAmount > 500, overSubmit.body?.totalAmount);

const rejected = await call('POST', `/api/purchase-orders/${over.body.id}/reject`, token);
check('reject 200', rejected.status === 200, rejected.body);
check('reject sets CANCELLED', rejected.body?.status === 'CANCELLED', rejected.body?.status);

const managerReject = await call('POST', `/api/purchase-orders/${under.body.id}/reject`, managerToken);
check('manager reject 403', managerReject.status === 403, managerReject.body);

const submitCancelled = await call('POST', `/api/purchase-orders/${over.body.id}/submit`, managerToken);
check('submit cancelled 409', submitCancelled.status === 409, submitCancelled.body);
check('submit cancelled message', submitCancelled.body?.message === 'Cannot change an order from cancelled to pending approval', submitCancelled.body?.message);

const cancelSent = await call('POST', `/api/purchase-orders/${otherOrder.body.id}/cancel`, managerToken);
check('cancel sent 200', cancelSent.status === 200, cancelSent.body);
check('cancel sets CANCELLED', cancelSent.body?.status === 'CANCELLED', cancelSent.body?.status);

const receiveDraft = await call('POST', `/api/purchase-orders/${under.body.id}/receive`, token, {
  lines: [{ poItemId: under.body.items[0].id, quantity: 1 }],
});
check('receive approved-not-sent 409', receiveDraft.status === 409, receiveDraft.body);
check('receive approved-not-sent message', receiveDraft.body?.message === 'A approved order cannot be received', receiveDraft.body?.message);

// --- History --------------------------------------------------------------
const history = await call('GET', `/api/purchase-orders/${created.body.id}/history`, token);
check('history 200', history.status === 200, history.body);
check(
  'history starts at DRAFT with the creation note',
  history.body?.[0]?.fromStatus === null &&
    history.body?.[0]?.toStatus === 'DRAFT' &&
    history.body?.[0]?.note === 'Order created' &&
    history.body?.[0]?.actorName === 'Owner',
  history.body?.[0],
);
check(
  'history records every move in order',
  history.body?.map((row) => row.toStatus).join(',') ===
    'DRAFT,APPROVED,SENT,PARTIALLY_RECEIVED,RECEIVED',
  history.body?.map((row) => row.toStatus),
);
check(
  'history has actor names',
  history.body?.every((row) => typeof row.actorName === 'string'),
  history.body,
);

// --- List and filter ------------------------------------------------------
const allOrders = await call('GET', '/api/purchase-orders', token);
check('list 200', allOrders.status === 200, allOrders.body);
check(
  'list is newest first',
  Array.isArray(allOrders.body) &&
    allOrders.body.every((row, i, all) => i === 0 || all[i - 1].id > row.id),
  allOrders.body?.slice(0, 3).map((row) => row.id),
);
const drafts = await call('GET', '/api/purchase-orders?status=DRAFT', token);
check('list filter 200', drafts.status === 200, drafts.body);
check(
  'list filter only drafts',
  Array.isArray(drafts.body) && drafts.body.every((row) => row.status === 'DRAFT'),
  drafts.body?.map((row) => row.status),
);
const emptyStatus = await call('GET', '/api/purchase-orders?status=', token);
check('empty status means all', emptyStatus.status === 200 && emptyStatus.body.length === allOrders.body.length, emptyStatus.body?.length);
const badStatus = await call('GET', '/api/purchase-orders?status=NOPE', token);
check('bad status 400', badStatus.status === 400, badStatus.body);

// --- From suggestions and auto-draft --------------------------------------
const db = new Client({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});
await db.connect();
async function seedUsage(itemId) {
  for (let offset = 30; offset >= 1; offset--) {
    const day = addDays(today, -offset);
    const weekday = ((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1;
    await db.query(
      `INSERT INTO daily_usage (item_id, usage_date, usage_qty, weekday)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (item_id, usage_date) DO UPDATE SET usage_qty = EXCLUDED.usage_qty`,
      [itemId, day, '1.250', weekday],
    );
  }
}
try {
  const suggested = await makeItem('SUG', { safetyStock: 3 });
  const suggestedLink = await call('POST', '/api/supplier-items', token, {
    supplierId: supplier.body.id,
    itemId: suggested.id,
    unitPrice: 2,
    leadTimeDays: 4,
    packSize: 2,
    minOrderQty: 1,
    preferred: true,
  });
  check('suggested item supplier link', suggestedLink.status === 201, suggestedLink.body);
  await seedUsage(suggested.id);

  const noSupplier = await makeItem('NOSUP', { safetyStock: 3 });
  await seedUsage(noSupplier.id);

  const suggestionList = await call('GET', '/api/reorder', token);
  const suggestionRow = (suggestionList.body ?? []).find((row) => row.itemId === suggested.id);
  check('suggestion exists for the seeded item', suggestionRow?.suggestedQuantity > 0, suggestionRow);
  const noSupplierRow = (suggestionList.body ?? []).find((row) => row.itemId === noSupplier.id);
  check('no-supplier suggestion exists', noSupplierRow?.suggestedQuantity > 0 && noSupplierRow?.supplierId === null, noSupplierRow);

  const fromSuggestions = await call('POST', '/api/purchase-orders/from-suggestions', token, {
    itemIds: [suggested.id, noSupplier.id, 999999],
  });
  check('from-suggestions 201', fromSuggestions.status === 201, fromSuggestions.body);
  check('from-suggestions one order', fromSuggestions.body?.orders?.length === 1, fromSuggestions.body?.orders?.length);
  check(
    'from-suggestions skipped list',
    fromSuggestions.body?.skippedItems?.includes(`Item 999999 needs no order`) &&
      fromSuggestions.body?.skippedItems?.includes(`${noSupplier.nameEn} has no supplier`),
    fromSuggestions.body?.skippedItems,
  );
  const suggestionOrder = fromSuggestions.body?.orders?.[0];
  check('suggestion order note', suggestionOrder?.notes === 'From reorder suggestions', suggestionOrder?.notes);
  check('suggestion order expected date null', suggestionOrder?.expectedDate === null, suggestionOrder?.expectedDate);
  check(
    'suggestion order quantity matches',
    suggestionOrder?.items?.[0]?.qtyOrdered === suggestionRow?.suggestedQuantity,
    { ordered: suggestionOrder?.items?.[0]?.qtyOrdered, suggested: suggestionRow?.suggestedQuantity },
  );
  check('suggestion order supplier', suggestionOrder?.supplierId === supplier.body.id, suggestionOrder?.supplierId);

  const staffFromSuggestions = await call('POST', '/api/purchase-orders/from-suggestions', staffToken, {
    itemIds: [suggested.id],
  });
  check('staff from-suggestions 403', staffFromSuggestions.status === 403, staffFromSuggestions.body);

  // The item is now on a DRAFT order, which is not "on order" (R15) but is covered.
  const overviewAfterDraft = await call('GET', '/api/reorder/overview', token);
  const overviewRow = (overviewAfterDraft.body ?? []).find((row) => row.itemId === suggested.id);
  check('draft order is not counted as on order', overviewRow?.onOrder === 0, overviewRow?.onOrder);

  const autoItem = await makeItem('AUTO', { safetyStock: 3 });
  await call('POST', '/api/supplier-items', token, {
    supplierId: supplier.body.id,
    itemId: autoItem.id,
    unitPrice: 4,
    leadTimeDays: 3,
    packSize: 1,
    minOrderQty: 0,
    preferred: true,
  });
  await seedUsage(autoItem.id);

  const auto = await call('POST', '/api/purchase-orders/auto-draft', managerToken);
  check('auto-draft 200', auto.status === 200, auto.body);
  const autoOrder = (auto.body?.drafted ?? []).find((order) =>
    order.items.some((line) => line.itemId === autoItem.id),
  );
  check('auto-draft drafted the new item', autoOrder !== undefined, auto.body?.drafted?.map((o) => o.poNumber));
  check('auto-draft note', autoOrder?.notes === 'Drafted automatically from the reorder list', autoOrder?.notes);
  check('auto-draft created by the owner', autoOrder?.createdByName === 'Owner', autoOrder?.createdByName);
  check('auto-draft expected date = today + lead time', autoOrder?.expectedDate === addDays(today, 3), autoOrder?.expectedDate);
  check(
    'auto-draft skipped the covered item',
    (auto.body?.skipped ?? []).includes(`${suggested.nameEn} is already on an open order`),
    auto.body?.skipped,
  );

  const autoAgain = await call('POST', '/api/purchase-orders/auto-draft', token);
  check(
    'auto-draft does not duplicate',
    (autoAgain.body?.drafted ?? []).every((order) =>
      order.items.every((line) => line.itemId !== autoItem.id),
    ),
    autoAgain.body?.drafted?.map((o) => o.poNumber),
  );
  check(
    'second auto-draft skips it',
    (autoAgain.body?.skipped ?? []).includes(`${autoItem.nameEn} is already on an open order`),
    autoAgain.body?.skipped,
  );

  const staffAuto = await call('POST', '/api/purchase-orders/auto-draft', staffToken);
  check('staff auto-draft 403', staffAuto.status === 403, staffAuto.body);
} finally {
  await db.end();
}

// Staff can read orders and their history; only managers and owners write.
const staffList = await call('GET', '/api/purchase-orders', staffToken);
check('staff list 200', staffList.status === 200, staffList.body);
const staffGet = await call('GET', `/api/purchase-orders/${created.body.id}`, staffToken);
check('staff get 200', staffGet.status === 200, staffGet.body);
const staffHistory = await call('GET', `/api/purchase-orders/${created.body.id}/history`, staffToken);
check('staff history 200', staffHistory.status === 200, staffHistory.body);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
