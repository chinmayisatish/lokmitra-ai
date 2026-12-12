import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db.js';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (!isTransient || attempt === maxRetries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
  const rawMsg = lastError instanceof Error ? lastError.message : 'Gemini request failed.';
  let cleanMessage = rawMsg;
  try {
    const parsed = JSON.parse(rawMsg) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      cleanMessage = parsed.error.message;
    }
  } catch {
    // keep rawMsg if not JSON
  }
  throw new Error(cleanMessage);
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function getBusinessContextSnapshot() {
  const today = new Date().toISOString().slice(0, 10);
  const profile = db.prepare(`SELECT user_name, business_name, location, preferred_language FROM users_profile WHERE id = 1`).get() as {
    user_name: string;
    business_name: string;
    location: string;
    preferred_language: string;
  };

  const todaySales = (db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM sales WHERE sale_date = ?`).get(today) as { total: number; count: number });
  const totalSales = (db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM sales`).get() as { total: number; count: number });
  const totalExpenses = (db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM expenses`).get() as { total: number });
  const udhaarAgg = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'credit' THEN amount ELSE 0 END), 0) -
      COALESCE(SUM(CASE WHEN type = 'repayment' THEN amount ELSE 0 END), 0) AS pending
    FROM udhaar_payments
  `).get() as { pending: number };
  const lowStock = db.prepare(`SELECT name, stock_qty, unit FROM products WHERE stock_qty <= low_stock_threshold LIMIT 8`).all() as Array<{ name: string; stock_qty: number; unit: string }>;
  const workAgg = db.prepare(`
    SELECT
      COUNT(CASE WHEN status IN ('pending', 'in_progress') THEN 1 END) AS activeOrders,
      COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completedOrders,
      COALESCE(SUM(paid_amount), 0) AS totalEarned,
      COALESCE(SUM(amount - paid_amount), 0) AS pendingWorkPay
    FROM work_orders
  `).get() as { activeOrders: number; completedOrders: number; totalEarned: number; pendingWorkPay: number };
  const customers = db.prepare(`SELECT id, name FROM customers ORDER BY id DESC LIMIT 15`).all() as Array<{ id: number; name: string }>;

  return {
    today,
    profile,
    todaySales,
    totalSales,
    totalExpenses: totalExpenses.total,
    pendingUdhaar: Math.max(0, udhaarAgg.pending),
    lowStock,
    workAgg,
    customers,
  };
}

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
};

export interface AssistantQueryInput {
  text: string;
  language: string;
  autoDetect?: boolean;
  mandiLiveNote?: string;
}

export interface AssistantQueryResult {
  replyText: string;
  detectedLanguage: 'en' | 'kn' | 'hi' | 'ta' | 'te';
  module: 'dukaansaathi' | 'mandimitra' | 'kaamsaathi' | 'seekhosaathi' | 'exploresaathi' | 'general';
  intent: string;
  pendingAction: {
    type: 'add_sale' | 'add_expense' | 'add_udhaar' | 'add_work_order';
    summary: string;
    payload: {
      title: string;
      amount: number;
      paid_amount: number;
      payment_type: string;
      customer_or_client: string;
      category: string;
      status: string;
      quantity_note: string;
    };
  } | null;
  suggestedFollowups: string[];
}

