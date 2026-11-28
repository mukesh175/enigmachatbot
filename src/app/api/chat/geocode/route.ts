import { NextRequest } from "next/server";
import { corsJson, corsPreflight } from "@/lib/cors";

export const runtime = "edge";

export async function OPTIONS() {
  return corsPreflight();
}

type Loc = { pincode: string; area: string; city: string; state: string; address: string };

// GET /api/chat/geocode?lat=..&lng=.. — turns the coordinates a visitor chose to share
// (browser "Allow location" prompt) into an address. Uses Google Geocoding when
// GOOGLE_MAPS_API_KEY is set, otherwise free OpenStreetMap Nominatim (low volume only).
export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lng = Number(req.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return corsJson({ error: "Invalid coordinates" }, { status: 400 });
  }
  try {
    const loc = process.env.GOOGLE_MAPS_API_KEY ? await viaGoogle(lat, lng) : await viaNominatim(lat, lng);
    return corsJson(loc ? { found: true, ...loc } : { found: false });
  } catch {
    return corsJson({ found: false });
  }
}

async function viaGoogle(lat: number, lng: number): Promise<Loc | null> {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${process.env.GOOGLE_MAPS_API_KEY}`;
  const data = await (await fetch(url, { signal: AbortSignal.timeout(5000) })).json();
  const r = data?.results?.[0];
  if (!r) return null;
  const get = (type: string) =>
    (r.address_components || []).find((c: any) => (c.types || []).includes(type))?.long_name || "";
  return {
    pincode: get("postal_code"),
    area: get("sublocality_level_1") || get("sublocality") || get("neighborhood"),
    city: get("locality") || get("administrative_area_level_3") || get("administrative_area_level_2"),
    state: get("administrative_area_level_1"),
    address: r.formatted_address || "",
  };
}

async function viaNominatim(lat: number, lng: number): Promise<Loc | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "LeadBot-widget/1.0", "Accept-Language": "en" },
    signal: AbortSignal.timeout(5000),
  });
  const data = await res.json();
  const a = data?.address;
  if (!a) return null;
  return {
    pincode: a.postcode || "",
    area: a.suburb || a.neighbourhood || a.village || "",
    city: a.city || a.town || a.state_district || a.county || "",
    state: a.state || "",
    address: data.display_name || "",
  };
}
