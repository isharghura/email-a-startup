// Writes the first draft of an email. Nothing here can send one.

const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const sentence = (s = "") => { const t = s.trim(); return !t || /[.!?]$/.test(t) ? t : `${t}.`; };

export const BLANKS = {
  why: "[One specific thing about them that caught your eye]",
  who: "[Who you are, in a sentence]",
  proud: "[The project of yours closest to what they do]",
};

export function draft({ company, job, shared, me, to = "" }) {
  const skills = shared.slice(0, 3);
  const role = job?.title;
  const lines = [
    `Hi ${to || `${company} team`},`,
    sentence(me.why) || BLANKS.why,
    [sentence(me.who) || BLANKS.who, sentence(me.proud) || BLANKS.proud].join(" "),
    role && skills.length ? `Your ${role} post mentions ${list(skills)}, and I've worked with ${skills.length === 1 ? "that" : skills.length === 2 ? "both" : "all three"}.` : "",
    role ? "Could we talk for 15 minutes this week?" : "Are you hiring for this kind of work? If so, could we talk for 15 minutes this week?",
    [me.name, me.link].filter(Boolean).join("\n"),
  ];
  return {
    subject: role ? `${role} at ${company}` : `Working with ${company}`,
    body: lines.filter(Boolean).join("\n\n"),
  };
}

/** The one nudge worth sending, a few days after the first email. */
export const followUp = ({ company, job, me, to = "" }) => [
  `Hi ${to || `${company} team`},`,
  `Following up on my note about ${job ? `the ${job} role` : "working with you"}. I'm still keen. Is there a good time to talk this week?`,
  [me.name, me.link].filter(Boolean).join("\n"),
].filter(Boolean).join("\n\n");

export const unfinished = (body) => /\[[^\]\n]{8,}\]/.test(body);
export const words = (body) => body.split(/\s+/).filter(Boolean).length;

const q = encodeURIComponent;
export const gmailLink = (to, subject, body) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${q(to ?? "")}&su=${q(subject)}&body=${q(body)}`;
export const mailLink = (to, subject, body) => `mailto:${q(to ?? "").replace("%40", "@")}?subject=${q(subject)}&body=${q(body)}`;
