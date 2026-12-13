import { signOut } from "../actions";
import { AuthCard, btnGhost } from "@/components/admin/ui";

export default function NoAccess() {
  return (
    <AuthCard title="Рұқсат берілмеген">
      <p className="text-[0.95rem]">Сіздің аккаунтыңызға әлі рөл берілмеген. Сайт иесінен (owner) «Баптаулар → Пайдаланушылар» бөлімінде рөл беруін сұраңыз.</p>
      <form action={signOut} className="mt-6">
        <button className={btnGhost}>Шығу</button>
      </form>
    </AuthCard>
  );
}
