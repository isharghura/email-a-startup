import { citiesIn } from "../public/static/cities.js";
import { plain } from "./sources.ts";
import type { Raise } from "./types.ts";

export interface Filing { name: string; cik: string; path: string }

const FUND = /\b(fund|funds|l\.?p\.?|l\.?l\.?c\.?|l\.?l\.?l\.?p\.?|spv|series|trust|partners|partnership|reit|holdings?|capital|ventures?|investors?|realty|properties|investments?|equity|acquisition|bancorp|bancshares|syndicate|opportunit(?:y|ies))\b/i;

/**
 * Form D filings in one of the SEC's daily lists. Each line is:
 * form type, company name, company number, date, file name, with two or more spaces between.
 * Names that are plainly funds, property or one-deal vehicles are dropped before anything is fetched.
 */
export function filingsIn(index: string): Filing[] {
  return index.split("\n").flatMap((line) => {
    const m = line.match(/^D\s{2,}(.+?)\s{2,}(\d+)\s+(\d{8}|\d{4}-\d\d-\d\d)\s+(edgar\/data\/\S+)/);
    return m && !FUND.test(m[1]) ? [{ name: m[1], cik: m[2], path: m[4] }] : [];
  });
}

/** edgar/data/123/0001234567-26-000001.txt keeps its data in a folder of the same number. */
export const xmlUrl = (f: Filing) => `https://www.sec.gov/Archives/${folder(f)}/primary_doc.xml`;
const folder = (f: Filing) => {
  const id = f.path.match(/([\d-]+)\.txt$/)?.[1] ?? "";
  return `edgar/data/${f.cik}/${id.replace(/-/g, "")}`;
};

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : "";
};
const value = (xml: string, name: string) => plain(tag(tag(xml, name) || "", "value") || tag(xml, name));

const FIELDS = /technology|computers|telecom|biotech|health|pharma|manufacturing|energy|environmental|business services|retailing|^other$/i;
const NOT = /insurance|oil|coal|real estate/i;
const MIN = 500_000;

const title = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(-])\w/g, (c) => c.toUpperCase()) : s);

/** One startup's raise, or null when the filing is a fund, an update, too small or not a young company. */
export function raiseFrom(xml: string, f: Filing, filed: string): Raise | null {
  if (!/<edgarSubmission[\s>]/.test(xml)) throw new Error(`${f.path} isn't a Form D file`);
  const issuer = tag(xml, "primaryIssuer");
  const address = tag(issuer, "issuerAddress");
  const field = plain(tag(xml, "industryGroupType"));
  const amount = Number(tag(xml, "totalAmountSold")) || 0;
  if (tag(xml, "isAmendment") === "true" || amount < MIN) return null;
  if (plain(tag(issuer, "entityType")) !== "Corporation" || !FIELDS.test(field) || NOT.test(field)) return null;
  if (!/<withinFiveYears>\s*true/.test(issuer)) return null;
  const place = [title(plain(tag(address, "city"))), plain(tag(address, "stateOrCountry")).replace(/.*\d.*/, "")].filter(Boolean).join(", ");
  const cities = citiesIn(place).filter((c) => c !== "remote");
  if (cities.length === 0) return null;
  // Filed names only, no home or office addresses or phone numbers.
  const people = [...xml.matchAll(/<relatedPersonInfo>([\s\S]*?)<\/relatedPersonInfo>/g)]
    .filter((m) => /Executive Officer/.test(m[1]))
    .map((m) => title(plain(`${tag(m[1], "firstName")} ${tag(m[1], "lastName")}`)))
    .slice(0, 2);
  const sale = tag(tag(xml, "dateOfFirstSale"), "value");
  return {
    id: f.path.match(/([\d-]+)\.txt$/)?.[1] ?? f.path,
    name: title(plain(tag(issuer, "entityName"))),
    cities,
    place,
    amount,
    date: /^\d{4}-\d\d-\d\d$/.test(sale) && sale <= filed ? sale : filed,
    field: field.replace(/^Other ?/, ""),
    people,
    link: `https://www.sec.gov/Archives/${folder(f)}/`,
  };
}
