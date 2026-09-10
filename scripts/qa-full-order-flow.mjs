/**
 * QA oqimi — bitta buyurtmada asosiy senariylar.
 * UI tugmalari chaqiradigan xuddi shu API endpointlar.
 *
 * Ishga tushirish: node scripts/qa-full-order-flow.mjs
 */
const BASE = process.env.API_URL || 'http://127.0.0.1:3000';

const USERS = {
  admin: { phone: '+998901234567', password: 'admin123', role: 'company_admin' },
  operator: { phone: '+998901234568', password: 'admin123', role: 'operator' },
  driver: { phone: '+998901234569', password: 'admin123', role: 'driver' },
  washer: { phone: '+998901234570', password: 'admin123', role: 'washer' },
  packager: { phone: '+998901234571', password: 'admin123', role: 'packager' },
};

const findings = [];
const steps = [];

function log(msg) {
  const line = `[${new Date().toISOString().slice(11, 19)}] ${msg}`;
  console.log(line);
  steps.push(line);
}

function find(severity, title, detail) {
  findings.push({ severity, title, detail });
  console.log(`\n!!! ${severity}: ${title}\n    ${detail}\n`);
}

const fs = await import('node:fs/promises');
const path = await import('node:path');
const TOKEN_CACHE = path.join(process.cwd(), 'scripts/.qa-tokens.json');

async function login(key) {
  const u = USERS[key];
  // Kesh: login throttle (20 / 15 daqiqa) tufayli qayta ishga tushirishda
  try {
    const cached = JSON.parse(await fs.readFile(TOKEN_CACHE, 'utf8'));
    const entry = cached[key];
    if (entry?.token && entry.expiresAt > Date.now()) {
      const probe = await fetch(`${BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${entry.token}` },
      });
      if (probe.ok) {
        const user = await probe.json();
        return { token: entry.token, user };
      }
    }
  } catch {
    /* yangi login */
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: u.phone, password: u.password }),
    });
    const data = await res.json();
    if (res.ok) {
      const token = data.accessToken;
      try {
        let all = {};
        try {
          all = JSON.parse(await fs.readFile(TOKEN_CACHE, 'utf8'));
        } catch {
          /* */
        }
        all[key] = { token, expiresAt: Date.now() + 50 * 60_000 };
        await fs.writeFile(TOKEN_CACHE, JSON.stringify(all, null, 2));
      } catch {
        /* kesh ixtiyoriy */
      }
      return { token, user: data.user };
    }
    if (res.status === 429) {
      const wait = 3000 * (attempt + 1);
      log(`login ${key} 429 — ${wait}ms kutish…`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    throw new Error(`login ${key}: ${res.status} ${JSON.stringify(data)}`);
  }
  throw new Error(`login ${key}: too many 429s`);
}

async function api(token, method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, status: res.status, data };
}

function assertOk(label, res) {
  if (!res.ok) {
    find(
      'FAIL',
      label,
      `HTTP ${res.status}: ${typeof res.data === 'string' ? res.data : JSON.stringify(res.data)}`,
    );
    throw new Error(`${label} failed`);
  }
  log(`OK  ${label}`);
  return res.data;
}

function expectFail(label, res, needle) {
  if (res.ok) {
    find('FAIL', `${label} — xato kutilgan edi`, 'so‘rov muvaffaqiyatli o‘tdi');
    return false;
  }
  const msg = JSON.stringify(res.data);
  if (needle && !msg.includes(needle)) {
    find('WARN', `${label} — boshqa xato`, msg);
  } else {
    log(`OK  ${label} (kutilgan rad: ${res.status})`);
  }
  return true;
}

