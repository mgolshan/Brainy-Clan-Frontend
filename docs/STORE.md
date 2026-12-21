# Brainy Clan — store release kit

Everything needed to put Brainy Clan on the App Store and Google Play that does not need the store
accounts themselves: app identity, build/update setup, listing texts (English + French), age
rating and privacy answers, screenshot plan, review notes and a step-by-step checklist.

**Before submitting:** the privacy policy and terms (served by the backend on the website,
`https://brainyclan.com/privacy` and `/terms`) must be reviewed by a lawyer and published with
`LEGAL_DRAFT=false`. The answers below describe what the app does today (F7, 2026-10-16; audience,
iPad and URLs updated 2026-10-22; family chat, brain games, worlds and 17 categories added
2026-10-24); re-check them whenever a feature or SDK changes what is collected. The privacy policy
must mention the family chat and its retention (lawyer review).

## 1. App identity

| Setting             | Value                                                                       | Where                          |
| ------------------- | --------------------------------------------------------------------------- | ------------------------------ |
| Name                | Brainy Clan                                                                 | `app.json` `name`              |
| Slug                | `brainy-clan`                                                               | `app.json` `slug`              |
| URL scheme          | `brainyclan` (+ `fb<APP_ID>` when Facebook is configured)                   | `app.json` / `app.config.ts`   |
| iOS bundle ID       | `app.brainyclan` (also the Apple `aud` for Sign in with Apple)              | `ios.bundleIdentifier`         |
| Android package     | `app.brainyclan`                                                            | `android.package`              |
| Marketing version   | `1.0.0` — bump by hand for each store release (`expo.version`)              | `app.json` `version`           |
| Build numbers       | iOS `buildNumber` / Android `versionCode` managed by EAS (remote, auto +1)  | `eas.json` `appVersionSource`  |
| Runtime version     | `fingerprint` policy (changes whenever native code/config changes)          | `app.json` `runtimeVersion`    |
| Orientation         | iPhone + Android: portrait. iPad: all four (required for iPad multitasking) | `orientation`, `ios.infoPlist` |
| Dark mode           | Follows the system (`userInterfaceStyle: automatic`)                        |                                |
| iPad                | Native iPad app (`supportsTablet: true`, `requireFullScreen: false`)        | `ios.supportsTablet`           |
| Encryption          | `ITSAppUsesNonExemptEncryption: false` (HTTPS only → no export paperwork)   | `ios.infoPlist`                |
| iOS usage strings   | None needed: no camera, photos, location, contacts, microphone, Face ID     |                                |
| Android permissions | INTERNET, VIBRATE, notifications, billing, AD_ID/network state from SDKs    | `android.blockedPermissions`   |

iPad layout: content sits in a centered column (about 640 pt for reading screens, 900 pt for grids
and boards, `theme.layout`), touch targets and text size unchanged; Sudoku and word-search boards
fit the window height in landscape. `UISupportedInterfaceOrientations` (iPhone) is portrait only,
and `UISupportedInterfaceOrientations~ipad` lists all four orientations (verified with
`npx expo config --type introspect`).

### Public URLs and contact

| What                         | Value                                   | Used in                                                     |
| ---------------------------- | --------------------------------------- | ----------------------------------------------------------- |
| Marketing / website          | `https://brainyclan.com`                | App Store marketing URL, Play website                       |
| Support URL                  | `https://brainyclan.com/support`        | App Store support URL, app Profile → Help & support         |
| Privacy policy               | `https://brainyclan.com/privacy`        | Both stores, paywall fallback, UMP consent message          |
| Terms of use                 | `https://brainyclan.com/terms`          | Store description, paywall fallback                         |
| Account deletion (web)       | `https://brainyclan.com/account/delete` | Play Data safety → deletion URL                             |
| Password reset (from emails) | `https://brainyclan.com/password/reset` | Linked from the "forgot password" email only                |
| Support email                | `support@brainyclan.com`                | Play contact email, App Review contact, legal pages (¹)     |
| API                          | `https://api.brainyclan.com/api/v1`     | `EXPO_PUBLIC_API_URL=https://api.brainyclan.com` (eas.json) |

French pages: the same URLs with `?lang=fr` (the app adds it for French users).

(¹) The app has no `mailto:` link (docs/PLAN.md "Support channel without a public mailto"): family
admins write from Profile → Contact support (`POST /support/messages`, replies by email), everyone
else uses the contact form on `https://brainyclan.com/support`. The App Store support URL stays
`https://brainyclan.com/support`.

