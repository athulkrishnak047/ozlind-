# Supabase integration

Ozlind uses Supabase for the account and cloud-data foundation. The existing anonymous chat remains available; this integration does not force visitors to sign in.

## Project

- Project: `ozlind-production`
- Region: `ap-south-1` (Mumbai)
- Project ref: `ildemssvhbzmhgnfcbco`

## Environment

Set these in Vercel and in local `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://ildemssvhbzmhgnfcbco.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Only the URL and publishable key belong in browser-visible configuration. Never expose a Supabase secret/service-role key in a `NEXT_PUBLIC_*` variable or client component. The database uses Row Level Security (RLS), so the publishable key is not an authorization bypass.

## Client boundaries

- `src/lib/supabase/client.ts`: browser client.
- `src/lib/supabase/server.ts`: request-scoped server client using Next.js cookies.
- `proxy.ts`: refreshes Supabase auth cookies but does not force anonymous visitors to sign in.
- `src/app/auth/callback/route.ts`: exchanges the OAuth/email auth code for a cookie-backed session.

## Database

The initial migration creates:

- `profiles`: one private profile per Auth user.
- `conversations`: owned by one Auth user.
- `messages`: tied to both the owner and their conversation.

RLS is enabled on every table. Policies require `auth.uid()` to match the row owner, and message policies also verify ownership of the parent conversation. The profile trigger creates a profile after signup; direct RPC execution of that security-definer trigger function is revoked.

## Current scope

The database and server/browser clients are provisioned, and the existing app's local chat history remains unchanged. The current chat UI has not yet been switched to cloud history, and no sign-in screen has been added in this foundation change. Those should be implemented as a separate, tested product flow before advertising account sync as available.

## Auth provider setup

Before enabling sign-in, configure the desired providers and the production redirect URL in Supabase Auth. Add the local development URL and the Vercel production/preview callback URLs to the Auth redirect allow-list. The callback route is `/auth/callback`.
