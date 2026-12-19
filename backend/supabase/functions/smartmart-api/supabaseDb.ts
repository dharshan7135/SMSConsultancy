import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export const TABLE_ORDER: Array<{ dbKey: string; table: string; cols: string[] }> = [
  { dbKey: 'settings', table: 'store_settings', cols: [] },
  { dbKey: 'permissions', table: 'store_settings', cols: [] },
  { dbKey: 'roles', table: 'store_settings', cols: [] },
  { dbKey: 'users', table: 'users', cols: [] },
  { dbKey: 'employees', table: 'users', cols: [] },
  { dbKey: 'employeeAttendance', table: 'employee_attendance', cols: [] },
  { dbKey: 'employeePayroll', table: 'employee_payroll', cols: [] },
  { dbKey: 'employeeWorkLogs', table: 'employee_work_logs', cols: [] },
  { dbKey: 'categories', table: 'store_settings', cols: [] },
  { dbKey: 'brands', table: 'store_settings', cols: [] },
  { dbKey: 'units', table: 'store_settings', cols: [] },
  { dbKey: 'suppliers', table: 'suppliers', cols: [] },
  { dbKey: 'supplierProducts', table: 'suppliers', cols: [] },
  { dbKey: 'products', table: 'products', cols: [] },
  { dbKey: 'purchaseOrders', table: 'purchase_orders', cols: [] },
  { dbKey: 'goodsReceipts', table: 'purchase_orders', cols: [] },
  { dbKey: 'supplierPayments', table: 'suppliers', cols: [] },
  { dbKey: 'batches', table: 'product_batches', cols: [] },
  { dbKey: 'inventoryTransactions', table: 'products', cols: [] },
  { dbKey: 'customers', table: 'customers', cols: [] },
  { dbKey: 'addresses', table: 'customers', cols: [] },
  { dbKey: 'loyaltyAccounts', table: 'customers', cols: [] },
  { dbKey: 'sales', table: 'sales', cols: [] },
  { dbKey: 'quotations', table: 'quotations', cols: [] },
  { dbKey: 'loyaltyTransactions', table: 'customers', cols: [] },
  { dbKey: 'customerLedger', table: 'customers', cols: [] },
  { dbKey: 'onlineOrders', table: 'online_orders', cols: [] },
  { dbKey: 'expenses', table: 'expenses', cols: [] },
  { dbKey: 'notifications', table: 'activity_logs', cols: [] },
  { dbKey: 'auditLogs', table: 'activity_logs', cols: [] },
];

