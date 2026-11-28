import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { conversations, messages, campaigns, leads } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { requireClientId } from "@/lib/session";

// GET /api/conversations/:id — full transcript (tenant-scoped)
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const clientId = await requireClientId();
    const { id } = params;

    const [conversation] = await db
      .select({
        id: conversations.id,
        campaignName: campaigns.name,
        startedAt: conversations.startedAt,
        durationSeconds: conversations.durationSeconds,
        converted: conversations.converted,
        ipAddress: conversations.ipAddress,
        city: conversations.city,
        region: conversations.region,
        country: conversations.country,
        userAgent: conversations.userAgent,
        pageUrl: conversations.pageUrl,
        referrerUrl: conversations.referrerUrl,
        trafficSource: conversations.trafficSource,
        utmCampaign: conversations.utmCampaign,
        email: leads.email,
        phone: leads.phone,
      })
      .from(conversations)
      .innerJoin(campaigns, eq(conversations.campaignId, campaigns.id))
      .leftJoin(leads, eq(leads.conversationId, conversations.id))
      .where(and(eq(conversations.id, id), eq(campaigns.clientId, clientId)))
      .limit(1);

    if (!conversation) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const transcript = await db
      .select({ id: messages.id, sender: messages.sender, content: messages.content, createdAt: messages.createdAt })
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));

    return NextResponse.json({ conversation, messages: transcript });
  } catch (err: any) {
    if (err?.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to load conversation" }, { status: 500 });
  }
}
