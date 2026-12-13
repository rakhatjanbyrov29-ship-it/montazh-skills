import { saveSetting } from "../../actions";
import { SettingForm } from "@/components/admin/setting-form";
import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";
import { readSetting } from "@/lib/admin/settings";

export default async function Design() {
  const staff = await requireStaff("admin");
  const design = await readSetting(staff, "design");
  return (
    <>
      <PageTitle>Дизайн</PageTitle>
      <p className="mb-6 max-w-2xl text-ink-soft">
        Басты экрандағы ғимарат суреті. Логотип, түстер мен шрифттер ресми стильге бекітілген, оларды өзгерту үшін әзірлеушіге хабарласыңыз.
      </p>
      <SettingForm
        fields={[{ name: "hero_image", label: "Басты экран суреті", type: "image", help: "Тек орталықтың өз ғимаратының суреті. Ұсынылатын өлшем: 2400×1350." }]}
        values={design}
        action={saveSetting.bind(null, "design")}
      />
    </>
  );
}
