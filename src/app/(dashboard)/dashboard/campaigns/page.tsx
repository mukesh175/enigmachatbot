import { db } from "@/db";
import { campaigns, leads } from "@/db/schema";
import { eq, desc, count } from "drizzle-orm";
import { requireClientId } from "@/lib/session";
import Link from "next/link";
import { Plus } from "lucide-react";
import CampaignsTable from "./campaigns-table";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const clientId = await requireClientId();

  const rows = await db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      status: campaigns.status,
      embedKey: campaigns.embedKey,
      createdAt: campaigns.createdAt,
      leadCount: count(leads.id),
    })
    .from(campaigns)
    .leftJoin(leads, eq(leads.campaignId, campaigns.id))
    .where(eq(campaigns.clientId, clientId))
    .groupBy(campaigns.id)
    .orderBy(desc(campaigns.createdAt));

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Campaigns</h1>
          <p className="text-sm text-gray-500 mt-1">Create and manage your lead-gen chat campaigns.</p>
        </div>
        <Link
          href="/dashboard/campaigns/new"
          className="flex items-center gap-2 bg-accent-gradient text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-card hover:opacity-90 transition-opacity"
        >
          <Plus size={16} /> New Campaign
        </Link>
      </div>

      <CampaignsTable
        rows={rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), leadCount: Number(r.leadCount) }))}
      />
    </div>
  );
}
