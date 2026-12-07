# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
pnpm dlx sv@1.7.1 create --template minimal --types ts --add prettier eslint vitest="usages:unit,component" tailwindcss="plugins:typography,forms" devtools="plugins:rolldown,vite,vitest" drizzle="database:sqlite+sqlite:turso" mdsvex="plugins:anchors,code-blocks,external-links,figures,page-data,toc,callouts,citations,diagram,embeds,elements,emoji,link-check,numbering,references,steps,tabs" experimental="features:async,remoteFunctions" --install pnpm .
```

## Adding features

Add features to your project with `sv add`:

```sh
npx sv add
```

For example, to add Tailwind CSS:

```sh
npx sv add tailwindcss
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Authentication

Set `AUTH_SESSION_SECRET` in `.env` using the generator in `.env.example`, and apply the Drizzle
schema to your configured database before creating accounts.

Run these commands from a trusted terminal with database access:

```sh
pnpm user:manage create "John Smith"         # suggests jsmith
pnpm user:manage create "Jane Smith" janes   # administrator chooses a unique username
pnpm user:manage enroll <existing-user-uuid> jsmith
pnpm user:manage reset jsmith
pnpm user:manage disable jsmith
```

Creation, enrollment, and reset print a generated password. Share it privately with the account
holder. Resetting or disabling an account invalidates its existing sessions; resetting a disabled
account re-enables it. Users sign in at `/login`.

## Edit the handbook

Apply the database migrations before running this version. With your database settings in `.env`:

```sh
node --env-file-if-exists=.env node_modules/drizzle-kit/bin.cjs migrate
```

If `DATABASE_URL` and any required `DATABASE_AUTH_TOKEN` are already exported, use `pnpm db:migrate`.
The migrations add editor settings to the existing handbook and keep its entries visible.

After signing in, open **Edit handbook**. Edit pages in **Visual** or **Markdown** mode, then
use **Preview** to check the public rendering. Saving takes effect immediately. Some Markdown,
including handbook callouts, uses source mode if the visual editor cannot preserve it.

To make an image page, open a folder and choose **New page → Image**. Upload a still PNG,
JPEG, or WebP and provide alt text. Use **Keep original** for diagrams and fine print, or
**Compress image** to reduce the download size. The editor previews the file that will be
saved. You can replace it later without changing the page link. Published image pages are
included in the offline download.

On a folder's editor screen, set its sort order or use **Custom** to arrange pages and subfolders.
The editor home has its own sort order. Hidden entries stay in the editor; hiding a folder hides
everything inside it from readers, including from search and direct links.

## Install on your phone

Open the handbook on its deployed HTTPS URL:

- **iPhone (Safari):** Tap **Share → Add to Home Screen**, enable **Open as Web App** if
  shown, then tap **Add**.
- **Android (Chrome):** Tap **⋮ → Install app**. If the menu shows **Add to Home
  screen** instead, tap it and choose **Install** when prompted.

Launch **EFRT Handbook** from the Home Screen using the EFRT roundel icon. Open the
handbook online and wait for **Handbook ready offline** in the footer. You can then
reopen it, search titles, browse folders, and read published pages without a
connection, including pages you haven't visited yet. The saved copy refreshes during
later online visits. Editor sign-in, editing, and account actions require a
connection, as do external links and remotely hosted media.

## Building

To create a production version of your app:

```sh
npm run build
```

### Cloudflare Pages

Connect the repository to a **Pages** project and set the build command to `pnpm run build` and the
output directory to `.svelte-kit/cloudflare`. Use Node 24 and set `PNPM_VERSION` to `12.26.0`.

Set `DATABASE_URL` to your remote Turso/libSQL URL, and configure `DATABASE_AUTH_TOKEN` and
`AUTH_SESSION_SECRET` as Pages secrets. The editor's Argon2 password checks exceed the Workers Free
plan's 10 ms CPU budget; use the Workers Paid plan for editor sign-in.

Run `pnpm preview` after building to serve the Pages output locally with Wrangler. Local `file:`
SQLite databases are supported by `pnpm dev`.

#### Image storage

Create private R2 buckets `efrt-handbook-images` and `efrt-handbook-images-preview` before
deploying. Keep public access disabled. `wrangler.jsonc` binds each bucket as `HANDBOOK_IMAGES`
in its respective Pages environment. Use separate preview database credentials so preview edits
write both metadata and images to preview resources. Apply the Drizzle migrations to each
database before deploying.

For `pnpm dev` and `pnpm preview`, Wrangler emulates R2 locally with the configured binding;
no live bucket credentials are required. Use `pnpm dev` to develop with a local SQLite file.
