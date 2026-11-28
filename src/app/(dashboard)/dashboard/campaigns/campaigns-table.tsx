"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Megaphone, Pencil, Copy, Trash2, Loader2 } from "lucide-react";

type Row = { id: string; name: string; status: string; embedKey: string; createdAt: string; leadCount: number };

const statusStyles: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  paused: "bg-amber-50 text-amber-700",
  archived: "bg-gray-100 text-gray-500",
};

export default function CampaignsTable({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function call(id: string, url: string, init: RequestInit) {
    setBusy(id);
    try {
      const res = await fetch(url, init);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(typeof data.error === "string" ? data.error : "Something went wrong");
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  const duplicate = (r: Row) => call(r.id, `/api/campaigns/${r.id}/duplicate`, { method: "POST" });
  const remove = (r: Row) => {
    if (!confirm(`Delete "${r.name}"? Its ${r.leadCount} leads and all conversations will be deleted too. This cannot be undone.`)) return;
    call(r.id, `/api/campaigns/${r.id}`, { method: "DELETE" });
  };
  const setStatus = (r: Row, status: string) =>
    call(r.id, `/api/campaigns/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });

  if (rows.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-10 text-center">
        <Megaphone className="mx-auto text-gray-300 mb-3" size={32} />
        <p className="text-sm text-gray-500">No campaigns yet. Create your first one to get started.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-card overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-gray-400 border-b border-gray-100">
            <th className="px-5 py-3 font-medium">Campaign</th>
            <th className="px-5 py-3 font-medium">Status</th>
            <th className="px-5 py-3 font-medium text-right">Leads</th>
            <th className="px-5 py-3 font-medium">Created</th>
            <th className="px-5 py-3 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
              <td className="px-5 py-3">
                <Link href={`/dashboard/campaigns/${r.id}`} className="font-medium text-gray-900 hover:text-brand-600">
                  {r.name}
                </Link>
                <div className="text-xs text-gray-400 truncate max-w-[220px]">Key: {r.embedKey}</div>
              </td>
              <td className="px-5 py-3">
                <select
                  value={r.status}
                  disabled={busy === r.id}
                  onChange={(e) => setStatus(r, e.target.value)}
                  className={`text-xs font-medium px-2.5 py-1 rounded-full border-0 cursor-pointer ${statusStyles[r.status] || statusStyles.archived}`}
                >
                  <option value="active">active</option>
                  <option value="paused">paused</option>
                  <option value="archived">archived</option>
                </select>
              </td>
              <td className="px-5 py-3 text-right">
                <Link href="/dashboard/leads" className="font-semibold text-gray-900 hover:text-brand-600">
                  {r.leadCount}
                </Link>
              </td>
              <td className="px-5 py-3 text-gray-500">{new Date(r.createdAt).toLocaleDateString()}</td>
              <td className="px-5 py-3">
                <div className="flex items-center justify-end gap-1">
                  {busy === r.id && <Loader2 size={16} className="animate-spin text-gray-400 mr-1" />}
                  <Link href={`/dashboard/campaigns/${r.id}`} title="Edit" className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                    <Pencil size={16} />
                  </Link>
                  <button onClick={() => duplicate(r)} disabled={busy === r.id} title="Duplicate" className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-40">
                    <Copy size={16} />
                  </button>
                  <button onClick={() => remove(r)} disabled={busy === r.id} title="Delete" className="p-2 rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
                    <Trash2 size={16} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
