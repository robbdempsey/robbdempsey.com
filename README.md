# Personal Site

My personal site, deployed at [robbdempsey.com](https://robbdempsey.com/).

A dependency-free static site. All content lives in `data/career.json`; `build.mjs` (Node built-ins only) generates `out/`: pages, Markdown twins, `llms.txt`, `llms-full.txt`, `robots.txt`, `sitemap.xml` and JSON-LD.

```
node build.mjs            # writes ./out
node scripts/verify.mjs   # checks ./out: required files, SEO and agent files, internal links
```

The build fails if `data/career.json` contains `TODO`.

## Pipelines

- **PR check** (`pr-check.yaml`): on pull requests to `main`, builds and verifies. No deploy.
- **Dev deploy** (`deploy-dev.yml`): manual (Actions, "Deploy to DEV"); pick any branch.
- **Prod deploy** (`deploy-prod.yml`): on merge to `main`, rebuilds the merge commit and deploys after `prod` environment approval, then tags it `YYYYMMDD-<sha>` and creates a GitHub release.

Each GitHub environment (`dev`, `prod`) needs a `SITE_URL` variable for the post-deploy health check. The Node version lives in `.node-version`. Terms are in `GLOSSARY.md`.
