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

const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';

export const AVAILABLE_GEMINI_MODELS = [
  { id: 'gemini-3.6-flash', label: 'VyaparAI Vision & Speed' },
  { id: 'gemini-3.5-flash-lite', label: 'VyaparAI Fast' },
  { id: 'gemini-3.1-flash-lite', label: 'VyaparAI Lite' },
  { id: 'gemini-3.8-flash', label: 'VyaparAI Pro (Latest)' },
  { id: 'gemini-3.7-flash', label: 'VyaparAI Turbo' },
  { id: 'gemini-flash-lite-latest', label: 'VyaparAI Auto-Lite' },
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

const BACKUP_GEMINI_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.7-flash',
];

const isRetryableGeminiFailure = (status, message) => {
  if (status === 404 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return /high demand|overloaded|quota|not found|unavailable|temporarily/i.test(String(message || ''));
};

const callGeminiApi = async ({
  prompt,
  systemInstruction,
  requestedModel,
  inlineData,
  responseMimeType,
  temperature = 0.4,
  maxOutputTokens = 600,
}) => {
  if (testAiGenerator) {
    return testAiGenerator({
      prompt,
      systemInstruction,
      model: requestedModel,
      inlineData,
      responseMimeType,
    });
  }

  const { configured, apiKey, model } = getGeminiConfig(requestedModel);
  if (!configured) {
    return null;
  }

  const parts = [{ text: prompt }];
  if (inlineData?.data && inlineData?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: inlineData.mimeType,
        data: inlineData.data,
      },
    });
  }

  const generationConfig = {
    temperature,
    maxOutputTokens,
  };
  if (responseMimeType) {
    generationConfig.responseMimeType = responseMimeType;
  }

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [{ role: 'user', parts }],
    generationConfig,
  });

  const candidateModels = Array.from(new Set([model, ...BACKUP_GEMINI_MODELS])).slice(0, 5);
  let lastError = null;

  for (let i = 0; i < candidateModels.length; i += 1) {
    const candidateModel = candidateModels[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidateModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    let response;
    let payload = {};
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
        signal: AbortSignal.timeout(10000),
      });
      payload = await response.json().catch(() => ({}));
    } catch (fetchErr) {
      lastError = createHttpError(fetchErr?.message || 'Gemini request failed', 502);
      if (i < candidateModels.length - 1) continue;
      throw lastError;
    }

    if (!response.ok) {
      const msg = payload?.error?.message || `Gemini API error (${response.status})`;
      lastError = createHttpError(msg, 502);
      if (i < candidateModels.length - 1 && isRetryableGeminiFailure(response.status, msg)) {
        continue;
      }
      throw lastError;
    }

    const text = payload?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text)
      .filter(Boolean)
      .join('\n')
      .trim();

    if (text) {
      return text;
    }

    lastError = createHttpError('Gemini returned an empty response', 502);
  }

  throw lastError || createHttpError('Gemini request failed', 502);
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

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_IMAGE_BASE64_CHARS = 5 * 1024 * 1024;

const IGNORED_MATCH_TOKENS = new Set([
  'kg',
  'g',
  'gm',
  'gms',
  'gram',
  'grams',
  'kilo',
  'l',
  'ltr',
  'litre',
  'liter',
  'ml',
  'pc',
  'pcs',
  'pkt',
  'pack',
  'packet',
  'box',
  'bottle',
  'x',
  'nos',
  'no',
]);

const parseImageInput = (rawImage, rawMimeType) => {
  if (typeof rawImage !== 'string' || !rawImage.trim()) {
    throw createHttpError('Please upload or capture a photo of the customer list.', 400);
  }

  let data = rawImage.trim();
  let mimeType = typeof rawMimeType === 'string' ? rawMimeType.trim().toLowerCase() : '';

  const dataUriMatch = data.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is);
  if (dataUriMatch) {
    mimeType = dataUriMatch[1].toLowerCase();
    data = dataUriMatch[2];
  }

  if (!mimeType) {
    mimeType = 'image/jpeg';
  }
  if (mimeType === 'image/jpg') {
    mimeType = 'image/jpeg';
  }
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    throw createHttpError(
      'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.',
      400
    );
  }

  const cleanBase64 = data.replace(/\s+/g, '');
  if (!cleanBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    throw createHttpError('Invalid base64 image payload.', 400);
  }
  if (cleanBase64.length > MAX_IMAGE_BASE64_CHARS) {
    throw createHttpError(
      'Image is too large. Please retake or compress the list photo under 3.5 MB.',
      413
    );
  }

  return { mimeType, data: cleanBase64 };
};

const extractJsonObject = (rawText) => {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // Fall through to unified error below
      }
    }
    throw createHttpError(
      'Could not read items clearly from this image. Please try a clearer photo.',
      502
    );
  }
};

