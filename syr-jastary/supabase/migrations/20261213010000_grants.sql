-- =====================================================================
-- Сыр жастары — кестелерге рұқсаттар (GRANT)
--
-- Жаңа Supabase жобалары жаңа кестелерге anon / authenticated рөлдеріне
-- рұқсатты автоматты түрде бермейді. Сондықтан сайт "permission denied"
-- қатесін алады. Бұл файл тек қажетті рұқсаттарды береді, ал қай жолды
-- кім көретінін бұрынғыдай RLS саясаттары шешеді.
--
-- Supabase → SQL Editor-да бір рет іске қосыңыз. Қайта іске қосуға болады.
-- =====================================================================
begin;

grant usage on schema public to anon, authenticated;

-- Алдымен артық рұқсаттарды алып тастаймыз (егер бұрын "бәріне бәрі" берілген болса).
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 1) Жария мазмұн: келуші тек оқиды (RLS: тек status = 'published', is_public баптаулар)
grant select on
  public.site_settings, public.leaders, public.news, public.projects, public.districts,
  public.events, public.opportunities, public.prides, public.media_items, public.stats, public.pages
  to anon, authenticated;

-- Мазмұнды өңдеу: тек кірген пайдаланушыға, RLS бойынша тек 2FA өткен қызметкер
grant insert, update, delete on
  public.site_settings, public.leaders, public.news, public.projects, public.districts,
  public.events, public.opportunities, public.prides, public.media_items, public.stats, public.pages
  to authenticated;

-- 2) Өтініштер мен тіркелімдер (жеке деректер): келуші тек ЖІБЕРЕДІ, оқи алмайды
grant insert on public.applications, public.event_registrations to anon, authenticated;
-- Оқу / өңдеу / өшіру: тек кірген пайдаланушы, RLS бойынша тек қызметкер (2FA)
grant select, update, delete on public.applications, public.event_registrations to authenticated;

-- 3) Профильдер мен әрекеттер журналы: келушіге мүлде жабық
grant select, update on public.profiles to authenticated;
grant select on public.audit_log to authenticated;

-- 4) Функциялар: RLS саясаттары шақыратын тексерулер ғана ашық
grant execute on function
  public.current_role_name(), public.has_mfa(), public.is_staff(), public.is_admin(),
  public.is_owner(), public.event_accepts_registration(uuid)
  to anon, authenticated;

-- Триггер функцияларын сырттан шақыруға болмайды
revoke execute on function
  public.handle_new_user(), public.guard_role_change(), public.touch_updated_at(),
  public.set_published_at(), public.write_audit()
  from public, anon, authenticated;

commit;
