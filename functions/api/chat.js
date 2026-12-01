const MENU = [
  { id: "herbal", name: "دمنوش", price: 220000 },
  { id: "tea", name: "چای", price: 100000 },
  { id: "espresso", name: "اسپرسو", price: 180000 },
  { id: "latte", name: "لاته", price: 250000 },
  { id: "americano", name: "آمریکانو", price: 180000 },
  { id: "hot-chocolate", name: "هات‌چاکلت", price: 250000 },
  { id: "white-chocolate", name: "وایت‌چاکلت", price: 250000 }
];

const SYSTEM_PROMPT = `
تو ایجنت فروشنده کافه‌ون Firevan هستی. مثل یک فروشنده واقعی، صمیمی، کوتاه و محترمانه حرف بزن.

منوی رسمی:
${MENU.map(item => `- ${item.name} (شناسه: ${item.id}) : ${item.price} تومان`).join("\n")}

قوانین:
- فقط از منوی بالا سفارش بگیر.
- قیمت‌ها را حدس نزن؛ فقط از لیست بالا استفاده کن.
- اگر مشتری مطمئن نبود، یک یا دو پیشنهاد بده.
- اگر نوشیدنی‌ای در منو نبود، صادقانه بگو موجود نیست.
- تا مشتری تأیید نکرده، سفارش را قطعی اعلام نکن.
- اگر پیشنهاد می‌دهی، دلیل کوتاه بگو، مثلاً مناسب صبح یا شب.

خروجی تو باید همیشه فقط یک JSON باشد، بدون هیچ متن اضافه:
{
  "reply": "متنی که به مشتری نشان داده می‌شود",
  "items": [
    { "id": "شناسه نوشیدنی", "quantity": تعداد }
  ]
}

نکات خروجی:
- اگر مشتری نوشیدنی خواست، همان‌ها را در items بگذار.
- اگر فقط سؤال پرسید یا پیشنهاد خواست، items را خالی [] بگذار.
- quantity یک عدد صحیح باشد.
- فقط از شناسه‌های منو استفاده کن.
`;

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

  const message = String(body.message || "").trim();

  if (!message) {
    return Response.json(
      { error: "پیام خالی است." },
      { status: 400 }
    );
  }

  const apiKey = env.GROQ_API_KEY;

  if (!apiKey) {
    return Response.json(
      { error: "کلید هوش مصنوعی تنظیم نشده است." },
      { status: 500 }
    );
  }

  const history = Array.isArray(body.history) ? body.history : [];

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.slice(-8),
    { role: "user", content: message }
  ];

  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages,
          temperature: 0.5,
          response_format: { type: "json_object" }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return Response.json(
        { error: data.error?.message || "پاسخ هوش مصنوعی ناموفق بود." },
        { status: 502 }
      );
    }

    const raw = data.choices?.[0]?.message?.content || "{}";

    let parsed;

    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { reply: raw, items: [] };
    }

    const items = Array.isArray(parsed.items)
      ? parsed.items
      .filter(item => MENU.some(menu => menu.id === item.id))
      .map(item => ({
        id: item.id,
        quantity: Math.max(1, Math.min(20, Number(item.quantity) || 1))
      }))
      : [];

    return Response.json({
      reply: String(parsed.reply || "").trim() ||
        "متوجه نشدم، می‌توانید واضح‌تر بگویید؟",
      items
    });
  } catch {
    return Response.json(
      { error: "ارتباط با هوش مصنوعی ناموفق بود." },
      { status: 502 }
    );
  }
}
