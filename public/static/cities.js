// Shared by the page and the collector. Order is the order shown in the picker.
export const CITIES = [
  { id: "sf", label: "San Francisco", re: /San Francisco|\bSF\b|Bay Area|Palo Alto|Mountain View|San Mateo|Menlo Park|Redwood City|Sunnyvale|Berkeley, CA|Oakland, CA|San Jose, CA/i },
  { id: "nyc", label: "New York", re: /New York|\bNYC\b|Brooklyn|Manhattan/i },
  { id: "remote", label: "Remote", re: /\bremote\b/i },
  { id: "la", label: "Los Angeles", re: /Los Angeles|Santa Monica|El Segundo|\bLA, CA\b/i },
  { id: "bos", label: "Boston", re: /Boston|Cambridge, MA/i },
  { id: "sea", label: "Seattle", re: /Seattle|Bellevue, WA/i },
  { id: "aus", label: "Austin", re: /Austin, T|\bAustin\b/i },
  { id: "tor", label: "Toronto", re: /Toronto|Waterloo, ON/i },
  { id: "lon", label: "London", re: /London(?!,? ON)/i },
];

export const citiesIn = (text) => CITIES.filter((c) => c.re.test(text)).map((c) => c.id);
