# Show "JP Smart Tech Labs" on the Google sign-in page

Google shows the app's name only after it has verified the brand. Until then
it shows the address that the sign-in returns to. Do the parts in this order.

## Part 1: return to our own site instead of Supabase

1. Open https://console.cloud.google.com/auth/clients with the Google account
   that made the sign-in, and pick the project.
2. Open **Branding**. Under **Authorized domains** add `jpsmarttechlabs.com`. Save.
3. Open **Clients** and the web client whose ID starts with `358350575722-`.
4. Under **Authorized redirect URIs** add both, and keep the Supabase one for now:
   - `https://www.jpsmarttechlabs.com/auth/callback`
   - `https://jpsmarttechlabs.com/auth/callback`
5. In the same client, copy the **Client ID**. If the old secret can't be seen,
   press **Add secret** and copy the new one. Keep the old secret: Supabase uses it.
6. In Render, open the API service, then **Environment**, and add:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   Never put the secret in the code or in a message.
7. Save, let Render deploy, and sign in with Google once as a test.

If Google says `redirect_uri_mismatch`, step 4 is missing or has a typing error.
To go back to the old way, remove the two values in Render.

## Part 2: show the name and logo

1. In Search Console (https://search.google.com/search-console) check that
   `jpsmarttechlabs.com` is verified for a Google account that is an owner or
   editor of the Cloud project.
2. In the client, remove the `supabase.co` redirect URI, and remove the Supabase
   address from **Authorized domains** if it is listed. Only do this after the
   test in part 1 worked. The old way stops working after this.
3. In **Branding** fill in:
   - App name: `JP Smart Tech Labs`
   - Support email and logo
   - Home page: `https://www.jpsmarttechlabs.com`
   - Privacy policy: `https://www.jpsmarttechlabs.com/privacy-policy`
4. In **Audience**, check that the app is **In production**.
5. Back in **Branding**, start the verification and publish the result when it passes.