const SETTINGS_COLS = [
  'id', 'storeName', 'tagline', 'address', 'phone', 'email', 'gstin',
  'invoicePrefix', 'nextInvoiceNumber', 'operatingHours',
  'loyaltyPointsPer100', 'loyaltyPointValueInr', 'loyaltyMinRedeemPoints',
  'lowStockDefault', 'expiryAlertDays', 'deliveryFee', 'freeDeliveryThreshold', 'updatedAt',
];
const USER_COLS = ['id', 'email', 'passwordHash', 'fullName', 'phone', 'roleId', 'roleName', 'roleDisplayName', 'isActive', 'lastLoginAt', 'isDemo', 'createdAt'];
const CUSTOMER_COLS = ['id', 'customerCode', 'fullName', 'phone', 'email', 'passwordHash', 'creditLimit', 'isActive', 'isDemo', 'createdAt'];
const PRODUCT_COLS = [
  'id', 'name', 'nameTa', 'sku', 'barcode', 'categoryId', 'brandId', 'unitId', 'description',
  'skinType', 'hairType', 'ageGroup', 'ingredients',
  'purchasePrice', 'sellingPrice', 'mrp', 'taxRate', 'hsnCode', 'rack', 'rackNo', 'position',
  'minStockLevel', 'availableStock', 'reservedStock', 'imageUrl', 'trackExpiry', 'isActive', 'isDemo', 'createdAt',
];
const SUPPLIER_COLS = [
  'id', 'supplierCode', 'businessName', 'contactPerson', 'phone', 'email', 'address',
  'city', 'state', 'gstin', 'paymentTermsDays', 'isActive', 'isDemo',
];
const PURCHASE_ORDER_COLS = [
  'id', 'poNumber', 'supplierId', 'status', 'trackingStatus', 'orderDate', 'expectedDate',
  'verifiedAt', 'verifiedById', 'notes', 'subtotal', 'taxAmount', 'totalAmount',
  'createdById', 'approvedById', 'approvedAt', 'items', 'isDemo',
];
const SALE_COLS = [
  'id', 'invoiceNumber', 'idempotencyKey', 'customerId', 'cashierId', 'channel', 'status',
  'subtotal', 'discountAmount', 'loyaltyDiscount', 'freightCharges', 'roundOff', 'inclusiveOfTax',
  'taxAmount', 'totalAmount', 'paidAmount', 'creditAmount', 'notes', 'cancelledAt', 'cancelReason',
  'items', 'payments', 'returns', 'isDemo', 'createdAt',
];
const QUOTATION_COLS = [
  'id', 'quotationNumber', 'customerId', 'createdById', 'status', 'validUntil',
  'subtotal', 'discountAmount', 'freightCharges', 'taxAmount', 'totalAmount',
  'notes', 'saleId', 'items', 'isDemo', 'createdAt',
];
const ATTENDANCE_COLS = ['id', 'employeeId', 'date', 'status', 'checkIn', 'checkOut', 'hoursWorked', 'notes'];
const PAYROLL_COLS = ['id', 'employeeId', 'month', 'baseSalary', 'bonus', 'deduction', 'netPayable', 'status', 'paidAt', 'paymentMethod', 'notes'];
const WORK_LOG_COLS = ['id', 'employeeId', 'date', 'taskTitle', 'category', 'status', 'notes', 'createdAt'];
const ONLINE_ORDER_COLS = [
  'id', 'orderNumber', 'customerId', 'addressId', 'fulfillmentType', 'paymentMethod',
  'paymentStatus', 'status', 'subtotal', 'taxAmount', 'deliveryFee', 'totalAmount',
  'deliveryPersonName', 'deliveryPersonPhone', 'notes', 'cancellationReason', 'saleId',
  'items', 'isDemo', 'createdAt',
];
const BATCH_COLS = [
  'id', 'batchNumber', 'productId', 'supplierId', 'goodsReceiptId', 'mfgDate', 'expiryDate',
  'quantityReceived', 'availableQty', 'reservedQty', 'costPrice', 'location', 'status', 'isDemo',
];
const EXPENSE_COLS = ['id', 'category', 'description', 'amount', 'expenseDate', 'paymentMode', 'reference', 'createdById', 'isDemo'];

function pickCols(row: Record<string, any>, cols: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const c of cols) {
    if (row && row[c] !== undefined) out[c] = row[c];
  }
  return out;
}

async function selectAll(supabase: SupabaseClient, table: string): Promise<any[]> {
  const { data, error } = await supabase.from(table).select('*').limit(10000);
  if (error) throw new Error(`Failed loading ${table}: ${error.message}`);
  return data || [];
}

