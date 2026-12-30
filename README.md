# Bari Life vitamin tracker

A 30-day tracker for new customers. They choose a start date, then mark an X each day they take their vitamins. Rewards appear at 1, 3, 7, 14, 21, 28 and 30 marked days.

Customers can start before signing in. When they sign in, what they started moves into their account.

## Run it

```bash
npm install
npm run dev
```

Without database settings it runs in preview mode and saves to the browser only. `npm test` runs the tests.

## Go live

1. **Database:** create a [Supabase](https://supabase.com) project and run `supabase/migrations/20261230000000_vitamin_tracker.sql` in its SQL editor.
2. **Google sign-in:** create an OAuth client in Google Cloud and add it under Authentication > Providers in Supabase.
3. **Apple sign-in (optional):** needs a paid Apple Developer account. Add it in the same place, then set `VITE_APPLE_SIGN_IN=true`.
4. **Hosting:** import this repository into Vercel and add the settings from `.env.example`.
5. **Address:** point `tracker.barilife.com` at Vercel, and set `https://tracker.barilife.com` as the Site URL in Supabase under Authentication > URL Configuration.

## Change the wording

Vitamins, rewards and the number of days are in `src/config.js`.

## See how many customers reach each reward

Run in the Supabase SQL editor:

```sql
select reward, count(*) filter (where days >= reward) as customers
from (
  select t.user_id, count(m.day) as days
  from trackers t
  left join marks m on m.user_id = t.user_id
    and m.day between t.start_date and t.start_date + 29
  group by t.user_id
) totals
cross join unnest(array[1, 3, 7, 14, 21, 28, 30]) as reward
group by reward order by reward;
```

This only counts customers who signed in.
