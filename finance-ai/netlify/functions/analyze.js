// ============================================================
// FILE: netlify/functions/analyze.js
// PURPOSE: Secure backend endpoint — calls OpenAI with the
//          uploaded image and returns structured transactions.
//          The API key NEVER touches the frontend.
// ============================================================

const https = require("https");

exports.handler = async function (event) {
  // ── 1. Only allow POST ───────────────────────────────────
  if (event.httpMethod !== "POST") {
    return response(405, { error: "Method not allowed" });
  }

  // ── 2. Parse the incoming body ───────────────────────────
  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return response(400, { error: "Invalid JSON body" });
  }

  const { imageBase64, mimeType } = body;

  if (!imageBase64) {
    return response(400, { error: "No image provided" });
  }

  // ── 3. Read API key from Netlify environment variable ────
  //    Set this in: Netlify Dashboard → Site → Environment variables
  //    Variable name: OPENAI_API_KEY
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return response(500, { error: "OpenAI API key not configured on server" });
  }

  // ── 4. Build the prompt ──────────────────────────────────
  const systemPrompt = `
You are a financial data extraction assistant.
Analyze the provided image (bank statement, receipt, or financial screenshot).
Extract ALL transactions visible and return ONLY a valid JSON object — no markdown, no explanation.

Rules:
- "type" must be exactly "income" or "expense"
- "amount" must be a positive number (no currency symbols)
- "date" must be in YYYY-MM-DD format; if year is missing assume current year
- "category" must be one of: Food, Transport, Housing, Health, Education, Entertainment, Shopping, Salary, Investment, Other
- "confidence" must be a number 0–1 indicating how certain you are about the category
- "description" is a short label (max 40 chars) extracted from the transaction text
- If no transactions are found, return { "transactions": [] }

Return format (strict JSON, nothing else):
{
  "transactions": [
    {
      "date": "2026-04-14",
      "amount": 120.50,
      "type": "expense",
      "category": "Food",
      "description": "Supermarket purchase",
      "confidence": 0.95
    }
  ]
}
`.trim();

  // ── 5. Call OpenAI API (using raw https to avoid npm deps) ─
  const requestPayload = JSON.stringify({
    model: "gpt-4o",
    max_tokens: 1500,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: systemPrompt,
          },
          {
            type: "image_url",
            image_url: {
              url: `data:${mimeType || "image/jpeg"};base64,${imageBase64}`,
              detail: "high",
            },
          },
        ],
      },
    ],
  });

  let aiText;
  try {
    aiText = await callOpenAI(apiKey, requestPayload);
  } catch (err) {
    console.error("OpenAI call failed:", err);
    return response(502, { error: "Failed to reach OpenAI: " + err.message });
  }

  // ── 6. Parse AI response ─────────────────────────────────
  let parsed;
  try {
    // Strip markdown fences if GPT wraps in ```json ... ```
    const clean = aiText.replace(/```json|```/gi, "").trim();
    parsed = JSON.parse(clean);
  } catch {
    console.error("Could not parse AI response:", aiText);
    return response(422, {
      error: "AI returned unreadable data. Try a clearer image.",
      raw: aiText,
    });
  }

  if (!Array.isArray(parsed.transactions)) {
    return response(422, { error: "Unexpected response format from AI." });
  }

  // ── 7. Post-processing: detect recurring expenses ────────
  const enriched = detectRecurring(parsed.transactions);

  return response(200, { transactions: enriched });
};

// ============================================================
// HELPER: raw HTTPS call to OpenAI (no node-fetch / axios needed)
// ============================================================
function callOpenAI(apiKey, payload) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: "api.openai.com",
      path: "/v1/chat/completions",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "Content-Length": Buffer.byteLength(payload),
      },
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          if (json.error) return reject(new Error(json.error.message));
          const content = json.choices?.[0]?.message?.content;
          if (!content) return reject(new Error("Empty content from OpenAI"));
          resolve(content);
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

// ============================================================
// HELPER: flag items that look like recurring charges
//   (same description appearing more than once across uploads)
//   — uses a simple keyword heuristic for now
// ============================================================
const RECURRING_KEYWORDS = [
  "netflix", "spotify", "amazon prime", "disney", "apple", "google",
  "subscription", "monthly", "assinatura", "mensalidade", "plano",
  "rent", "aluguel", "internet", "electricity", "água", "gás",
];

function detectRecurring(transactions) {
  return transactions.map((t) => {
    const desc = (t.description || "").toLowerCase();
    const isRecurring = RECURRING_KEYWORDS.some((kw) => desc.includes(kw));
    return { ...t, recurring: isRecurring };
  });
}

// ============================================================
// HELPER: consistent response shape
// ============================================================
function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
    body: JSON.stringify(body),
  };
}
