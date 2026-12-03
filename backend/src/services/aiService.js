import Expense from '../models/Expense.js';
import Product from '../models/Product.js';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Settings from '../models/Settings.js';

const createHttpError = (message, statusCode = 500) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

export const AVAILABLE_GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Latest)' },
  { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
  { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite Latest' },
];

let testAiGenerator = null;
export const setAiGeneratorForTests = (fn) => {
  testAiGenerator = fn;
};

export const getGeminiConfig = (requestedModel) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const envModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const cleanRequested = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  const model = /^gemini-[a-z0-9.-]+$/i.test(cleanRequested) ? cleanRequested : envModel;
  return {
    configured: Boolean(apiKey),
    apiKey,
    model,
    availableModels: AVAILABLE_GEMINI_MODELS,
  };
};

/**
 * Summarize the authenticated user's live MongoDB business data
 * into a compact, structured context object for Gemini.
 */
export const buildBusinessContext = async (userId) => {
  const [products, sales, purchases, expenses, settings] = await Promise.all([
    Product.find({ userId }).lean(),
    Sale.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(100).lean(),
    Purchase.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(50).lean(),
    Expense.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(50).lean(),
    Settings.findOne({ userId }).lean(),
  ]);

  const totalRevenue = sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
  const totalReceivables = sales.reduce((s, x) => s + (Number(x.remainingAmount) || 0), 0);
  const totalPurchases = purchases.reduce((s, x) => s + (Number(x.total) || 0), 0);
  const totalPayables = purchases.reduce((s, x) => s + (Number(x.remainingAmount) || 0), 0);
  const totalExpenses = expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);

  const lowStockItems = products
    .filter((p) => (Number(p.currentStock) || 0) <= (Number(p.minimumStock) || 5))
    .slice(0, 10)
    .map((p) => ({
      name: p.productName,
      stock: p.currentStock,
      minStock: p.minimumStock,
      unit: p.unit || 'pcs',
    }));

  const productSalesMap = new Map();
  sales.forEach((sale) => {
    (sale.items || []).forEach((item) => {
      const name = item.productName || 'Item';
      const prev = productSalesMap.get(name) || { name, qty: 0, revenue: 0 };
      prev.qty += Number(item.quantity) || 0;
      prev.revenue += Number(item.lineTotal) || 0;
      productSalesMap.set(name, prev);
    });
  });

  const topProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const pendingCustomersMap = new Map();
  sales.forEach((s) => {
    const due = Number(s.remainingAmount) || 0;
    if (due <= 0) return;
    const name = s.customerName || 'Customer';
    pendingCustomersMap.set(name, (pendingCustomersMap.get(name) || 0) + due);
  });

  const topDebtors = Array.from(pendingCustomersMap.entries())
    .map(([name, due]) => ({ name, due: Math.round(due) }))
    .sort((a, b) => b.due - a.due)
    .slice(0, 5);

  return {
    businessName: settings?.businessName || 'VyaparDesk Store',
    totalProducts: products.length,
    totalSalesCount: sales.length,
    totalRevenue: Math.round(totalRevenue),
    totalReceivables: Math.round(totalReceivables),
    totalPurchases: Math.round(totalPurchases),
    totalPayables: Math.round(totalPayables),
    totalExpenses: Math.round(totalExpenses),
    lowStockCount: lowStockItems.length,
    lowStockItems,
    topProducts,
    topDebtors,
  };
};

const callGeminiApi = async ({ prompt, systemInstruction, requestedModel }) => {
  if (testAiGenerator) {
    return testAiGenerator({ prompt, systemInstruction, model: requestedModel });
  }

  const { configured, apiKey, model } = getGeminiConfig(requestedModel);
  if (!configured) {
    return null;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 600,
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = payload?.error?.message || `Gemini API error (${response.status})`;
    throw createHttpError(msg, 502);
  }

  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text)
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!text) {
    throw createHttpError('Gemini returned an empty response', 502);
  }

  return text;
};

