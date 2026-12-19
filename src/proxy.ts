import { type NextRequest, NextResponse } from "next/server";
import { refreshSession } from "./utils/supabase/middleware";
import { cloudEnabled } from "./utils/supabase/server";

export async function proxy(request:NextRequest) {
  const response=cloudEnabled() ? await refreshSession(request) : NextResponse.next();
  if(request.nextUrl.pathname==="/" && !request.cookies.has("briefready_analysis")) {
    response.cookies.set("briefready_analysis",crypto.randomUUID(),{
      path:"/",httpOnly:true,sameSite:"lax",secure:request.nextUrl.protocol==="https:"
    });
    response.headers.set("Cache-Control","private, no-store");
  }
  return response;
}

export const config = { matcher:["/","/api/account","/auth/:path*"] };
