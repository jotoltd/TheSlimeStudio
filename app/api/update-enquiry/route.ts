import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyToken } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const token = req.cookies.get("admin_token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, status, ids } = await req.json();
  if ((!id && !Array.isArray(ids)) || !status) {
    return NextResponse.json({ error: "Missing id/ids or status" }, { status: 400 });
  }

  const targetIds = Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : [id];
  if (targetIds.length === 0) {
    return NextResponse.json({ error: "No enquiry ids" }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("enquiries")
    .update({ status })
    .in("id", targetIds);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
