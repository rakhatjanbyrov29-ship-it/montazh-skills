import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteResource, saveResource } from "../../../actions";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { ResourceForm } from "@/components/admin/resource-form";
import { PageTitle, btnDanger } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";
import { resources } from "@/lib/admin/resources";

export default async function ResourceEdit({ params }: { params: Promise<{ section: string; id: string }> }) {
  const { section, id: rawId } = await params;
  const res = resources[section];
  if (!res) notFound();
  const id = decodeURIComponent(rawId);
  const isNew = id === "new";
  if (isNew && !res.creatable) notFound();
  const staff = await requireStaff();

  let row: Record<string, unknown> = { status: "draft" };
  if (!isNew) {
    const { data } = await staff.supabase.from(res.table).select("*").eq(res.idColumn ?? "id", id).maybeSingle();
    if (!data) notFound();
    row = data;
  }
  const save = saveResource.bind(null, section, isNew ? null : id);
  const del = deleteResource.bind(null, section, id);
  const canDelete = !isNew && res.creatable && (staff.role === "admin" || staff.role === "owner");

  return (
    <>
      <Link href={`/admin/${section}`} className="text-sm underline">
        {res.title}
      </Link>
      <PageTitle>{isNew ? "Жаңа жазба" : String(row[res.titleField] ?? "Өңдеу")}</PageTitle>
      <ResourceForm fields={res.fields} row={row} action={save} />
      {canDelete && (
        <form action={del} className="mt-10 border-t border-line pt-6">
          <ConfirmButton className={btnDanger} message="Бұл жазбаны біржола өшіресіз бе?">Өшіру</ConfirmButton>
        </form>
      )}
    </>
  );
}
