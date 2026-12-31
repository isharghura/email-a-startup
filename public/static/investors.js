// Investors people know by name. A startup is only tagged with one its own pages say backed it.
const I = (id, re) => ({ id, re });

export const INVESTORS = [
  I("Y Combinator", /\bY ?Combinator\b|\bYC\b/), I("a16z", /\ba16z\b|\bAndreessen[ -]Horowitz\b/i), I("Sequoia", /\bSequoia\b/),
  I("Founders Fund", /\bFounders Fund\b/), I("Accel", /\bAccel\b/), I("Benchmark", /\bBenchmark\b/), I("Greylock", /\bGreylock\b/),
  I("Lightspeed", /\bLightspeed\b/), I("Kleiner Perkins", /\bKleiner Perkins\b/), I("Index Ventures", /\bIndex(?: Ventures)?\b/),
  I("General Catalyst", /\bGeneral Catalyst\b/), I("Khosla Ventures", /\bKhosla\b/), I("Thrive Capital", /\bThrive(?: Capital)?\b/),
  I("First Round", /\bFirst Round\b/), I("Bessemer", /\bBessemer\b|\bBVP\b/), I("Felicis", /\bFelicis\b/), I("GV", /\bGV\b|\bGoogle Ventures\b/),
  I("NVIDIA", /\bNVIDIA\b|\bNVentures\b/i), I("NEA", /\bNEA\b|\bNew Enterprise Associates\b/), I("Spark Capital", /\bSpark Capital\b/), I("Redpoint", /\bRedpoint\b/),
  I("Menlo Ventures", /\bMenlo(?: Ventures)?\b(?! Park)/), I("CRV", /\bCRV\b/), I("8VC", /\b8VC\b/), I("Lux Capital", /\bLux(?: Capital)?\b/),
  I("Coatue", /\bCoatue\b/), I("ICONIQ", /\bICONIQ\b/i), I("Insight Partners", /\bInsight Partners\b/), I("Conviction", /\bConviction(?: Partners)?\b/),
  I("Union Square Ventures", /\bUnion Square Ventures\b|\bUSV\b/), I("Ribbit Capital", /\bRibbit\b/), I("Craft Ventures", /\bCraft Ventures\b/),
  I("Bain Capital Ventures", /\bBain Capital Ventures\b|\bBCV\b/), I("Founder Collective", /\bFounder Collective\b/), I("Initialized", /\bInitialized\b/),
];
