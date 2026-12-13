import { AuthCard } from "@/components/admin/ui";

export default function SetupPage() {
  return (
    <AuthCard title="Деректер базасы қосылмаған">
      <div className="grid gap-4 text-[0.95rem] leading-relaxed">
        <p>Админ-панель жұмыс істеуі үшін Supabase жобасы керек. Әзірге сайт тек тұрақты мазмұнмен ашылады, ал өтініш қабылдау мен жаңалық қосу өшірулі.</p>
        <p>
          Қосу жолы репозиторийдегі <code className="rounded bg-paper-2 px-1">docs/SUPABASE.md</code> нұсқаулығында жазылған: жоба ашу, миграцияны іске қосу, <code className="rounded bg-paper-2 px-1">NEXT_PUBLIC_SUPABASE_URL</code> және{" "}
          <code className="rounded bg-paper-2 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> мәндерін хостингке жазу.
        </p>
      </div>
    </AuthCard>
  );
}
