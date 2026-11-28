import { NextRequest } from "next/server";
import { corsJson, corsPreflight } from "@/lib/cors";

export const runtime = "edge";

export async function OPTIONS() {
  return corsPreflight();
}

// GET /api/chat/pincode/:pin — looks up city/state for an Indian pincode
// via the free India Post API. Proxied so the widget avoids CORS issues.
export async function GET(_req: NextRequest, { params }: { params: { pin: string } }) {
  const pin = String(params.pin || "").trim();
  if (!/^\d{6}$/.test(pin)) return corsJson({ error: "Invalid pincode" }, { status: 400 });
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, { signal: AbortSignal.timeout(4000) });
    const data = await res.json();
    const po = data?.[0]?.PostOffice?.[0];
    if (!po) return corsJson({ pincode: pin, found: false });
    return corsJson({ pincode: pin, found: true, area: po.Name, city: po.District, state: po.State });
  } catch {
    return corsJson({ pincode: pin, found: false });
  }
}
