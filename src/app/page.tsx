import { getSession } from "@/lib/tekron/auth";
import { TagFeederClient } from "@/components/TagFeederClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSession("tag-feeder");
  return (
    <TagFeederClient
      initialAuthenticated={Boolean(session?.branch_pin_id)}
      initialOperator={session?.operator_name ?? null}
    />
  );
}
