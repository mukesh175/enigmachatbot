"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import FlowBuilder from "./flow-builder";
import AiTraining, { Training } from "./ai-training";
import { Trash2, Image as ImageIcon, X } from "lucide-react";
import { useToast } from "@/lib/toast";

export default function CampaignEditor({ campaign }: { campaign: any }) {
  const router = useRouter();
  const toast = useToast();
  const [status, setStatus] = useState(campaign.status);
  const [mode, setMode] = useState<"ai" | "custom" | "hybrid">(campaign.botConfig?.mode || "custom");
  const [training, setTraining] = useState<Training>(campaign.botConfig?.training || {});
  const [goal, setGoal] = useState(campaign.botConfig?.goal || "");
  const [tone, setTone] = useState(campaign.botConfig?.tone || "friendly, concise, helpful");
  const [flow, setFlow] = useState(campaign.botConfig?.flow || []);
  const [theme, setTheme] = useState(campaign.botConfig?.theme || "#1b1a55");
  const [headerText, setHeaderText] = useState(campaign.botConfig?.headerText || "Chat with us");
  const [teaserText, setTeaserText] = useState(campaign.botConfig?.teaserText || "Hello 👋 How can I help you?");
  const [bubbleIcon, setBubbleIcon] = useState(campaign.botConfig?.bubbleIcon || "");
  const [launcherStyle, setLauncherStyle] = useState(campaign.botConfig?.launcherStyle || "icon");
  const [launcherText, setLauncherText] = useState(campaign.botConfig?.launcherText || "Chat with AI");
  const [logo, setLogo] = useState(campaign.botConfig?.logo || "");
  const [position, setPosition] = useState(campaign.botConfig?.position || "bottom-right");
  const [collectPincode, setCollectPincode] = useState<boolean>(campaign.botConfig?.collectPincode !== false);
  const [projectsTitle, setProjectsTitle] = useState<string>(campaign.botConfig?.projectsTitle || "Check our other projects ✨");
  const [projects, setProjects] = useState<{ name: string; image: string; url: string; tagline?: string }[]>(
    Array.isArray(campaign.botConfig?.projects) ? campaign.botConfig.projects : []
  );

  function updateProject(i: number, patch: Partial<{ name: string; image: string; url: string; tagline: string }>) {
    setProjects((list) => list.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  }

  async function handleSave() {
    const toastId = toast.show("Saving changes...", "loading");

    const branding = { theme, headerText, teaserText, bubbleIcon, logo, position, launcherStyle, launcherText };
    const cleanTraining = {
      ...training,
      quickReplies: (training.quickReplies || []).map((q) => q.trim()).filter(Boolean),
    };
    // Flow is kept for "custom" and "hybrid"; AI settings are kept for "ai" and "hybrid".
    const botConfig = {
      ...campaign.botConfig,
      mode,
      goal,
      tone,
      training: cleanTraining,
      flow: mode === "ai" ? [] : flow,
      ...branding,
      collectPincode,
      projectsTitle,
      projects: projects
        .map((p) => ({ ...p, name: p.name.trim(), url: p.url.trim(), tagline: (p.tagline || "").trim() }))
        .filter((p) => p.name),
    };

    const res = await fetch(`/api/campaigns/${campaign.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, botConfig }),
    });

    if (res.ok) {
      toast.update(toastId, "Changes saved successfully", "success");
    } else {
      toast.update(toastId, "Failed to save changes", "error");
    }
    router.refresh();
  }

  async function handleImageUpload(file: File, setter: (url: string) => void) {
    const dataUrl = await resizeImage(file, 300, 0.8);
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl }),
    });
    const data = await res.json();
    if (res.ok) setter(data.url);
  }

  async function handleDelete() {
    if (!confirm("Delete this campaign? This cannot be undone.")) return;
    const toastId = toast.show("Deleting campaign...", "loading");
    const res = await fetch(`/api/campaigns/${campaign.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.update(toastId, "Campaign deleted", "success");
      router.push("/dashboard/campaigns");
    } else {
      toast.update(toastId, "Failed to delete campaign", "error");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5">
        <label className="text-sm font-medium text-gray-700 block mb-2">Campaign status</label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
        >
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-1">Branding</h3>
        <p className="text-xs text-gray-500 mb-4">
          Customize how the chat widget looks on your landing page — your color, your logo, your wording.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-sm text-gray-700">
            Widget color
            <div className="flex items-center gap-2 mt-1">
              <input
                type="color"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer"
              />
              <input
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
              />
            </div>
          </label>

          <label className="text-sm text-gray-700">
            Header text
            <input
              value={headerText}
              onChange={(e) => setHeaderText(e.target.value)}
              placeholder="Chat with us"
              className="block w-full mt-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
            />
          </label>

          <label className="text-sm text-gray-700 sm:col-span-2">
            Teaser message
            <p className="text-xs text-gray-400 mb-1">Pops up next to the bubble a few seconds after the page loads, before anyone clicks — like WhatsApp's chat widget.</p>
            <input
              value={teaserText}
              onChange={(e) => setTeaserText(e.target.value)}
              placeholder="Hello 👋 How can I help you?"
              className="block w-full mt-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
            />
          </label>

          <label className="text-sm text-gray-700">
            Widget position
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="block w-full mt-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
            >
              <option value="bottom-right">Bottom right (default)</option>
              <option value="bottom-left">Bottom left</option>
            </select>
          </label>

          <div className="sm:col-span-2">
            <span className="text-sm text-gray-700">Chat button style</span>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {([
                ["icon", "Icon only"],
                ["icon-text", "Icon + text"],
                ["text", "Text only"],
              ] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setLauncherStyle(v)}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-xs font-medium ${
                    launcherStyle === v ? "border-brand-500 bg-brand-50 text-brand-800" : "border-gray-200 text-gray-600"
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center gap-1.5 text-white font-bold text-[11px] ${
                      v === "icon" ? "w-9 h-9 rounded-full" : "h-8 px-3 rounded-full"
                    }`}
                    style={{ background: theme }}
                  >
                    {v !== "text" && <span>💬</span>}
                    {v !== "icon" && <span className="truncate max-w-[90px]">{launcherText || "Chat"}</span>}
                  </span>
                  {label}
                </button>
              ))}
            </div>
            {launcherStyle !== "icon" && (
              <input
                value={launcherText}
                onChange={(e) => setLauncherText(e.target.value)}
                placeholder="Chat with AI"
                className="block w-full mt-2 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
              />
            )}
          </div>

          <ImagePicker
            label="Chat bubble icon"
            hint="Replaces the default 💬 icon (recommend a square logo)"
            value={bubbleIcon}
            onUpload={(file) => handleImageUpload(file, setBubbleIcon)}
            onClear={() => setBubbleIcon("")}
            round
          />

          <ImagePicker
            label="Header logo"
            hint="Shown next to the header text inside the chat window"
            value={logo}
            onUpload={(file) => handleImageUpload(file, setLogo)}
            onClear={() => setLogo("")}
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5">
        <p className="text-[11px] font-bold tracking-[0.18em] text-accent uppercase">After phone number</p>
        <h3 className="text-lg font-extrabold text-brand-800 tracking-tight mb-1">Current address &amp; other projects</h3>
        <p className="text-xs text-gray-500 mb-4">
          Once a visitor shares their number, the bot can ask for a pincode (always optional, with a Skip button — city
          and state fill in automatically) and then show your other projects as cards.
        </p>

        <label className="flex items-center gap-2 text-sm text-gray-700 mb-4">
          <input type="checkbox" checked={collectPincode} onChange={(e) => setCollectPincode(e.target.checked)} />
          Ask for current address (optional for the visitor)
        </label>

        <label className="text-sm text-gray-700 block mb-3">
          Section title
          <input
            value={projectsTitle}
            onChange={(e) => setProjectsTitle(e.target.value)}
            className="block w-full mt-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {projects.map((p, i) => (
            <div key={i} className="border border-gray-200 rounded-xl p-3 flex gap-3">
              <label
                htmlFor={`project-img-${i}`}
                className="w-20 h-20 shrink-0 rounded-lg bg-gray-100 bg-cover bg-center cursor-pointer flex items-center justify-center text-gray-400"
                style={p.image ? { backgroundImage: `url("${p.image}")` } : undefined}
                title="Upload image"
              >
                {!p.image && <ImageIcon className="w-6 h-6" />}
                <input
                  id={`project-img-${i}`}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload(f, (url) => updateProject(i, { image: url }));
                  }}
                />
              </label>
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <input
                  value={p.name}
                  onChange={(e) => updateProject(i, { name: e.target.value })}
                  placeholder="Project name"
                  className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                />
                <input
                  value={p.tagline || ""}
                  onChange={(e) => updateProject(i, { tagline: e.target.value })}
                  placeholder="Tagline (optional)"
                  className="px-2 py-1.5 border border-gray-200 rounded-lg text-xs"
                />
                <input
                  value={p.url}
                  onChange={(e) => updateProject(i, { url: e.target.value })}
                  placeholder="https://project-link.com"
                  className="px-2 py-1.5 border border-gray-200 rounded-lg text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setProjects((list) => list.filter((_, idx) => idx !== i))}
                className="self-start text-gray-400 hover:text-red-500"
                title="Remove project"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setProjects((list) => [...list, { name: "", image: "", url: "", tagline: "" }])}
          className="mt-3 text-sm font-semibold text-brand-700 hover:text-brand-900"
        >
          + Add project
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5">
        <p className="text-[11px] font-bold tracking-[0.18em] text-accent uppercase">Reply mode</p>
        <h3 className="text-lg font-extrabold text-brand-800 tracking-tight mb-3">How should the bot reply?</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {([
            { id: "ai", title: "✨ AI reply", desc: "Free-form chat. AI answers anything using your training." },
            { id: "custom", title: "☑️ Custom flow", desc: "Guided step-by-step buttons you design." },
            { id: "hybrid", title: "🔀 Both (Hybrid)", desc: "Starts with your flow, then AI answers any typed question." },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors ${
                mode === m.id ? "border-brand-700 bg-brand-50 text-brand-800 ring-2 ring-brand-200" : "border-gray-200 text-gray-600 hover:border-brand-300"
              }`}
            >
              <span className="font-bold block">{m.title}</span>
              <span className="text-xs text-gray-500">{m.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {mode !== "custom" && (
        <AiTraining goal={goal} setGoal={setGoal} tone={tone} setTone={setTone} training={training} setTraining={setTraining} />
      )}

      {mode !== "ai" && (
        <div>
          <div className="mb-3">
            <h3 className="font-extrabold text-brand-800 tracking-tight">Chat flow</h3>
            <p className="text-sm text-gray-500">
              {mode === "hybrid"
                ? "Visitors start with these tap-to-answer steps. At any point they can type a question and the trained AI takes over."
                : "Build the conversation your visitors see, no code needed. Add a question, give it a few tap-to-answer options, drop in an image for your campaign banner, and end with a contact step to capture email + WhatsApp."}
            </p>
          </div>
          <FlowBuilder initialFlow={flow} onChange={setFlow} />
        </div>
      )}

      <div className="flex items-center gap-3 pt-2 border-t border-gray-100">
        <button
          onClick={handleSave}
          disabled={false}
          className="bg-accent-gradient text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:opacity-90 transition-opacity"
        >
          Save changes
        </button>
        <button
          onClick={handleDelete}
          className="flex items-center gap-1.5 text-red-600 border border-red-200 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-red-50 transition-colors"
        >
          <Trash2 size={14} /> Delete campaign
        </button>
      </div>
    </div>
  );
}

function ImagePicker({
  label,
  hint,
  value,
  onUpload,
  onClear,
  round,
}: {
  label: string;
  hint: string;
  value: string;
  onUpload: (file: File) => void;
  onClear: () => void;
  round?: boolean;
}) {
  const inputId = label.replace(/\s+/g, "-").toLowerCase();

  return (
    <div className="text-sm text-gray-700">
      <label>{label}</label>
      <p className="text-xs text-gray-400 mb-1">{hint}</p>
      <div className="flex items-center gap-3 mt-1">
        {value ? (
          <div className="relative">
            <img
              src={value}
              className={`w-12 h-12 object-cover border border-gray-200 ${round ? "rounded-full" : "rounded-lg"}`}
              alt=""
            />
            <button
              type="button"
              onClick={onClear}
              className="absolute -top-1.5 -right-1.5 bg-white border border-gray-200 rounded-full p-0.5 shadow-card"
            >
              <X size={10} />
            </button>
          </div>
        ) : (
          <div className={`w-12 h-12 border border-dashed border-gray-300 flex items-center justify-center text-gray-300 ${round ? "rounded-full" : "rounded-lg"}`}>
            <ImageIcon size={16} />
          </div>
        )}
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-brand-600 border border-brand-200 bg-brand-50 px-3 py-2 rounded-lg cursor-pointer hover:bg-brand-100"
        >
          Upload
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUpload(file);
          }}
        />
      </div>
    </div>
  );
}

function resizeImage(file: File, maxSize: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png", quality));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