const tokenizeForMatch = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .split(/\s+/)
    .filter(
      (token) =>
        token.length >= 2 &&
        !IGNORED_MATCH_TOKENS.has(token) &&
        !/^\d+(?:kg|g|gm|gms|gram|grams|kilo|l|ltr|litre|liter|ml|pc|pcs|pkt|w)?$/i.test(token)
    );

const findFallbackCatalogProduct = (rawText, products) => {
  const cleanRaw = String(rawText || '').trim().toLowerCase();
  if (!cleanRaw) return null;

  const queryTokens = tokenizeForMatch(cleanRaw);
  let bestProduct = null;
  let bestScore = 0;

  for (const product of products) {
    const sku = String(product.sku || '').trim().toLowerCase();
    const barcode = String(product.barcode || '').trim().toLowerCase();
    const name = String(product.productName || '').trim().toLowerCase();
    const haystack = `${name} ${String(product.brand || '').toLowerCase()} ${sku}`;

    if ((sku && cleanRaw.includes(sku)) || (barcode && cleanRaw.includes(barcode))) {
      return product;
    }

    if (name && (cleanRaw.includes(name) || name.includes(cleanRaw))) {
      const lenRatio = Math.min(cleanRaw.length, name.length) / Math.max(cleanRaw.length, name.length);
      const score = 0.8 + lenRatio * 0.2;
      if (score > bestScore) {
        bestScore = score;
        bestProduct = product;
      }
      continue;
    }

    if (queryTokens.length === 0) continue;
    const productTokens = new Set(tokenizeForMatch(haystack));
    let overlap = 0;
    for (const token of queryTokens) {
      if (productTokens.has(token)) overlap += 1;
    }
    if (overlap === 0) continue;

    const score = overlap / Math.max(queryTokens.length, 1);
    if (score >= 0.5 && score > bestScore) {
      bestScore = score;
      bestProduct = product;
    }
  }

  return bestProduct;
};

const parseQuantityValue = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.min(10000, Math.round(num * 100) / 100);
};

const LIST_SCAN_SYSTEM_INSTRUCTION = `You are VyaparAI Vision, an assistant for Indian retail/kirana shopkeepers.
Your job is to read handwritten or printed customer shopping lists (in English, Hindi Devanagari, or Hinglish) from a photo and match each line item to the shopkeeper's exact Product Catalog.
Always return valid JSON only matching this exact schema:
{
  "customerHint": "",
  "matched": [
    {
      "productId": "exact productId from catalog",
      "quantity": 1,
      "rawText": "exact item text from image",
      "confidence": "high"
    }
  ],
  "unmatched": [
    {
      "rawText": "exact item text from image",
      "quantity": 1,
      "reason": "Not found in catalog or unreadable"
    }
  ]
}
Rules:
- Use ONLY exact productId values present in the provided catalog. Never invent IDs.
- Common Indian retail equivalents (e.g. Chini/चीनी -> Sugar, Aata/आटा -> Atta/Wheat Flour, Tel/तेल -> Oil, Doodh/दूध -> Milk, Chai/चाय -> Tea) should be matched accurately to the closest catalog item when unambiguous.
- Extract positive numeric quantity adjusted to the matched catalog item's unit when evident, otherwise default quantity to 1.
- Confidence must be "high", "medium", or "low".
- Put any unreadable or out-of-catalog line items in "unmatched".`;

