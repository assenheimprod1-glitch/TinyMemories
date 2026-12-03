import { configured } from "@/lib/supabase/config";
import { serverClient } from "@/lib/supabase/server";
import { loadAccount, supabaseRepository } from "@/features/families/supabase-repository";
import { prepareArchive } from "@/features/export/archive";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!configured) return new Response(null,{status:503});
  try {
    const client = await serverClient();
    const account = await loadAccount(client);
    if (!account) return new Response(null,{status:401});
    const params = new URL(request.url).searchParams;
    const family = account.families.find(f => f.id===params.get("family") && f.role==="owner");
    if (!family) return new Response(null,{status:403});
    const year = params.get("year") || "";
    const childId = params.get("child") || "";
    if ((year && !/^(19|20|21)\d{2}$/.test(year)) || (childId && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(childId))) return new Response(null,{status:400});
    const repository = supabaseRepository(client,family.id,account.id);
    const stream = await prepareArchive(repository,{year,childId,language:account.language ?? "he"},request.signal);
    return new Response(stream as ReadableStream<Uint8Array<ArrayBuffer>>, { headers:{
      "Content-Type":"application/zip", "Content-Disposition":'attachment; filename="tiny-memories.zip"',
      "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
    } });
  } catch { return new Response(null,{status:500,headers:{"Cache-Control":"private, no-store"}}); }
}
