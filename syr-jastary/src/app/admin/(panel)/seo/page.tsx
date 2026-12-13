import { saveSetting } from "../../actions";
import { SettingForm } from "@/components/admin/setting-form";
import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";
import { readSetting } from "@/lib/admin/settings";

export default async function Seo() {
  const staff = await requireStaff("admin");
  const seo = await readSetting(staff, "seo");
  return (
    <>
      <PageTitle>SEO</PageTitle>
      <SettingForm
        fields={[
          { name: "title_kz", label: "Сайт атауы (қаз.)" },
          { name: "title_ru", label: "Сайт атауы (орыс.)" },
          { name: "description_kz", label: "Сипаттама (қаз.)", type: "textarea", help: "Іздеу жүйесінде көрінетін 1–2 сөйлем." },
          { name: "description_ru", label: "Сипаттама (орыс.)", type: "textarea" },
        ]}
        values={seo}
        action={saveSetting.bind(null, "seo")}
      />
    </>
  );
}
