# Email a Startup

https://emailastartup.pages.dev

Lists funded startups, ranks them against a resume, and drafts an email to the ones worth writing to.

Resumes are parsed in the browser and never uploaded. There are no accounts. Saved startups, sent emails and form answers stay in the browser's local storage. The site has no way to send email: it opens a draft in Gmail or a mail app.

## Data

| Source | What it's used for |
| --- | --- |
| [yc-oss/api](https://github.com/yc-oss/api) | Active Y Combinator startups from the last 13 months |
| Hacker News "Who is hiring" | The two most recent threads |
| [LastRound AI's directory](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data/ats-directory) (CC BY 4.0) | About 9,900 companies and the public job board each one runs |
| [Common Crawl](https://commoncrawl.org) | Job boards the directory doesn't have |
| [AI Funding](https://aifunding.me/api-docs) | Funding rounds and investors of AI companies |
| `data/startups.json` | A backup list of about 130 startups and their job boards |
| SEC Form D | Raises of $500K or more by companies under five years old, last four months |
| Company careers pages, Ashby, Greenhouse, Lever | Open jobs |

A GitHub Action collects these daily with `scripts/refresh.ts` and posts them to `/api/ingest`. Each source is stored as one row in D1, with logos in their own table.

A second Action runs `scripts/scan.ts` every Sunday. It reads each board on Ashby, Greenhouse and Lever and keeps the companies whose job posts name an investor from `public/static/investors.js`. The daily job then reads only those boards. AI Funding is joined to them by web address, not by name, because names get reused.

Companies with more than 50 open jobs, or known to be at Series D or later or public, are left out (`src/boards.ts`).

Investors are shown when the company names them in its own job posts or careers page (`src/investors.ts`), or when AI Funding lists them in a round. Investor portfolio sites aren't read, since several forbid it. Logos are the icons from each company's own site.

New startups are found by the scan. To add one by hand, put its name, site and Ashby, Greenhouse or Lever board in `data/startups.json`. Check that the board belongs to the same company, since common names get reused.

`robots.txt` is respected, and Y Combinator's job pages are linked but not read.

## Who to write to

Founders' names come from a company's own about or team page, its job posts, or AI Funding (`src/people.ts`). When none are named, the page links to a LinkedIn search and takes a typed name.

An address a company posts on its own site or in a job post is always preferred: a founder's, or an inbox such as `founders@` or `jobs@`. Other staff addresses are ignored. Without one, the browser works out likely addresses from the founder's name and the company's domain, starting with `first@`. These are marked as guesses, never stored on the server, and left out when the domain has no mail server. There's no check that the mailbox exists. An address that bounces can be swapped for the next one from the Sent tab.

GitHub, LinkedIn and Gravatar aren't used to find addresses, since their terms forbid it for unsolicited email.

## Matching

`public/static/skills.js` has about 100 skills, each with a regex. The same list runs over job posts in the collector and over the resume in the browser. Skills that fewer startups mention count for more. The ranking is in `public/static/match.js`.

## Known gaps

- A skill missing from the list can't be matched.
- Startups whose jobs can't be read rank below the ones that can.
- Hacker News posts include some large private companies. Public ones are left out using the SEC's list.
- A startup that never names its investors, and isn't in AI Funding, isn't found.
- An older company with few open jobs can get in when its round isn't known.
- Founder names are missing for companies whose team page needs JavaScript to load.
- Scanned PDFs have no text to read, so the resume has to be pasted.

## Development

Needs Node 24.

```
npm install
npx wrangler d1 migrations apply justraisin --local
npm run dev
npm test
```

`npm run refresh -- yc vc hn --out private/feeds` collects to files without sending anything, and `npm run scan -- ashby --out private/feeds` does the same for the weekly scan.

`npm run deploy` tests, type-checks and deploys to Cloudflare Pages.

| Secret | Where | For |
| --- | --- | --- |
| `REFRESH_SECRET` | Pages and GitHub | Lets the daily job write data |
| `SEC_CONTACT` | GitHub | The contact email the SEC requires from automated tools |
