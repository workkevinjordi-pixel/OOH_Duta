import { NextResponse } from "next/server";
import { landingParams, mediumFrom } from "@/lib/short-links";

export async function GET(req: Request, ctx: RouteContext<"/r/[code]">) {
  const { code } = await ctx.params;
  const url = new URL(req.url);
  const params = landingParams(code, mediumFrom(url.searchParams.get("m")));
  const target = new URL(params ? `/?${params}` : "/", url);
  // 307 supaya tidak di-cache permanen oleh browser kalau kampanye diganti
  return NextResponse.redirect(target, 307);
}
