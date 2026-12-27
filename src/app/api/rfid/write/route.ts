import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSession, sha256Hex } from "@/lib/tekron/auth";
import { getAdminSupabase } from "@/lib/tekron/supabase-server";
import { ntag213PayloadBytes, RfidWriteSchema } from "@/lib/tekron/types";

export async function POST(req: Request) {
  const db = getAdminSupabase();

  // Accept either active Holder cookie OR ESP32 desk writer x-device-key
  const session = await getSession("tag-feeder");
  const deviceKey = req.headers.get("x-device-key");

  let operatorName = session?.operator_name ?? "Desk ESP32";
  let branchPinId: string | null = session?.branch_pin_id ?? null;

  if (branchPinId) {
    const { data: holder } = await db
      .from("branch_pins")
      .select("active, operator_name")
      .eq("id", branchPinId)
      .maybeSingle();
    if (!holder?.active) {
      return NextResponse.json({ error: "Holder PIN revoked." }, { status: 401 });
    }
    operatorName = holder.operator_name;
  } else if (deviceKey) {
    const keyHash = sha256Hex(deviceKey);
    const { data: dev } = await db
      .from("iot_devices")
      .select("device_id, role, active")
      .eq("key_hash", keyHash)
      .eq("role", "rfid_writer")
      .maybeSingle();
    if (!dev?.active) {
      return NextResponse.json({ error: "Invalid desk writer key." }, { status: 401 });
    }
  } else {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = RfidWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, { status: 400 });
  }

  const byteLen = ntag213PayloadBytes(parsed.data.team_name, parsed.data.leader_name);
  if (byteLen > 120) {
    return NextResponse.json(
      { error: `Tag payload too large (${byteLen} bytes > 120 byte NTAG213 safe limit).` },
      { status: 400 }
    );
  }

  const { error: upsertErr } = await db.from("rfid_tags").upsert(
    {
      uid: parsed.data.uid,
      team_id: parsed.data.team_id,
      written_team_name: parsed.data.team_name,
      written_leader_name: parsed.data.leader_name,
      fed_by_pin_id: branchPinId,
      fed_by_operator: operatorName,
      written_at: new Date().toISOString(),
      write_locked: true,
      active: true,
    },
    { onConflict: "uid" }
  );

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 409 });
  }

  await db.from("rfid_logs").insert({
    scan_id: `${parsed.data.device_id}-w-${crypto.randomBytes(4).toString("hex")}`,
    uid: parsed.data.uid,
    device_id: parsed.data.device_id,
    event_slug: "tag-feeder",
    status: "TAG_WRITTEN",
    payload_mismatch: false,
    details: {
      team_id: parsed.data.team_id,
      fed_by_operator: operatorName,
      bytes: byteLen,
    },
  });

  return NextResponse.json({
    status: "TAG_WRITTEN",
    uid: parsed.data.uid,
    bytes: byteLen,
    fed_by_operator: operatorName,
  });
}
