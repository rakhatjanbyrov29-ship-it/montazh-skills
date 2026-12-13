# Сайтты интернетке шығару (Vercel)

1. https://vercel.com сайтына GitHub аккаунтымен кіріңіз.
2. **Add New → Project** бөлімінде `montazh-skills` репозиторийін таңдаңыз.
3. **Root Directory** өрісіне `syr-jastary` деп жазыңыз. Framework автоматты түрде **Next.js** болып анықталады.
4. **Environment Variables** бөліміне мыналарды жазыңыз:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL`: сайттың толық мекенжайы.
   - `AI_API_KEY`: міндетті емес. Бос қалса, SYR AI өшірулі деп көрсетіледі.
5. **Deploy** батырмасын басыңыз.
6. Өз доменіңізді (мысалы `syrjastary.kz`) **Settings → Domains** бөлімінде қосыңыз.

Айнымалыны өзгерткен соң **Redeploy** жасаңыз.

## Келушілер санағы
Админ-панельдегі «Аналитика» бөлімі әзірге тек өтініштер мен тіркелімдерді санайды. Келушілер санағы керек болса, Vercel жобасында **Analytics** қосыңыз немесе Яндекс Метрика кодын қосуды әзірлеушіден сұраңыз.

## SYR AI
Әдепкі бойынша өшірулі. Қосу үшін екі шарт керек:
1. серверде `AI_API_KEY` айнымалысы (Anthropic API кілті) жазылған болуы;
2. админ-панельдің «Баптаулар → SYR AI» бөлімінде қосқыштың қосулы тұруы.

Маршрут (`/api/ai`) нақты кілтпен **әлі тексерілмеген**. Жұртшылыққа ашпас бұрын жауаптарын тексеріңіз.

# Netlify

Сайт `syr-jastary` папкасында, сондықтан Netlify-ға мынаны көрсету керек:

1. **Site configuration → Build & deploy → Build settings**:
   - Base directory: `syr-jastary`
   - Build command: `npm run build`
   - Publish directory: `syr-jastary/.next` (UI-да осылай көрінеді)
2. Баптаулар `syr-jastary/netlify.toml` файлында да жазылған. Онда `@netlify/plugin-nextjs` (Next.js Runtime) қосылған. Ол беттер, `/admin`, `/api` және proxy (middleware) үшін серверлік функцияларды жасайды. Build логында **«Functions bundling»** бөлімінде `___netlify-server-handler` және Edge Functions-та `___netlify-edge-handler-node-middleware` көрінуі керек. «0 functions» деп тұрса, сайт 404 береді.
3. **Environment variables** бөлімінде `NEXT_PUBLIC_SUPABASE_URL` пен `NEXT_PUBLIC_SUPABASE_ANON_KEY` бір Supabase жобасынан алынуы керек (Supabase → Project Settings → API, бір беттен).
4. Өзгерістен кейін **Deploys → Trigger deploy → Clear cache and deploy site**.

Supabase-та «permission denied» шықса, `supabase/migrations/20261213010000_grants.sql` файлын SQL Editor-да іске қосыңыз.
