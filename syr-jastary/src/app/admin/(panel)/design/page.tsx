import { saveSetting } from "../../actions";
import { SettingForm, type SettingField } from "@/components/admin/setting-form";
import { BackgroundManager } from "@/components/admin/background-manager";
import { PageTitle } from "@/components/admin/ui";
import { normalize } from "@/lib/admin/background";
import { requireStaff } from "@/lib/admin/auth";
import { readSetting } from "@/lib/admin/settings";
import { getDict, opportunityCategories } from "@/lib/i18n";

const kz = getDict("kz");
const ru = getDict("ru");

const cardFields: SettingField[] = opportunityCategories.flatMap((c) => [
  {
    name: `${c}_image`,
    label: "Фон суреті",
    type: "image" as const,
    heading: kz.categories[c],
    help: `Бос қалса, әдепкі сурет: /img/opportunities/${c}.webp. Ұсынылатын өлшем: 1200×1500, тақырыпқа сай фото.`,
  },
  { name: `${c}_title_kz`, label: "Атауы (қаз.)", help: `Бос қалса: «${kz.categories[c]}»` },
  { name: `${c}_title_ru`, label: "Атауы (орыс.)", help: `Бос қалса: «${ru.categories[c]}»` },
  { name: `${c}_desc_kz`, label: "Сипаттамасы (қаз.)", help: `Бос қалса: «${kz.categoryDescriptions[c]}»` },
  { name: `${c}_desc_ru`, label: "Сипаттамасы (орыс.)", help: `Бос қалса: «${ru.categoryDescriptions[c]}»` },
]);

export default async function Design() {
  const staff = await requireStaff("admin");
  const [design, cards, background] = await Promise.all([
    readSetting(staff, "design"),
    readSetting(staff, "opportunity_cards"),
    readSetting(staff, "background_photos"),
  ]);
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

      <section className="mt-16">
        <h2 className="mb-2 text-xl font-semibold">Беттің фондық суреттері</h2>
        <p className="mb-6 max-w-2xl text-sm text-ink-soft">
          Сайттың екі шетінде бұлдыр болып көрінеді және 12 секунд сайын баяу ауысады. Тізімдегі рет — көрсетілу реті.
        </p>
        <BackgroundManager photos={normalize(background)} />
      </section>

      <section className="mt-16">
        <h2 className="mb-2 text-xl font-semibold">«Мүмкіндіктер» карточкалары</h2>
        <p className="mb-6 max-w-2xl text-sm text-ink-soft">
          Әр карточканың фон суретін, атауын және қысқа сипаттамасын өзгертуге болады. Бос өріс әдепкі мәнді қалдырады. Сипаттама 200 таңбадан аспасын, телефонда 3 жолға дейін көрінеді.
        </p>
        <SettingForm fields={cardFields} values={cards} action={saveSetting.bind(null, "opportunity_cards")} />
      </section>
    </>
  );
}
