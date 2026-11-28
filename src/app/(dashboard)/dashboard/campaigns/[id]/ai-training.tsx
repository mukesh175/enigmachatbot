"use client";

import { Plus, Trash2 } from "lucide-react";

export type Training = {
  botName?: string;
  language?: string;
  replyLength?: "short" | "medium" | "detailed";
  businessInfo?: string;
  faqs?: { q: string; a: string }[];
  examples?: { visitor: string; reply: string }[];
  rules?: string;
  ctaText?: string;
  quickReplies?: string[];
};

const TONE_PRESETS = [
  { label: "😊 Friendly", value: "warm, friendly and helpful, like a helpful shop assistant" },
  { label: "💼 Professional", value: "professional, polite and to the point" },
  { label: "💎 Luxury", value: "premium, elegant and reassuring, like a luxury concierge" },
  { label: "😎 Casual", value: "casual, upbeat and fun, uses light emojis" },
  { label: "🇮🇳 Hinglish", value: "friendly Hinglish (mix of Hindi and English in Roman script), like chatting on WhatsApp" },
  { label: "🔥 Sales closer", value: "confident and persuasive, creates gentle urgency, always moves toward booking" },
];

const input =
  "block w-full mt-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300";

export default function AiTraining({
  goal,
  setGoal,
  tone,
  setTone,
  training,
  setTraining,
}: {
  goal: string;
  setGoal: (v: string) => void;
  tone: string;
  setTone: (v: string) => void;
  training: Training;
  setTraining: (t: Training) => void;
}) {
  const set = (patch: Partial<Training>) => setTraining({ ...training, ...patch });
  const faqs = training.faqs || [];
  const examples = training.examples || [];

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5 flex flex-col gap-5">
      <div>
        <p className="text-[11px] font-bold tracking-[0.18em] text-accent uppercase">AI training</p>
        <h3 className="text-lg font-extrabold text-brand-800 tracking-tight">Teach the bot how to talk for your business</h3>
        <p className="text-xs text-gray-500 mt-1">
          Everything here goes into the AI's instructions. The bot only uses the facts you give it and never invents prices or offers.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">
          Bot name
          <input value={training.botName || ""} onChange={(e) => set({ botName: e.target.value })} placeholder="e.g. Riya from Enigma" className={input} />
        </label>
        <label className="text-sm text-gray-700">
          Reply language
          <select value={training.language || ""} onChange={(e) => set({ language: e.target.value })} className={input}>
            <option value="">Auto: match the visitor</option>
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Hinglish (Hindi in Roman script mixed with English)">Hinglish</option>
            <option value="Gujarati">Gujarati</option>
            <option value="Marathi">Marathi</option>
            <option value="Arabic">Arabic</option>
          </select>
        </label>
      </div>

      <label className="text-sm text-gray-700">
        Bot goal
        <textarea value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} placeholder="e.g. Book a free site visit for our 2 & 3 BHK project and collect name, phone and email." className={input} />
      </label>

      <div>
        <span className="text-sm text-gray-700">Tone of voice</span>
        <div className="flex flex-wrap gap-2 mt-2">
          {TONE_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setTone(p.value)}
              className={`px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                tone === p.value ? "bg-brand-800 text-white border-brand-800" : "border-gray-200 text-gray-600 hover:border-brand-300"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="Or describe your own tone" className={input} />
      </div>

      <div>
        <span className="text-sm text-gray-700">Reply length</span>
        <div className="flex gap-2 mt-2">
          {(["short", "medium", "detailed"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => set({ replyLength: l })}
              className={`flex-1 px-3 py-2 rounded-xl border text-xs font-medium capitalize ${
                (training.replyLength || "short") === l ? "border-brand-500 bg-brand-50 text-brand-800" : "border-gray-200 text-gray-600"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <label className="text-sm text-gray-700">
        Business knowledge
        <p className="text-xs text-gray-400">About the business, products, pricing, location, timings, USPs. Paste it from your website or brochure.</p>
        <textarea value={training.businessInfo || ""} onChange={(e) => set({ businessInfo: e.target.value })} rows={6} placeholder={"We are ...\nPrices start at ...\nOffice: ...\nOpen Mon-Sat 10am-7pm"} className={input} />
      </label>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-700">FAQs (exact answers)</span>
          <button type="button" onClick={() => set({ faqs: [...faqs, { q: "", a: "" }] })} className="text-xs font-semibold text-accent flex items-center gap-1">
            <Plus size={13} /> Add FAQ
          </button>
        </div>
        <div className="flex flex-col gap-2 mt-2">
          {faqs.map((f, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-start">
              <input value={f.q} onChange={(e) => set({ faqs: faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} placeholder="Question" className={input + " mt-0"} />
              <input value={f.a} onChange={(e) => set({ faqs: faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} placeholder="Answer" className={input + " mt-0"} />
              <button type="button" onClick={() => set({ faqs: faqs.filter((_, j) => j !== i) })} className="p-2.5 text-gray-400 hover:text-red-500">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {faqs.length === 0 && <p className="text-xs text-gray-400">No FAQs yet.</p>}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-700">Example replies (teach the style)</span>
          <button type="button" onClick={() => set({ examples: [...examples, { visitor: "", reply: "" }] })} className="text-xs font-semibold text-accent flex items-center gap-1">
            <Plus size={13} /> Add example
          </button>
        </div>
        <div className="flex flex-col gap-2 mt-2">
          {examples.map((ex, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-start">
              <input value={ex.visitor} onChange={(e) => set({ examples: examples.map((x, j) => (j === i ? { ...x, visitor: e.target.value } : x)) })} placeholder="Visitor says…" className={input + " mt-0"} />
              <input value={ex.reply} onChange={(e) => set({ examples: examples.map((x, j) => (j === i ? { ...x, reply: e.target.value } : x)) })} placeholder="Bot should reply…" className={input + " mt-0"} />
              <button type="button" onClick={() => set({ examples: examples.filter((_, j) => j !== i) })} className="p-2.5 text-gray-400 hover:text-red-500">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {examples.length === 0 && <p className="text-xs text-gray-400">No examples yet.</p>}
        </div>
      </div>

      <label className="text-sm text-gray-700">
        Do's and don'ts
        <textarea value={training.rules || ""} onChange={(e) => set({ rules: e.target.value })} rows={3} placeholder={"- Never give discounts\n- Always mention the free site visit\n- Don't talk about competitors"} className={input} />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">
          Call to action
          <input value={training.ctaText || ""} onChange={(e) => set({ ctaText: e.target.value })} placeholder="e.g. Book a free demo call" className={input} />
        </label>
        <label className="text-sm text-gray-700">
          Quick-reply chips (comma separated)
          <input
            value={(training.quickReplies || []).join(", ")}
            onChange={(e) => set({ quickReplies: e.target.value.split(",").map((s) => s.trimStart()) })}
            placeholder="Pricing, Book a visit, Talk to a human"
            className={input}
          />
        </label>
      </div>
    </div>
  );
}