export const parseBillImageWithAi = async (
  userId,
  { imageBase64, mimeType, model: requestedModel } = {}
) => {
  const inlineData = parseImageInput(imageBase64, mimeType);
  const visionModel = requestedModel || process.env.GEMINI_VISION_MODEL || DEFAULT_GEMINI_MODEL;
  const activeConfig = getGeminiConfig(visionModel);

  if (!testAiGenerator && !activeConfig.configured) {
    throw createHttpError(
      'VyaparAI image scanning requires GEMINI_API_KEY configured on the server.',
      503
    );
  }

  const products = await Product.find({
    userId,
    status: { $ne: 'Inactive' },
  })
    .select('productName sku barcode category brand unit sellingPrice currentStock minimumStock')
    .sort({ productName: 1 })
    .lean();

  if (products.length === 0) {
    throw createHttpError(
      'No active products found in your catalog. Add products before scanning a bill list.',
      400
    );
  }

  const catalogForPrompt = products.map((product) => ({
    productId: String(product._id),
    name: product.productName,
    brand: product.brand || '',
    sku: product.sku || '',
    unit: product.unit || 'pcs',
    price: Number(product.sellingPrice) || 0,
    stock: Number(product.currentStock) || 0,
  }));

  const prompt = `Match every item visible in this customer shopping list image against the shop's Product Catalog below.

Product Catalog (${catalogForPrompt.length} items):
${JSON.stringify(catalogForPrompt)}

Return JSON strictly with "customerHint", "matched", and "unmatched".`;

  const rawAiText = await callGeminiApi({
    prompt,
    systemInstruction: LIST_SCAN_SYSTEM_INSTRUCTION,
    requestedModel: visionModel,
    inlineData,
    responseMimeType: 'application/json',
    temperature: 0.1,
    maxOutputTokens: 2048,
  });

  if (!rawAiText) {
    throw createHttpError(
      'VyaparAI could not process this list image. Check Gemini API configuration.',
      502
    );
  }

  const parsed = extractJsonObject(rawAiText);
  const rawMatched = Array.isArray(parsed?.matched) ? parsed.matched : [];
  const rawUnmatched = Array.isArray(parsed?.unmatched) ? parsed.unmatched : [];

  const productById = new Map(products.map((p) => [String(p._id), p]));
  const combinedMatchedById = new Map();
  const unmatchedItems = [];

  const mergeCatalogMatch = (catalogProduct, requestedQty, rawText, confidence) => {
    const pid = String(catalogProduct._id);
    const existing = combinedMatchedById.get(pid);
    if (existing) {
      existing.requestedQty = Math.round((existing.requestedQty + requestedQty) * 100) / 100;
      if (rawText && !existing.rawTexts.includes(rawText)) {
        existing.rawTexts.push(rawText);
      }
      return;
    }
    combinedMatchedById.set(pid, {
      product: catalogProduct,
      requestedQty,
      rawTexts: rawText ? [rawText] : [catalogProduct.productName],
      confidence,
    });
  };

  for (const entry of rawMatched) {
    const rawText = String(entry?.rawText || '').trim();
    const requestedQty = parseQuantityValue(entry?.quantity);
    const catalogProduct =
      (entry?.productId && productById.get(String(entry.productId))) ||
      findFallbackCatalogProduct(rawText, products);

    if (!catalogProduct) {
      if (rawText) {
        unmatchedItems.push({
          rawText,
          quantity: requestedQty,
          reason: 'No matching product found in catalog',
          outOfStock: false,
        });
      }
      continue;
    }

    const confidence = ['high', 'medium', 'low'].includes(entry?.confidence)
      ? entry.confidence
      : 'medium';
    mergeCatalogMatch(catalogProduct, requestedQty, rawText, confidence);
  }

  // Give deterministic fallback matcher one chance to recover any AI-missed catalog items
  for (const entry of rawUnmatched) {
    const rawText = String(entry?.rawText || '').trim();
    if (!rawText) continue;
    const requestedQty = parseQuantityValue(entry?.quantity);
    const recoveredProduct = findFallbackCatalogProduct(rawText, products);

    if (recoveredProduct) {
      mergeCatalogMatch(recoveredProduct, requestedQty, rawText, 'medium');
      continue;
    }

    unmatchedItems.push({
      rawText,
      quantity: requestedQty,
      reason: String(entry?.reason || 'Not found in catalog').trim(),
      outOfStock: false,
    });
  }

  const matchedItems = [];
  let stockAdjustedCount = 0;

  for (const [pid, entry] of combinedMatchedById.entries()) {
    const { product, requestedQty, rawTexts, confidence } = entry;
    const availableStock = Math.max(0, Number(product.currentStock) || 0);
    const unit = product.unit || 'pcs';
    const rawText = rawTexts.join(', ');

    if (availableStock <= 0) {
      unmatchedItems.push({
        rawText,
        quantity: requestedQty,
        reason: `Out of stock (${product.productName})`,
        outOfStock: true,
        suggestedProductId: pid,
        suggestedProductName: product.productName,
      });
      continue;
    }

    const quantity = Math.min(requestedQty, availableStock);
    const stockWarning =
      requestedQty > availableStock
        ? `Requested ${requestedQty}, capped to available stock (${availableStock} ${unit})`
        : null;
    if (stockWarning) {
      stockAdjustedCount += 1;
    }

    matchedItems.push({
      productId: pid,
      productName: product.productName,
      sku: product.sku || '',
      category: product.category || 'General',
      unit,
      sellingPrice: Number(product.sellingPrice) || 0,
      currentStock: availableStock,
      minimumStock: Number(product.minimumStock) || 0,
      requestedQty,
      quantity,
      rawText,
      confidence,
      stockWarning,
    });
  }

  return {
    source: 'gemini',
    model: activeConfig.model,
    customerHint: typeof parsed?.customerHint === 'string' ? parsed.customerHint.trim() : '',
    matchedItems,
    unmatchedItems,
    summary: {
      totalLinesDetected: matchedItems.length + unmatchedItems.length,
      matchedCount: matchedItems.length,
      unmatchedCount: unmatchedItems.length,
      stockAdjustedCount,
    },
  };
};
