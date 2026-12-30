# baseveo-studio

Baseveo's React (Vite) dashboard: table editor, SQL editor, users, access policies and files. It goes through the gateway, never directly to the services: `/meta/v1` for the catalog and SQL, `/rest/v1` for rows, `/auth/v1/admin` for accounts, `/storage/v1` for files, `/functions/v1` for edge functions, always as `service_role`, through the server of its host, which holds the key: the image's own server in `server/`, the cloud API in the console.

Its project screens are also those of the cloud console: this repository publishes them as the `@baseveo/studio` package, which a host mounts with a transport (base URL and credentials), a location (path and navigation) and its own top bar and sidebar links. The image is the self-hosted host; the cloud console, in the private `baseveo-cloud`, is the other. Nothing cloud-only goes here.

## Commands

- `pnpm dev`: development server
- `pnpm check`: format, lint, type check, tests, the image's build and the package's build (`pnpm build:package`, into `dist-package/`), to run before handing in a change
- `pnpm test:browser` (`e2e/`, `.github/workflows/browser.yml`): Studio used in a browser on a disposable stack of published images, see the README. It knows Studio only by what is on screen; a change of a label it uses is made there too
- End-to-end (`.github/workflows/e2e.yml`): pull requests and manual runs use the shared source stack workflow pinned in this repository.
- CI (`.github/workflows/check.yml`, on every push to `main` and every pull request): `pnpm check`, `go vet` and `go test` of `server/`, and a build of the image that is then started and asked for `/` and `/healthz`
- Release (`.github/workflows/release.yml`, on a `vX.Y.Z` tag, the same as the services'): builds the image for amd64 and arm64 and pushes it to `ghcr.io/baseveo/baseveo-studio`, and publishes `@baseveo/studio` at the same version on the organization's GitHub Packages npm registry
- DCO (`.github/workflows/dco.yml`, on every pull request): fails if a commit is not signed off by its own author; rules in `CONTRIBUTING.md` of `Baseveo/.github`
- Security (`.github/workflows/security.yml`, on every push to `main`, every pull request and every Monday): `pnpm audit --prod`, gitleaks on the whole history and zizmor on the workflows, through the workflow shared in `Baseveo/.github` and pinned to one of its commits; false positives of gitleaks go in `.gitleaksignore`

## Structure

- `src/index.ts`: entry of the `@baseveo/studio` package; `vite.package.config.ts` and `tsconfig.package.json` build it. Its stylesheet is `src/styles.css`, every rule scoped to `.baseveo-studio`; `src/fonts.css` loads the fonts
- `src/studio`: the `Studio` component (sidebar and screen of the current route), its sidebar, and the question asked before leaving edits that are not saved (`useGuardedLocation.ts`)
- `src/home`: the home screen, with the values that connect an application (`connection.ts`), which the host gives, and its first requests (`snippets.ts`)
- `src/apidocs`: the project's API documentation: what the rest service describes, completed by the catalog (`description.ts`), the samples of each table and function (`examples.ts`, pure) and the pages that no schema changes (`guides.tsx`), whose samples follow the README of baseveo-js
- `src/snippets`: code to copy, and the quoting of names in JavaScript and in a shell
- `src/routing`: screens and their paths (`/`, `/tables/<schema>/<table>`, `/sql`, `/schema/<schema>`, `/users`, `/policies`, `/files`, `/realtime`, `/functions/<name>`), relative to the host's base path; a table's query holds its filters, sort and page
- `src/api`: HTTP client for the gateway (`client.ts`), the transport a host gives it (`transport.ts`) and zod schemas of the responses (`schemas.ts`). Studio does not use the `@baseveo/baseveo-js` SDK yet: it is not published on npm, and CI only has this repo.
- `src/app`: the self-hosted host, built into the image: settings read from `/api/config`, the same-origin transport, top bar, location from the browser's history
- `src/tables`: table list, grid and its rows (`useRows.ts` drops the answers that are no longer the current request's), filters, sort and page in the address and in the rest query (`rowQuery.ts`), row form, value conversions (`rowValues.ts`), the edits that wait to be saved (`changes.ts`, `useChanges.ts`), export (`rowExport.ts`), import (`csv.ts`, `rowImport.ts`), the forms that create and change tables (`TableCreate.tsx`, `TableStructure.tsx`), whose SQL always goes through `SqlReview.tsx`
- `src/database`: the SQL that Studio writes; `sql.ts` is the only place that quotes names, and the values of rows travel as parameters; `tableSql.ts` writes the changes of structure, where types, defaults and conditions are the user's own SQL; `selectSql.ts` reads the tables that the API does not expose
- `src/sql`: SQL editor, loaded when it is first opened; `CodeEditor.tsx` wraps CodeMirror in a shadow root, since the image's Content Security Policy refuses the `<style>` it adds outside of one; `tokens.ts` reads a script as Postgres does, `completion.ts` completes from the catalog, `tabs.ts` and `useOpenTabs.ts` keep the tabs in the browser, `useRuns.ts` runs them, `ScriptPanel.tsx`, `scriptTree.ts` and `useScriptSaving.ts` show and save the scripts kept in the project (calls in `src/api/savedScripts.ts`), `templates.ts` holds the templates; `resultExport.ts`, `chart.ts`, `planTree.ts` and `destructive.ts` are the logic behind a result's copies, charts and plans and behind the warning before destructive statements
- `src/users`: paginated account list (`UsersPage.tsx`), creation and invitation, and the panel of one account (`UserPanel.tsx`): emails, ban, second factors, metadata (`metadata.ts` works out the keys to send) and deletion. A new route of the auth service goes in `exactForwarded` of `server/proxy.go`, never the whole prefix
- `src/schema`: schema view; `schemaLayout.ts` places the tables and draws the references with fixed sizes, without measuring the page; `SchemaSelect.tsx` and `useTables.ts`, shared with `src/tables`, go from one schema to another
- `src/policies`: row level security and policies of the exposed schema; `policySql.ts` writes the statements, which run through `/meta/v1/query` in one transaction
- `src/realtime`: access to private channels, with the policies of `realtime.messages`; `channelPolicies.ts` writes their conditions
- `src/files`: buckets, a bucket's files by folder, uploads, the panel of a file with its preview and links. `bucketPolicies.ts` holds the policies of `storage.objects` seen from a bucket, shown by `src/policies/ServicePolicies.tsx`. `folderTree.ts` finds folders in names, `useFolder.ts` reads a folder, `useFiles.ts` a page of a search; both drop the answers of former requests
- `src/functions`: edge functions, one panel per tab; `sourceFiles.ts` says which ones Studio may deploy, with the same rule as the CLI's `internal/functions/source.go`; their calls are in `src/api/functions.ts`
- `src/test-support`: fake `fetch`, the test API client, test tables, and how a test types in the SQL editor (`editor.ts`)
- `server/`: Go server of the published image (`Dockerfile`): serves `dist/` with security headers, `/healthz` and `/readyz`, and `index.html` at every screen address; standard library only, so it needs no `vendor/`

## Rules not to break

- The `service_role` key never reaches the browser: the image's server adds it to the routes it forwards, and only to those (`forwardedPrefixes` in `server/proxy.go`). That server refuses cross-site requests and unknown host names, since it asks for no password.
- A project screen works the same in both hosts: it depends on no cloud-only service, and it saves nothing about the project outside the project's database, except per-browser state in `localStorage`.
- Only the schema that the API exposes is edited. The others are read through `/meta/v1/query` (`src/tables/privateRows.ts`), in a read-only transaction, and showing them never exposes them: no change of the rest service's configuration, of privileges or of policies.
- A row is edited or deleted by its primary key only; without a primary key, the table is read-only.
- A deletion (row, user, file, bucket, saved script) asks for confirmation. A change of structure shows its SQL first, and asks for the table's name when it deletes or converts values.
- What a function wrote or answered is shown as text, never as HTML, and the server gives its answers a `sandbox` policy. The value of a secret is never in the state of a component.
- The interface is in English.

## Conventions

- Code organized by domain in `src/<domain>/` (components, types and tests together).
- `strict`, never `any` or `@ts-ignore`, `as const` and `satisfies` for literal data.
- Vitest + Testing Library tests next to the components, querying by accessible role.
