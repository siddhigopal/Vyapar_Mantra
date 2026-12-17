import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import fs from 'node:fs';
import type { DbClient } from '../db/client.js';
import { env } from '../config/env.js';
import {
  getTotalSales,
  getTotalExpenses,
  getNetProfit,
  getInventoryStatus,
  getLowStockProducts,
  getCustomerCredits,
  getTopSellingProducts,
  getSalesTrends,
  analyzeBusinessPerformance,
  getRecentInvoices,
  getOperationsIntelligence,
} from './analyticsService.js';
import type { ExtractedInvoiceData } from './ocrService.js';

export class AiConfigError extends Error {
  code = 'GEMINI_API_KEY_MISSING';
  constructor() {
    super(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to your .env file to enable real AI Business Assistant and AI Invoice extraction.'
    );
  }
}

export class AiInvalidKeyError extends Error {
  code = 'GEMINI_API_KEY_INVALID';
  constructor() {
    super(
      'The configured GEMINI_API_KEY was rejected by Google Gemini API. Please verify your key in .env and restart the server.'
    );
  }
}

function isInvalidApiKeyError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('invalid api key') ||
    (err?.status === 400 && msg.includes('api key'))
  );
}

function getClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY || env.GEMINI_API_KEY.trim().length <= 10) {
    throw new AiConfigError();
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY.trim() });
}

