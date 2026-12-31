export interface Startup {
  id: string;
  name: string;
  source: "yc" | "hn" | "vc";
  /** Page where the startup describes itself or its jobs. */
  link: string;
  website: string;
  text: string;
  cities: City[];
  /** YC batch, or the month of the Hacker News thread. */
  when: string;
  /** Months since the batch or thread, for ranking newer ones higher. */
  ageMonths: number;
  teamSize: number | null;
  hiring: boolean;
  /** Address the company itself put in its job post. Never guessed. */
  contact: string | null;
}

export type City = string;

/** One thing the person can do, and the words startups use for it. */
export interface Skill {
  label: string;
  weight: number;
  terms: string[];
}

export interface Ranked {
  startup: Startup;
  score: number;
  matched: string[];
}

/** What the public page gets. Job text is read for skills, then dropped. */
export interface Job {
  title: string;
  url: string;
  place: string;
  cities: City[];
  kinds: string[];
  skills: string[];
  early?: boolean;
  senior?: boolean;
  visa?: "no" | "yes" | null;
}

export interface Listing {
  id: string;
  name: string;
  source: "yc" | "hn" | "vc";
  link: string;
  website: string;
  what: string;
  cities: City[];
  when: string;
  age: number;
  team: number | null;
  hiring: boolean;
  /** Its last known round, such as "Series A". */
  funded: string | null;
  contact: string | null;
  visa: "no" | "yes" | null;
  /** Investors named by the company itself or by AI Funding. */
  investors: string[];
  /** Every open job, even ones cut from the list below. */
  open: number;
  logo: boolean;
  skills: string[];
  /** Founders the company names itself, or AI Funding lists. */
  founders?: string[];
  /** Set when the domain can't receive email, so there's no point working out an address. */
  noMail?: true;
  jobs: Job[];
}

export interface Raise {
  id: string;
  name: string;
  cities: City[];
  place: string;
  amount: number;
  date: string;
  field: string;
  people: string[];
  link: string;
}
