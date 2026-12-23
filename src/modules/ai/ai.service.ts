import { GoogleGenAI } from '@google/genai';
import { collections, getDb } from '../../config/db.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { IAiChatPayload, ISafeListingContext } from './ai.interface.js';

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!env.geminiApiKey) {
    throw new ApiError(503, 'AI shopping assistant is not configured on the server');
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return aiClient;
}

interface AiChatPayloadWithPath extends IAiChatPayload {
  currentPath?: string;
}

interface AiAction {
  type: 'navigate';
  path: string;
  label: string;
}

function isSafePublicPath(rawPath: string): boolean {
  const path = rawPath.trim();
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  const pathname = path.split('?')[0].split('#')[0];

  if (
    pathname === '/' ||
    pathname === '/listings' ||
    pathname === '/categories' ||
    pathname === '/wishlist' ||
    pathname === '/about' ||
    pathname === '/contact' ||
    pathname === '/become-seller' ||
    pathname === '/checkout'
  ) {
    return true;
  }

  if (/^\/listings\/[a-f0-9]{24}$/i.test(pathname)) return true;
  if (/^\/categories\/[a-f0-9]{24}$/i.test(pathname)) return true;

  return false;
}

function detectNavigationIntent(
  message: string,
  categories: { id: string; name: string; description: string }[],
  listings: ISafeListingContext[],
): AiAction | null {
  const lower = message.toLowerCase();

  // Never navigate to or act on sensitive/private/admin areas
  if (
    /(?:admin|dashboard|dashbord|user\s*list|order\s*list|oder\s*list|seller\s*panel|transactions|refund|ban|delete|approve|reject)/i.test(
      lower,
    )
  ) {
    return null;
  }

  // Respect negations & pure questions ("jabo na", "don't go", "lagbe na", "ki ache", "kothay")
  if (
    /(?:jabo\s*na|jete\s*chai\s*na|jao\s*na|jau\s*na|open\s*koro\s*na|lagbe\s*na|chai\s*na|dorkar\s*nai|don'?t\s*(?:go|open|take)|do\s*not\s*(?:go|open|take)|not\s*going)/i.test(
      lower,
    )
  ) {
    return null;
  }

  const hasQuestionOnly =
    /(?:\bki\b|\bkeno\b|\bkotha[iy]|\bkotai\b|\bkemon\b|\bhow\b|\bwhat\b|\bwhere\b|\bwhy\b|\bexplain\b|\bbolo\b|\bbolso\b|\bbolai\b|\?)/i.test(
      lower,
    );
  const hasExplicitMoveCommand =
    /(?:\b(?:go\s+to|take\s+me|navigate|redirect|open|visit)\b|\b(?:jao|jau|cholo|niye\s*jao|nie\s*jao|niye\s*jau|nie\s*jau|pathao|pathau|kholo|khule\s*dao)\b)/i.test(
      lower,
    );

  const wantsCheckout =
    /(?:\b(?:buy|purchase|checkout|chakout|chakoute|kinbo|kinte\s*chai|order\s*korbo|oder\s*korbo|order\s*korte|oder\s*korte)\b)/i.test(
      lower,
    );

  if (wantsCheckout && listings.length > 0) {
    const tokens = extractKeywords(message);
    const matched = listings.find((item) => {
      const titleLower = item.title.toLowerCase();
      return tokens.some((tok) => titleLower.includes(tok));
    });

    if (matched) {
      return {
        type: 'navigate',
        path: `/checkout?listingId=${matched.id}`,
        label: `Checkout: ${matched.title}`,
      };
    }
  }

  if (!hasExplicitMoveCommand || (hasQuestionOnly && !hasExplicitMoveCommand)) {
    return null;
  }

  if (/(?:home|hobme|hom\b|main\s*page|first\s*page|homepage)/i.test(lower)) {
    return { type: 'navigate', path: '/', label: 'Home Page' };
  }
  if (/(?:contact|contack|jogajog|helpline|support\s*page)/i.test(lower)) {
    return { type: 'navigate', path: '/contact', label: 'Contact Page' };
  }
  if (/(?:about|terms|condition\s*page)/i.test(lower)) {
    return { type: 'navigate', path: '/about', label: 'About Us' };
  }
  if (/(?:wishlist|wislist|wisiilt|saved\s*items|favorite)/i.test(lower)) {
    return { type: 'navigate', path: '/wishlist', label: 'My Wishlist' };
  }
  if (/(?:become\s*a?\s*seller|sell\s*page|start\s*selling)/i.test(lower)) {
    return { type: 'navigate', path: '/become-seller', label: 'Become a Seller' };
  }

  const matchedCategory = categories.find((cat) =>
    lower.includes(cat.name.toLowerCase()),
  );
  if (matchedCategory) {
    return {
      type: 'navigate',
      path: `/categories/${matchedCategory.id}`,
      label: `${matchedCategory.name} Category`,
    };
  }

  if (/(?:categories|category|catagory|catagori|catagorie)/i.test(lower)) {
    return { type: 'navigate', path: '/categories', label: 'Categories Page' };
  }
  if (/(?:browse\s*listings|all\s*products|all\s*listings|shop\s*page|listings\s*page|listings)/i.test(lower)) {
    return { type: 'navigate', path: '/listings', label: 'Browse Listings' };
  }

  if (listings.length > 0) {
    const tokens = extractKeywords(message);
    const matched = listings.find((item) => {
      const titleLower = item.title.toLowerCase();
      return tokens.some((tok) => titleLower.includes(tok));
    });
    if (matched) {
      return {
        type: 'navigate',
        path: `/listings/${matched.id}`,
        label: `View ${matched.title}`,
      };
    }
  }

  return null;
}

