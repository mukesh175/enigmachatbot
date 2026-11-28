"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, MessagesSquare, Bot, User } from "lucide-react";

type ConversationRow = {
  id: string;
  campaignName: string;
  startedAt: string;
  durationSeconds: number;
  converted: boolean;
  city: string | null;
  country: string | null;
  trafficSource: string | null;
  email: string | null;
  phone: string | null;
  messageCount: number;
  lastMessage: string | null;
};

type Detail = {
  conversation: ConversationRow & {
    ipAddress: string | null;
    region: string | null;
    userAgent: string | null;
    pageUrl: string | null;
    referrerUrl: string | null;
    utmCampaign: string | null;
  };
  messages: { id: string; sender: "bot" | "visitor"; content: string; createdAt: string }[];
};

export default function ConversationsPage() {
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    const res = await fetch(`/api/conversations?${params.toString()}`);
    const data = await res.json();
    setRows(data.conversations || []);
    setLoading(false);
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchRows, 300);
    return () => clearTimeout(t);
  }, [fetchRows]);

  useEffect(() => {
    if (!selectedId) return;
    setDetailLoading(true);
    fetch(`/api/conversations/${selectedId}`)
      .then((r) => r.json())
      .then((d) => setDetail(d.conversation ? d : null))
      .finally(() => setDetailLoading(false));
  }, [selectedId]);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Conversations</h1>
        <p className="text-sm text-gray-500 mt-1">
          {rows.length} chat{rows.length !== 1 ? "s" : ""} — every visitor conversation with full transcript
        </p>
      </div>

      <div className="relative mb-5 max-w-md">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search messages, email, phone, city..."
          className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* List */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-card overflow-hidden">
          {loading && <p className="p-4 text-sm text-gray-400">Loading...</p>}
          {!loading && rows.length === 0 && (
            <div className="p-10 text-center">
              <MessagesSquare className="mx-auto text-gray-300 mb-3" size={32} />
              <p className="text-sm text-gray-500">No conversations yet.</p>
            </div>
          )}
          <ul className="divide-y divide-gray-100 max-h-[70vh] overflow-y-auto">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-4 hover:bg-gray-50 transition-colors ${selectedId === r.id ? "bg-brand-50" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-900 truncate">
                      {r.email || r.phone || [r.city, r.country].filter(Boolean).join(", ") || "Anonymous visitor"}
                    </span>
                    <span className="text-xs text-gray-400 shrink-0">{new Date(r.startedAt).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 truncate">{r.lastMessage || "(no messages)"}</p>
                  <div className="flex gap-2 mt-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{r.campaignName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{r.messageCount} msgs</span>
                    {r.converted && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Lead</span>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Transcript */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5 min-h-[300px]">
          {!selectedId && <p className="text-sm text-gray-400">Select a conversation to see the full chat.</p>}
          {selectedId && detailLoading && <p className="text-sm text-gray-400">Loading chat...</p>}
          {selectedId && !detailLoading && detail && (
            <>
              <div className="text-xs text-gray-500 space-y-1 mb-4 pb-4 border-b border-gray-100">
                <p><b>Campaign:</b> {detail.conversation.campaignName}</p>
                <p><b>Contact:</b> {[detail.conversation.email, detail.conversation.phone].filter(Boolean).join(" / ") || "—"}</p>
                <p><b>Location:</b> {[detail.conversation.city, detail.conversation.region, detail.conversation.country].filter(Boolean).join(", ") || "—"} {detail.conversation.ipAddress ? `(${detail.conversation.ipAddress})` : ""}</p>
                <p><b>Source:</b> {detail.conversation.trafficSource || "direct"}{detail.conversation.utmCampaign ? ` · ${detail.conversation.utmCampaign}` : ""}</p>
                {detail.conversation.pageUrl && <p className="truncate"><b>Page:</b> {detail.conversation.pageUrl}</p>}
                <p><b>Time on bot:</b> {detail.conversation.durationSeconds}s</p>
              </div>
              <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                {detail.messages.length === 0 && <p className="text-sm text-gray-400">No messages in this conversation.</p>}
                {detail.messages.map((m) => (
                  <div key={m.id} className={`flex gap-2 ${m.sender === "visitor" ? "justify-end" : ""}`}>
                    {m.sender === "bot" && <Bot size={16} className="text-gray-400 mt-1 shrink-0" />}
                    <div
                      className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                        m.sender === "visitor" ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      <p className={`text-[10px] mt-1 ${m.sender === "visitor" ? "text-white/70" : "text-gray-400"}`}>
                        {new Date(m.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                    {m.sender === "visitor" && <User size={16} className="text-gray-400 mt-1 shrink-0" />}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
