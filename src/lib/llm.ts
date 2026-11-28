/**
 * Thin wrapper around the Groq API (OpenAI-compatible chat completions) for
 * generating the bot's replies. Groq is used instead of a paid-only provider
 * because it has a genuinely usable free tier and very low latency — both
 * matter a lot for a chat widget that needs to feel instant.
 *
 * Swapping providers later (e.g. once you're billing clients and want a
 * bigger model) only means changing this file — nothing else in the app
 * needs to know which LLM is behind it.
 */

type ChatTurn = { sender: "bot" | "visitor"; content: string };

// Last model that produced a reply; reused while this server instance is warm.
let cachedModel: string | null = null;

// Preference order when auto-picking from Groq's live model list.
const PREFERRED = ["llama", "gpt-oss", "qwen", "kimi", "gemma", "mistral", "deepseek"];
const NON_CHAT = /whisper|tts|guard|embed|vision|audio|orpheus|playai|compound/i;

async function listChatModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      console.error(`Groq models list error (${res.status}):`, await res.text());
      return [];
    }
    const data = await res.json();
    const ids: string[] = (data.data || [])
      .filter((m: any) => m.active !== false)
      .map((m: any) => String(m.id))
      .filter((id: string) => !NON_CHAT.test(id));
    const rank = (id: string) => {
      const i = PREFERRED.findIndex((p) => id.toLowerCase().includes(p));
      return i === -1 ? PREFERRED.length : i;
    };
    const sorted = ids.sort((a, b) => rank(a) - rank(b));
    console.log("Groq available chat models:", sorted.join(", "));
    return sorted;
  } catch (err) {
    console.error("Groq models list failed:", err);
    return [];
  }
}

export async function generateBotReply(opts: {
  campaignName: string;
  botConfig: any;
  history: ChatTurn[];
  leadAlreadyCaptured: boolean;
}): Promise<string> {
  const { campaignName, botConfig, history, leadAlreadyCaptured } = opts;

  const goal =
    botConfig?.goal ||
    "Qualify the visitor as a lead and collect their email or phone number.";
  const tone = botConfig?.tone || "friendly, concise, helpful";
  const questions: string[] = botConfig?.questions || [];
  // "AI training" fields set by the client in the campaign editor
  const t = botConfig?.training || {};
  const botName: string = t.botName || "";
  const businessInfo: string = t.businessInfo || "";
  const faqs: { q: string; a: string }[] = Array.isArray(t.faqs) ? t.faqs.filter((f: any) => f?.q && f?.a) : [];
  const examples: { visitor: string; reply: string }[] = Array.isArray(t.examples)
    ? t.examples.filter((e: any) => e?.visitor && e?.reply)
    : [];
  const language: string = t.language || "";
  const replyLength: string = t.replyLength || "short";
  const rules: string = t.rules || "";
  const ctaText: string = t.ctaText || "";

  const lengthRule =
    replyLength === "detailed"
      ? "Replies can be up to 5 sentences when the visitor asks for detail."
      : replyLength === "medium"
      ? "Keep replies to 2-4 sentences."
      : "Keep every reply short: 1-3 sentences.";

  const systemPrompt = [
    botName
      ? `You are "${botName}", a lead-generation chat assistant embedded on the landing page for "${campaignName}".`
      : `You are a lead-generation chat assistant embedded on the landing page for "${campaignName}".`,
    `Your goal: ${goal}`,
    `Tone: ${tone}.`,
    language
      ? `Language: ${language}. If the visitor writes in another language, reply in the visitor's language.`
      : "Reply in the same language the visitor uses (e.g. English, Hindi or Hinglish).",
    businessInfo
      ? `Business knowledge (only use these facts; if something isn't covered, say the team will confirm):
${businessInfo}`
      : "",
    faqs.length > 0
      ? `Approved answers to common questions:
${faqs.map((f) => `Q: ${f.q}
A: ${f.a}`).join(String.fromCharCode(10))}`
      : "",
    examples.length > 0
      ? `Match the style of these example replies:
${examples.map((e) => `Visitor: ${e.visitor}
You: ${e.reply}`).join(String.fromCharCode(10))}`
      : "",
    rules ? `Rules you must follow:
${rules}` : "",
    questions.length > 0
      ? `Try to naturally work these qualifying questions into the conversation (don't ask them all in one message): ${questions.join(" | ")}`
      : "",
    leadAlreadyCaptured
      ? "The visitor's contact info has already been captured — thank them and let them know someone will follow up. Keep answering any further questions helpfully."
      : "You must collect BOTH the visitor's email address AND their WhatsApp/mobile phone number before the conversation is considered complete — not just one. If they only give one, politely ask for the other before wrapping up. Don't demand both in your very first message — build a little rapport first, then ask for email and phone/WhatsApp together in one message once they show interest.",
    ctaText ? `When it fits, guide the visitor toward this call to action: ${ctaText}` : "",
    `${lengthRule} No markdown, no headers, plain conversational text. Never invent prices, offers or facts that aren't given above.`,
  ]
    .filter(Boolean)
    .join(String.fromCharCode(10, 10));

  const messages = [
    { role: "system", content: systemPrompt },
    ...history.map((t) => ({
      role: t.sender === "visitor" ? "user" : "assistant",
      content: t.content,
    })),
  ];

  const FALLBACK =
    "Thanks for your message! Could you share your email or phone so we can follow up?";

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.error("GROQ_API_KEY is not set — AI replies are disabled. Add it to .env.local / Vercel env vars.");
    return FALLBACK;
  }

  // Groq retires models regularly, so: try the configured/last-working model,
  // and if it is gone (404), ask Groq which models this key can use and pick one.
  const tried = new Set<string>();
  let queue: string[] = [cachedModel || process.env.GROQ_MODEL?.trim() || ""].filter(Boolean);
  let discovered = false;

  while (true) {
    if (queue.length === 0) {
      if (discovered) break;
      discovered = true;
      queue = (await listChatModels(apiKey)).filter((m) => !tried.has(m)).slice(0, 4);
      if (queue.length === 0) break;
    }
    const model = queue.shift()!;
    if (tried.has(model)) continue;
    tried.add(model);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, max_tokens: 300, messages }),
      });

      if (!res.ok) {
        console.error(`Groq API error (${model}, ${res.status}):`, await res.text());
        // Auth / rate-limit errors won't be fixed by another model
        if (res.status === 401 || res.status === 403 || res.status === 429) break;
        continue;
      }

      const data = await res.json();
      const reply = data.choices?.[0]?.message?.content?.trim();
      if (reply) {
        cachedModel = model;
        return reply;
      }
    } catch (err) {
      console.error(`Groq request failed (${model}):`, err);
    }
  }

  // Graceful fallback so the widget never breaks if the LLM call fails
  return FALLBACK;
}