export async function loadDbFromSupabase(supabase: SupabaseClient) {
  const [
    settingsRows, userRows, customerRows, productRows, supplierRows,
    purchaseOrderRows, saleRows, quotationRows, onlineOrderRows, batchRows, expenseRows, activityRows,
    attendanceRows, payrollRows, workLogRows, rolesResult,
  ] = await Promise.all([
    selectAll(supabase, 'store_settings'),
    selectAll(supabase, 'users'),
    selectAll(supabase, 'customers'),
    selectAll(supabase, 'products'),
    selectAll(supabase, 'suppliers'),
    selectAll(supabase, 'purchase_orders'),
    selectAll(supabase, 'sales'),
    selectAll(supabase, 'quotations'),
    selectAll(supabase, 'online_orders'),
    selectAll(supabase, 'product_batches'),
    selectAll(supabase, 'expenses'),
    selectAll(supabase, 'activity_logs'),
    selectAll(supabase, 'employee_attendance'),
    selectAll(supabase, 'employee_payroll'),
    selectAll(supabase, 'employee_work_logs'),
    supabase.from('roles').select('*').order('id', { ascending: true }).limit(100),
  ]);

  const db: Record<string, any> = {
    settings: { id: 1 },
    permissions: [],
    roles: [],
    users: [],
    employees: [],
    employeeAttendance: [],
    employeePayroll: [],
    employeeWorkLogs: [],
    categories: [],
    brands: [],
    units: [],
    suppliers: [],
    supplierProducts: [],
    products: [],
    batches: [],
    inventoryTransactions: [],
    customers: [],
    addresses: [],
    loyaltyAccounts: [],
    loyaltyTransactions: [],
    purchaseOrders: [],
    goodsReceipts: [],
    supplierPayments: [],
    sales: [],
    quotations: [],
    customerLedger: [],
    onlineOrders: [],
    expenses: [],
    notifications: [],
    auditLogs: [],
    idempotencyKeys: [],
  };

  const settingsRow = settingsRows.find((r: any) => Number(r.id) === 1) || settingsRows[0];
  if (settingsRow) {
    db.settings = { ...pickCols(settingsRow, SETTINGS_COLS), id: 1 };
    db.permissions = settingsRow.permissions || [];
    db.roles = (!rolesResult?.error && Array.isArray(rolesResult?.data) && rolesResult.data.length > 0)
      ? rolesResult.data
      : (settingsRow.roles || []);
    db.categories = settingsRow.categories || [];
    db.brands = settingsRow.brands || [];
    db.units = settingsRow.units || [];
  }

  for (const row of userRows) {
    db.users.push(pickCols(row, USER_COLS));
    if (row.employeeId !== null && row.employeeId !== undefined) {
      db.employees.push({
        id: row.employeeId,
        employeeCode: row.employeeCode || `EMP-${String(row.employeeId).padStart(3, '0')}`,
        userId: row.id,
        designation: row.designation || 'Staff',
        department: row.department || 'Operations',
        salary: row.salary ?? 0,
        status: row.empStatus || 'ACTIVE',
        isDemo: Boolean(row.isDemo),
      });
    }
  }

  for (const row of customerRows) {
    db.customers.push(pickCols(row, CUSTOMER_COLS));
    for (const a of row.addresses || []) db.addresses.push({ ...a, customerId: a.customerId ?? row.id });
    if (row.loyaltyAccount) {
      db.loyaltyAccounts.push({ ...row.loyaltyAccount, customerId: row.loyaltyAccount.customerId ?? row.id });
    }
    for (const t of row.loyaltyTransactions || []) db.loyaltyTransactions.push({ ...t });
    for (const l of row.ledger || []) db.customerLedger.push({ ...l, customerId: l.customerId ?? row.id });
  }

  for (const row of productRows) {
    db.products.push(pickCols(row, PRODUCT_COLS));
    for (const t of row.inventoryTransactions || []) {
      db.inventoryTransactions.push({ ...t, productId: t.productId ?? row.id });
    }
  }

  for (const row of supplierRows) {
    db.suppliers.push(pickCols(row, SUPPLIER_COLS));
    for (const sp of row.supplierProducts || []) db.supplierProducts.push({ ...sp, supplierId: sp.supplierId ?? row.id });
    for (const p of row.payments || []) db.supplierPayments.push({ ...p, supplierId: p.supplierId ?? row.id });
  }

  for (const row of purchaseOrderRows) {
    db.purchaseOrders.push(pickCols(row, PURCHASE_ORDER_COLS));
    for (const gr of row.goodsReceipts || []) db.goodsReceipts.push({ ...gr, purchaseOrderId: gr.purchaseOrderId ?? row.id });
  }

  db.sales = saleRows.map((r: any) => pickCols(r, SALE_COLS));
  db.quotations = quotationRows.map((r: any) => pickCols(r, QUOTATION_COLS));
  db.onlineOrders = onlineOrderRows.map((r: any) => pickCols(r, ONLINE_ORDER_COLS));
  db.batches = batchRows.map((r: any) => pickCols(r, BATCH_COLS));
  db.expenses = expenseRows.map((r: any) => pickCols(r, EXPENSE_COLS));
  db.employeeAttendance = attendanceRows.map((r: any) => pickCols(r, ATTENDANCE_COLS));
  db.employeePayroll = payrollRows.map((r: any) => pickCols(r, PAYROLL_COLS));
  db.employeeWorkLogs = workLogRows.map((r: any) => pickCols(r, WORK_LOG_COLS));

  for (const row of activityRows) {
    if (row.logType === 'NOTIFICATION') {
      db.notifications.push({
        id: row.id, category: row.category, severity: row.severity, title: row.title,
        message: row.message, entityType: row.entityType, entityId: row.entityId,
        isRead: Boolean(row.isRead), isCompleted: Boolean(row.isCompleted),
        subtasks: row.subtasks, metadata: row.metadata, isDemo: Boolean(row.isDemo), createdAt: row.createdAt,
      });
    } else if (row.logType === 'AUDIT') {
      db.auditLogs.push({
        id: row.id, userId: row.userId, action: row.action, module: row.module,
        summary: row.summary, metadata: row.metadata, isDemo: Boolean(row.isDemo), createdAt: row.createdAt,
      });
    }
  }

  db.idempotencyKeys = db.sales.map((s: any) => s.idempotencyKey).filter((k: any) => typeof k === 'string' && k.length > 0);
  return db;
}