export async function runVoiceAssistantQuery(input: AssistantQueryInput): Promise<AssistantQueryResult> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const snapshot = getBusinessContextSnapshot();
  const targetLang = input.autoDetect
    ? `Auto-detect the user's language from their message (Kannada, Hindi, Tamil, Telugu, English, or code-switched) and respond naturally in that same language. If ambiguous, use ${LANGUAGE_LABELS[input.language] || 'English'}.`
    : `Respond naturally in ${LANGUAGE_LABELS[input.language] || 'English'}. Support regional phrasing and code-switching if helpful.`;

  const systemInstruction = `
You are LokMitra AI ("One Voice. Every Opportunity."), a warm, concise, accurate multilingual voice-first companion for small shopkeepers, farmers, independent workers, learners, and explorers in India.

STRICT HONESTY & ACCURACY RULES:
1. NEVER invent numbers, mandi prices, customer names, or places. Use ONLY the verified database snapshot provided below (and any real external API data provided).
2. If the user asks to record a financial sale, expense, udhaar/credit, or completed/new work order (e.g., "I completed two orders today and received 800 rupees", "Add 450 rupee sale for rice", "Record 200 expense for transport"), DO NOT claim it is already saved. Instead, set pendingAction with the extracted details and politely ask the user to confirm before saving!
3. If mandi price data is requested and mandiLiveNote indicates data.gov.in API is not configured or unavailable, state honestly that live AGMARKNET mandi data is unavailable until DATA_GOV_IN_API_KEY is configured, and suggest opening MandiMitra or Integrations. NEVER guess or fabricate prices.
4. Keep replies clear, spoken-friendly (easy to listen to via TTS), and concise (2-5 sentences).
5. Language rule: ${targetLang}

VERIFIED LIVE DATABASE SNAPSHOT (Date: ${snapshot.today}):
- Profile: User="${snapshot.profile.user_name}", Business="${snapshot.profile.business_name}", Location="${snapshot.profile.location}"
- Today's Sales (${snapshot.today}): ₹${snapshot.todaySales.total} across ${snapshot.todaySales.count} transactions
- Total All-Time Sales: ₹${snapshot.totalSales.total} across ${snapshot.totalSales.count} transactions
- Total Expenses: ₹${snapshot.totalExpenses}
- Pending Udhaar (Money to collect from customers): ₹${snapshot.pendingUdhaar}
- Low Stock Items: ${snapshot.lowStock.length > 0 ? snapshot.lowStock.map((i) => `${i.name} (${i.stock_qty} ${i.unit})`).join(', ') : 'None'}
- KaamSaathi Work Orders: ${snapshot.workAgg.activeOrders} active, ${snapshot.workAgg.completedOrders} completed, ₹${snapshot.workAgg.totalEarned} received, ₹${snapshot.workAgg.pendingWorkPay} pending collection
- Known Customers: ${snapshot.customers.length > 0 ? snapshot.customers.map((c) => c.name).join(', ') : 'No saved customers yet'}
${input.mandiLiveNote ? `\nEXTERNAL MANDI API RESULT:\n${input.mandiLiveNote}` : ''}
`.trim();

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: input.text,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          replyText: {
            type: Type.STRING,
            description: 'The spoken-friendly conversational reply in the target language.',
          },
          detectedLanguage: {
            type: Type.STRING,
            description: 'One of: en, kn, hi, ta, te',
          },
          module: {
            type: Type.STRING,
            description: 'One of: dukaansaathi, mandimitra, kaamsaathi, seekhosaathi, exploresaathi, general',
          },
          intent: {
            type: Type.STRING,
            description: 'Short intent key e.g. query_sales, propose_sale, propose_work_order, mandi_query, learning_help, place_discovery',
          },
          hasPendingAction: {
            type: Type.BOOLEAN,
            description: 'True ONLY if the user is trying to log/create a sale, expense, udhaar entry, or work order that needs confirmation before saving.',
          },
          pendingActionDetails: {
            type: Type.OBJECT,
            description: 'Required when hasPendingAction is true. Populate exact numeric amount, paidAmount, title, type, and party.',
            properties: {
              actionType: {
                type: Type.STRING,
                description: 'One of: add_sale, add_expense, add_udhaar, add_work_order',
              },
              summary: {
                type: Type.STRING,
                description: 'Short confirmation summary e.g. "2 completed work orders — ₹800 received".',
              },
              title: {
                type: Type.STRING,
                description: 'Specific item summary, expense title, or work order description (e.g. "2 Completed Work Orders").',
              },
              amount: {
                type: Type.NUMBER,
                description: 'Total numeric amount in INR (e.g. 800).',
              },
              paidAmount: {
                type: Type.NUMBER,
                description: 'Amount already received/paid in INR (e.g. 800).',
              },
              paymentType: {
                type: Type.STRING,
                description: 'cash, upi, udhaar, credit, or repayment.',
              },
              customerOrClient: {
                type: Type.STRING,
                description: 'Customer or client name if mentioned, else Walk-in Customer or Direct Client.',
              },
              category: {
                type: Type.STRING,
                description: 'Expense category if applicable, else Operations.',
              },
              status: {
                type: Type.STRING,
                description: 'For work orders: pending, in_progress, or completed.',
              },
              quantityNote: {
                type: Type.STRING,
                description: 'Any extra quantity or notes.',
              },
            },
            required: ['actionType', 'summary', 'title', 'amount', 'paidAmount', 'paymentType', 'customerOrClient', 'status'],
          },
          suggestedFollowups: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 short follow-up questions in the response language.',
          },
        },
        required: ['replyText', 'detectedLanguage', 'module', 'intent', 'hasPendingAction', 'suggestedFollowups'],
      },
    },
  }));

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    replyText: string;
    detectedLanguage: string;
    module: string;
    intent: string;
    hasPendingAction: boolean;
    pendingActionDetails?: {
      actionType?: string;
      summary?: string;
      title?: string;
      amount?: number;
      paidAmount?: number;
      paymentType?: string;
      customerOrClient?: string;
      category?: string;
      status?: string;
      quantityNote?: string;
    };
    suggestedFollowups?: string[];
  };

  const validLangs = ['en', 'kn', 'hi', 'ta', 'te'] as const;
  const detectedLanguage = validLangs.includes(parsed.detectedLanguage as (typeof validLangs)[number])
    ? (parsed.detectedLanguage as 'en' | 'kn' | 'hi' | 'ta' | 'te')
    : 'en';

  const validModules = ['dukaansaathi', 'mandimitra', 'kaamsaathi', 'seekhosaathi', 'exploresaathi', 'general'] as const;
  const moduleName = validModules.includes(parsed.module as (typeof validModules)[number])
    ? (parsed.module as AssistantQueryResult['module'])
    : 'general';

  const validActionTypes = ['add_sale', 'add_expense', 'add_udhaar', 'add_work_order'] as const;
  let pendingAction: AssistantQueryResult['pendingAction'] = null;
  const det = parsed.pendingActionDetails;
  if (
    parsed.hasPendingAction &&
    det?.actionType &&
    validActionTypes.includes(det.actionType as (typeof validActionTypes)[number])
  ) {
    pendingAction = {
      type: det.actionType as 'add_sale' | 'add_expense' | 'add_udhaar' | 'add_work_order',
      summary: det.summary || det.title || 'Confirm entry',
      payload: {
        title: det.title || 'Entry',
        amount: Number(det.amount || 0),
        paid_amount: Number(det.paidAmount ?? det.amount ?? 0),
        payment_type: det.paymentType || 'cash',
        customer_or_client: det.customerOrClient || 'Direct Client',
        category: det.category || 'Operations',
        status: det.status || 'completed',
        quantity_note: det.quantityNote || '',
      },
    };
  }

  return {
    replyText: parsed.replyText || 'I understood your request.',
    detectedLanguage,
    module: moduleName,
    intent: parsed.intent || 'general',
    pendingAction,
    suggestedFollowups: Array.isArray(parsed.suggestedFollowups) ? parsed.suggestedFollowups.slice(0, 3) : [],
  };
}

