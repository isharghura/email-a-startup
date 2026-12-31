// The one list of skills, used to read both resumes (in the browser) and job posts (in the
// collector). Short or everyday words are matched case-sensitively, or with a hint beside them.
const S = (id, re) => ({ id, re });

export const SKILLS = [
  S("Python", /\bpython\b/i), S("TypeScript", /\btypescript\b/i), S("JavaScript", /\bjavascript\b/i),
  S("Go", /\bgolang\b|\bGo(?=\s*[,/|)\n]|\s+(?:and|or)\s+(?:Rust|Python|Java|TypeScript|C\+\+)|\s+(?:services?|backend|microservices))/),
  S("Rust", /\bRust\b/), S("Java", /\bJava\b(?!\s*Script)/), S("Kotlin", /\bkotlin\b/i), S("Swift", /\bSwift(?:UI)?\b/),
  S("C++", /(?<!\w)c\+\+/i), S("C#", /(?<!\w)c#|\.NET\b/i), S("Ruby", /\bRuby\b|\bRails\b/), S("PHP", /\bPHP\b|\blaravel\b/i),
  S("Elixir", /\belixir\b/i), S("Scala", /\bScala\b/), S("SQL", /\bSQL\b/i),
  S("React", /\bReact(?:\.?js)?\b(?!\s+(?:to|quickly|fast)\b)(?!\s+Native)/), S("React Native", /\breact native\b/i), S("Next.js", /\bnext\.?js\b/i),
  S("Vue", /\bvue(?:\.?js)?\b/i), S("Svelte", /\bsvelte(?:kit)?\b/i), S("Node.js", /\bnode(?:\.?js)\b|\bNode\b/), S("Django", /\bdjango\b/i),
  S("FastAPI", /\bfastapi\b/i), S("Flask", /\bFlask\b/), S("GraphQL", /\bgraphql\b/i), S("Tailwind", /\btailwind/i),
  S("iOS", /\biOS\b/), S("Android", /\bandroid\b/i), S("Flutter", /\bflutter\b/i), S("Unity", /\bUnity\b(?!\s+(?:of|among))/), S("Godot", /\bgodot\b/i),
  S("WebSockets", /\bwebsockets?\b/i), S("WebRTC", /\bwebrtc\b/i),
  S("AWS", /\bAWS\b/), S("Google Cloud", /\bGCP\b|\bgoogle cloud\b/i), S("Azure", /\bazure\b/i), S("Cloudflare", /\bcloudflare\b/i), S("Vercel", /\bvercel\b/i),
  S("Docker", /\bdocker\b/i), S("Kubernetes", /\bkubernetes\b|\bk8s\b/i), S("Terraform", /\bterraform\b/i), S("CI/CD", /\bci\s*\/\s*cd\b|\bgithub actions\b/i),
  S("Linux", /\blinux\b/i), S("Observability", /\bobservability\b|\bgrafana\b|\bdatadog\b|\bprometheus\b|\bopentelemetry\b/i),
  S("Distributed systems", /\bdistributed systems?\b/i), S("Postgres", /\bpostgres(?:ql)?\b/i), S("MongoDB", /\bmongo(?:db)?\b/i), S("Redis", /\bredis\b/i),
  S("Kafka", /\bkafka\b/i), S("Snowflake", /\bSnowflake\b/), S("dbt", /\bdbt\b/), S("Spark", /\b(?:Apache |Py)Spark\b/), S("Airflow", /\bairflow\b/i),
  S("Data pipelines", /\bdata pipelines?\b|\bETL\b/i), S("Security", /\b(?:cyber|application |cloud |network |information )security\b|\bpenetration test/i),
  S("Machine learning", /\bmachine learning\b|\bML\b/), S("PyTorch", /\bpytorch\b/i), S("TensorFlow", /\btensorflow\b/i),
  S("LLMs", /\bLLMs?\b|\blarge language models?\b|\bGPT-?\d|\bOpenAI\b|\bAnthropic\b/i), S("AI agents", /\b(?:AI|LLM|coding|voice|autonomous) agents?\b|\bagentic\b|\bmulti-agent\b/i),
  S("Evals", /\b(?:LLM|model|AI|agent) evaluations?\b|\bevals?\b|\bbenchmark(?:s|ing)\b/i), S("RAG", /\bRAG\b|\bretrieval[- ]augmented\b/i),
  S("Vector search", /\bvector (?:search|databases?|stores?)\b|\bembeddings\b|\bpgvector\b|\bpinecone\b/i),
  S("Fine-tuning", /\bfine[- ]?tun(?:e|ed|ing)\b|\bRLHF\b|\bLoRA\b/i), S("Inference", /\b(?:model|LLM|GPU|low-latency) inference\b|\bvLLM\b|\binference (?:engine|server|infrastructure|platform)/i),
  S("Computer vision", /\bcomputer vision\b|\bopencv\b/i), S("Speech", /\bspeech[- ]to[- ]text\b|\btext[- ]to[- ]speech\b|\bspeech recognition\b|\bASR\b|\bWhisper\b/),
  S("NLP", /\bNLP\b|\bnatural language processing\b/i), S("Prompting", /\bprompt (?:engineering|design)\b/i),
  S("Robotics", /\brobot(?:s|ics)?\b|\bROS\s?2?\b/), S("Embedded", /\bembedded (?:systems?|software|c\b)|\bfirmware\b|\bmicrocontrollers?\b/i),
  S("Electronics", /\bPCB\b|\bFPGA\b|\bVerilog\b/), S("CAD", /\bCAD\b|\bsolidworks\b/i), S("GPU", /\bCUDA\b|\bGPUs?\b/),
  S("Simulation", /\bsimulat(?:ion|ions|or|ors)\b/i), S("Blockchain", /\bblockchain\b|\bsolidity\b|\bsmart contracts?\b/i),
  S("Developer tools", /\bdeveloper tool(?:s|ing)\b|\bdev ?tools\b|\bSDKs?\b/i), S("Open source", /\bopen[- ]sourced?\b/i), S("Games", /\bgam(?:e|ing) (?:dev|design|engine|studio)|\bvideo games?\b/i),
  S("Payments", /\bstripe\b|\bpayments\b/i), S("Fintech", /\bfintech\b|\btrading\b|\bquantitative finance\b/i), S("Healthcare", /\bhealth ?care\b|\bclinical\b|\bEHR\b|\bHIPAA\b/i),
  S("Biology", /\bbioinformatics\b|\bgenomics\b|\bmolecular biology\b/i), S("Education", /\bedtech\b|\btutoring\b/i),
  S("Figma", /\bfigma\b/i), S("Product design", /\bproduct design\b|\bUX\b|\bUI\/UX\b|\binteraction design\b/i), S("User research", /\buser (?:research|interviews)\b/i),
  S("Product management", /\bproduct manage(?:r|ment)\b|\broadmaps?\b/i), S("A/B testing", /\bA\/B test/i), S("Analytics", /\bposthog\b|\bmixpanel\b|\bamplitude\b|\bgoogle analytics\b|\btableau\b|\blooker\b|\bpower bi\b/i),
  S("Excel", /\bExcel\b/), S("Financial modeling", /\bfinancial model/i), S("Accounting", /\baccounting\b|\bbookkeeping\b/i),
  S("Sales", /\b(?:B2B|enterprise|outbound|SaaS) sales\b|\bcold (?:calling|outreach)\b|\bsales development\b|\bquota\b/i), S("CRM", /\bsalesforce\b|\bhubspot\b|\bCRM\b/i),
  S("SEO", /\bSEO\b/), S("Content", /\bcopywriting\b|\bcontent (?:marketing|strategy|creation)\b/i), S("Paid ads", /\bpaid (?:ads|social|media)\b|\bgoogle ads\b|\bmeta ads\b/i),
  S("Social media", /\bsocial media\b|\btiktok\b/i), S("Video editing", /\bvideo editing\b|\bpremiere pro\b/i), S("Customer support", /\bcustomer (?:support|success)\b/i),
  S("Recruiting", /\brecruiting\b|\btalent acquisition\b/i), S("Operations", /\b(?:business|supply chain|revenue) operations\b|\blogistics\b/i), S("Legal", /\bparalegal\b|\bcontract law\b|\blegal research\b/i),
];

