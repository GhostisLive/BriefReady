import { createServerClient } from "@supabase/ssr";
import type { cookies } from "next/headers";

export function createClient(store:Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
    cookies:{
      getAll:()=>store.getAll(),
      setAll(entries) {
        for (const {name,value,options} of entries) store.set(name,value,options);
      },
    },
  });
}

export function cloudEnabled() {
  return process.env.NEXT_PUBLIC_BRIEFREADY_SUPABASE==="1" && process.env.BRIEFREADY_TEST_DB!=="memory";
}