async function main() {
  log('=== QA FULL ORDER FLOW ===');
  log(`API: ${BASE}`);

  const admin = await login('admin');
  await new Promise((r) => setTimeout(r, 400));
  const operator = await login('operator');
  await new Promise((r) => setTimeout(r, 400));
  const driver = await login('driver');
  await new Promise((r) => setTimeout(r, 400));
  const washer = await login('washer');
  await new Promise((r) => setTimeout(r, 400));
  const packager = await login('packager');
  log(`Logged in: admin=${admin.user.fullName}, driver, washer, packager, operator`);

  const form = assertOk(
    'form-data',
    await api(admin.token, 'GET', '/orders/form-data'),
  );
  const customer = form.customers[0];
  const service = form.services.find((s) => s.unitType === 'sq_meter') || form.services[0];
  const driverId = form.drivers.find((d) => d.phone === USERS.driver.phone)?.id
    || form.drivers[0].id;
  const washerId = form.washers.find((w) => w.phone === USERS.washer.phone)?.id
    || form.washers[0].id;
  const packagerId = form.packagers.find((p) => p.phone === USERS.packager.phone)?.id
    || form.packagers[0].id;

  if (!customer || !service) throw new Error('customer/service yo‘q');
  log(`Customer: ${customer.fullName} · Service: ${service.name} · Driver: ${driverId}`);

  // Joy sxemalari (korxonada sozlangan kodlar)
  const drying = assertOk(
    'slots drying',
    await api(admin.token, 'GET', '/orders/drying-locations'),
  );
  const racks = assertOk(
    'slots racks',
    await api(admin.token, 'GET', '/orders/packaging-racks'),
  );
  const warehouses = assertOk(
    'slots warehouse',
    await api(admin.token, 'GET', '/orders/warehouse-locations'),
  );
  const drySlots = (drying.slots || []).map((s) => s.code);
  const rackSlots = (racks.slots || []).map((s) => s.code);
  const whSlots = (warehouses.slots || []).map((s) => s.code);
  if (!drySlots.length || !rackSlots.length || !whSlots.length) {
    throw new Error(
      `Joy sxemasi bo‘sh: drying=${drySlots} racks=${rackSlots} wh=${whSlots}`,
    );
  }
  log(`Slots: dry=${drySlots.join(',')} rack=${rackSlots.slice(0, 4).join(',')}… wh=${whSlots.join(',')}`);

  // ── 1. Buyurtma yaratish (mijoz olib keladi — tezroq oqim) ──
  // Haydovchi oqimini ham sinash uchun DRIVER pickup.
  const created = assertOk(
    '1. Buyurtma yaratish',
    await api(operator.token, 'POST', '/orders', {
      customerId: customer.id,
      fulfillmentMode: 'workshop',
      pickupMode: 'driver',
      deliveryMode: 'driver',
      driverId,
      orderType: 'standard',
      notes: 'QA full-flow test buyurtmasi',
      pickupScheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    }),
  );
  const orderId = created.id;
  const orderNumber = created.orderNumber;
  log(`Order #${orderNumber} id=${orderId}`);

  // ── 2. Haydovchi: claim → en route → in van → pickup items → complete ──
  assertOk('2a. claim', await api(driver.token, 'POST', `/orders/${orderId}/claim`));
  assertOk(
    '2b. en-route',
    await api(driver.token, 'POST', `/orders/${orderId}/confirm-en-route`),
  );

  // 3 ta buyum — «Mashinaga oldim» dan OLDIN (API shuni talab qiladi)
  assertOk(
    '2c. pickup-items (3 ta)',
    await api(driver.token, 'POST', `/orders/${orderId}/pickup-items`, {
      lines: [
        { serviceId: service.id, quantity: 1 },
        { serviceId: service.id, quantity: 1 },
        { serviceId: service.id, quantity: 1 },
      ],
    }),
  );
  assertOk(
    '2d. in-van',
    await api(driver.token, 'POST', `/orders/${orderId}/confirm-in-van`),
  );
  assertOk(
    '2e. complete-pickup (sexga topshirish)',
    await api(driver.token, 'POST', `/orders/${orderId}/complete-pickup`),
  );

  let order = assertOk('2f. get order', await api(admin.token, 'GET', `/orders/${orderId}`));
  if (order.status !== 'pending_intake') {
    find('FAIL', 'Sexga topshirishdan keyin status', `kutilgan pending_intake, keldi: ${order.status}`);
  }
  if (!order.promisedAt) {
    // picked_up_at yozilganda promise paydo bo'lishi kerak
    find('WARN', 'Va’da muddati yo‘q', 'complete-pickup dan keyin promisedAt bo‘sh');
  } else {
    log(`OK  Va’da muddati: ${order.promisedAt}`);
  }

  // ── 3. Sexga qabul ──
  assertOk(
    '3. confirm-intake',
    await api(packager.token, 'POST', `/orders/${orderId}/confirm-intake`, {
      intakeLocation: 'A',
    }),
  );
  order = assertOk('3b. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  let items = order.items || [];
  if (items.length !== 3) {
    find('FAIL', 'Buyumlar soni', `3 emas, ${items.length}`);
  }
  log(`Items: ${items.map((i) => `${i.shortId}:${i.itemStatus}`).join(', ')}`);

  // ── 4. Yuvish (3 ta) ──
  for (const [idx, item] of items.entries()) {
    assertOk(
      `4a. measure-and-wash ${item.shortId}`,
      await api(washer.token, 'PATCH', `/orders/items/${item.id}/measure-and-wash`, {
        width: 2 + idx * 0.5,
        length: 3,
      }),
    );
    assertOk(
      `4b. complete-wash ${item.shortId}`,
      await api(washer.token, 'PATCH', `/orders/items/${item.id}/complete-wash`, {
        dryingLocation: drySlots[idx % drySlots.length],
      }),
    );
  }

  order = assertOk('4c. get after wash', await api(admin.token, 'GET', `/orders/${orderId}`));
  items = order.items;

  // ── 5. Qadoqlovchi bitta buyumni qayta yuvishga qaytaradi ──
  const rewashTarget = items[0];
  assertOk(
    `5. rewash ${rewashTarget.shortId}`,
    await api(packager.token, 'POST', `/orders/items/${rewashTarget.id}/rewash`, {
      category: 'stain',
      note: 'QA: dog‘ qolgan',
    }),
  );
  order = assertOk('5b. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  const afterRewash = order.items.find((i) => i.id === rewashTarget.id);
  if (afterRewash?.itemStatus !== 'queued') {
    find(
      'FAIL',
      'Qayta yuvish holati',
      `kutilgan queued, keldi: ${afterRewash?.itemStatus}`,
    );
  } else {
    log(`OK  ${rewashTarget.shortId} → queued (rewash)`);
  }

  // ── 6. Qayta yuvish ──
  assertOk(
    `6a. re-wash start ${rewashTarget.shortId}`,
    await api(washer.token, 'PATCH', `/orders/items/${rewashTarget.id}/measure-and-wash`, {
      width: 2,
      length: 3,
    }),
  );
  assertOk(
    `6b. re-wash complete`,
    await api(washer.token, 'PATCH', `/orders/items/${rewashTarget.id}/complete-wash`, {
      dryingLocation: drySlots[0],
    }),
  );

  // ── 7. Qadoqlash (3 ta) ──
  order = assertOk('7. get before pack', await api(admin.token, 'GET', `/orders/${orderId}`));
  items = order.items;
  for (const [idx, item] of items.entries()) {
    const rack = rackSlots[idx % rackSlots.length];
    assertOk(
      `7a. start-packaging ${item.shortId}`,
      await api(packager.token, 'PATCH', `/orders/items/${item.id}/start-packaging`, {
        rackNumber: rack,
      }),
    );
    assertOk(
      `7b. complete-packaging ${item.shortId}`,
      await api(packager.token, 'PATCH', `/orders/items/${item.id}/complete-packaging`, {
        rackNumber: rack,
      }),
    );
  }

  order = assertOk('7c. get packaged', await api(admin.token, 'GET', `/orders/${orderId}`));
  log(`Status after pack: ${order.status} · items: ${order.items.map((i) => i.itemStatus).join(',')}`);

  // ── 8. Mijoz so‘rovi: omborga qo‘yish ──
  assertOk(
    '8a. request-storage',
    await api(operator.token, 'POST', `/orders/${orderId}/request-storage`, {
      storageReason: 'QA: mijoz kechroq oladi',
      expectedRetrievalAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    }),
  );
  assertOk(
    '8b. confirm-storage',
    await api(packager.token, 'POST', `/orders/${orderId}/confirm-storage`, {
      warehouseLocation: whSlots[0],
      expectedRetrievalAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    }),
  );
  order = assertOk('8c. get in storage', await api(admin.token, 'GET', `/orders/${orderId}`));
  if (order.status !== 'in_storage' && !order.storedAt) {
    find(
      'FAIL',
      'Ombor holati',
      `status=${order.status} storedAt=${order.storedAt} loc=${order.warehouseLocation}`,
    );
  } else {
    log(`OK  Omborda: status=${order.status} loc=${order.warehouseLocation}`);
  }

  // ── 9. Ombordan yetkazish rejalashtirish (buyum javonda qolishi kerak) ──
  const beforeLoc = order.warehouseLocation;
  const beforeStored = order.storedAt;
  assertOk(
    '9a. assign delivery (ombordan)',
    await api(operator.token, 'PATCH', `/orders/${orderId}/delivery-driver`, {
      deliveryDriverId: driverId,
      deliveryScheduledAt: new Date(Date.now() + 2 * 3600_000).toISOString(),
      deliveryNotes: 'QA: ombordan yetkazish',
    }),
  );
  order = assertOk('9b. get after schedule', await api(admin.token, 'GET', `/orders/${orderId}`));
  if (!order.storedAt && beforeStored) {
    find(
      'FAIL',
      'Rejalashtirish ombordan olib qo‘ydi',
      `storedAt yo‘qoldi (oldingi: ${beforeStored})`,
    );
  } else if (order.warehouseLocation !== beforeLoc && beforeLoc) {
    find(
      'FAIL',
      'Rejalashtirish joyini o‘chirdi',
      `oldingi=${beforeLoc} hozir=${order.warehouseLocation}`,
    );
  } else {
    log(`OK  Reja qo‘yildi, omborda qoldi (loc=${order.warehouseLocation})`);
  }

  // ── 10. Sexdan berish: bitta buyum «topilmadi» ──
  order = assertOk('10. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  items = order.items.filter((i) => i.itemStatus !== 'lost' && i.itemStatus !== 'cancelled');
  const missingItem = items[0];
  const liveItems = items.slice(1);

  assertOk(
    `10a. missing-at-dispatch ${missingItem.shortId}`,
    await api(packager.token, 'PATCH', `/orders/items/${missingItem.id}/missing-at-dispatch`, {
      reason: 'QA: javon R1 da yo‘q — qidirildi',
    }),
  );

  // Loss case ochilganmi?
  const losses = assertOk(
    '10b. losses list',
    await api(admin.token, 'GET', '/losses?section=open'),
  );
  const lossList = losses.data || losses.items || losses;
  const lossCase = (Array.isArray(lossList) ? lossList : []).find(
    (c) => c.orderItemId === missingItem.id || c.shortId === missingItem.shortId,
  );
  if (!lossCase) {
    find('FAIL', 'Loss case ochilmadi', `item ${missingItem.shortId} uchun ochiq ish yo‘q`);
  } else {
    log(`OK  Loss case: ${lossCase.id} kind=${lossCase.kind}`);
  }

  // ── 11. Qolgan buyumlarni sexdan berish + yetkazish ──
  // Dual dispatch: staff + driver
  assertOk(
    '11a. workshop-release (staff)',
    await api(packager.token, 'POST', `/orders/${orderId}/workshop-release`),
  );
  // Driver may need to confirm dispatch too
  const release2 = await api(driver.token, 'POST', `/orders/${orderId}/workshop-release`);
  if (release2.ok) log('OK  11b. workshop-release (driver)');
  else log(`INFO driver release: ${release2.status} ${JSON.stringify(release2.data)}`);

  order = assertOk('11c. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  log(`After release: status=${order.status} releasedAt=${order.workshopReleasedAt} prevWH=${order.previousWarehouseLocation}`);

  if (order.storedAt) {
    find('WARN', 'Sexdan berilgach storedAt qolgan', String(order.storedAt));
  }

  assertOk(
    '11d. start-delivery',
    await api(driver.token, 'POST', `/orders/${orderId}/start-delivery`),
  );

  // ── 12. Mijoz qabul qilmadi → omborga qaytarish ──
  assertOk(
    '12a. return-to-storage',
    await api(driver.token, 'POST', `/orders/${orderId}/return-to-storage`, {
      disposition: 'storage',
      note: 'QA: mijoz uyda yo‘q — omborga',
    }),
  );
  order = assertOk('12b. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  if (!order.returnHandedAt) {
    find('FAIL', 'returnHandedAt yozilmadi', `status=${order.status}`);
  }
  if (!order.deliveryDriverId) {
    find('FAIL', 'Qaytarishda haydovchi uzildi', 'deliveryDriverId null');
  } else {
    log('OK  Qaytarish: haydovchi biriktirilgan qoldi');
  }

  // Default disposition from warehouse origin
  const cameFromWh = Boolean(order.previousWarehouseLocation);
  log(`previousWarehouseLocation=${order.previousWarehouseLocation} cameFromWh=${cameFromWh}`);

  assertOk(
    '12c. confirm-intake (omborga)',
    await api(packager.token, 'POST', `/orders/${orderId}/confirm-intake`, {
      disposition: 'storage',
      warehouseLocation: whSlots[0],
      note: 'QA: qaytib omborga',
    }),
  );
  order = assertOk('12d. get after return intake', await api(admin.token, 'GET', `/orders/${orderId}`));
  log(`After return intake: status=${order.status} loc=${order.warehouseLocation} storedAt=${order.storedAt}`);
  if (order.workshopReleasedAt) {
    find(
      'FAIL',
      'Omborga qaytganda workshopReleasedAt qolgan',
      String(order.workshopReleasedAt),
    );
  } else {
    log('OK  Sexdan-berish bayroqlari tozalandi');
  }

  // ── 13. Tovon (loss case) ──
  if (lossCase) {
    // Expense: amount, category, note, orderItemId, paidBy=company_cash
    // (lossCaseId server orderItemId dan topadi; orderId DTO da yo‘q)
    const expense = await api(admin.token, 'POST', '/expenses', {
      category: 'compensation',
      amount: 50000,
      note: `QA tovon — buyum ${missingItem.shortId}`,
      orderItemId: missingItem.id,
      paidBy: 'company_cash',
    });
    if (expense.ok) {
      log(`OK  13a. tovon chiqimi: ${expense.data?.id || 'created'}`);
    } else {
      find('FAIL', 'Tovon chiqimi', `${expense.status} ${JSON.stringify(expense.data)}`);
    }

    const resolved = await api(admin.token, 'POST', `/losses/${lossCase.id}/resolve`, {
      outcome: 'compensated',
      conclusion: 'QA: mijozga tovon to‘landi, buyum topilmadi',
    });
    if (resolved.ok) log('OK  13b. loss resolve compensated');
    else find('FAIL', 'Loss resolve', JSON.stringify(resolved.data));
  }

  // ── 14. Yana yetkazish + mijoz qayta yuvishga qaytaradi ──
  order = assertOk('14. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  // may need confirm storage if pending_storage
  if (order.status === 'pending_storage') {
    assertOk(
      '14a. confirm-storage again',
      await api(packager.token, 'POST', `/orders/${orderId}/confirm-storage`, {
        warehouseLocation: 'WH-B',
      }),
    );
  }

  assertOk(
    '14b. schedule delivery again',
    await api(operator.token, 'PATCH', `/orders/${orderId}/delivery-driver`, {
      deliveryDriverId: driverId,
      deliveryScheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    }),
  );

  assertOk(
    '14b2. workshop-release (staff, 2-reys)',
    await api(packager.token, 'POST', `/orders/${orderId}/workshop-release`),
  );
  assertOk(
    '14b3. workshop-release (driver, 2-reys)',
    await api(driver.token, 'POST', `/orders/${orderId}/workshop-release`),
  );
  assertOk(
    '14c. start-delivery',
    await api(driver.token, 'POST', `/orders/${orderId}/start-delivery`),
  );

  order = assertOk('14d. get', await api(admin.token, 'GET', `/orders/${orderId}`));
  const liveNow = (order.items || []).filter(
    (i) => i.itemStatus !== 'lost' && i.itemStatus !== 'cancelled',
  );
  if (liveNow.length < 1) {
    find('FAIL', 'Tirik buyum qolmadi', 'qayta yuvishga qaytarish uchun kerak');
  } else {
    const rewashFromDelivery = liveNow[0];
    const remainingLive = liveNow.length;
    const rewashRet = await api(driver.token, 'POST', `/orders/${orderId}/return-for-rewash`, {
      itemIds: [rewashFromDelivery.id],
      category: 'incomplete',
      note: 'QA: mijoz sifatga norozi',
    });
    if (rewashRet.ok) {
      log(`OK  14e. return-for-rewash ${rewashFromDelivery.shortId}`);
      order = assertOk('14e2. get after partial rewash', await api(admin.token, 'GET', `/orders/${orderId}`));
      const stillOnParent = (order.items || []).some((i) => i.id === rewashFromDelivery.id);
      if (remainingLive > 1 && stillOnParent) {
        find(
          'FAIL',
          'Qisman qayta yuvish split bo‘lmadi',
          `${rewashFromDelivery.shortId} hali asosiy buyurtmada`,
        );
      } else if (remainingLive > 1) {
        log(`OK  ${rewashFromDelivery.shortId} sub-buyurtmaga ajratildi`);
      }
    } else {
      find(
        'WARN',
        'return-for-rewash',
        `${rewashRet.status} ${JSON.stringify(rewashRet.data)} — to‘liq return-to-storage sinab ko‘riladi`,
      );
      assertOk(
        '14e2. return-to-storage rewash',
        await api(driver.token, 'POST', `/orders/${orderId}/return-to-storage`, {
          disposition: 'rewash',
          note: 'QA: mijoz qayta yuvish so‘radi',
        }),
      );
      assertOk(
        '14e3. confirm-intake rewash',
        await api(packager.token, 'POST', `/orders/${orderId}/confirm-intake`, {
          disposition: 'rewash',
          category: 'incomplete',
          note: 'QA: qayta yuvish',
          intakeLocation: 'B',
        }),
      );
    }
  }

  // ── 15. Terminal buyum bilan to‘lov yopish (agar yetkazilgan bo‘lsa) ──
  order = assertOk('15. final get', await api(admin.token, 'GET', `/orders/${orderId}`));
  log(
    `FINAL status=${order.status} items=${(order.items || [])
      .map((i) => `${i.shortId}:${i.itemStatus}`)
      .join(', ')} total=${order.totalAmount} paid=${order.paidAmount}`,
  );

  // Try collect if out_for_delivery
  if (order.status === 'out_for_delivery') {
    const due = Number(order.totalAmount) - Number(order.paidAmount || 0);
    const collect = await api(driver.token, 'POST', `/payments/orders/${orderId}/collect`, {
      lines: due > 0 ? [{ paymentMethod: 'cash', amount: due }] : [],
    });
    if (collect.ok) log('OK  15b. collect payment with terminal items present');
    else {
      find(
        'FAIL',
        'To‘lov yopish (terminal buyum bor)',
        `${collect.status} ${JSON.stringify(collect.data)}`,
      );
    }
  }

  // ── Report ──
  console.log('\n========== QA NATIJA ==========');
  console.log(`Buyurtma: #${orderNumber} (${orderId})`);
  console.log(`Qadamlar: ${steps.length}`);
  console.log(`Topilmalar: ${findings.length}`);
  for (const f of findings) {
    console.log(`- [${f.severity}] ${f.title}: ${f.detail}`);
  }
  if (findings.length === 0) {
    console.log('FAIL/WARN topilmadi (asosiy oqim o‘tdi).');
  }
  console.log('================================\n');

  // write report file
  const fs = await import('fs');
  fs.writeFileSync(
    'qa-full-order-report.json',
    JSON.stringify({ orderId, orderNumber, steps, findings, final: order }, null, 2),
  );
}

main().catch((err) => {
  console.error('\nABORT:', err.message);
  process.exit(1);
});
