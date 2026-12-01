import { getMeta } from "@/lib/data";
export const maxDuration = 30;
export async function GET() {
  return Response.json(await getMeta(), { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