function assembleSettingsRow(db: Record<string, any>) {
  return {
    ...pickCols(db.settings || { id: 1 }, SETTINGS_COLS),
    id: 1,
    permissions: db.permissions || [],
    roles: db.roles || [],
    categories: db.categories || [],
    brands: db.brands || [],
    units: db.units || [],
  };
}

function assembleUserRow(db: Record<string, any>, user: any, includeRoleFields = false) {
  const emp = (db.employees || []).find((e: any) => Number(e.userId) === Number(user.id));
  const role = (db.roles || []).find((r: any) => Number(r.id) === Number(user.roleId));
  return {
    ...pickCols(user, USER_COLS),
    ...(includeRoleFields
      ? {
          roleName: role?.name ?? null,
          roleDisplayName: role?.displayName ?? null,
        }
      : {}),
    employeeId: emp ? emp.id : null,
    employeeCode: emp ? emp.employeeCode || null : null,
    designation: emp ? emp.designation || null : null,
    department: emp ? emp.department || null : null,
    salary: emp?.salary ?? null,
    empStatus: emp ? emp.status || 'ACTIVE' : null,
  };
}

function assembleCustomerRow(db: Record<string, any>, cust: any) {
  const cid = Number(cust.id);
  return {
    ...pickCols(cust, CUSTOMER_COLS),
    addresses: (db.addresses || []).filter((a: any) => Number(a.customerId) === cid),
    loyaltyAccount: (db.loyaltyAccounts || []).find((l: any) => Number(l.customerId) === cid) || null,
    loyaltyTransactions: (db.loyaltyTransactions || []).filter((t: any) => {
      const owner = (db.loyaltyAccounts || []).find((l: any) => Number(l.id) === Number(t.loyaltyAccountId));
      return owner ? Number(owner.customerId) === cid : Number(t.customerId) === cid;
    }),
    ledger: (db.customerLedger || []).filter((l: any) => Number(l.customerId) === cid),
  };
}

function assembleProductRow(db: Record<string, any>, product: any) {
  const now = new Date();
  const pid = Number(product.id);
  const pBatches = (db.batches || []).filter((b: any) => Number(b.productId) === pid && b.status === 'ACTIVE');
  const availableStock = Math.round(
    (pBatches
      .filter((b: any) => !b.expiryDate || new Date(b.expiryDate) > now)
      .reduce((s: number, b: any) => s + Math.max(0, Number(b.availableQty || 0)), 0) + Number.EPSILON) * 1000
  ) / 1000;
  const reservedStock = Math.round(
    (pBatches.reduce((s: number, b: any) => s + Math.max(0, Number(b.reservedQty || 0)), 0) + Number.EPSILON) * 1000
  ) / 1000;
  const position =
    product.position ??
    (product.rack ? (product.rackNo ? `${product.rack} (${product.rackNo})` : product.rack) : null);

  return {
    ...pickCols(product, PRODUCT_COLS),
    availableStock,
    reservedStock,
    position,
    inventoryTransactions: (db.inventoryTransactions || []).filter((t: any) => Number(t.productId) === pid),
  };
}

function assembleSupplierRow(db: Record<string, any>, supplier: any) {
  const sid = Number(supplier.id);
  return {
    ...pickCols(supplier, SUPPLIER_COLS),
    supplierProducts: (db.supplierProducts || []).filter((sp: any) => Number(sp.supplierId) === sid),
    payments: (db.supplierPayments || []).filter((p: any) => Number(p.supplierId) === sid),
  };
}

