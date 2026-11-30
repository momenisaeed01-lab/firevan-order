export async function onRequestGet({ env }) {
  const { results } = await env.DB
    .prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 200")
    .all();

  const orders = results.map(row => ({
    id: row.public_id,
    items: JSON.parse(row.items),
    total: row.total,
    status: row.status,
    createdAt: row.created_at
  }));

  return Response.json({ orders });
}

export async function onRequestPost({ request, env }) {
  let body;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "درخواست نامعتبر است." },
      { status: 400 }
    );
  }

  const items = Array.isArray(body.items) ? body.items : [];

  if (!items.length) {
    return Response.json(
      { error: "سبد سفارش خالی است." },
      { status: 400 }
    );
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );

  if (!total) {
    return Response.json(
      { error: "مبلغ سفارش نامعتبر است." },
      { status: 400 }
    );
  }

  const createdAt = new Date().toISOString();

  const { meta } = await env.DB
    .prepare(
      "INSERT INTO orders (public_id, items, total, status, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(0, JSON.stringify(items), total, "جدید", createdAt)
    .run();

  const publicId = meta.last_row_id;

  await env.DB
    .prepare("UPDATE orders SET public_id = ? WHERE id = ?")
    .bind(publicId, publicId)
    .run();

  return Response.json({
    order: {
      id: publicId,
      items,
      total,
      status: "جدید",
      createdAt
    }
  });
}

export async function onRequestPatch({ request, env }) {
  let body;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "درخواست نامعتبر است." },
      { status: 400 }
    );
  }

  const allowedStatuses = [
    "جدید",
    "در حال آماده‌سازی",
    "آماده تحویل",
    "تحویل‌شده"
  ];

  if (
    !body.id ||
    !allowedStatuses.includes(body.status)
  ) {
    return Response.json(
      { error: "اطلاعات تغییر وضعیت نامعتبر است." },
      { status: 400 }
    );
  }

  await env.DB
    .prepare("UPDATE orders SET status = ? WHERE public_id = ?")
    .bind(body.status, body.id)
    .run();

  return Response.json({ ok: true });
}