const SHOP_TOOLS: FunctionDeclaration[] = [
  {
    name: 'get_total_sales',
    description: 'Retrieve total revenue, transaction count, average bill value, and payment method breakdown for the shop.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        startDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD start date' },
        endDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD end date' },
        days: { type: Type.NUMBER, description: 'Optional lookback window in days (e.g., 1 for today, 7 for week, 30 for month)' },
        paymentMethod: { type: Type.STRING, description: 'Optional filter: Cash, UPI, Card, or Credit' },
      },
    },
  },
  {
    name: 'get_total_expenses',
    description: 'Retrieve total expenses and expense breakdown by category (Rent, Electricity, Transportation, Salary, Stock Purchase, Maintenance, Other).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        startDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD start date' },
        endDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD end date' },
        days: { type: Type.NUMBER, description: 'Optional lookback days' },
        category: { type: Type.STRING, description: 'Optional expense category filter' },
      },
    },
  },
  {
    name: 'get_net_profit',
    description: 'Calculate total revenue, cost of goods sold (COGS), gross profit, expenses, net profit, and profit margin percentage.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        startDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD start date' },
        endDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD end date' },
        days: { type: Type.NUMBER, description: 'Optional lookback days' },
      },
    },
  },
  {
    name: 'get_inventory_status',
    description: 'Get full inventory summary and list of products with prices, quantities, min stock levels, and stock status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: 'Optional category name' },
        status: { type: Type.STRING, description: 'Optional status filter: In Stock, Low Stock, or Out of Stock' },
      },
    },
  },
  {
    name: 'get_low_stock_products',
    description: 'Get all products that are Low Stock or Out of Stock along with suggested shortfall quantities and supplier info.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_customer_credits',
    description: 'Retrieve customer Udhar (pending credit balances), total pending Udhar, and customers sorted by highest pending dues.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        onlyPending: { type: Type.BOOLEAN, description: 'If true, return only customers with pending_udhar > 0' },
      },
    },
  },
  {
    name: 'get_top_selling_products',
    description: 'Retrieve the fastest-selling and highest-revenue products.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.NUMBER, description: 'Number of products to return (default 10)' },
        days: { type: Type.NUMBER, description: 'Optional lookback days' },
      },
    },
  },
  {
    name: 'get_sales_trends',
    description: 'Retrieve daily sales revenue, expenses, and profit trends over recent days.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Number of days to analyze (default 14)' },
      },
    },
  },
  {
    name: 'analyze_business_performance',
    description: 'Run a comprehensive business performance report across sales, expenses, profit, inventory, top products, low stock, and Udhar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.NUMBER, description: 'Lookback period in days (default 30)' },
      },
    },
  },
  {
    name: 'get_recent_invoices',
    description: 'Retrieve recent customer invoices with amounts and payment status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.NUMBER, description: 'Number of recent invoices to fetch' },
      },
    },
  },
  {
    name: 'get_business_growth_analysis',
    description:
      'Analyze business growth opportunities, smart restocking quantities, slow-moving/overstocked items, and expense anomalies or duplicate/missing records.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

async function executeShopTool(db: DbClient, shopId: string, name: string, args: Record<string, any>) {
  switch (name) {
    case 'get_total_sales':
      return getTotalSales(db, shopId, args);
    case 'get_total_expenses':
      return getTotalExpenses(db, shopId, args);
    case 'get_net_profit':
      return getNetProfit(db, shopId, args);
    case 'get_inventory_status':
      return getInventoryStatus(db, shopId, args);
    case 'get_low_stock_products':
      return getLowStockProducts(db, shopId);
    case 'get_customer_credits':
      return getCustomerCredits(db, shopId, Boolean(args?.onlyPending));
    case 'get_top_selling_products':
      return getTopSellingProducts(db, shopId, args?.limit || 10, args?.days);
    case 'get_sales_trends':
      return getSalesTrends(db, shopId, args?.days || 14);
    case 'analyze_business_performance':
      return analyzeBusinessPerformance(db, shopId, args?.days || 30);
    case 'get_recent_invoices':
      return getRecentInvoices(db, shopId, args?.limit || 10);
    case 'get_business_growth_analysis':
      return getOperationsIntelligence(db, shopId);
    default:
      return { error: `Unknown tool ${name}` };
  }
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function runAssistantChat(params: {
  db: DbClient;
  shopId: string;
  shopName: string;
  ownerName: string;
  history: ChatTurn[];
  message: string;
  onEvent?: (event: { type: string; data: any }) => void;
}) {
  const ai = getClient();
  const todayStr = new Date().toISOString().slice(0, 10);

  const systemInstruction = `You are VyaparMantra AI Business Assistant, a smart, practical financial & operations advisor for "${params.shopName}" owned by ${params.ownerName}.
Today's date is ${todayStr}. Currency is Indian Rupees (₹ / INR).

CRITICAL RULES:
1. NEVER invent, guess, or fabricate sales, expense, profit, inventory, or customer Udhar numbers.
2. ALWAYS call the provided backend tools to fetch real shop data before answering any question about the shop's numbers, products, customers, invoices, or performance.
3. Language matching: If the user writes in English, reply strictly in clear, simple English. If the user writes in Hindi (Devanagari) or Hinglish, reply naturally in Hindi/Hinglish matching their style.
4. Keep explanations simple, warm, and actionable for an Indian shopkeeper. Format currency in ₹ with Indian numbering where helpful, and use crisp bullet points.
5. If data for a requested period is zero or empty, clearly state that no records were found for that period and suggest next steps.
6. If the user's question is ambiguous (e.g., missing timeframe or product), ask a brief clarifying follow-up after showing relevant summary data.`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, any>> }> = [
    ...params.history.slice(-12).map((h) => ({
      role: (h.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: h.content }],
    })),
    {
      role: 'user',
      parts: [{ text: params.message }],
    },
  ];

  const executedToolNames: string[] = [];
  let finalText = '';

  // Tool-calling loop (max 6 rounds) with fast transient 503/timeout fallback
  const modelFallbacks = Array.from(
    new Set([env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite'])
  );

  for (let round = 0; round < 6; round++) {
    let response: any = null;
    let lastErr: any = null;

    for (let attempt = 0; attempt < modelFallbacks.length; attempt++) {
      const candidateModel = modelFallbacks[attempt];
      try {
        response = await ai.models.generateContent({
          model: candidateModel,
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: SHOP_TOOLS }],
            temperature: 0.2,
            abortSignal: AbortSignal.timeout(12000),
          },
        });
        lastErr = null;
        break;
      } catch (err: any) {
        if (isInvalidApiKeyError(err)) {
          throw new AiInvalidKeyError();
        }
        lastErr = err;
        const msg = String(err?.message || '').toLowerCase();
        const isTransient =
          err?.name === 'TimeoutError' ||
          err?.name === 'AbortError' ||
          err?.status === 503 ||
          msg.includes('503') ||
          msg.includes('unavailable') ||
          msg.includes('high demand') ||
          msg.includes('timeout') ||
          msg.includes('aborted');
        if (!isTransient) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 300));
      }
    }

    if (lastErr) {
      throw lastErr;
    }

    const functionCalls = response.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      // Append model turn with functionCalls
      const modelCandidate = response.candidates?.[0]?.content;
      if (modelCandidate) {
        contents.push({
          role: 'model',
          parts: (modelCandidate.parts || []) as Array<Record<string, any>>,
        });
      }

      const responseParts: Array<Record<string, any>> = [];
      for (const call of functionCalls) {
        const callName = call.name || '';
        const callArgs = (call.args || {}) as Record<string, any>;
        executedToolNames.push(callName);
        params.onEvent?.({ type: 'tool_call', data: { name: callName, args: callArgs } });

        const toolResult = await executeShopTool(params.db, params.shopId, callName, callArgs);
        params.onEvent?.({ type: 'tool_result', data: { name: callName } });

        responseParts.push({
          functionResponse: {
            name: callName,
            response: { result: toolResult },
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
      continue;
    }

    finalText = response.text || '';
    break;
  }

  if (!finalText) {
    finalText = 'I retrieved your shop data, but could not generate a complete summary. Please try rephrasing your question.';
  }

  // Stream chunks smoothly to caller if callback provided
  if (params.onEvent) {
    const chunkSize = 24;
    for (let i = 0; i < finalText.length; i += chunkSize) {
      params.onEvent({ type: 'chunk', data: finalText.slice(i, i + chunkSize) });
    }
  }

  return {
    reply: finalText,
    toolsUsed: Array.from(new Set(executedToolNames)),
  };
}

export async function extractInvoiceWithGemini(params: {
  ocrText: string;
  fileBuffer?: Buffer;
  filePath?: string;
  mimeType: string;
}): Promise<ExtractedInvoiceData> {
  const ai = getClient();

  const prompt = `Analyze this Indian shop invoice/bill/receipt and extract structured fields accurately.
Return ONLY valid JSON matching the schema. If a field is genuinely missing or illegible, return null for that field (do NOT invent values).
For dates, convert to YYYY-MM-DD format if possible.
OCR Extracted Text:
"""
${params.ocrText || '(No text extracted via local OCR)'}
"""`;

  const parts: Array<Record<string, any>> = [{ text: prompt }];

  // Attach binary image or PDF directly for multimodal Gemini vision accuracy
  const supportedInline = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (supportedInline.includes(params.mimeType)) {
    const b64 = params.fileBuffer
      ? params.fileBuffer.toString('base64')
      : params.filePath && fs.existsSync(params.filePath)
        ? fs.readFileSync(params.filePath).toString('base64')
        : null;
    if (b64) {
      parts.push({
        inlineData: {
          mimeType: params.mimeType,
          data: b64,
        },
      });
    }
  }

  const response = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: [{ role: 'user', parts }],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          invoice_number: { type: Type.STRING, nullable: true },
          invoice_date: { type: Type.STRING, nullable: true },
          seller_name: { type: Type.STRING, nullable: true },
          buyer_name: { type: Type.STRING, nullable: true },
          document_category: { type: Type.STRING, nullable: true },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                product_name: { type: Type.STRING },
                quantity: { type: Type.NUMBER, nullable: true },
                unit_price: { type: Type.NUMBER, nullable: true },
                total: { type: Type.NUMBER, nullable: true },
              },
            },
          },
          tax: { type: Type.NUMBER, nullable: true },
          subtotal: { type: Type.NUMBER, nullable: true },
          grand_total: { type: Type.NUMBER, nullable: true },
          payment_status: { type: Type.STRING, nullable: true },
        },
      },
    },
  });

  const raw = response.text || '{}';
  const parsed = JSON.parse(raw) as ExtractedInvoiceData;
  return {
    invoice_number: parsed.invoice_number ?? null,
    invoice_date: parsed.invoice_date ?? null,
    seller_name: parsed.seller_name ?? null,
    buyer_name: parsed.buyer_name ?? null,
    document_category: parsed.document_category ?? 'Expense Receipt',
    items: Array.isArray(parsed.items) ? parsed.items : [],
    tax: parsed.tax ?? null,
    subtotal: parsed.subtotal ?? null,
    grand_total: parsed.grand_total ?? null,
    payment_status: parsed.payment_status ?? null,
  };
}