function assemblePurchaseOrderRow(db: Record<string, any>, po: any) {
  return {
    ...pickCols(po, PURCHASE_ORDER_COLS),
    goodsReceipts: (db.goodsReceipts || []).filter((gr: any) => Number(gr.purchaseOrderId) === Number(po.id)),
  };
}

function assembleActivityRows(db: Record<string, any>) {
  const nowIso = new Date().toISOString();
  const notifications = (db.notifications || []).map((n: any) => ({
    uid: `NOTIFICATION:${n.id}`, id: n.id, logType: 'NOTIFICATION',
    category: n.category ?? null, severity: n.severity ?? 'INFO', title: n.title ?? null,
    message: n.message ?? null, entityType: n.entityType ?? null, entityId: n.entityId ?? null,
    isRead: Boolean(n.isRead), isCompleted: Boolean(n.isCompleted),
    subtasks: n.subtasks ?? null, userId: null, action: null, module: null, summary: null,
    metadata: n.metadata ?? null, isDemo: Boolean(n.isDemo), createdAt: n.createdAt || nowIso,
  }));
  const auditLogs = (db.auditLogs || []).map((a: any) => ({
    uid: `AUDIT:${a.id}`, id: a.id, logType: 'AUDIT',
    category: null, severity: null, title: null, message: null, entityType: null, entityId: null,
    isRead: null, isCompleted: null, subtasks: null,
    userId: a.userId ?? null, action: a.action ?? null, module: a.module ?? null,
    summary: a.summary ?? null, metadata: a.metadata ?? null,
    isDemo: Boolean(a.isDemo), createdAt: a.createdAt || nowIso,
  }));
  return [...notifications, ...auditLogs];
}

async function upsertChunked(supabase: SupabaseClient, table: string, rows: any[], conflict = 'id') {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict: conflict });
    if (error) throw new Error(`Upsert failed on ${table}: ${error.message}`);
  }
}

async function syncAssembledRows(
  supabase: SupabaseClient,
  table: string,
  beforeRows: any[],
  afterRows: any[],
  opts: { key?: string; forceReplaceAll?: boolean } = {}
) {
  const key = opts.key || 'id';
  const forceReplaceAll = Boolean(opts.forceReplaceAll);

  if (forceReplaceAll) {
    const query = key === 'uid'
      ? supabase.from(table).delete().neq('uid', '')
      : supabase.from(table).delete().gte('id', 0);
    const { error } = await query;
    if (error) throw new Error(`Reset clear failed on ${table}: ${error.message}`);
    await upsertChunked(supabase, table, afterRows, key);
    return;
  }

  const afterKeys = new Set(afterRows.map((r) => String(r[key])));
  const deletedKeys = beforeRows.map((r) => r[key]).filter((k) => !afterKeys.has(String(k)));
  if (deletedKeys.length > 0) {
    const { error } = await supabase.from(table).delete().in(key, deletedKeys);
    if (error) throw new Error(`Delete failed on ${table}: ${error.message}`);
  }

  const beforeMap = new Map(beforeRows.map((r) => [String(r[key]), JSON.stringify(r)]));
  const toUpsert = afterRows.filter((r) => beforeMap.get(String(r[key])) !== JSON.stringify(r));
  await upsertChunked(supabase, table, toUpsert, key);
}

async function syncFlat(
  supabase: SupabaseClient,
  table: string,
  cols: string[],
  beforeRows: any[],
  afterRows: any[],
  forceReplaceAll: boolean
) {
  await syncAssembledRows(
    supabase,
    table,
    (beforeRows || []).map((r) => pickCols(r, cols)),
    (afterRows || []).map((r) => pickCols(r, cols)),
    { forceReplaceAll }
  );
}

