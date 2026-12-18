import { type NextRequest, NextResponse } from "next/server";
import { refreshSession } from "./utils/supabase/middleware";
import { cloudEnabled } from "./utils/supabase/server";

export function proxy(request:NextRequest) {
  return cloudEnabled() ? refreshSession(request) : NextResponse.next();
}

export const config = { matcher:["/","/api/account","/auth/:path*"] };
