import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBuilder } from "@/components/admin/page-builder";
import { requireStaff } from "@/lib/admin/auth";

export default async function PageEdit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireStaff();
  let page = null;
  if (id !== "new") {
    const { data } = await supabase.from("pages").select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    page = data;
  }
  return (
    <>
      <Link href="/admin/pages" className="text-sm underline">
        Сайт парақшалары
      </Link>
      <PageBuilder initial={page} />
    </>
  );
}
