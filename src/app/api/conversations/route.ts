import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { conversations, messages, campaigns, leads } from "@/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { requireClientId } from "@/lib/session";

// GET /api/conversations?campaignId=&search=
// Lists every chat conversation for the signed-in client, newest first.
export async function GET(req: NextRequest) {
  try {
    const clientId = await requireClientId();
    const { searchParams } = new URL(req.url);
    const campaignId = searchParams.get("campaignId");
    const search = searchParams.get("search")?.trim();

    const conditions = [eq(campaigns.clientId, clientId)];
    if (campaignId) conditions.push(eq(conversations.campaignId, campaignId));
    if (search) {
      const like = `%${search}%`;
      conditions.push(
        sql`(${leads.email} ILIKE ${like} OR ${leads.phone} ILIKE ${like} OR ${conversations.city} ILIKE ${like} OR EXISTS (SELECT 1 FROM ${messages} m WHERE m.conversation_id = ${conversations.id} AND m.content ILIKE ${like}))`
      );
    }

    const rows = await db
      .select({
        id: conversations.id,
        campaignName: campaigns.name,
        startedAt: conversations.startedAt,
        lastSeenAt: conversations.lastSeenAt,
        durationSeconds: conversations.durationSeconds,
        converted: conversations.converted,
        city: conversations.city,
        country: conversations.country,
        trafficSource: conversations.trafficSource,
        pageUrl: conversations.pageUrl,
        email: leads.email,
        phone: leads.phone,
        messageCount: sql<number>`(SELECT count(*)::int FROM ${messages} m WHERE m.conversation_id = ${conversations.id})`,
        lastMessage: sql<string | null>`(SELECT m.content FROM ${messages} m WHERE m.conversation_id = ${conversations.id} ORDER BY m.created_at DESC LIMIT 1)`,
      })
      .from(conversations)
      .innerJoin(campaigns, eq(conversations.campaignId, campaigns.id))
      .leftJoin(leads, eq(leads.conversationId, conversations.id))
      .where(and(...conditions))
      .orderBy(desc(conversations.startedAt))
      .limit(500);

    return NextResponse.json({ conversations: rows });
  } catch (err: any) {
    if (err?.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}
