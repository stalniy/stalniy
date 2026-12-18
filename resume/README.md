# Resume

The source resume is [`resume.yaml`](resume.yaml). Run these commands from the `resume/` directory with Node.js 24:

```sh
npm ci
```

`npm run build:resume` generates `resume.html`, `resume.md`, and `resume.json`. The build fetches a pinned JD matching skill from GitHub for the interactive HTML page, so it needs network access.

## Environment variables

| Variable | Values | Default | Effect |
| --- | --- | --- | --- |
| `RESUME_KEYWORDS` | Pipe-separated keyword expressions | Unset (no keyword filtering) | Selects work and projects by keyword. A `:N` or `;N` suffix limits matching highlights per entry to `N`; `!keyword` excludes matching entries and highlights. Spaces and underscores in keywords are treated like hyphens. |
| `RESUME_INCLUDE_WORK_SKILLS` | Pipe-separated skills, such as `GraphQL\|PHP` | Unset | Also includes work entries with any matching value in their `skills` list, even beyond the four keyword matches. Matching is exact, case-insensitive, and treats spaces and underscores like hyphens. Highlights still follow `RESUME_KEYWORDS`; explicit keyword exclusions take precedence. Has no effect without a keyword filter. |
| `RESUME_INCLUDE_PROJECTS` | `true`, `false`, or a non-negative integer | `true` | Includes all projects, omits them, or keeps at most the specified number after keyword filtering. |
| `RESUME_HIDE_EMAIL` | `true` or any other value | Unset (email shown) | `true` removes the email address from HTML, Markdown, JSON, and PDF. |
| `EXCLUDE_NETWORK_PROFILES` | Space-separated profile names, such as `masterCV Medium` | Unset (all profiles shown) | Omits those links from the HTML and PDF header. Excluding `masterCV` also hides the complete career history link after Experience. It does not remove profiles from Markdown or JSON. Names must match the `network` values in `resume.yaml`. |

The publish workflow sets `RESUME_HIDE_EMAIL=true` and `EXCLUDE_NETWORK_PROFILES=masterCV` for the public site. Set variables on a local command to make a different version. The complete career history link after Experience is shown only when `RESUME_KEYWORDS` applies a keyword filter and `masterCV` is not excluded.

### Keyword tags and exclusions

Add keywords to work entries, projects, or individual highlights in `resume.yaml`. A keyword beginning with `@`, such as `@personal`, is an internal tag: it does not appear as a button in the HTML keyword toolbar, but it can still be used in `RESUME_KEYWORDS`. It remains in generated `resume.json`.

Prefix a keyword with `!` in `RESUME_KEYWORDS` to exclude entries tagged with it and individual highlights tagged with it. The match is exact after normalizing spaces and underscores to hyphens, so use `!@personal` to exclude `@personal`; `!personal` does not match that tag. Exclusions can stand alone or be combined with inclusion keywords. For example:

```sh
RESUME_KEYWORDS='!@personal' npm run build:resume
RESUME_KEYWORDS='product-engineering|!@personal' npm run render
```

These commands omit projects tagged `@personal` from the generated resume. An excluded highlight is removed without using up a `:N` highlight limit. Once any keyword filter is set, the generated resume keeps the four most recent matching work entries, plus any additional entries selected by `RESUME_INCLUDE_WORK_SKILLS`.

To also include roles using GraphQL or PHP, even when none of their highlights match:

```sh
RESUME_KEYWORDS='security|leadership:2' RESUME_INCLUDE_WORK_SKILLS='GraphQL|PHP' npm run build:resume
```

All included roles remain in chronological order, newest first. A role with no matching highlights keeps its role details and skills with an empty highlight list. Use the skill labels from each work entry in `resume.yaml` (for example, `ts-js`); skill aliases are not expanded.

## Generate a version with email

**HTML:**

```sh
RESUME_HIDE_EMAIL=false npm run build:resume
```

Open `resume.html`. This command also updates `resume.md` and `resume.json` with the email from `resume.yaml`.

**PDF:** Run the render script with Google Chrome installed:

```sh
RESUME_HIDE_EMAIL=false npm run render
```

The result is `resume.pdf`. `npm run render` first runs `build:resume`, then prints the generated `resume.html` using headless Chrome and its print styles. Text remains selectable and links remain clickable. JavaScript is disabled during printing.
The render script uses the installed Google Chrome. To use another Chrome installation, set `PUPPETEER_EXECUTABLE_PATH` to its executable path. In environments that require Chrome's sandbox to be disabled, set `RESUME_PUPPETEER_NO_SANDBOX=1`.

For a tailored version, prefix either command with filters, for example:

```sh
RESUME_KEYWORDS='security|leadership:2' RESUME_INCLUDE_PROJECTS=2 RESUME_HIDE_EMAIL=false npm run render
```
