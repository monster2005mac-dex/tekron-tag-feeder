import { NextResponse } from "next/server";
import { getSession } from "@/lib/tekron/auth";
import { getAdminSupabase } from "@/lib/tekron/supabase-server";

export async function GET(req: Request) {
  const session = await getSession("tag-feeder");
  if (!session?.branch_pin_id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getAdminSupabase();
  // Re-verify holder PIN is still active so revocation kills access instantly.
  const { data: holder } = await db
    .from("branch_pins")
    .select("active, operator_name")
    .eq("id", session.branch_pin_id)
    .maybeSingle();

  if (!holder?.active) {
    return NextResponse.json({ error: "Holder PIN revoked." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const { data, error } = await db
    .from("tag_feeder_teams")
    .select("team_id, team_code, team_name, leader_name, event_slugs, tag_uid, written_at, fed_by_operator, write_locked")
    .order("team_code", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const filtered = q
    ? (data ?? []).filter(
        (t) =>
          t.team_code.toLowerCase().includes(q) ||
          t.team_name.toLowerCase().includes(q) ||
          t.leader_name.toLowerCase().includes(q)
      )
    : data ?? [];

  return NextResponse.json({
    operator_name: holder.operator_name,
    teams: filtered,
  });
}