Removed defaults: `SYSTEM_ALERT_WINDOW`, `READ/WRITE_EXTERNAL_STORAGE` (the data export is written
to the app cache and shared via the share sheet, so no storage permission is needed) and the Face ID
string that expo-secure-store adds by default (the app doesn't use biometrics). `RECORD_AUDIO` is not
requested by any installed module. Libraries add their own permissions when building:
`POST_NOTIFICATIONS` (expo-notifications), `com.android.vending.BILLING` (RevenueCat),
`com.google.android.gms.permission.AD_ID` + `ACCESS_NETWORK_STATE` (AdMob). Check the merged
manifest of the first production build (`eas build` logs or `npx expo prebuild -p android` in a
throw-away copy) against this list.

## 2. Builds, channels and over-the-air updates

`eas.json` profiles:

| Profile                 | Use                                     | Distribution               | Update channel |
| ----------------------- | --------------------------------------- | -------------------------- | -------------- |
| `development`           | Dev client for daily native work        | internal (ad hoc / APK)    | `development`  |
| `development-simulator` | Same, iOS simulator build               | internal                   | `development`  |
| `preview`               | Testers (family/waitlist), release-like | internal (ad hoc iOS, APK) | `preview`      |
| `production`            | TestFlight / App Store, Play tracks     | store (AAB / IPA)          | `production`   |

- `appVersionSource: remote` + `autoIncrement` on `production`: EAS stores and bumps the iOS build
  number / Android version code; `expo.version` (1.0.0) stays the marketing version you set.
  First time only: `npx eas-cli@latest build:version:set` to seed the remote counters if EAS asks.
- **OTA updates (expo-updates):** installed. After `eas init` writes `extra.eas.projectId` into
  `app.json`, `app.config.ts` derives `updates.url` (`https://u.expo.dev/<projectId>`); until
  then updates are simply off. Publish JS-only fixes with
  `npx eas-cli@latest update --channel production --environment production --message "…"`.
  Because `runtimeVersion` uses the **fingerprint** policy, an update only reaches builds whose
  native code matches; any native change (new module, plugin config, env var that changes
  `app.config.ts`, e.g. a Google client ID) needs a new store build. Use the same EAS environment
  for the build and its updates.
- Submit profile `production`: iOS `ascAppId` / `appleTeamId` are placeholders
  (`REPLACE_WITH_…`) to fill once the App Store Connect app exists; Android submits to the
  **internal** track as a **draft** (Play requires draft releases until the app has been reviewed
  once). Upload the Google service-account key to EAS (`eas credentials`) instead of committing it.

## 3. Brand assets

- Mascot "Ollie" the owl: `assets/brand/owl.svg` (original, geometric; orange owl on brand blue
  `#1D6FD8`). Approved by Moe 2026-10-22 (Ollie leads the Clan characters and stays the app
  icon; PLAN "Moe's answers"). It replaces the Expo template icon.
- `npm run brand:render` (`scripts/render-brand.mjs`, devDependency `@resvg/resvg-js`) renders:
  `assets/images/icon.png` (1024², opaque), Android adaptive `android-icon-foreground.png` /
  `-background.png` / `-monochrome.png` (1024², owl inside the 66/108 safe circle),
  `splash-icon.png` (transparent, shown 200 dp wide on `#1D6FD8`, dark `#10233F`),
  `favicon.png` (48²) and `assets/images/store/play-feature-graphic.png` (1024×500), plus
  `assets/brand/icon.svg` for marketing. Change the SVG, re-run the script, rebuild.
- Store icons: App Store Connect takes the icon from the build; Play Console needs a 512² PNG —
  export it from `assets/images/icon.png` (resize to 512², no transparency, Play adds the mask).

## 4. Store listing — English

**App name (30):** Brainy Clan
**Subtitle (iOS, 30):** Family Brain Challenges
**Short description (Play, 80):** Quizzes, brain games and family goals for every age, kids to grandparents.

**Promotional text (iOS, 170):**
Play together, learn together. 20 categories of quizzes, brain games, mazes and math puzzles for
every age — with family goals, a leaderboard and a private family chat.

**Description:**

> Brainy Clan turns a few minutes a day into a family habit. Everyone plays at their own level —
> kids, teens, parents and grandparents — and the whole clan cheers each other on.
>
> **Play your way**
> • Quizzes and games in 20 categories, with wisdom cards that teach something new (the free plan includes
> 3 categories; every paid plan unlocks all of them)
> • Brain games: memory match, pattern sequences, nonograms and spot the difference
> • Level-up puzzles that grow from age 4 to adult: Cross Math (number crosswords), Mazes with
> stars to collect, and Code Breaker (crack the secret line of Clan friends)
> • Sudoku (4×4 up to 9×9), Math Sprint and word puzzles (anagrams, missing letters, word search)
> • Questions adapt to each player's age group and difficulty
> • Second chances and a "redemption" round when you slip up
>
> **Made for families**
> • One family, many players: invite kids with just a nickname — no email, no real name
> • Kids sign in with a one-time code from a parent's phone
> • A private family chat: only members of your family, text and emoji only — no strangers.
> Parents can turn chat off for a child and delete any message
> • 16 worlds to play in, from Jungle and Space to Under the Sea — unlock new ones with points and
> streaks (some come with a paid plan)
> • A look for every age: playful for kids, sleek for teens, calm and clear for adults, extra
> readable for seniors — with adjustable text size and reduced motion
>
> **Goals and friendly competition**
> • Set daily, weekly or monthly family goals — race each other or team up
> • Weekly family leaderboard and personal stats
> • Gentle reminders with quiet hours
>
> **Privacy first**
> • Children's profiles keep only what the game needs; a parent consents for them
> • No ads for children; adults on the free plan may see optional rewarded videos (never
> personalized)
> • Chat messages are encrypted on our servers and deleted automatically after 7 days (1 year on
> a paid plan)
> • Download your data or delete your account at any time in the app
>
> Brainy Clan plans: Family (parents and kids, up to 6), Big Clan (grandparents, cousins and
> homeschool groups, up to 12) and Classroom (teachers, tutors and coaches: 2 adults + 35
> students) unlock more members, categories and goals for everyone with one subscription. Payment is charged to your App Store / Google Play account and renews
> automatically unless cancelled at least 24 hours before the end of the period. Manage or cancel
> in your account settings.
>
> Terms: <https://brainyclan.com/terms> · Privacy: <https://brainyclan.com/privacy> · Help:
> <https://brainyclan.com/support>

**Keywords (iOS, 100):** `family,quiz,trivia,brain games,kids,learning,puzzle,sudoku,math,word,goals,leaderboard`

**What's new (1.0.0):** First release — 20 categories of quizzes and games, brain games, Cross Math, mazes, Code Breaker, sudoku, math sprint, word puzzles and a private family chat.

## 5. Store listing — French (Canada / France)

**Nom de l'app (30) :** Brainy Clan
**Sous-titre (iOS, 30) :** Défis cérébraux en famille
**Description courte (Play, 80) :** Quiz, jeux cérébraux et objectifs en famille, des enfants aux grands-parents.

**Texte promotionnel (iOS, 170) :**
Jouer ensemble, apprendre ensemble. Quiz et jeux en 20 catégories, labyrinthes, maths croisés
pour tous les âges — avec objectifs, classement et chat familial privé.

**Description :**

> Brainy Clan transforme quelques minutes par jour en habitude familiale. Chacun joue à son
> niveau — enfants, ados, parents et grands-parents — et tout le clan s'encourage.
>
> **Jouez à votre façon**
> • Des quiz et des jeux en 20 catégories, avec des cartes « sagesse » pour apprendre (3 catégories avec le
> forfait gratuit, toutes avec un forfait payant)
> • Jeux cérébraux : paires de mémoire, suites logiques, nonogrammes et jeu des différences
> • Des casse-têtes qui grandissent avec vous, de 4 ans à l'âge adulte : Maths croisés, Labyrinthes
> avec des étoiles à ramasser et Casse-code (retrouvez la ligne secrète d'amis du Clan)
> • Sudoku (du 4×4 au 9×9), Sprint de calcul et jeux de mots (anagrammes, lettre manquante, mots
> cachés)
> • Des questions adaptées à la tranche d'âge et au niveau de chaque joueur
> • Une deuxième chance et une manche de rattrapage en cas d'erreur
>
> **Pensé pour les familles**
> • Une famille, plusieurs joueurs : invitez les enfants avec un simple surnom — sans courriel ni
> vrai nom
> • Les enfants se connectent avec un code à usage unique créé sur le téléphone d'un parent
> • Un chat familial privé : seulement les membres de votre famille, texte et émojis uniquement —
> aucun inconnu. Les parents peuvent désactiver le chat d'un enfant et supprimer tout message
> • 16 mondes à explorer, de la Jungle à l'Espace en passant par les fonds marins — débloquez-en
> de nouveaux avec vos points et vos séries (certains avec un forfait payant)
> • Un style pour chaque âge : ludique pour les enfants, épuré pour les ados, clair pour les
> adultes, très lisible pour les aînés — taille du texte et animations réglables
>
> **Objectifs et compétition amicale**
> • Fixez des objectifs quotidiens, hebdomadaires ou mensuels — en course ou en équipe
> • Classement familial de la semaine et statistiques personnelles
> • Rappels discrets avec heures de silence
>
> **La vie privée d'abord**
> • Les profils des enfants ne gardent que le nécessaire ; un parent donne son consentement
> • Aucune publicité pour les enfants ; les adultes du forfait gratuit peuvent voir des vidéos
> récompensées facultatives (jamais personnalisées)
> • Les messages du chat sont chiffrés sur nos serveurs et supprimés automatiquement après 7 jours
> (1 an avec un forfait payant)
> • Téléchargez vos données ou supprimez votre compte à tout moment dans l'app
>
> Forfaits Brainy Clan : Famille (parents et enfants, jusqu'à 6), Grand Clan (grands-parents,
> cousins et groupes d'école à la maison, jusqu'à 12) et Classe (enseignants, tuteurs et
> entraîneurs : 2 adultes + 35 élèves) — plus de membres, de catégories et d'objectifs pour tous
> avec un seul abonnement. Le paiement est débité de votre compte App Store / Google Play
> et se renouvelle automatiquement sauf annulation au moins 24 heures avant la fin de la période.
> Gérez ou annulez l'abonnement dans les réglages de votre compte.
>
> Conditions : <https://brainyclan.com/terms?lang=fr> · Confidentialité :
> <https://brainyclan.com/privacy?lang=fr> · Aide : <https://brainyclan.com/support?lang=fr>

**Mots-clés (iOS, 100) :** `famille,quiz,jeu,cerveau,enfants,apprendre,énigme,sudoku,maths,mots,objectifs,classement`

**Nouveautés (1.0.0) :** Première version — quiz et jeux en 20 catégories, jeux cérébraux, maths croisés, labyrinthes, casse-code, sudoku, sprint de calcul, jeux de mots et un chat familial privé.

## 6. Category, audience and age rating

Decision (docs/PLAN.md "Moe's answers (2026-10-22)"): parents **and children under 13** can both
find and install the app. It is a **mixed-audience** family app: children play inside a family a
parent created (the parent consents for them); teens and adults on the free plan may see opt-in
rewarded ads; children never see ads.

### Google Play: target audience and Families Policy

- **Category:** Education (tags: Family, Trivia, Puzzle, Educational).
- **Target audience and content → age groups:** select **6–8, 9–12, 13–15, 16–17 and 18+** (not
  "5 and under"). Because under-13 groups are selected, the app is in scope of the **Families
  Policy** and Play treats it as **mixed audience** (designed for children and older users). The
  store listing must not suggest the app is only for children.
- What the Families Policy requires, and how the app meets it:
  - **Ads only through a Families self-certified ad SDK** → Google AdMob (Google Mobile Ads SDK)
    is certified. No mediation, and no other SDK that collects advertising IDs (Sentry runs with
    `sendDefaultPii: false`, RevenueCat is a purchase SDK; neither is an ad network).
  - **No ads to children** → the server policy never allows ads for the child band and a child's
    device never requests one (the UI reads `policy.second_chance.ad_allowed`). Teens and adults
    only see rewarded videos they choose to watch.
  - **Child-directed treatment / age-appropriate ads** → every ad request is non-personalized with
    `maxAdContentRating: G` (from `policy.ad_request`); teens are also tagged
    `tagForUnderAgeOfConsent`. AdMob blocking controls block sensitive categories and cap the app
    at G as a second guard (README "Rewarded ads — AdMob setup" step 8). No advertising ID is used
    for children, because no ad request is made for them.
  - **Families ads declaration** ("Ads" → contains ads: **yes**; in the Families section confirm
    the ad SDK is Families certified and that ads comply — none are shown to children).
  - **Data safety** (§7) must match what the SDKs do; children's data is minimised (nickname,
    avatar, birth year/month, gameplay, and their family chat messages unless a parent turned chat
    off; no email, no social sign-in, no purchases, no ads).
  - **Content rating** through IARC → expected **Everyone** (below).
  - **Parental consent** for children: the parent creates the child profile and consents in the
    app.
  - **Teacher Approved** (optional, later): Google picks apps for the "Teacher Approved" badge in
    the Kids tab; there is nothing to submit, just keep content and listing clean.
- **IARC questionnaire** (expected **Everyone / PEGI 3 / ESRB E / USK 0**): category "Game or
  reference/education"; violence none; fear none; sexuality none; gambling none (no real or
  simulated gambling, no loot boxes); language none; controlled substances none; crude humour none.
  Interactive elements: **In-app purchases**, **Users interact: yes** — a private family group
  chat plus the family leaderboard: only members of the same family (a parent creates or invites
  every member) can read or write; no strangers, no public or open chat, no matchmaking; text and
  emoji only (no images, voice, video, links or attachments); parents can turn chat off per child
  and delete any message. **Shares location: no**, **Digital purchases: yes**. "Users interact"
  is an interactive-element notice, not a content descriptor, so the expected rating stays
  Everyone — confirm against the live questionnaire wording when filling it in.

