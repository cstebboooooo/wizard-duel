# Accounts

Without a backend the game saves matches in the browser. With a Supabase project, players can sign in and keep their record on every device.

## Setup

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor**, paste in [`schema.sql`](schema.sql) and run it. Running it again is safe.
3. In **Authentication > URL Configuration**, set **Site URL** to the game's address, such as `https://your-game.vercel.app`. Add these to **Redirect URLs**:
   - `https://your-game.vercel.app/**`
   - `http://localhost:5173/**` for local play
4. Set up an email sender in **Authentication > Emails > SMTP Settings**. Supabase's own sender only emails members of your Supabase organization, a few times an hour, so **your friends can't sign in by email until you do this**. [Resend](https://resend.com/docs/send-with-supabase-smtp) is one option; you need a domain you own. Google sign-in (below) works without it.
5. Copy the project URL and the publishable key (`sb_publishable_...`) from the project's **Connect** dialog into:
   - `.env.local`, for local play. `.env.example` shows the names.
   - **Settings > Environment Variables** in Vercel. Then redeploy, because they are read when the site is built.

The publishable key is meant to be public. The secret key is not: never put it in this repo or in a variable that starts with `VITE_`.

### Google sign-in (optional)

1. In Google Cloud, create an OAuth client for a web application with the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In Supabase, open **Authentication > Sign In / Providers > Google**, turn it on and paste in the client ID and secret.
3. Set `VITE_SUPABASE_GOOGLE=true` in both places from step 5.

## Good to know

- **Records can be faked.** The browser reports who won, and nothing checks it. That's fine between friends, but don't build a public leaderboard on this data.
- Each player can read and change only their own profile and matches. The rules are in `schema.sql`.
- Anyone who finds the game can make an account. Once your friends are in, you can turn off new sign-ups in **Authentication > Sign In / Providers**.
- Deleting a user in the Supabase dashboard also deletes their matches.
- Matches are saved in the browser first and uploaded afterwards, so nothing is lost while Supabase is down.
