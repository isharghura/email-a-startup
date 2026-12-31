/** Paths a site's robots.txt asks every robot to leave alone. */
export function disallowed(robots: string): string[] {
  const out: string[] = [];
  let mine = false;
  let inAgents = false;
  for (const raw of robots.split("\n")) {
    const [key, ...rest] = raw.split("#")[0].split(":");
    const value = rest.join(":").trim();
    if (/^\s*user-agent\s*$/i.test(key)) {
      mine = inAgents ? mine || value === "*" : value === "*";
      inAgents = true;
    } else if (key.trim()) {
      inAgents = false;
      if (mine && /^\s*disallow\s*$/i.test(key) && value) out.push(value.replace(/\*.*$/, ""));
    }
  }
  return out;
}