### Apple: category, Kids Category and age rating

- **Primary category: Education**, secondary **Games** (subcategories Family, Trivia, Puzzle).
- **Not in the Kids Category.** Kids Category apps may not show third-party advertising or use
  third-party analytics, and need a parental gate before purchases and external links. Brainy Clan
  shows opt-in, non-personalized AdMob rewarded ads to **teens and adults** on the free plan and
  uses RevenueCat and Sentry, so it does not qualify. It is a general family app that children use
  inside a parent-managed family; children never see ads, purchases or the paywall.
- **Age rating:** answer honestly and accept what App Store Connect computes. Expected **4+**,
  but the family chat may raise it — **verify in App Store Connect** (the questionnaire computes
  the rating; the result depends on how Apple's current form weighs messaging limited to the
  family plus parental controls). Do not soften answers to keep 4+. Questionnaire answers:
  - Violence (cartoon, fantasy, realistic), horror/fear, profanity or crude humour, sexual content
    or nudity, alcohol/tobacco/drugs, simulated gambling, mature or suggestive themes, medical or
    treatment information: **None**.
  - Contests: **No**. Gambling (real money): **No**. Loot boxes: **No**.
  - Unrestricted web access: **No** (the in-app browser only opens our own legal and help pages and
    the sign-in providers).
  - Messaging and chat: **Yes** — a private family group chat, limited to members of the same
    family (no strangers, no contact with people outside the family); text and emoji only.
    User-generated content: **Yes, limited** to that chat text plus nicknames and avatars, all
    visible only inside the family; nothing is published publicly.
  - Parental controls: **Yes** — a parent creates every child profile, can turn chat off per
    child and delete any message; children never see ads or purchases.
  - App Review Guideline 1.2 (user-generated content) may come up. Only family members can
    write. **Report** (built 2026-10-24): a member who is not an admin long-presses another
    member's message → "Report to a parent". The family's admins get a `family_chat_report`
    push and see the message tagged "Reported"; they can delete it or turn chat off for its
    author. Reports go to the family's admins only, not to Brainy Clan staff. There is no
    separate "block" button; the closest control is a parent turning chat off for a member. Other
    controls: delete any message, remove a member, support@brainyclan.com.
  - Advertising: **Yes** (rewarded videos, teens/adults on the free plan, non-personalized, rated
    G). In-app purchases: **Yes** (Family, Big Clan and Classroom subscriptions).
  - Age assurance: parents create child profiles; birth year/month is asked at sign-up; age
    rules come from the backend policy.

