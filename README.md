# Personal Site

My personal site, deployed at [robbdempsey.com](https://robbdempsey.com/).

A dependency-free static site. All content lives in `data/career.json`; `build.mjs` (Node built-ins only) generates `out/`: pages, Markdown twins, `llms.txt`, `llms-full.txt`, `robots.txt`, `sitemap.xml` and JSON-LD.

```
node build.mjs     # writes ./out
```

The build fails if `data/career.json` contains `TODO`.
