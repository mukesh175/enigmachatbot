import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { campaigns } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireClientId } from "@/lib/session";

// POST /api/campaigns/:id/duplicate — copy a campaign's settings into a new campaign with a fresh embed key
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const clientId = await requireClientId();

    const [src] = await db
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, params.id), eq(campaigns.clientId, clientId)))
      .limit(1);

    if (!src) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const [campaign] = await db
      .insert(campaigns)
      .values({
        clientId,
        name: `${src.name} (copy)`,
        embedKey: nanoid(20),
        allowedDomains: src.allowedDomains,
        botConfig: src.botConfig,
        status: "paused",
      })
      .returning();

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (err: any) {
    if (err.message === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error(err);
    return NextResponse.json({ error: "Failed to duplicate campaign" }, { status: 500 });
  }
}