## 7. Privacy answers

What the app and its SDKs actually process (2026-10-16; family chat added 2026-10-24). Children:
only nickname, avatar, birth year/month, gameplay, settings, device/sign-in records and their family
chat messages (unless a parent turned chat off); no email, no social sign-in, no ads, no
purchases (the backend policy decides; an email login is only possible for bands whose policy allows
it); a push token only when notifications are turned on for that device.

### Apple — App Privacy ("nutrition label")

Tracking: **No** (no ATT prompt; ads are non-personalized; no data shared with data brokers).

| Data type                         | Collected by            | Purpose(s)                              | Linked to user  | Tracking |
| --------------------------------- | ----------------------- | --------------------------------------- | --------------- | -------- |
| Contact info → Email address      | Backend (adults, teens) | App functionality (account, sign-in)    | Yes             | No       |
| Contact info → Name               | Backend (display name)  | App functionality                       | Yes             | No       |
| User content → Other              | Backend (avatar choice) | App functionality                       | Yes             | No       |
| User content → Other user content | Backend (family chat)   | App functionality                       | Yes             | No       |
| Identifiers → User ID             | Backend, Sentry, RC     | App functionality, analytics (crashes)  | Yes             | No       |
| Identifiers → Device ID           | AdMob (adults/teens)    | Third-party advertising (non-personal.) | No              | No       |
| Purchases → Purchase history      | RevenueCat, App Store   | App functionality                       | Yes             | No       |
| Usage data → Product interaction  | Backend (gameplay)      | App functionality                       | Yes             | No       |
| Usage data → Advertising data     | AdMob                   | Third-party advertising                 | No              | No       |
| Diagnostics → Crash data          | Sentry                  | App functionality                       | Yes (member id) | No       |
| Diagnostics → Performance data    | Sentry (errors only)    | App functionality                       | Yes             | No       |
| Other → Birth year/month          | Backend                 | App functionality (age-appropriate)     | Yes             | No       |

