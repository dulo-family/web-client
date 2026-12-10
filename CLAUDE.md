# CLAUDE.md

Guidance for Claude Code in this repository.

## Project

The web client of Dulo, a self-hosted family tree app. The server is a separate repository,
usually checked out at `../server`. Start Claude Code from the parent directory that holds both
checkouts, or from here with `claude --add-dir ../server`.

- API contract: `../server/api/openapi.json`.
- Auth flow (Dulo is its own OAuth2 server, the SPA is the public PKCE client `dulo-web`):
  `../server/src/site/markdown/authentication.md`.
- Dev server config the client must match: `../server/deploy/dev/dulo.dev.yaml` (client on
  `http://localhost:5173`, callback `/auth/callback`, sign-in page `/sign-in`).

## Commands

- `npm start`: dev server on port 5173
- `npm test`: Vitest unit tests, once (`npm run test:watch` to watch)
- `npm run lint`: angular-eslint
- `npm run format` / `npm run format:check`: Prettier
- `npm run build`: production build in `dist/dulo-web/browser`
- `npm run api:types`: regenerates `src/app/core/api/schema.d.ts` from
  `../server/api/openapi.json` (checked in; run it when the server's API changes).
  `openapi-typescript` declares TypeScript 5 as a peer, so an `overrides` entry in `package.json`
  lets it use the project's TypeScript.

CI (`.github/workflows/ci.yml`) runs lint, format check, tests and build on pull requests only.
`image.yml` builds and smoke-tests the Docker image on pull requests that touch it, as a matrix
with one native runner per platform (`ubuntu-26.04` and `ubuntu-26.04-arm`).

## Docker image

This repository builds the one Dulo image: the server JAR plus the web client, served by nginx.

- `Dockerfile`: client build (native platform), server stage (extracts the JAR, jdeps + jlink a
  trimmed Java runtime), Alpine runtime with nginx and tini, user `dulo`. Base image tags are
  literal so Dependabot updates them.
- The server version is `ARG SERVER_VERSION` in the `Dockerfile`. `scripts/fetch-server.sh`
  downloads that JAR into `dist/server/` and runs `gh attestation verify` against the server's
  release workflow; the build copies it from there. Bump the ARG for a new server release.
- `docker/entrypoint.sh` starts the server on `127.0.0.1:8081` (command-line arguments, so no
  setting can move it) and nginx on `:8080`, and exits when either stops.
- `docker/nginx.conf` passes `/api/`, `/oauth2/`, `/login/`, `/connect/`,
  `/logout/connect/back-channel/` (identity providers' back-channel logouts), `/.well-known/`,
  `/userinfo` and `/actuator/health` to the server; everything else is the client, with
  `index.html` for app routes. A new server path must be added there. It sends
  `X-Forwarded-Proto` and `X-Forwarded-Port` (from an outer proxy, else the `Host` header), and the
  image sets `SERVER_FORWARD_HEADERS_STRATEGY=native`: the server builds absolute redirects (back
  to `/oauth2/authorize` after the identity provider) from them, and Tomcat assumes port 80 or 443
  without a port header.
- `docker/security-headers.mjs` writes the client's CSP at build time, with the sha256 of every
  inline script in `index.html`, so inline scripts need no other change.
- The image's outside (port 8080, `/config/dulo.yaml`, `/data`, `DULO_*` variables) is the
  contract with users; keep it stable.
- `release.yml` (by hand: major|minor|patch) takes the version from the latest `v*` tag. A matrix
  builds each platform on a native runner and pushes it by digest; the publish job joins them as
  `ghcr.io/dulo-family/dulo:{X.Y.Z, X.Y, latest}` (`docker buildx imagetools create`), attests
  that digest and creates the GitHub release. `package.json` keeps `0.0.0`.
- The client's version is the client stage's `ARG VERSION` (`release.yml` passes it, `dev`
  otherwise), built in with `ng build --define "DULO_VERSION='…'"`. `CLIENT_VERSION`
  (`src/app/core/version.ts`) reads it, and is `dev` without it (`npm start`, tests).
  Administration → About shows it with the server's (`GET /server`) and links to the source of
  that release (`tree/vX.Y.Z`, AGPL section 13).
- Test locally: `scripts/fetch-server.sh && docker build -t dulo:dev . &&
scripts/smoke-test-image.sh dulo:dev`.

npm 12 blocks dependency install scripts. `allowScripts` in `package.json` denies the ones we
don't need (the packages ship prebuilt binaries). Review new entries with
`npm install-scripts ls`.

## Stack

Angular 22: standalone components, signals, zoneless, strict TypeScript and templates,
`@angular/build` (esbuild). Unit tests with Vitest through `ng test`. Angular CDK as the base for
our own components; no Angular Material.

## Architecture (planned in M1)

```
src/app/
  core/      api (generated types + typed services, problem+json), auth (PKCE, current user),
             i18n, theme, setup, loading
  ui/        own reusable components on the CDK
  features/  shell, setup wizard, sign-in, home, admin, ...
public/i18n/ translations (en, bg)
```

## Conventions

- Components are standalone, use signals and `ChangeDetectionStrategy.OnPush`.
- Selector prefix `dulo`.
- No third-party requests at runtime (no web fonts, CDNs or analytics).
- Styles use the design tokens in `src/styles/tokens.css` (custom properties, colors via
  `light-dark()`); don't hard-code colors, spacing or durations in components. The theme is
  `data-theme` on `<html>` (absent = system), set by `ThemeService` and, before Angular boots, by
  the inline script in `src/index.html`; both use the storage key `dulo.theme`.
- There is no splash on page load: until the first route renders, the page shows the theme's
  background (critical-CSS inlining is off: the global stylesheet is small and render-blocking,
  so the stored theme paints from the first frame). Only a new server shows one, `SetupIntro` in
  `SetupPage`: the logo for a second, then blurring and fading away, whenever the setup is the
  first page the app opens (a reload on any step, `Router.navigated` still false), but not after
  the sign-in redirect (that load opens `/auth/callback` first). Never with reduced motion.
- Brand: `<dulo-logo>` (`src/app/ui/logo`, the tile as in `public/favicon.svg`) and
  `<dulo-wordmark>` (logo plus "Dulo", outlined from Golos Text 700, so no font loads; size both
  with `font-size`). The tile's colors are `--color-brand` and `--color-brand-ink`, the same in
  both themes. Honey as a fill is `--color-accent`, with `--color-on-accent` on it; for text,
  links, borders and thin indicators use `--color-accent-strong`, which is AA on light.
- Wrap every `localStorage`/`sessionStorage` access in try/catch; storage can be blocked.
- Every user-facing text comes from `public/i18n/<lang>.json` through Transloco (`| transloco`
  pipe or `TranslocoService`). Keys are nested by area (`setup.token.title`,
  `problem.invalid-setup-token`, `feature.people.name`). Messages are ICU MessageFormat: use
  `{name}` placeholders, `plural` and `select`, never Transloco's `{{ }}` syntax, so the files stay
  usable on any translation platform. In Bulgarian, buttons, menu items and other action labels
  are verbal nouns (отглаголни съществителни: "Изтриване", "Запазване на промените"), never the
  imperative, informal or formal ("Изтрий", "Опитайте отново": "Нов опит"); sentences address
  the user formally ("Въведете собствено име или фамилия."). Add each key to every language;
  `src/app/core/i18n/translations.spec.ts` fails on missing keys or messages that don't parse.
  `IcuTranspiler` formats them with `intl-messageformat`, which interprets messages: the image's
  Content Security Policy has no `'unsafe-eval'`, so no code may compile strings with `eval` or
  `new Function` (as `@messageformat/core` did).
- Languages are listed in `src/app/core/i18n/languages.ts`. `LocaleService` picks the start
  language (stored `dulo.lang`, else the browser's languages, else English), loads it before the
  first render and keeps `<html lang>` in sync. Component tests get Transloco with the real files
  from `provideI18nTesting()` in `src/testing/i18n.ts`.
- API errors are RFC 9457 problem details with `urn:dulo:problem:*` types; translate by `type`,
  never show the server's English `title` when a translation exists. `toProblem()` makes two
  types of its own: `network` (no answer) and `unavailable` (502, 503 or 504 without a problem
  document: a proxy answered because the server isn't running or is still starting, about 20
  seconds after the image starts); `isServerUnreachable()` is true for both. The sign-in page
  asks again by itself while the server is unreachable (`SERVER_RETRY_DELAY`; it says "Trying to
  connect…" and has no Try again button then), and goes back to
  `returnTo` when the stored session it couldn't check turns out to be valid.
- API calls: build URLs with `apiUrl(inject(API_BASE_URL), '/path')` (`src/app/core/api/api.ts`;
  the base is `''` in production, `http://localhost:8080` in development via
  `src/environments`). Use the generated types (`Schemas['MeResponse']`, aliases in `api.ts`).
  Prefer `httpResource` for reads. Show errors with `ProblemMessages.message(error)`, which
  translates `problem.<code>` and covers network errors.
- Auth (`src/app/core/auth`): `AuthService.signIn(providerId, returnTo)` always sends `idp=`;
  `authInterceptor` adds the token to `${API_BASE_URL}/api/` calls only, refreshes before expiry
  and once after a 401. Refresh tokens live in localStorage (`dulo.auth.refreshToken`), access
  and ID tokens in memory. `signOut()` leaves for the server's end-session endpoint, which always
  returns to `/sign-in` (the only post-logout redirect URI it accepts). Pages with their own
  sign-in (the setup's account step) use `signOutInPlace()` instead: it calls that endpoint with
  `fetch` (`BROWSER_FETCH`, with the browser's cookies) and stays on the page. Tests replace full-page navigation through `BROWSER_LOCATION`.
- Routing (`app.routes.ts`): the app's own pages are children of the `''` route, whose
  `canActivateChild` leads to the setup while it's pending (`setupCompletedGuard`) and to
  `/sign-in?returnTo=…` without a session (`signedInGuard`), and accounts that wait for approval
  or are disabled to `/account-status?returnTo=…` (`activeAccountGuard`, from `/me`); add new
  pages there. That page (`features/account-status`) says why, asks `/me` again on **Check
  again** and goes on to `returnTo` once the account is active (`inactiveAccountGuard` does that
  for active users who open it). An account disabled while in use gets 403 `account-disabled` or
  `account-pending`; `accountStatusInterceptor` then asks `/me` again and goes there too. Guards
  of one route run side by side, so these first await `AuthService.accessToken()`, the session
  `signedInGuard` may be restoring. `/setup` has
  `setupPendingGuard`, which leads home once the setup is done; `/sign-in` and `/auth/callback`
  are always open. `SetupStatus` (`src/app/core/setup`) asks `GET /setup/status` once per page
  load. The review step marks it completed, and the `setup-required` interceptor marks it pending.
- Shell (`src/app/features/shell`): `ShellPage` is the `''` route's component, so every app page
  renders inside it. Its navigation (`ShellNav`) is a side rail from `48rem` (`WIDE_SCREEN`), and
  below that a drawer (a CDK dialog with the global `.dulo-drawer` styles in
  `src/styles/drawer.css`) behind the top bar's menu button. Sections a user may not use are
  hidden: the family tree's records (`RECORD_LINKS`, under "Family tree", each with the feature
  it needs `view` on) and the administration pages (`ADMIN_LINKS`, routes in
  `features/admin/admin.routes.ts`), which need `administration: view`.
- Top bar and user menu: every page has `<dulo-app-bar>` at its top (the shell's holds the menu
  button and wordmark on small screens in its `[start]` slot) with `<dulo-user-menu>`
  (`src/app/ui/user-menu`) at its right, so theme and language are always in the same place, in
  one CDK menu. Its button is the account: the avatar (and the name on wide screens), or without
  an `account` an outlined person and "Not signed in". The menu starts with that in full (the
  button may cut it short; a link to `/account` when the page passes `accountLink`, as the shell
  does), then Theme (three radio icons in a row, which leave the menu open: `KeepsMenuOpen`) and Language (a submenu,
  which a click keeps open: `SubmenuStaysOpen`), and with an account Sign out, which the page
  handles: the shell leaves with `signOut()`, the setup signs out in place and goes back to its
  sign-in step. The setup takes the account from its store (`menuAccount()`), never from `/me`;
  the "setup done" page, after the store is cleared, from `CurrentUser`.
- Pages inside the shell put their content in `<dulo-page [title]>` (`src/app/ui/page`), which
  has the title and the page margins. Pages are left-aligned beside the rail and `--page-width`
  (48rem) wide by default, the title included, so pages don't set widths of their own; lines of
  prose stop at `--prose-width` (65ch). A view that needs the whole area (the tree chart, wide
  tables) gets a full-width option when it is built. Administration pages are `features/admin/<page>`, loaded
  from `admin.routes.ts`. A page whose user may
  view but not edit shows the same form read-only (`readonly` text fields, disabled switches, no
  Save) with a note, rather than hiding it. A page whose title comes from data (a user's name)
  passes `[loading]` to blur it meanwhile; a link back to its list goes above the title, marked
  `pageTop`.
- Lists of objects are paged, filtered and sorted on the server, never in the browser. The
  page's address holds the filters, search, sort and order, and drives the request:
  `pagedList(request)` (`src/app/core/api/paged-list.ts`) reads the first page whenever the
  request changes (keeping the rows shown, blurred with `duloLoading`, until the answer comes),
  `more()` adds the next (`after` = the last page's `next`, a "Show more" button), and `edit()`
  changes what's held after an action. A navigation that only changes the query isn't a page
  change (`pagePath()`, `src/app/core/loading/page-path.ts`): the loading bar and the shell
  ignore it. Filters use `<dulo-search-field>` and `<dulo-select-field>` (`src/app/ui/filters`);
  a search goes into the address `SEARCH_DELAY` after typing stops, with `replaceUrl`
  (`addressSearch()` in `src/app/core/api/list-address.ts`, which keeps the text as typed while
  the address holds the same search), and `queryChanger()` puts every change into the address.
  The filters are always shown; one that differs from its default is marked (`active`: a dot
  before its label and an accent border), and a Clear filters link (which also resets the order)
  shows under them then, on a line kept while empty so the list doesn't move. That line also
  says how many match on all pages, from the answer's `total` ("42 places", "12 places match"
  with a search or filter; a `role="status"`), and Show more has "15 of 42 shown" beside it
  (`list.shown`). Changes build on
  the address a change still on its way leads to, so quick changes don't undo each other.
- Records (`src/app/core/records`): the genealogy records' types (`Person`, `PersonName`, …),
  the server's limits on them, their values in the order forms offer them, and labels:
  `personLabel(person, order)` is the first name (the shown one) as it's read ("Dr. Jürgen
  Müller", "John Smith Jr."), or surname first for lists sorted by surname ("van der Berg,
  Pieter"); null for a person without names, shown as `records.unnamedPerson`. The nickname
  isn't part of a label. `RecordOptions` (root) has each field's choices translated
  (`records.<field>.<value>`), computed again when the language changes. Sex offers only Female
  and Male (user decision; more may become an administrator setting): a person without a choice
  is saved as `unknown`, and the server's `other` is shown but never offered. Example data in
  tests and docs mixes European and American names and places, with diacritics, Cyrillic,
  several surnames, prefixes and suffixes.
  Answers name the records they link to in `related` (summaries by type and id). `RecordLabels`
  (root) names them in the active language: people by their shown name, families by their
  partners ("A & B"), events by type and date ("Birth, about May 1890", dates from `dates.ts`:
  only the known parts, through `Intl`, with `records.date.<modifier>` around them), places by
  name, and the links of a `has-links` or `restore-conflict` problem ("Partner in the family with
  …", "Child in the family of …", "Marriage, June 12, 1912 (main person)"); a record the user may
  not view is named by its type only.
- Deleting a record (`RecordDeletion`, `core/records/delete-record.ts`, the same for every type):
  a `ConfirmDialog` asks, `DELETE` goes with `If-Match`; on 409 `has-links` a second dialog lists
  what gets unlinked (`items`), and once confirmed `DELETE ?confirmed=true` deletes with them.
  The dialog lists the first five items, then "And 3 more", which shows the rest in the same
  scrolling list (`CONFIRM_ITEMS_SHOWN`). Each item that has a page (`RecordLabels.linkPage`:
  people, places and events now; families once their pages exist; never a record the user may
  not view) links to it in a new tab, so the user can look first. It
  answers null when the user kept the record and rejects with a failed request, for
  `<dulo-problem-alert>`; the page decides where to go. Destructive buttons use the `danger`
  variant (outlined), and dialogs that destroy something pass `danger: true` (a filled red
  confirm button, `danger-filled`).
- People (`features/people`, `/people` behind `people: view`): the list searches (`q`) and sorts
  by given name (the default) or surname, each A to Z or Z to A, all in the address
  (`people-query.ts`); each row has the name (a link to the person's page, carrying the list's
  query as history state, `fromPeopleList()`) with the shown name's nickname in parentheses, and
  the sex (none when unknown); the other names are on the person's page.
  "New person" sits beside the title (`pageActions` of `<dulo-page>`) and in an empty tree's empty
  state, for `people: create`. After a deletion the list says in a line who was deleted (history
  state `deletedPerson`). `/people/:id` shows a person read-only (shown name as title, sex as
  `subtitle`, every name with the first tagged Shown, notes), with Edit (`people: edit`) and
  Delete (`people: delete`; back to the list with `replaceUrl`, since the page is gone).
  `/people/new` (`people: create`) and `/people/:id/edit` (`people: edit`) are one form
  (`person-form.page.ts`, model in `person-form.ts`): a card per name in order, its move up, move
  down and remove in a pill on the card's top border; a move slides the cards to their new places
  and lights up the moved one (`injectReorderMotion()`, `src/app/ui/reorder`, for every ordered
  list of cards), keeps the focus on its button and tells screen readers the new place; each name needs a given name or a surname; a father's name
  (Bulgarian бащино име) goes with the given names (user decision: it then reads, sorts and
  searches right, and GEDCOM has no part for it either), as the field's hint says;
  sex is a radio per choice with Clear (`unknown`); notes with a counter. A save replaces the form
  in the history with the person's page. Record forms use the compact fields of the filters
  (`<dulo-input-field>`, `<dulo-select-field>`).
- Places (`features/places`, `/places` behind `places: view`): the list searches (`q`) and orders
  by name A to Z or Z to A, in the address (`places-query.ts`); each row has the type and the
  places it lies in, the nearest first, each named with its type in lower case so places of one
  name tell apart ("in municipality Габрово, county Габрово, country България", from `related`,
  `placeChain()` in `core/records/places.ts`, `RecordLabels.placeWithType()`; an other place
  without a kind has its name only). `/places/:id` shows the type, "Lies in" as links,
  the coordinates ("45.764° N, 4.8357° E", `RecordLabels.coordinates`), the places directly inside
  it (`GET /places?enclosedBy=`, with "New place inside" for `places: create`, which opens
  `/places/new?in={id}`) and the events at the place itself in date order
  (`GET /events?place=&sort=date`, for `events: view`). The form (`place-form.page.ts`, model in
  `place-form.ts`) has no default type; coordinates are both or neither, in range, with a decimal
  point or comma, and a pair pasted into either field ("45.764, 4.8357") fills both. "Lies in"
  is a `<dulo-record-picker>` that lists only places of the levels above the type (user decision,
  `canLieIn()` / `enclosingTypes()`: country › region › county › municipality › city, town,
  village, parish › address › building, cemetery, so Bulgaria's държава › област › община › град
  and a US country › state › county › city fit; "other place" has no level and fits anywhere),
  through `GET /places?type=`. Place types are built in, not configurable (user decision): units
  no type covers (a historical околия, a farm) are other places with their own "Kind of place"
  (`customType`), which `RecordLabels.placeType()` shows in place of the type. The place being edited is left out and the places inside it are greyed
  (the server refuses a loop); a type that no longer fits the chosen place is an error on the
  field. Deleting a place also unlinks the places inside it.
- Events (`features/events`, `/events` behind `events: view`): the list filters by a person (with
  the events of the families they are a partner in: server `?person=`), a place (that place
  only), a type, and sorts by date (undated last either way) or by when added, each both ways, all
  in the address (`events-query.ts`); person and place are record pickers, read by id when the
  address holds them. Each row has the date ("Date not known"), the type (a link to the event,
  carrying the list's query, `fromEventsList()`), whom it is about (`mainPeople()` in
  `core/records/events.ts`: the family's partners, else the main people, else everyone) and the
  place with the one it lies in. `/events/:id` shows the type as title and the date as subtitle,
  the date with the source's words, the place with the places it lies in, the family, the people
  (the family's partners first, "Partner, through the family", then everyone named with their
  role) and the description. The form (`event-form.page.ts`, model in `event-form.ts`) has no
  default type ("Something else" asks what happened), `<dulo-date-field>`, a place picker, a
  family picker only for the types a family can take part in (`FAMILY_EVENT_TYPES`: engagement,
  marriage, divorce, residence, emigration, immigration, something else; user decision, the
  server refuses the others from dulo-server#95; shown with an error while a saved event of
  another type has one, so it can be cleared), a card per person (as the names on a person's form: move up, move down and remove in
  a pill, `injectReorderMotion()`) with Person and Role side by side, and the description with a
  counter. A family stands for its partners (as GEDCOM's family events; user decision): picking
  one drops them from the people, and the people's pickers grey them ("Takes part through the
  family"), as they grey someone already in another card.
- Picking a record (`src/app/ui/record-picker`): `<dulo-record-picker [search] [(value)]>` is an
  ARIA combobox on a CDK connected overlay, fed by a `PickerSearch` (`text → { options, more }`),
  called when the list opens (records A to Z, before any typing) and `SEARCH_DELAY` after typing
  stops. Each option has the label and a detail line that tells records apart; one that can't be
  chosen is greyed with the reason (`disabled`). The focus stays in the field: arrow keys move
  past greyed options, Enter picks; Escape, Tab or a click outside close the list and keep the
  value, which changes only when an option is picked or cleared. `hint` and `error` go under it.
  As a list's filter, `filtering` marks it as the filters' `active` fields are. `RecordSearch`
  (`core/records/record-search.ts`) has the searches: people (the sex as the detail, user decision
  for now), places (type and where they lie) and families (by a partner's name, the relationship
  as the detail, with their `partners`).
- Dates (`src/app/ui/date-field`): `<dulo-date-field [(value)] [attempted]>` edits a
  `GenealogicalDate` as a `DateDraft` (`date-draft.ts`: every part as typed; `dateProblems`,
  `dateValue`, `dateDraftOf`, `sameDate`). "How exact" on its own row (the modifiers plus "Only
  as written", saved as `exact` without a start: the words are the date), then Year, Month and Day
  side by side, and for "between" the end's below them, laid out the same. Each part is a
  `<dulo-date-part>`: a field that takes typing with a list (ARIA combobox, "—" while empty, the
  chevron on the right as on selects). The month takes the start of its name or its number; the
  day lists the days of its month (leap years too); the year lists the years that start with the
  digits typed, newest first (18: 1899 down to 1800), and the end's none before the start's year,
  listing from it on opening. No year after this one, in the lists or the check (`latestYear()`,
  user decision: the events of a family tree have happened; the server takes up to 9999). The source's own words go in a field
  of their own. Problems with what is typed show at once, missing parts after a save was tried;
  under them "Shown as …" in the active language only (user decision).
- Users (`features/admin/users`): the list (`users.page.ts`, address model in `users-query.ts`)
  has a tab per status with the counts of the answer, and opens on Waiting when someone waits for
  approval, else on Active; a link to a user's page carries the list's query as history state
  (`fromUsersList()`), so its link back returns to the same list. `UserTotals` (root) holds the
  unfiltered counts (`GET /admin/users?limit=1`) for the navigation's count of users waiting
  (`waiting()`); the shell reads them again on every page change for users who may view the
  administration, and a page that changes a user's status calls `refresh()`. The user's page
  shows the first sign-in only when the server knows it, changes the status at once (disabling
  after a `ConfirmDialog`) and the access level with a Save. A user who waits for approval or is
  disabled can be deleted there (`administration: delete`, after a `ConfirmDialog`; active users
  are disabled first); the page then drops any unsaved level, refreshes `UserTotals` and goes back
  to the list it came from.
- Roles are only the built-in ones (user decision: a family tree needs no custom roles), shown as
  access levels from the fewest permissions to the most (`ACCESS_LEVELS` in
  `core/users/users.ts`, with `levelOf`, `userLevel`, `userName` and `providerName`: viewer,
  contributor, editor, admin), shown as a ladder
  (`<dulo-level-ladder>`, highest at the top, each level saying what it adds, the ones below the
  chosen one marked included). A user's level is the highest of their roles. Roles from the
  identity provider (`claimRoles`) come back at every sign-in, so its level is the lowest that can
  be picked, tagged "From the identity provider" (never the provider's name: "from Google" would
  read as if Google granted it); a higher one is assigned by hand (`manualRoles`), and other roles
  assigned by hand are kept.
  Only Administrator grants the administration, so every administrator may change everyone except
  themselves (status) and root. Lowering your own level below Administrator asks first.
- Your account (`features/account`, `/account` in the shell for every active user, opened from
  the user menu): read-only, from `CurrentUser`, which it asks again on opening (blurred until the
  answer comes, so a level an administrator just changed shows). It shows the level with all it
  allows, where it comes from (the identity provider's when it gives that level, else an
  administrator's), and for administrators a link to their page under `/admin/users/{id}`, which
  isn't reused for it. The shell blurs the user menu only while `/me` isn't known yet, not when
  it's asked again.
- Changes to versioned records (tree, users; later genealogy records) send
  `ifMatch(record.version)` (`src/app/core/api/if-match.ts`) as headers: the body's `version` is
  the ETag, so response headers aren't read. Show a failed save with
  `<dulo-problem-alert [error] (reload)>` (`src/app/ui/problem-alert`): on 412
  `concurrent-modification` it offers Reload, and the page then reads the record again and its
  form starts over from it. A form's buttons go in `<dulo-form-actions [error] (reload)>`
  (`src/app/ui/form-actions`), its last child, which also shows the failed save: while the end of
  a long form is out of sight, it sticks to the bottom of the window (then with more room around
  the buttons, and the fields blur and fade into it as they scroll in under it). Whether it
  sticks comes from its position, checked on every scroll and change of window or page size (an
  `IntersectionObserver` missed a form that grows past the window while its data loads). So Save
  is always at hand, and its error shows where Save was pressed. Keep the form's values in
  `linkedSignal`s of the loaded record, so a reload or the saved answer (`resource.set(saved)`)
  resets them.
- Unsaved changes (`src/app/core/unsaved/unsaved-changes.ts`): a page with a form calls
  `inject(UnsavedChanges).track(changed)` and its route gets
  `unsavedChangesGuard` in `canDeactivate`. Leaving it inside the app then asks in a `ConfirmDialog`
  (`src/app/ui/dialog`, CDK Dialog, focus on "Keep editing", hides the loading bar while open);
  leaving the app (reload, closing the tab) gets the browser's own question (`beforeunload`).
  Anything that leaves the app by itself asks with `confirmLeave()` first, as the shell's
  sign-out does: `AuthService.signOut()` clears the session before it leaves, so the browser's
  question would come too late.
- Current user (`src/app/core/auth/current-user.ts`): `CurrentUser` asks `GET /me` once per
  sign-in (the answer belongs to `AuthService.userId`) and shares it: `me()`, `name()`,
  `loading()`, and `can(feature, access)` to show or hide what the user can't use (the server
  still decides). App pages use it rather than asking `/me` again. Guard pages with
  `permissionGuard(feature, access)`, which leads home without the permission.
- Setup wizard (`src/app/features/setup`): one route per step (`/setup/<step>`, `SETUP_STEPS`
  in `setup.store.ts`), each wrapped in `<dulo-setup-step>` (form, Enter continues, focus on the
  `[data-autofocus]` field, Back/Continue, errors sent back by later steps). `SetupStore` holds
  the state in signals, mirrored to sessionStorage (`dulo.setup`) so it survives the sign-in
  redirects; `setupStepGuard` only opens a step when every earlier step is valid. The account
  (`injectSetupAccount()`) is read from `/me` once and kept in the store, which only uses it while
  its id is the current sign-in's (`AuthService.userId`, the access token's `sub`).
  On request, the review step shows the server's configuration (`GET /setup/config`) merged
  with the wizard's values (`merged-configuration.ts`; the `yaml` library loads only then).
  Each value's comment is read as a source chain (`default → file x → environment variable Y`,
  `→` or `->`); all but the last source render struck through, and values the wizard sets end
  in `this setup`.
- Loading states. The loading bar, `<dulo-loading-bar>` (in `app.html`), is for page changes
  only: a progress line from the left edge while `LoadingIndicator` (`src/app/core/loading`)
  counts a navigation from `NavigationStart` to its end, cancel, error or skip
  (`provideLoadingIndicator()`); requests made by guards and resolvers fall inside that time. It
  appears after `--duration-fast`, so quick changes never show it, grows towards 90% in one long
  CSS transition (`--duration-loading`, `--ease-loading`), fills the width when done and fades
  out; its left end never moves. `hide()` keeps it out of sight while something covers the page:
  the setup intro does, and so does `provideLoadingIndicator()` until the first page has opened.
  Data a page loads after it has opened (e.g. `/me` for a name) doesn't touch the bar: mark the
  element with the `duloLoading` directive (`src/app/ui/loading`), which blurs it, runs a wave
  over it (`--duration-wave`) and sets `aria-busy` while loading; put placeholder text in it meanwhile (`placeholder.*` keys) so the
  blur has a shape. Submissions use `action()` and its busy button instead.
- Buttons and forms that do something (submit, sign in or out) run it through `action()`
  (`src/app/ui/action/action.ts`) and disable the button with its `busy()`: a second click or
  Enter is ignored until it has finished. `leavesPage: true` keeps it busy after a redirect, until
  the browser shows the page again from its back/forward cache. Setup steps pass theirs as
  `[action]` to `<dulo-setup-step>`.
- Grid layouts that hold long unbreakable content (YAML, ids) use `minmax(0, 1fr)` columns, or
  the content widens the page.
- American English in code and in `en.json`.
- Branches: `feat/`, `fix/`, `chore/`; PRs close their issue with `Closes #n`.