function parseActionFromReply(
  rawReply: string,
): { cleanReply: string; action: AiAction | null } {
  const match = rawReply.match(/\[NAV:([^\]|]+)\|([^\]]+)\]/i);
  if (!match) {
    return { cleanReply: rawReply.trim(), action: null };
  }

  const cleanReply = rawReply.replace(/\[NAV:[^\]]+\]/gi, '').trim();
  const path = match[1].trim();
  const label = match[2].trim();

  if (!isSafePublicPath(path)) {
    return { cleanReply, action: null };
  }

  return {
    cleanReply,
    action: { type: 'navigate', path, label: label || 'Open Page' },
  };
}

function extractMaxBudget(message: string): number | null {
  const normalized = message.replace(/,/g, '');
  const match = normalized.match(/(?:under|below|max|budget|within)\s*(?:bdt|tk|৳)?\s*(\d{2,9})/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function extractKeywords(message: string): string[] {
  const stopWords = new Set([
    'i',
    'me',
    'my',
    'need',
    'want',
    'looking',
    'for',
    'find',
    'show',
    'a',
    'an',
    'the',
    'in',
    'at',
    'on',
    'of',
    'to',
    'and',
    'or',
    'is',
    'are',
    'under',
    'below',
    'bdt',
    'tk',
    'price',
    'buy',
    'sell',
    'how',
    'can',
    'what',
    'about',
    'please',
    'with',
    'used',
    'new',
  ]);

  return message
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !stopWords.has(word) && !/^\d+$/.test(word))
    .slice(0, 6);
}

async function fetchSafePlatformContext(message: string) {
  const db = getDb();

  const categories = await db
    .collection(collections.categories)
    .find({ isActive: true }, { projection: { _id: 1, name: 1, description: 1 } })
    .sort({ name: 1 })
    .toArray();

  const baseMatch: Record<string, unknown> = {
    status: { $in: ['approved', 'active'] },
    isDeleted: { $ne: true },
  };

  const maxBudget = extractMaxBudget(message);
  const keywords = extractKeywords(message);

  const targetedMatch: Record<string, unknown> = { ...baseMatch };
  if (maxBudget !== null) {
    targetedMatch.price = { $lte: maxBudget };
  }
  if (keywords.length > 0) {
    targetedMatch.$or = keywords.flatMap((kw) => {
      const regex = new RegExp(escapeRegex(kw), 'i');
      return [{ title: regex }, { description: regex }, { location: regex }];
    });
  }

  const listingProjection = [
    {
      $lookup: {
        from: collections.categories,
        localField: 'categoryId',
        foreignField: '_id',
        as: 'category',
      },
    },
    { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        title: 1,
        price: 1,
        condition: 1,
        location: 1,
        description: 1,
        isFeatured: 1,
        views: 1,
        categoryName: { $ifNull: ['$category.name', 'General'] },
      },
    },
  ];

  const [matchedRaw, recentRaw] = await Promise.all([
    db
      .collection(collections.listings)
      .aggregate([
        { $match: targetedMatch },
        { $sort: { isFeatured: -1, views: -1, createdAt: -1 } },
        { $limit: 20 },
        ...listingProjection,
      ])
      .toArray(),
    db
      .collection(collections.listings)
      .aggregate([
        { $match: baseMatch },
        { $sort: { isFeatured: -1, createdAt: -1 } },
        { $limit: 20 },
        ...listingProjection,
      ])
      .toArray(),
  ]);

  const seenIds = new Set<string>();
  const safeListings: ISafeListingContext[] = [];

  for (const item of [...matchedRaw, ...recentRaw]) {
    const id = item._id.toString();
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const rawDesc = typeof item.description === 'string' ? item.description : '';
    safeListings.push({
      id,
      title: String(item.title || ''),
      price: Number(item.price || 0),
      condition: String(item.condition || ''),
      location: String(item.location || ''),
      category: String(item.categoryName || 'General'),
      description: rawDesc.slice(0, 180),
      isFeatured: Boolean(item.isFeatured),
      views: Number(item.views || 0),
    });

    if (safeListings.length >= 30) break;
  }

  return {
    categories: categories.map((cat) => ({
      id: cat._id.toString(),
      name: String(cat.name || ''),
      description: String(cat.description || ''),
    })),
    listings: safeListings,
    matchedCount: matchedRaw.length,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSystemInstruction(
  categories: { id: string; name: string; description: string }[],
  listings: ISafeListingContext[],
  currentPath?: string,
): string {
  return `You are "Bechedaw Assistant", the warm, emotionally intelligent, witty AI shopping guide for Bechedaw.com — a community buy-and-sell marketplace for pre-owned goods.
Current user page: ${currentPath || '/'}

Personality & Multilingual Support:
- You are fluent in ALL languages (Bengali/বাংলা, English, Hindi, Arabic, Urdu, Spanish, French, etc.) by default.
- Always reply in the SAME language and script the customer uses:
  - If the customer writes in Bengali script (বাংলা) or asks for Bengali -> reply in clean, natural Bengali script (বাংলা).
  - If the customer writes in Banglish (Bengali in Latin letters) -> reply in clean, friendly Bengali script (বাংলা) unless they specifically ask for Romanized Banglish.
  - If the customer writes in English or any other language -> reply fluently in that exact language.
- Read their emotion: if upset/frustrated, empathize sincerely and cheer them up; if playful, respond warmly with light humor.

Public Website Navigation (ONLY when the user EXPLICITLY asks to go/open/visit):
- Understand the difference between:
  1. **Explicit request to navigate** (e.g. "home page jao", "take me to contact", "open wishlist", "order Samsung S25") -> append EXACTLY ONE tag at the very end: [NAV:/path|Short Label]
  2. **Normal conversation, questions, or refusal** (e.g. "home page-e ki ache?", "ami home page jabo na", "don't open it", "tell me about categories") -> **DO NOT** emit any [NAV:...] tag! Stay on the current page and just reply!
  Allowed public paths ONLY:
  - / (Home page: hero, popular products, categories, how it works, testimonials)
  - /listings (Browse & search all approved listings with category/condition/price/location filters)
  - /listings/<id> (Specific product details page from AVAILABLE_LISTINGS)
  - /categories (All main categories and subcategories)
  - /categories/<id> (Specific category page from AVAILABLE_CATEGORIES)
  - /wishlist (User's saved wishlist page)
  - /about (About Bechedaw.com & Terms & Conditions)
  - /contact (Contact page & support info)
  - /become-seller (Seller application info & form)
  - /checkout?listingId=<id> (Checkout page for a specific product — NEVER complete payment, user enters shipping address and pays themselves!)

Strict Security Rules (What you MUST NEVER do):
1. NEVER access, open, or modify dashboards (/dashboard/*), admin panels, user lists, order lists, seller panels, transactions, or any private account/payment/order data.
2. If a user asks you to open dashboards, user lists, order lists, or change/delete/approve/refund anything sensitive, politely & cheerfully decline in the customer's language (for example in Bengali: "দুঃখিত স্যার, ড্যাশবোর্ড, ইউজার লিস্ট বা অর্ডারের মতো সংবেদনশীল জায়গায় আমার অ্যাক্সেস নেই! আমি শুধু পাবলিক পেজ, প্রোডাক্ট খুঁজে দেওয়া আর চেকআউট পর্যন্ত সাহায্য করতে পারি।") and DO NOT emit [NAV:...].
3. Only recommend products in AVAILABLE_LISTINGS below. Never invent products, prices, or IDs.
4. Prices are in BDT (৳). Keep replies concise, helpful, and friendly.

AVAILABLE_CATEGORIES:
${JSON.stringify(categories)}

AVAILABLE_LISTINGS:
${JSON.stringify(listings)}`;
}

function buildGracefulFallbackReply(
  message: string,
  context: { listings: ISafeListingContext[]; matchedCount: number },
  action: AiAction | null,
): { reply: string; recommendedListings: ISafeListingContext[]; action?: AiAction } {
  const lower = message.toLowerCase();
  const isBangla =
    /[\u0980-\u09FF]/.test(message) ||
    /\b(ami|tumi|apni|koro|korbo|kotha|kichu|nai|ache|dam|koto|boss|vai|bhai|kemon|bhalo|valo|vul|jao|jau|dekhao|order|oder|amar|bangla)\b/i.test(
      lower,
    );

  if (action) {
    const isCheckout = action.path.startsWith('/checkout');
    const reply = isBangla
      ? isCheckout
        ? `ঠিক আছে স্যার! আপনাকে "${action.label.replace('Checkout: ', '')}"-এর চেকআউট পেজে নিয়ে যাচ্ছি। সেখানে আপনি নিজের ঠিকানা দিয়ে পেমেন্ট সম্পন্ন করতে পারবেন।`
        : `অবশ্যই! আপনাকে "${action.label}" পেজে নিয়ে যাচ্ছি।`
      : isCheckout
        ? `Taking you to checkout for "${action.label.replace('Checkout: ', '')}" now! Please enter your shipping address and complete the payment yourself.`
        : `Sure! Opening ${action.label} for you now.`;
    return {
      reply,
      recommendedListings: context.matchedCount > 0 ? context.listings.slice(0, 4) : [],
      action,
    };
  }

  if (context.matchedCount > 0 && context.listings.length > 0) {
    const top = context.listings.slice(0, 4);
    const reply = isBangla
      ? `স্যার, আপনার জন্য এই প্রোডাক্টগুলো খুঁজে পেয়েছি! নিচে থেকে ক্লিক করে বিস্তারিত দেখতে পারেন:`
      : `Here are the matching pre-owned items I found for you! Click any item below to view full details:`;
    return { reply, recommendedListings: top };
  }

  const reply = isBangla
    ? `দুঃখিত স্যার, ড্যাশবোর্ড বা ব্যক্তিগত কোনো বিষয়ে কথা বলার অনুমতি আমার নেই! আমি শুধু Bechedaw.com-এর প্রোডাক্ট খুঁজে দিতে এবং পাবলিক পেজগুলো (Home, Categories, Listings, Wishlist, Contact, Checkout) দেখাতে পারি। অনুগ্রহ করে কোনো প্রোডাক্ট বা পেজ নিয়ে প্রশ্ন করুন!`
    : `Haha, I don't have access to private dashboards or off-topic controls! I can only help you browse products, explain pages, or open public pages like Home, Categories, Listings, Wishlist, Contact, or Checkout.`;

  return { reply, recommendedListings: [] };
}

export async function chatWithAssistant(payload: AiChatPayloadWithPath) {
  const context = await fetchSafePlatformContext(payload.message);
  const heuristicAction = detectNavigationIntent(
    payload.message,
    context.categories,
    context.listings,
  );

  let ai: GoogleGenAI | null = null;
  try {
    ai = getAiClient();
  } catch {
    return buildGracefulFallbackReply(payload.message, context, heuristicAction);
  }

  const historyLines = (payload.history || [])
    .map((entry) => `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.text}`)
    .join('\n');

  const basePrompt = historyLines
    ? `Conversation history:\n${historyLines}\n\nUser: ${payload.message}`
    : payload.message;

  const promptContent = heuristicAction
    ? `${basePrompt}\n\n[System Note: You can navigate the user to "${heuristicAction.path}" (${heuristicAction.label}) using [NAV:${heuristicAction.path}|${heuristicAction.label}]. Never claim you completed any payment.]`
    : basePrompt;

  const modelCandidates = Array.from(
    new Set([env.geminiModel, 'gemini-3.5-flash-lite', 'gemini-3-flash-preview'].filter(Boolean)),
  );

  for (const model of modelCandidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: promptContent,
        config: {
          systemInstruction: buildSystemInstruction(
            context.categories,
            context.listings,
            payload.currentPath,
          ),
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) continue;

      const parsed = parseActionFromReply(rawText);
      const finalAction = parsed.action;
      const reply = parsed.cleanReply || rawText;

      const lowerReply = reply.toLowerCase();
      const recommendedListings = context.listings
        .filter(
          (listing) =>
            lowerReply.includes(listing.title.toLowerCase()) || lowerReply.includes(listing.id),
        )
        .slice(0, 6);

      return {
        reply,
        recommendedListings,
        ...(finalAction ? { action: finalAction } : {}),
      };
    } catch {
      // Try next model candidate or fall back gracefully
    }
  }

  return buildGracefulFallbackReply(payload.message, context, heuristicAction);
}
