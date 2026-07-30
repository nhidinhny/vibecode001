# Github Report Generator

A macOS/Web application that fetches GitHub issue data and generates two types of reports — project overview with progress and daily standup format.

Built with Node.js, Express, Electron, and Octokit (GitHub REST + GraphQL API).

---

## Quick Start (from source)

### Prerequisites

- Node.js 18+
- npm

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server
npm run dev
```

Open http://127.0.0.1:3001 in your browser.

### Usage

1. Create a GitHub Personal Access Token at https://github.com/settings/tokens
   - Prefer a fine-grained, read-only token
   - Grant access only to the repositories and Projects data you need
2. Enter your token and repository URL in the app
3. Click **Test Connection**
4. Select a GitHub Project
5. Use the dashboard to filter tickets and generate reports

### Credential security

- The app stores the token locally at `~/.github-report-generator/credentials.json`.
- The directory and file are created with owner-only permissions (`0700` and `0600`).
- The token is not included in reports or source packages, but it is stored as plain
  text on disk. Use a short-lived, least-privilege token and revoke it when it is no
  longer needed.
- Never commit credentials, `.env` files, generated reports containing private
  project data, or packaged archives to this repository.
- Before publishing a fork or generated report, confirm that its code, report
  formats, ticket data, and terminology are not covered by an employer agreement,
  client agreement, NDA, or other confidentiality requirement.

---

## Packaging

```bash
bash scripts/package.sh
```

Creates `github-report-generator.tgz` containing only tracked source files
(excluding local and development-only configuration). The packaging script also
checks file names and contents for common credential patterns. This is a safety
check, not a replacement for reviewing the staged Git changes before publishing.

---

## Project Structure

```
src/
  dev-server.js        Express server (API endpoints)
  main.js              Electron entry point
  preload.js           Electron preload (IPC bridge)
  renderer/            Frontend (HTML/CSS/JS)
    index.html
    app.js
    styles.css
  services/
    github.js          GitHub API wrapper (REST + GraphQL)
    report.js          Report generation logic
scripts/
  build-electron.sh    Electron packaging helper
  package.sh           Packaging script
test-logic.js          Report-generation smoke tests
```

---

## Reports

| Report | Description |
|---|---|
| **Report to Leaders** | Hierarchical task tree with progress %, target dates, overall status |
| **Report to PMO** | Daily standup format — today's progress + tomorrow's plan (Japanese) |

---

## License

MIT — see [LICENSE](LICENSE).

## Publishing checklist

Before making a fork or repository public:

```bash
git status --short
git diff --cached
npm test
npm run package -- github-report-generator /tmp/github-report-generator-public-check.tgz
```

Confirm that no local credentials, private ticket data, generated reports, or
package archives are staged.