export async function generateSeekhoLesson(params: {
  topic: string;
  category: string;
  language: string;
  difficulty: string;
}) {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const langLabel = LANGUAGE_LABELS[params.language] || 'English';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
    contents: `Create a practical, real-world skill lesson on "${params.topic}" in category "${params.category}" at "${params.difficulty}" level. Write the explanations and dialogues in ${langLabel} (including helpful English workplace phrases with pronunciation or regional meaning where useful).`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'You are SeekhoSaathi, an encouraging practical skills coach for small shopkeepers, artisans, freelancers, and job seekers in India. Output practical, actionable workplace exercises, realistic customer/interview dialogues, and 3 quick practice quiz questions. Never claim this is an officially certified course.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          overview: { type: Type.STRING },
          keyPhrases: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                phrase: { type: Type.STRING },
                meaning: { type: Type.STRING },
                tip: { type: Type.STRING },
              },
              required: ['phrase', 'meaning', 'tip'],
            },
          },
          roleplayScenario: {
            type: Type.OBJECT,
            properties: {
              setting: { type: Type.STRING },
              dialogue: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    line: { type: Type.STRING },
                  },
                  required: ['speaker', 'line'],
                },
              },
            },
            required: ['setting', 'dialogue'],
          },
          quiz: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
        required: ['title', 'overview', 'keyPhrases', 'roleplayScenario', 'quiz'],
      },
    },
  }));

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

export async function generateRegionalExplanation(params: {
  contextType: 'mandi' | 'place';
  language: string;
  dataPayload: unknown;
}) {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const langLabel = LANGUAGE_LABELS[params.language] || 'English';
  const instruction =
    params.contextType === 'mandi'
      ? `Summarize these actual AGMARKNET mandi price records clearly in ${langLabel} for a farmer. Mention the min, modal, and max prices and markets found in the data ONLY. Remind briefly that mandi prices are indicative and vary by quality/auction.`
      : `Summarize these real Google Places search results clearly in ${langLabel} for a traveller/visitor. Use ONLY the names, addresses, opening hours, and ratings present in the data. Do not invent any details not provided.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: JSON.stringify(params.dataPayload),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: instruction,
      },
    })
  );

  return response.text ?? '';
}
