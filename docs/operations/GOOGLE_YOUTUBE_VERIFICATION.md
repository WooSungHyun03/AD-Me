# Google YouTube channel verification

Creators prove they own a YouTube channel by signing in with the Google account that owns it.
The app requests only `youtube.readonly` (authorization code flow with PKCE and state), asks
YouTube for the channels of the signed-in Google account, marks the matching registered channel
as verified, and discards the token. No refresh token is requested or kept.

Everything in the app is ready. Only the two Google Cloud steps below need your own Google
login, because creating an OAuth client and keeping its secret is an account-owner action.

## 1. Google Cloud (about 5 minutes, browser)

1. Open <https://console.cloud.google.com/>, create a project (for example `ad-me`) and enable
   **YouTube Data API v3** under *APIs & Services > Library*.
2. *APIs & Services > OAuth consent screen* (Google Auth Platform > Branding):
   - App name: `AD Me`; user support email and developer contact: your email.
   - App home page `https://be-celeb.org`, privacy policy `https://be-celeb.org/privacy`,
     terms `https://be-celeb.org/terms`; authorized domain `be-celeb.org`.
   - User type: **External**.
3. *Data Access*: add the single scope `https://www.googleapis.com/auth/youtube.readonly`.
4. *Audience*: while the app is in **Testing**, only the Google accounts listed as **Test users**
   (up to 100) can verify. To let any creator verify, press *Publish app*. The read-only YouTube
   scope is classed as sensitive, so Google then asks for app verification (a short form, a demo
   video of the button and a privacy-policy link). Until it is approved, creators see an
   "unverified app" warning but can continue.
5. *Clients > Create client*: type **Web application**, name `AD Me web`.
   - Authorized redirect URI (exactly): `https://be-celeb.org/api/youtube/oauth/callback`
   - You can read the exact value any time at <https://be-celeb.org/api/youtube/oauth/status>.
6. Keep the **client ID** and **client secret** from the dialog.

## 2. Register the values (one command, secret typed hidden)

```
scripts/setup-google-oauth.sh
```

The script asks for the two values, stores them as `GOOGLE_OAUTH_CLIENT_ID` and
`GOOGLE_OAUTH_CLIENT_SECRET` in the Vercel production environment, redeploys, and then checks
the public status endpoint until it reports `"configured":true`. Check any time with
`scripts/setup-google-oauth.sh --check`. Never put these values in the repository or in
`NEXT_PUBLIC_` variables.

## How creators use it

1. `/settings/youtube`: register the channel (the registration consent is required for the badge).
2. Press **Google 계정으로 인증** and choose the Google account that owns the channel.
3. On success the channel shows as verified and the creator gets the 인증 badge; HOT can then be
   bought. The description-code method stays available when Google is not configured.

Google verification proves channel ownership; it does not publish the profile or grant public
search consent.
