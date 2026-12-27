import { NextResponse } from "next/server";
import { PinLoginSchema } from "@/lib/tekron/types";
import {
  createSessionToken,
  getRequestIp,
  setSessionCookie,
  verifyPinHash,
} from "@/lib/tekron/auth";
import { getAdminSupabase } from "@/lib/tekron/supabase-server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = PinLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "PIN must be exactly 6 digits." }, { status: 400 });
    }

    const db = getAdminSupabase();
    const scopeKey = `tag-feeder:${getRequestIp(req)}`;
    const since = new Date(Date.now() - 60_000).toISOString();

    const { count } = await db
      .from("pin_attempts")
      .select("id", { count: "exact", head: true })
      .eq("scope_key", scopeKey)
      .eq("success", false)
      .gte("attempted_at", since);

    if ((count ?? 0) >= 5) {
      return NextResponse.json(
        { error: "Too many failed attempts. Locked for 1 minute." },
        { status: 429 }
      );
    }

    const { data: holders, error } = await db
      .from("branch_pins")
      .select("id, operator_name, pin_hash")
      .eq("active", true);

    if (error) {
      return NextResponse.json({ error: "Database error." }, { status: 500 });
    }

    const matched = (holders ?? []).find((h) => verifyPinHash(parsed.data.pin, h.pin_hash));
    await db.from("pin_attempts").insert({ scope_key: scopeKey, success: Boolean(matched) });

    if (!matched) {
      return NextResponse.json({ error: "Invalid or revoked holder PIN." }, { status: 401 });
    }

    await db
      .from("branch_pins")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", matched.id);

    const token = createSessionToken({
      scope: "tag-feeder",
      role: "branch_pin",
      operator_name: matched.operator_name,
      branch_pin_id: matched.id,
    });
    await setSessionCookie(token);

    return NextResponse.json({ ok: true, operator_name: matched.operator_name });
  } catch (err) {
    console.error("Branch PIN login error:", err);
    return NextResponse.json({ error: "Authentication error." }, { status: 500 });
  }
}
