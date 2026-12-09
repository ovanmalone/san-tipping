// ─── Edit this file during setup (see README step 4) ───────────────────────
export const config = {
  season: 2027,
  compName: 'The San Footy Tipping',
  // Shown in the app's Admin tab. Must match the list in firestore.rules.
  adminEmails: ['ovanmalone@gmail.com'],
  // Paste the web-app config from Firebase console → Project settings → Your apps.
  // While apiKey is empty the app runs in demo mode with made-up data.
  firebase: {
    apiKey: 'AIzaSyCsl6RLDvSZD5mtMJ_RlvsrQnoK_j1HZXE',
    authDomain: 'san-tipping.firebaseapp.com',
    projectId: 'san-tipping',
    appId: '1:283609133088:web:360aa0d8a0c3e8c92a8c45',
  },
};
