import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function refreshSession(request:NextRequest) {
  let response = NextResponse.next({request});
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
    cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(entries) {
        for (const {name,value} of entries) request.cookies.set(name,value);
        response = NextResponse.next({request});
        for (const {name,value,options} of entries) response.cookies.set(name,value,options);
        response.headers.set("Cache-Control","private, no-store");
      },
    },
  });
  await client.auth.getClaims();
  return response;
}