export async function syncChangesToSupabase(
  supabase: SupabaseClient,
  beforeDb: Record<string, any>,
  afterDb: Record<string, any>,
  forceReplaceAll = false
) {
  if (!forceReplaceAll) {
    const beforeSettings = assembleSettingsRow(beforeDb);
    const afterSettings = assembleSettingsRow(afterDb);
    const stripUpdatedAt = (row: Record<string, any>) => { const { updatedAt, ...rest } = row; void updatedAt; return rest; };
    if (JSON.stringify(stripUpdatedAt(beforeSettings)) !== JSON.stringify(stripUpdatedAt(afterSettings))) {
      const { error } = await supabase
        .from('store_settings')
        .upsert({ ...afterSettings, updatedAt: new Date().toISOString() }, { onConflict: 'id' });
      if (error) throw new Error(`Upsert failed on store_settings: ${error.message}`);
    }
  } else {
    const { error } = await supabase.from('store_settings').delete().gte('id', 0);
    if (error) throw new Error(`Reset clear failed on store_settings: ${error.message}`);
    await upsertChunked(supabase, 'store_settings', [{ ...assembleSettingsRow(afterDb), updatedAt: new Date().toISOString() }]);
  }

  const hasRoleNameCol = (beforeDb.users || []).some((u: any) => u && 'roleName' in u);
  await syncAssembledRows(supabase, 'users',
    (beforeDb.users || []).map((u: any) => assembleUserRow(beforeDb, u, hasRoleNameCol)),
    (afterDb.users || []).map((u: any) => assembleUserRow(afterDb, u, hasRoleNameCol)),
    { forceReplaceAll });

  const { error: rolesProbeErr } = await supabase.from('roles').select('id').limit(1);
  if (!rolesProbeErr && Array.isArray(afterDb.roles)) {
    const roleRows = (afterDb.roles || []).map((r: any) => ({
      id: r.id,
      name: r.name,
      displayName: r.displayName || r.name,
      description: r.description ?? null,
      isSystem: r.isSystem !== false,
      permissionCodes: Array.isArray(r.permissionCodes) ? r.permissionCodes : [],
      updatedAt: new Date().toISOString(),
    }));
    await syncAssembledRows(supabase, 'roles', beforeDb.roles || [], roleRows, { forceReplaceAll });
  }

  await syncAssembledRows(supabase, 'customers',
    (beforeDb.customers || []).map((c: any) => assembleCustomerRow(beforeDb, c)),
    (afterDb.customers || []).map((c: any) => assembleCustomerRow(afterDb, c)),
    { forceReplaceAll });

  await syncAssembledRows(supabase, 'suppliers',
    (beforeDb.suppliers || []).map((s: any) => assembleSupplierRow(beforeDb, s)),
    (afterDb.suppliers || []).map((s: any) => assembleSupplierRow(afterDb, s)),
    { forceReplaceAll });

  await syncAssembledRows(supabase, 'products',
    (beforeDb.products || []).map((p: any) => assembleProductRow(beforeDb, p)),
    (afterDb.products || []).map((p: any) => assembleProductRow(afterDb, p)),
    { forceReplaceAll });

  await syncAssembledRows(supabase, 'purchase_orders',
    (beforeDb.purchaseOrders || []).map((po: any) => assemblePurchaseOrderRow(beforeDb, po)),
    (afterDb.purchaseOrders || []).map((po: any) => assemblePurchaseOrderRow(afterDb, po)),
    { forceReplaceAll });

  await syncFlat(supabase, 'sales', SALE_COLS, beforeDb.sales, afterDb.sales, forceReplaceAll);
  await syncFlat(supabase, 'quotations', QUOTATION_COLS, beforeDb.quotations, afterDb.quotations, forceReplaceAll);
  await syncFlat(supabase, 'online_orders', ONLINE_ORDER_COLS, beforeDb.onlineOrders, afterDb.onlineOrders, forceReplaceAll);
  await syncFlat(supabase, 'product_batches', BATCH_COLS, beforeDb.batches, afterDb.batches, forceReplaceAll);
  await syncFlat(supabase, 'expenses', EXPENSE_COLS, beforeDb.expenses, afterDb.expenses, forceReplaceAll);
  await syncFlat(supabase, 'employee_attendance', ATTENDANCE_COLS, beforeDb.employeeAttendance, afterDb.employeeAttendance, forceReplaceAll);
  await syncFlat(supabase, 'employee_payroll', PAYROLL_COLS, beforeDb.employeePayroll, afterDb.employeePayroll, forceReplaceAll);
  await syncFlat(supabase, 'employee_work_logs', WORK_LOG_COLS, beforeDb.employeeWorkLogs, afterDb.employeeWorkLogs, forceReplaceAll);

  await syncAssembledRows(supabase, 'activity_logs',
    assembleActivityRows(beforeDb),
    assembleActivityRows(afterDb),
    { key: 'uid', forceReplaceAll });
}
