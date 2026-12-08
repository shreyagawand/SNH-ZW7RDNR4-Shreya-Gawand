import { redirect } from "next/navigation";
import { ReportForm } from "@/components/ReportForm";
import { PageHeader } from "@/components/ui";
import { listProducts } from "@/host/queries";
import { requireUser } from "@/lib/page";

export default async function NewReport() {
  const u = await requireUser();
  if (!u.permissions.includes("reports:create")) redirect("/reports");
  return <><PageHeader title="New report" sub="The manual route. The same report can be created by describing it in the bar above." /><ReportForm products={(await listProducts(u.db)).map((p) => ({ id: p.id, name: p.name }))} /></>;
}
