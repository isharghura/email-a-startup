# Founders Keepers

https://founderskeepers.pages.dev

Lists recently funded startups, ranks them against a resume, and drafts an email to the ones worth writing to.

Resumes are parsed in the browser and never uploaded. There are no accounts. Saved startups, sent emails and form answers stay in the browser's local storage. The site has no way to send email: it opens a draft in Gmail or a mail app.

## Data

| Source | What it's used for |
| --- | --- |
| [yc-oss/api](https://github.com/yc-oss/api) | Active Y Combinator startups from the last 13 months |
| Hacker News "Who is hiring" | The two most recent threads |
| SEC Form D | Raises of $500K or more by companies under five years old, last four months |
| Company careers pages, Ashby, Greenhouse, Lever | Open jobs |

A GitHub Action collects these daily with `scripts/refresh.ts` and posts them to `/api/ingest`. Each source is stored as one row in D1.

`robots.txt` is respected, and Y Combinator's job pages are linked but not read. Email addresses only come from job posts and careers pages. None are guessed.

## Matching

`public/static/skills.js` has about 100 skills, each with a regex. The same list runs over job posts in the collector and over the resume in the browser. Skills that fewer startups mention count for more. The ranking is in `public/static/match.js`.

## Known gaps

- A skill missing from the list can't be matched.
- Startups whose jobs can't be read rank below the ones that can.
- Hacker News posts include some large companies.
- Scanned PDFs have no text to read, so the resume has to be pasted.

## Development

Needs Node 24.

```
npm install
npx wrangler d1 migrations apply justraisin --local
npm run dev
npm test
```

`npm run refresh -- yc hn --out private/feeds` collects to files without sending anything.

`npm run deploy` tests, type-checks and deploys to Cloudflare Pages.

| Secret | Where | For |
| --- | --- | --- |
| `REFRESH_SECRET` | Pages and GitHub | Lets the daily job write data |
| `SEC_CONTACT` | GitHub | The contact email the SEC requires from automated tools |
