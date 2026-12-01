# Google YouTube channel verification

The button on `/settings/youtube` appears only when `GOOGLE_OAUTH_CLIENT_ID`,
`GOOGLE_OAUTH_CLIENT_SECRET` and the existing server-only `SUPABASE_SERVICE_ROLE_KEY`
are configured. Add the Google values in the server environment only. The app requests the `youtube.readonly` scope with authorization code
flow, state validation and PKCE. It calls `channels.list` with `mine=true`, compares the
returned channel IDs with channels already registered on the signed-in creator account,
and discards the access token after the ownership check. It does not request or retain a
refresh token.

## Google Cloud Console setup

1. In Google Cloud Console, select or create the project that will own YouTube Data API
   access, then enable **YouTube Data API v3**.
2. Configure the OAuth consent screen with the app name, support email and developer
   contact. Select **External** for accounts outside the project organization.
3. Add `https://www.googleapis.com/auth/youtube.readonly` as the only requested YouTube
   scope. Keep the publishing status in testing while validating the flow.
4. Add intended Google accounts under **Test users** on the consent screen.
5. Create an OAuth client ID of type **Web application**.
6. Add this exact authorized redirect URI:
   `https://be-celeb.org/api/youtube/oauth/callback`
7. Put the client ID and secret into the server environment variables named above. Do
   not use `NEXT_PUBLIC_` names or commit actual values.

When credentials are absent, the OAuth button stays hidden and the description-code
verification method remains available. Google verification proves channel ownership; it
does not publish the creator profile or grant public search consent.
