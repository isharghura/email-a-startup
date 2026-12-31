# Just Raisin

I was sending a lot of cold emails to startups and kept doing the same thing by hand: find one that just got funded, work out if I'd be any use to them, then write something that didn't sound like a template. So I made this.

You add your resume, pick a city, and it lists young startups that need what you know. Then it starts an email for you. It can't send anything. It opens a draft in your own mail and you take it from there.

Your resume is read in your browser and never uploaded. There are no accounts. What you've sent is saved on your own phone or laptop.

## Where the startups come from

- [A public copy](https://github.com/yc-oss/api) of Y Combinator's directory, for batches from about the last year
- The last two "Who is hiring" threads on Hacker News
- Form D filings, which US companies send the SEC when they raise money
- Each company's own careers page or job board, for what's open

## What's rough about it

- Matching is a list of about 100 skills and a lot of regex. If yours isn't in `public/static/skills.js`, it won't be found.
- Some startups only list jobs in places I don't read. They show up lower, with a link to check yourself.
- Hacker News posts come from companies of all sizes, so a few big ones get in.
- Most startups don't post an email address. I only show ones they put in a job post or on their careers page, and I don't guess.

## Running it

```
npm install
npm test
npx wrangler d1 migrations apply justraisin --local
npm run dev
npm run refresh -- yc hn --out private/feeds
```

`npm run deploy` runs the tests and puts it online. A GitHub job runs `npm run refresh` every morning. The SEC part needs a contact address in `SEC_CONTACT`, because the SEC asks every tool to say who runs it.