Not collected: location, contacts, photos, health, financial info (store handles payment),
browsing history, search history, sensitive info, audio, precise identifiers for tracking.
Sentry runs with `sendDefaultPii: false` and scrubs events; traces are off.

Family chat messages: stored on our backend only (encrypted at rest, HTTPS in transit), linked to
the author's family membership, never used for tracking or advertising, never sent to Sentry, logs
or push payloads, not visible to staff in the admin panel, deleted automatically after 7 days (free)
or 1 year (paid plans), and erased with the author's account. Declared as "Other User Content";
**verify in App Store Connect** whether Apple's "Emails or Text Messages" type is the better fit
for in-app messages and use that one if so (same answers).

### Google Play — Data safety

- Data encrypted in transit: **Yes** (HTTPS). Users can request deletion: **Yes** (in-app
  Profile → Privacy → Delete account; web deletion URL
  **`https://brainyclan.com/account/delete`**). Data shared with third parties: **Yes** for AdMob (device/advertising ID and
  ad interaction for adults/teens on the free plan, non-personalized) — everything else goes
  to service providers acting on our behalf (Sentry, RevenueCat), which Play does not count as
  "sharing".
- Collected (all "required for the app" unless noted; none "optional"; purposes in brackets):
  Advertising ID only on teen/adult devices that request an ad (AdMob), never for children.
  Personal info → **Email** (account management), **Name** (app functionality), **Other info:
  birth year/month** (app functionality); Financial info → **Purchase history** (app
  functionality); App activity → **App interactions** (app functionality), **Other actions**
  (gameplay answers, goals); App info and performance → **Crash logs**, **Diagnostics**
  (analytics: crash reporting); Device or other IDs → **Device or other IDs** (advertising, fraud
  prevention — AdMob; push token for notifications); Messages → **Other in-app messages** (family
  chat; app functionality; optional — members choose whether to write; not shared with third
  parties; not processed ephemerally: kept 7 days on the free plan, 1 year on a paid plan, then
  deleted automatically; encrypted in transit and at rest; users can delete their own messages,
  parents any message in their family, and account deletion erases the user's messages).
- Not collected: location, contacts, photos/videos, audio, files, calendar, health, emails, SMS,
  web browsing.

## 8. Screenshot plan

Same scenes in English and French (Play: per language; App Store: per localization). Use the
seeded demo family with friendly names; light mode; status bar clean (9:41, full battery).

| #   | Scene                                             | Theme   | Caption (EN / FR)                                                  |
| --- | ------------------------------------------------- | ------- | ------------------------------------------------------------------ |
| 1   | Home: greeting, stats, weekly leaderboard         | modern  | The whole family, one brainy clan / Toute la famille, un clan futé |
| 2   | Play categories                                   | playful | Quizzes for every age / Des quiz pour tous les âges                |
| 3   | Multiple choice with correct-answer feedback      | playful | Learn something new every day / Apprenez chaque jour               |
| 4   | Sudoku 6×6 in progress                            | sleek   | Sudoku, math and word puzzles / Sudoku, calcul et jeux de mots     |
| 5   | Goal race (competition) with countdown            | modern  | Set goals together / Des objectifs à relever ensemble              |
| 6   | Family tab with members and invite                | modern  | Kids join with a nickname / Les enfants rejoignent avec un surnom  |
| 7   | Classic theme, large text                         | classic | Easy to read for grandparents / Lisible pour les grands-parents    |
| 8   | Profile → Privacy (download data, delete account) | modern  | Your data, your choice / Vos données, votre choix                  |

Sizes: **iPhone 6.9"** (1320×2868, required; Apple scales it down for smaller iPhones) and,
because the app is a native iPad app (`supportsTablet: true`), **iPad 13"**: **2064×2752**
portrait (or 2752×2064 landscape; App Store Connect also accepts 2048×2732 / 2732×2048), required,
scaled by Apple for smaller iPads. Capture the same 8 scenes on the iPad 13" simulator in portrait,
plus one or two landscape shots (Sudoku board, category grid) if they look better. Check App Store
Connect help "Screenshot specifications" for the current list before uploading. **Google Play phone**: 1080×1920 or larger, 2–8
images (use the same 8); feature graphic `assets/images/store/play-feature-graphic.png`
(1024×500); 512² icon. Optional later: 7"/10" tablet sets, a 30 s preview video.

There is no staging backend. Capture on a simulator/emulator either with a build pointed at the
**production** backend, signed in as the review/demo family (§9; demo data only, never real
families), or with a local development build against the Docker backend's seeded demo family
(`EXPO_PUBLIC_API_URL=http://<PC-LAN-IP>:8080`). Then add captions in a frame tool
(Figma/Canva/AppScreens) with the brand blue background. Optional: swap one scene for the family
chat (demo messages only).

## 9. Review notes (App Review / Play "App access")

Create a dedicated review family on the **production** backend before submitting (not the
`.test` seed), e.g. `review@brainyclan.com` with a strong password stored in the password
manager, a child "Sam" (9) and a teen "Alex" (14), a few completed sessions and one active goal.

> **Demo account:** email `review@…` / password `…` (adult family admin).
>
> **How to see the child experience:** Family tab → Sam → _Sign-in & devices_ → _Make a sign-in
> code_, then on the welcome screen tap _I have a sign-in code_ (on a second device, or sign out
> first). Children never see ads, purchases or external links; their parent consents when
> creating the profile.
>
> **Sign in with Apple** is offered next to Google and email sign-in. **Account deletion:**
> Profile → Privacy → Delete account (deletes the account, or the whole family for the owner).
> **Data export:** Profile → Privacy → Download my data.
>
> **Family chat:** Chat tab — a private group chat for members of this family only (text and
> emoji; no strangers). A parent can turn chat off for a member (Family tab → member → Family
> chat) and delete any message (long-press). Other members can report a message to the parents
> (long-press → "Report to a parent"); the parents get a notification and can delete it or turn
> chat off for its author. Messages are deleted automatically after 7 days on the free plan
> (1 year on a paid plan).
>
> **Classroom (teachers):** on a Classroom plan the teacher (family admin) sees Family tab →
> Classroom tools: a consent statement (the teacher confirms they are authorised by the school or
> have the parents' consent), a class list (nicknames and a birth year only, no email), printable
> one-time sign-in cards, a class summary (CSV) and "New school year". Students sign in with a
> card code; they never see purchases or ads.
>
> **Getting started:** new accounts see a short, skippable "Getting started" checklist on Home
> and one-time tips on Play, Goals and Chat. Progress is stored on our own server; no analytics
> or third-party SDK is involved.
>
> **Subscriptions:** Family tab → Plan → See the plans (sandbox; Family, Big Clan, Classroom). **Ads:** only rewarded videos the adult
> chooses to watch for a second chance on the free plan; non-personalized; no App Tracking
> Transparency prompt because the app does not track.

Play Console "App access": "All or some functionality is restricted" → add the same credentials
and instructions.

## 10. Release checklist for Moe

**Accounts and one-time setup**

1. Apple Developer Program (organisation account if possible — the seller name shows on the
   store) and Google Play Console (one-time fee; new personal accounts must run a **closed test
   with at least 12 testers for 14 days** before production access).
2. `npx eas-cli@latest login`, then `npx eas-cli@latest init` (adds `extra.eas.projectId`;
   enables OTA updates automatically via `app.config.ts`).
3. App Store Connect: create the app (bundle ID `app.brainyclan`, SKU `brainyclan-ios`, primary
   language English (Canada or U.S.), add French). Put the app's **Apple ID** (`ascAppId`) and
   **Team ID** into `eas.json` → `submit.production.ios`.
4. Play Console: create the app (default language en-US or en-CA, add fr-CA/fr-FR), app or game:
   **App**, free, declarations. Create a Google Cloud service account with Play access and
   upload its JSON key to EAS (`npx eas-cli@latest credentials` → Android → Google Service
   Account), not to git.
5. EAS environment variables for `production` (and `preview`): `EXPO_PUBLIC_API_URL`
   (`https://api.brainyclan.com`; `eas.json` already sets it plus `EXPO_PUBLIC_WEBSITE_URL`,
   `EXPO_PUBLIC_SUPPORT_EMAIL`, `EXPO_PUBLIC_TERMS_URL` and `EXPO_PUBLIC_PRIVACY_URL` in the
   `production` profile's `env`), social client IDs, `EXPO_PUBLIC_REVENUECAT_*`, `ADMOB_*_APP_ID`,
   `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`/`SENTRY_PROJECT` + secret `SENTRY_AUTH_TOKEN`,
   Push: APNs key and FCM V1 key in
   EAS credentials. See README sections for each service.
6. Backend: production deployment over HTTPS, `LEGAL_DRAFT=false` after the lawyer's review,
   RevenueCat + AdMob SSV webhooks pointing at production, review family created.

**iOS: EAS build → TestFlight → App Store**

1. `npx eas-cli@latest build --platform ios --profile production` (EAS manages certificates
   and the provisioning profile; build number auto-increments).
2. `npx eas-cli@latest submit --platform ios --profile production --latest` → appears in
   TestFlight after processing (~15–30 min). Answer the export compliance question: no
   (already declared in the Info.plist).
3. TestFlight: internal testers (your team) immediately; external testers (waitlist families)
   after a short Beta App Review — fill "What to test" and the demo account.
4. App Store Connect → the version: screenshots (iPhone 6.9" and iPad 13", §8), texts from
   §4/§5, keywords, support URL `https://brainyclan.com/support`, marketing URL
   `https://brainyclan.com`, privacy policy URL `https://brainyclan.com/privacy`, App Privacy (§7), age rating (§6), category, in-app
   purchases/subscriptions (§11: nine products `brainyclan_{family|big_clan|classroom}_{monthly|6months|annual}`
   in **one** subscription group; entitlements `family`, `big_clan`, `classroom`; README "Plan
   purchases") attached to the version (first subscriptions must be submitted with the app), review notes + demo account (§9), "Sign in with Apple" capability enabled.
5. Submit for review. Apple will look closely at: account deletion in the app (yes), Sign in with
   Apple offered alongside Google (yes), subscription terms in the description and paywall
   (auto-renew text, links to terms/privacy), children's data and ads (not Kids Category; no ads
   for children), demo account working, no placeholder content, and the iPad layout (every screen
   in portrait and landscape, including Split View).
6. After approval: release manually or automatically; then use phased release (7 days).

**Android: internal → closed → production**

1. `npx eas-cli@latest build --platform android --profile production` (AAB; EAS generates and
   keeps the upload keystore — back it up via `eas credentials`; enrol in Play App Signing).
2. The very first AAB must be uploaded **manually** in Play Console (Internal testing → Create
   release) so Play links the package name; afterwards
   `npx eas-cli@latest submit --platform android --profile production --latest` sends drafts to
   the internal track.
3. Complete "App content": privacy policy URL `https://brainyclan.com/privacy`, app access (§9),
   ads: **contains ads**, content rating (§6), target audience **6–8, 9–12, 13–15, 16–17, 18+**
   with the Families Policy declarations (§6), data safety (§7), government/financial/health: no,
   account deletion URL `https://brainyclan.com/account/delete`.
4. Internal testing (up to 100 testers, instant) → **Closed testing** with the waitlist families
   (≥ 12 testers for 14 days for new personal accounts) → apply for production access →
   **Production** with a staged rollout (e.g. 20 % → 100 %).
5. Store listing: texts §4/§5, 512² icon, feature graphic, phone screenshots (optional 7"/10"
   tablet sets; Android tablets run the app in portrait), category Education, contact email
   `support@brainyclan.com`, website `https://brainyclan.com`.

**Every later release**

- JS-only fix: `eas update --channel production` (fingerprint keeps it to compatible builds).
- Native change or new SDK: bump `expo.version` (e.g. 1.0.1 / 1.1.0), `eas build` + `eas submit`
  both platforms, update "What's new", re-check §7 if data collection changed.

## 11. Subscriptions: plans, products and offerings (B12, 2026-11-20)

Four plans (backend PLAN B12): Free, **Family** (6 members), **Big Clan** (12) and **Classroom**
(37: 2 adults + 35 students). Every paid plan has the same features; they differ in size.
Prices are set in the stores (and Paddle) only — the app shows the store prices of the offering.

| Tier        | Products (App Store + Google Play, same ids)                                                  | Entitlement | Offering           |
| ----------- | --------------------------------------------------------------------------------------------- | ----------- | ------------------ |
| `family`    | `brainyclan_family_monthly`, `brainyclan_family_6months`, `brainyclan_family_annual`          | `family`    | `family` (current) |
| `big_clan`  | `brainyclan_big_clan_monthly`, `brainyclan_big_clan_6months`, `brainyclan_big_clan_annual`    | `big_clan`  | `big_clan`         |
| `classroom` | `brainyclan_classroom_monthly`, `brainyclan_classroom_6months`, `brainyclan_classroom_annual` | `classroom` | `classroom`        |

- **App Store:** all nine products in **one subscription group** ("Brainy Clan plans"), so a
  family holds one at a time and Apple handles up- and downgrades. Order the group levels from
  the top: Classroom, Big Clan, Family (Apple upgrades at once to a higher level; downgrades and
  same-level period changes start at the next renewal — the app then says "Plan change
  confirmed … may start with your next billing period"). 7-day free trial on the 6-month and
  annual products of every tier.
- **Google Play:** nine subscriptions, one per product id above, each with one base plan of its
  period. RevenueCat names them `<product id>:<base plan id>` (e.g.
  `brainyclan_family_monthly:<base plan id>`); the app and the server ignore the suffix. The app passes
  the running product (`oldProductIdentifier`) when a family switches plans, so Play replaces the
  subscription instead of adding a second one.
- **RevenueCat:** one entitlement per tier (ids exactly `family`, `big_clan`, `classroom`, the
  backend's entitlement → tier map), each with its three products; one offering per tier with
  the same identifier and the `MONTHLY`, `SIX_MONTH`, `ANNUAL` packages. Mark `family` as
  **Current** (older app builds read the current offering). With several active entitlements
  the family gets the highest tier.
- **Paddle (web):** prices per tier and period on the backend (`PADDLE_PRICE_{TIER}_{PERIOD}`);
  a web plan changes tier by cancelling and subscribing again (for now).
- Review notes: the reviewer's demo family can open Family tab → Plan → See the plans; all three
  plans list sandbox prices.
