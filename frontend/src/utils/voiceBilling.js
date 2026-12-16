/**
 * Voice-to-Bill parser for Indian retail POS (English + Hinglish).
 * Converts phrases like "2 Tata Salt aur 1 Aashirvaad Atta" into matched { product, quantity } items.
 */

const WORD_NUMBERS = {
  ek: 1,
  one: 1,
  a: 1,
  an: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  char: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhe: 6,
  six: 6,
  saat: 7,
  seven: 7,
  aath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
};

const STOP_WORDS = new Set([
  'add',
  'karo',
  'kardo',
  'dena',
  'do',
  'chahiye',
  'packet',
  'packets',
  'pcs',
  'piece',
  'pieces',
  'kg',
  'kilo',
  'bag',
  'bags',
  'bottle',
  'bottles',
  'ltr',
  'liter',
  'litre',
]);

const normalizeText = (s = '') =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const scoreProductMatch = (phrase, product) => {
  const cleanPhrase = normalizeText(phrase);
  const prodName = normalizeText(product?.productName || '');
  if (!cleanPhrase || !prodName) return 0;

  if (prodName === cleanPhrase) return 100;
  if (prodName.includes(cleanPhrase)) return 80 + cleanPhrase.length;

  const phraseTokens = cleanPhrase
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  if (phraseTokens.length === 0) return 0;

  let matched = 0;
  for (const token of phraseTokens) {
    if (prodName.includes(token)) matched++;
  }
  if (matched === 0) return 0;
  return Math.round((matched / phraseTokens.length) * 65) + matched * 5;
};

export const parseVoiceOrder = (transcript = '', products = []) => {
  const segments = String(transcript)
    .split(/\s*(?:,|aur|and|\+|&)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const matchedItems = [];

  for (const seg of segments) {
    const tokens = normalizeText(seg).split(' ').filter(Boolean);
    if (tokens.length === 0) continue;

    let qty = 1;
    let nameStartIdx = 0;

    const first = tokens[0];
    if (/^\d+$/.test(first)) {
      qty = Math.max(1, Math.min(999, parseInt(first, 10)));
      nameStartIdx = 1;
    } else if (WORD_NUMBERS[first]) {
      qty = WORD_NUMBERS[first];
      nameStartIdx = 1;
    }

    const searchPhrase = tokens.slice(nameStartIdx).join(' ');
    if (!searchPhrase) continue;

    let bestProduct = null;
    let bestScore = 0;

    for (const p of products) {
      if (!p) continue;
      const score = scoreProductMatch(searchPhrase, p);
      if (score > bestScore) {
        bestScore = score;
        bestProduct = p;
      }
    }

    if (bestProduct && bestScore >= 30) {
      const existing = matchedItems.find(
        (m) => m.product.productId === bestProduct.productId
      );
      if (existing) {
        existing.quantity += qty;
      } else {
        matchedItems.push({ product: bestProduct, quantity: qty });
      }
    }
  }

  return matchedItems;
};

export const isSpeechRecognitionSupported = () =>
  typeof window !== 'undefined' &&
  Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
