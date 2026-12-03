import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key || !["127.0.0.1","localhost","[::1]"].includes(new URL(url).hostname)) {
  throw new Error("Run this against a disposable local Supabase stack with its publishable key");
}
const fresh = () => createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const required = ({data,error}) => {
  if (error) throw new Error(error.message);
  return data;
};
async function account(kind) {
  const client=fresh();
  const email=`${kind}-${randomUUID()}@example.test`;
  const result=required(await client.auth.signUp({email,password:randomUUID()+"!1a"}));
  assert.ok(result.session,"Local email confirmation must be disabled");
  return {client,email};
}
const owner=await account("owner");
const viewer=await account("viewer");
const other=await account("other");
const family=required(await owner.client.rpc("create_family",{family_name:"Tiny Memories test"}));
const otherFamily=required(await other.client.rpc("create_family",{family_name:"Separate test family"}));
const childId=randomUUID();
required(await owner.client.from("children").insert({id:childId,family_id:family,name:"Test child",birth_date:"2022-04-10"}));
const memoryId=randomUUID();
const audioId=randomUUID();
const audioPath=`${family}/${childId}/${memoryId}/${audioId}.wav`;
const bytes=await readFile(new URL("../../public/demo/tune.wav",import.meta.url));
const storage=owner.client.storage.from("memory-audio");
required(await storage.upload(audioPath,bytes,{contentType:"audio/wav",cacheControl:"0",upsert:false}));
const item={id:memoryId,child_id:childId,type:"funny_word",content:"רישותים",correct_word:"שירותים",memory_date:"2026-04-12",tags:["בדיקה"]};
const files=[{id:audioId,type:"audio",storage_path:audioPath,original_filename:"tune.wav",mime_type:"audio/wav",size_bytes:bytes.length,duration_seconds:3}];
required(await owner.client.rpc("save_memory",{family,item,files,starred:true}));
assert.equal(required(await owner.client.rpc("journal_feed",{family,search_text:"שירותים"})).length,1);
assert.equal(required(await other.client.rpc("journal_feed",{family})).length,0);
assert.equal(required(await other.client.rpc("journal_feed",{family:otherFamily})).length,0);
assert.ok((await fresh().from("memories").select("id")).error);
assert.ok((await other.client.storage.from("memory-audio").createSignedUrl(audioPath,30)).error);
assert.ok((await other.client.storage.from("memory-audio").upload(audioPath.replace(audioId,randomUUID()),bytes,{contentType:"audio/wav"})).error);
const token=required(await owner.client.rpc("invite_family",{family,invite_email:viewer.email,invite_role:"viewer"}));
assert.ok((await other.client.rpc("accept_family_invite",{token})).error);
assert.equal(required(await viewer.client.rpc("accept_family_invite",{token})),family);
assert.ok((await viewer.client.rpc("accept_family_invite",{token})).error);
assert.ok((await viewer.client.rpc("change_memory_state",{family,memory:memoryId,action:"trash"})).error);
const link=required(await viewer.client.storage.from("memory-audio").createSignedUrl(audioPath,30));
const response=await fetch(link.signedUrl);
assert.ok(response.ok);
assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
required(await owner.client.rpc("change_memory_state",{family,memory:memoryId,action:"trash"}));
assert.ok((await viewer.client.storage.from("memory-audio").createSignedUrl(audioPath,30)).error);
required(await owner.client.rpc("change_memory_state",{family,memory:memoryId,action:"delete"}));
assert.deepEqual(required(await owner.client.rpc("cleanup_media",{family})),[{bucket:"memory-audio",path:audioPath}]);
required(await storage.remove([audioPath]));
required(await owner.client.rpc("acknowledge_cleanup",{family}));
assert.deepEqual(required(await owner.client.rpc("cleanup_media",{family})),[]);
console.log("Local Supabase Auth, Data API, private Storage and RLS integration passed.");