const buildLocalFallbackAnswer = (ctx, question = '') => {
  const q = question.toLowerCase();
  if (q.includes('udhaar') || q.includes('due') || q.includes('pending') || q.includes('collect')) {
    const top = ctx.topDebtors[0];
    return top
      ? `Abhi total ₹${ctx.totalReceivables.toLocaleString('en-IN')} Udhaar baaki hai. Sabse zyada ${top.name} (₹${top.due.toLocaleString('en-IN')}) ka due hai — Udhaar section se WhatsApp reminder bhejein.`
      : 'Abhi koi Udhaar pending nahi hai! Sab payments clear hain.';
  }
  if (q.includes('stock') || q.includes('order') || q.includes('khatam')) {
    if (ctx.lowStockItems.length === 0) {
      return 'Sabhi products ka stock healthy hai! Koi urgent reorder nahi chahiye.';
    }
    const list = ctx.lowStockItems.slice(0, 3).map((i) => `${i.name} (${i.stock} ${i.unit})`).join(', ');
    return `${ctx.lowStockItems.length} items low stock mein hain: ${list}. Niche Stockout table se "Order on WhatsApp" click karein.`;
  }
  return [
    `📊 *${ctx.businessName} Summary:*`,
    `• Total Sales: ₹${ctx.totalRevenue.toLocaleString('en-IN')} (${ctx.totalSalesCount} bills)`,
    `• Pending Udhaar: ₹${ctx.totalReceivables.toLocaleString('en-IN')}`,
    `• Low Stock Alerts: ${ctx.lowStockCount} items`,
    `• Total Expenses: ₹${ctx.totalExpenses.toLocaleString('en-IN')}`,
    ``,
    `_(Note: Full AI answers ke liye backend/.env mein free GEMINI_API_KEY add karein.)_`,
  ].join('\n');
};

const SYSTEM_INSTRUCTION = `You are VyaparAI, a sharp, practical AI business advisor for an Indian retail/wholesale shopkeeper using VyaparDesk.
Respond in clean, friendly Hinglish (easy Hindi + English business terms) with bullet points and exact ₹ INR numbers from the provided store data.
Keep answers concise (under 140 words), actionable, and never invent numbers not present in the context.`;

export const generateExecutiveBrief = async (userId, requestedModel) => {
  const ctx = await buildBusinessContext(userId);
  const prompt = `Here is the live store data for "${ctx.businessName}":
${JSON.stringify(ctx, null, 2)}

Give a crisp 4-bullet AI Business Brief covering:
1. Sales & cashflow health
2. Urgent stockout/reorder action
3. Udhaar collection priority
4. One smart growth tip for this week.`;

  const activeConfig = getGeminiConfig(requestedModel);
  const aiText = await callGeminiApi({
    prompt,
    systemInstruction: SYSTEM_INSTRUCTION,
    requestedModel,
  });

  if (!aiText) {
    return {
      source: 'local-fallback',
      configured: false,
      model: activeConfig.model,
      answer: buildLocalFallbackAnswer(ctx, 'summary'),
    };
  }

  return {
    source: 'gemini',
    configured: true,
    model: activeConfig.model,
    answer: aiText,
  };
};

export const askVyaparAi = async (userId, question, requestedModel) => {
  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) {
    throw createHttpError('Please enter a question for VyaparAI.', 400);
  }

  const ctx = await buildBusinessContext(userId);
  const prompt = `Live store data for "${ctx.businessName}":
${JSON.stringify(ctx, null, 2)}

Shopkeeper's Question: "${cleanQuestion}"

Answer directly using only the live numbers above.`;

  const activeConfig = getGeminiConfig(requestedModel);
  const aiText = await callGeminiApi({
    prompt,
    systemInstruction: SYSTEM_INSTRUCTION,
    requestedModel,
  });

  if (!aiText) {
    return {
      source: 'local-fallback',
      configured: false,
      model: activeConfig.model,
      answer: buildLocalFallbackAnswer(ctx, cleanQuestion),
    };
  }

  return {
    source: 'gemini',
    configured: true,
    model: activeConfig.model,
    answer: aiText,
  };
};
