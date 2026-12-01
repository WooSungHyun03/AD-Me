import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";
import { supabase } from "@/lib/supabase";
export const GET=apiRoute("creator-badges.get",async req=>{const ids=new URL(req.url).searchParams.getAll("id").slice(0,100);if(ids.some(id=>id.length>100))fail("크리에이터를 확인해주세요",400);const db=await supabase();const {data,error}=await db.rpc("creator_service_badges",{p_creator_refs:ids});if(error)failDatabase(error,"인증 상태를 불러오지 못했습니다");return NextResponse.json(data??{},{headers:{"Cache-Control":"public, max-age=60"}});});
export const POST=apiRoute("creator-badges.post",async req=>{const c=await requireContext();const b=await parseBody(req,z.strictObject({ids:z.array(z.string().min(1).max(100)).max(100)}),"크리에이터를 확인해주세요");const {data,error}=await c.db.rpc("creator_service_badges",{p_creator_refs:b.ids});if(error)failDatabase(error,"인증 상태를 불러오지 못했습니다");return NextResponse.json(data??{});});