export const skillsIn = (text) => SKILLS.filter((s) => s.re.test(text)).map((s) => s.id);

export const KINDS = [
  { id: "eng", label: "Engineering", re: /engineer|developer|programmer|technical staff|\bSWE\b|\bCTO\b|hacker|architect|full[- ]?stack|back[- ]?end|front[- ]?end|devops|\bSRE\b/i },
  { id: "ai", label: "AI and data", re: /\bAI\b|\bML\b|machine learning|data (?:scien|engineer|analy)|research(?:er)? (?:scien|engineer)|research scientist|\bresearcher\b|applied scien/i },
  { id: "design", label: "Design", re: /design(?!.*engineer)|\bUX\b|creative/i },
  { id: "product", label: "Product", re: /product (?:manager|lead|owner|operations)|\bPM\b|head of product/i },
  { id: "growth", label: "Sales and marketing", re: /sales|account (?:exec|manager)|growth|marketing|\bGTM\b|\bSDR\b|\bBDR\b|partnerships|community|content|brand|go-to-market|customer success/i },
  { id: "ops", label: "Operations", re: /operations|\bops\b|chief of staff|finance|accountant|recruit|talent|people|legal|counsel|office|support|founder'?s associate/i },
];

export const kindsOf = (title) => {
  const hits = KINDS.filter((k) => k.re.test(title)).map((k) => k.id);
  // "Sales engineer" and "design engineer" stay in both, but an untagged title is still shown under "Any".
  return hits;
};

export const SENIOR = /\b(senior|sr\.?|staff(?! accountant)|principal|head of|director|vp|lead|manager)\b/i;
export const EARLY = /\b(new grads?|recent grad\w*|early[- ]career|entry[- ]level|junior|intern(?:s|ship|ships)?|university)\b/i;
