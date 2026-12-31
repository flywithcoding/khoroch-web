# Khoroch Web

React version of the Khoroch Flutter app. Google sign-in; data is kept in each user's own Google Drive.

## 1. Google setup (once, free)
1. Open https://console.cloud.google.com and create a project.
2. APIs & Services > Library > enable **Google Drive API**.
3. OAuth consent screen (Google Auth Platform): app name, your email, audience **External**.
4. Data access / Scopes: add `.../auth/drive.appdata`.
5. Clients > Create client > **Web application**. Under "Authorised JavaScript origins" add
   `http://localhost:5173` and, after step 2 below, your Vercel URL (`https://your-app.vercel.app`, no trailing slash).
6. Copy the **Client ID**. No client secret is needed.
7. While the app is in "Testing", only accounts listed under Test users can sign in. Publish it to let anyone in.

## 2. Deploy on Vercel
1. Push this folder to a new GitHub repo.
2. Vercel > Add New > Project > import the repo (Vite is detected automatically).
3. Add environment variable `VITE_GOOGLE_CLIENT_ID` = your Client ID. Deploy.
4. Add the deployed URL to the authorised origins (step 1.5). Redeploy if you change the variable.

## Run locally
    cp .env.example .env    # put your Client ID in it
    npm install
    npm run dev
    npm test

## Good to know
- Data lives in Drive's hidden app folder (`khoroch.json`). It is not visible in "My Drive";
  use Settings > Export JSON for a copy you can see.
- Phone app data: Export JSON in the Flutter app, then Import JSON here (one-time, no live sync between them).
- Google's browser sign-in lasts about 1 hour. After that a banner asks you to tap to reconnect;
  entries made meanwhile stay on the device and upload then.
  shortcut: no server, so no long-lived login; add a Vercel function with refresh tokens if the hourly tap annoys you.
- Signing out removes the local copy, unless it has changes that have not reached Drive yet.
