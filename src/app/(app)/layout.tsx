import { Shell } from "@/components/Shell";
import { faultMode } from "@/engine/executor";
import { requireUser } from "@/lib/page";
import { adminClient } from "@/lib/supabase";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return <Shell user={{ name: u.name, role: u.role, permissions: u.permissions }} fault={await faultMode(adminClient())}>{children}</Shell>;
}
