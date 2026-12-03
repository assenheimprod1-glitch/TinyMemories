import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDatabase } from "./bootstrap.mjs";

const ids = {
  owner:"10000000-0000-4000-8000-000000000001", outsider:"10000000-0000-4000-8000-000000000002",
  viewer:"10000000-0000-4000-8000-000000000003", editor:"10000000-0000-4000-8000-000000000004",
  child:"20000000-0000-4000-8000-000000000001", otherChild:"20000000-0000-4000-8000-000000000002",
  memory:"30000000-0000-4000-8000-000000000001", otherMemory:"30000000-0000-4000-8000-000000000002",
  audio:"40000000-0000-4000-8000-000000000001",
};
let db, family, otherFamily, path;
async function login(person) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[person||""]);
  await db.exec(person ? "set role authenticated" : "set role anon");
}
async function one(sql, params) { return (await db.query(sql,params)).rows[0]?.value; }
function memoryItem(child=ids.child,id=ids.memory) {
  return {id,child_id:child,type:"funny_word",content:"רישותים",correct_word:"שירותים",memory_date:"2026-03-15",tags:["בוקר"]};
}
beforeAll(async () => {
  db=await startDatabase();
  for(const name of ["owner","outsider","viewer","editor"]) {
    await db.query("insert into auth.users (id,email,email_confirmed_at) values ($1,$2,now())",[ids[name],`${name}@example.test`]);
  }
  await login(ids.owner);
  family=await one("select public.create_family('First family') value");
  await db.query("insert into public.children (id,family_id,name,birth_date) values ($1,$2,'Emily','2022-03-10')",[ids.child,family]);
  path=`${family}/${ids.child}/${ids.memory}/${ids.audio}.wav`;
  await db.query("insert into storage.objects(bucket_id,name,metadata) values('memory-audio',$1,$2)",[path,{size:64,mimetype:"audio/wav"}]);
  const attachments=[{id:ids.audio,type:"audio",storage_path:path,original_filename:"voice.wav",mime_type:"audio/wav",size_bytes:64,duration_seconds:1}];
  await db.query("select public.save_memory($1,$2,$3,true)",[family,memoryItem(),JSON.stringify(attachments)]);
  await login(ids.outsider);
  otherFamily=await one("select public.create_family('Second family') value");
  await db.query("insert into public.children (id,family_id,name,birth_date) values ($1,$2,'Other child','2022-01-01')",[ids.otherChild,otherFamily]);
  await db.query("select public.save_memory($1,$2,'[]',false)",[otherFamily,memoryItem(ids.otherChild,ids.otherMemory)]);
});
afterAll(async()=>{ await db?.close(); });

describe("family privacy", () => {
  it("keeps unauthenticated and unrelated users out of memories and media",async()=>{
    await login();
    await expect(db.query("select * from public.memories")).rejects.toMatchObject({code:"42501"});
    await login(ids.outsider);
    expect(await one("select count(*)::int value from public.memories where id=$1",[ids.memory])).toBe(0);
    expect(await one("select count(*)::int value from public.journal_feed($1)",[family])).toBe(0);
    expect(await one("select count(*)::int value from storage.objects where name=$1",[path])).toBe(0);
    await expect(db.query("select public.save_memory($1,$2,'[]',false)",[family,memoryItem()])).rejects.toMatchObject({code:"42501"});
    await expect(db.query("select public.save_memory($1,$2,'[]',false)",[otherFamily,memoryItem(ids.child,ids.otherMemory)])).rejects.toMatchObject({code:"P0002"});
    await expect(db.query("insert into storage.objects(bucket_id,name) values('memory-images',$1)",[path.replace(".wav",".png")])).rejects.toMatchObject({code:"42501"});
  });
  it("allows a confirmed invite only once and keeps viewer favorites personal", async () => {
    await login(ids.owner);
    const token=await one("select public.invite_family($1,'viewer@example.test','viewer') value",[family]);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    await login(ids.outsider);
    await expect(db.query("select public.accept_family_invite($1)",[token])).rejects.toMatchObject({code:"42501"});
    await login(ids.viewer);
    expect(await one("select public.accept_family_invite($1) value",[token])).toBe(family);
    await expect(db.query("select public.accept_family_invite($1)",[token])).rejects.toMatchObject({code:"42501"});
    expect(await one("select count(*)::int value from storage.objects where name=$1",[path])).toBe(1);
    const matches=await one("select result value from public.journal_feed($1,search_text=>'שירותים',min_age=>4,max_age=>4) as result",[family]);
    expect(matches.favorite).toBe(false);
    await db.query("insert into public.memory_favorites(user_id,memory_id) values ($1,$2)",[ids.viewer,ids.memory]);
    expect(await one("select count(*)::int value from public.memory_favorites where user_id=$1",[ids.owner])).toBe(0);
    await expect(db.query("select public.change_memory_state($1,$2,'trash')",[family,ids.memory])).rejects.toMatchObject({code:"42501"});
    await expect(db.query("update public.family_members set role='owner'")).rejects.toMatchObject({code:"42501"});
    expect(await one("select count(*)::int value from public.list_family_members($1)",[family])).toBe(0);
  });
  it("retains the final owner and supports editor trash, recovery and detached media collection", async () => {
    await login(ids.owner);
    const ownerMembership=await one("select id value from public.family_members where family_id=$1 and user_id=$2",[family,ids.owner]);
    await expect(db.query("select public.change_member($1,$2,'viewer')",[family,ownerMembership])).rejects.toMatchObject({code:"23514"});
    const token=await one("select public.invite_family($1,'editor@example.test','editor') value",[family]);
    await login(ids.editor);
    await db.query("select public.accept_family_invite($1)",[token]);
    await db.query("select public.change_memory_state($1,$2,'trash')",[family,ids.memory]);
    await login(ids.viewer);
    expect(await one("select count(*)::int value from public.journal_feed($1,in_trash=>true)",[family])).toBe(0);
    expect(await one("select count(*)::int value from storage.objects where name=$1",[path])).toBe(0);
    await login(ids.editor);
    await db.query("select public.change_memory_state($1,$2,'restore')",[family,ids.memory]);
    expect(await one("select public.journal_detail($1,$2) value",[family,ids.memory])).toMatchObject({content:"רישותים",attachments:[{storage_path:path}]});
    await db.query("select public.change_memory_state($1,$2,'trash')",[family,ids.memory]);
    await db.query("select public.change_memory_state($1,$2,'delete')",[family,ids.memory]);
    expect(await one("select path value from public.cleanup_media($1)",[family])).toBe(path);
    await db.query("delete from storage.objects where name=$1",[path]);
    await db.query("select public.acknowledge_cleanup($1)",[family]);
    expect(await one("select count(*)::int value from public.cleanup_media($1)",[family])).toBe(0);
  });
});