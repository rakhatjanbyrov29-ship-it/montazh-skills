import { saveSetting, setUserRole } from "../../actions";
import { SettingForm } from "@/components/admin/setting-form";
import { StatusSelect } from "@/components/admin/status-select";
import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";
import { readSetting } from "@/lib/admin/settings";

const roles = [
  { value: "none", label: "Рөлсіз (кіре алмайды)" },
  { value: "editor", label: "Редактор" },
  { value: "admin", label: "Әкімші" },
  { value: "owner", label: "Иесі" },
];

export default async function Settings() {
  const staff = await requireStaff("admin");
  const [contacts, about, ai] = await Promise.all([readSetting(staff, "contacts"), readSetting(staff, "about"), readSetting(staff, "ai")]);
  const aiKey = Boolean(process.env.AI_API_KEY);
  const users =
    staff.role === "owner" ? ((await staff.supabase.from("profiles").select("id, full_name, role").order("created_at")).data ?? []) : [];

  return (
    <>
      <PageTitle>Баптаулар</PageTitle>

      <section className="mb-14">
        <h2 className="mb-2 text-xl font-semibold">Байланыс деректері</h2>
        <p className="mb-5 max-w-2xl text-sm text-ink-soft">Тек ресми расталған мекенжай мен нөмірді енгізіңіз. Бос өріс сайтта көрсетілмейді.</p>
        <SettingForm
          fields={[
            { name: "instagram", label: "Instagram (@ белгісіз)" },
            { name: "address_kz", label: "Мекенжай (қаз.)" },
            { name: "address_ru", label: "Мекенжай (орыс.)" },
            { name: "phone", label: "Телефон" },
            { name: "email", label: "Электрондық пошта" },
            { name: "hours_kz", label: "Жұмыс уақыты (қаз.)" },
            { name: "hours_ru", label: "Жұмыс уақыты (орыс.)" },
          ]}
          values={contacts}
          action={saveSetting.bind(null, "contacts")}
        />
      </section>

      <section className="mb-14">
        <h2 className="mb-2 text-xl font-semibold">«Орталық туралы» мәтіні</h2>
        <p className="mb-5 max-w-2xl text-sm text-ink-soft">Бос қалса, бекітілген ресми мәтін көрсетіледі.</p>
        <SettingForm
          fields={[
            { name: "kz", label: "Қазақша", type: "textarea" },
            { name: "ru", label: "Орысша", type: "textarea" },
          ]}
          values={about}
          action={saveSetting.bind(null, "about")}
        />
      </section>

      <section className="mb-14">
        <h2 className="mb-2 text-xl font-semibold">SYR AI</h2>
        <p className="mb-5 max-w-2xl text-sm text-ink-soft">
          Серверде AI кілті: <strong>{aiKey ? "орнатылған" : "орнатылмаған"}</strong>. Кілт жоқ болса, қосқыш қосулы тұрса да көмекші сайтта өшірулі көрсетіледі.
        </p>
        <SettingForm fields={[{ name: "enabled", label: "SYR AI көмекшісін қосу", type: "bool", help: "Алдымен нақты жауаптарын тексеріп алыңыз." }]} values={ai} action={saveSetting.bind(null, "ai")} />
      </section>

      {staff.role === "owner" && (
        <section>
          <h2 className="mb-2 text-xl font-semibold">Пайдаланушылар</h2>
          <p className="mb-5 max-w-2xl text-sm text-ink-soft">
            Жаңа қызметкерді Supabase → Authentication → Users бөлімінде шақырыңыз, ол кіргеннен кейін осында рөл беріңіз.
          </p>
          <ul className="grid max-w-2xl gap-2">
            {users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-4 rounded-xl bg-card px-4 py-3 ring-1 ring-line">
                <span>{u.full_name ?? u.id}</span>
                <StatusSelect value={u.role} options={roles} action={setUserRole.bind(null, u.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
