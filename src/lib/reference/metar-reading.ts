/**
 * Reads a decoded METAR aloud, in the phraseology of DECEA's ICA 105-12
 * (Fraseologia VOLMET, 2014), and explains each group in plain Portuguese.
 *
 * Only what the ICA prescribes is spoken. A group it has no phrase for (the
 * NOSIG trend, an altimeter in inches, remarks) is explained but left out of
 * the reading, with the reason.
 */
import type {
  CloudAmount,
  Compass,
  MetarGroup,
  WeatherDescriptor,
  WeatherPhenomenon,
} from "@/lib/ops/metar-decode";
import type { Lang } from "./lang";

export interface MetarRow {
  /** The group, or groups, this row reads. */
  raw: string;
  /** What kind of information it is, in Portuguese. */
  label: string;
  /** The information in plain Portuguese. */
  meaning: string;
  /** The ICA 105-12 phrase, or null when the group is not spoken. */
  spoken: string | null;
  /** Why it is not spoken, when it is not. */
  note?: string;
  trend: boolean;
  unknown?: boolean;
}

// ICA 105-12, 2.5.
const PT_DIGIT = ["ZERO", "UNO", "DOIS", "TRÊS", "QUATRO", "CINCO", "MEIA", "SETE", "OITO", "NOVE"];
const EN_DIGIT = ["ZERO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE"];
/** Thousands are said as cardinals ("cinco mil metros"), not digit by digit. */
const PT_CARDINAL = ["", "", "DOIS", "TRÊS", "QUATRO", "CINCO", "SEIS", "SETE", "OITO", "NOVE"];

const digits = (value: string, lang: Lang) =>
  [...value].map((d) => (lang === "pt" ? PT_DIGIT : EN_DIGIT)[Number(d)]).join(" ");

/** English drops leading zeros where Portuguese keeps them ("SEVEN KNOTS"). */
const bare = (value: string) => digits(String(Number(value)), "en");

/** Visibility and RVR distances: ICA 105-12, 2.8. */
function distance(value: string, lang: Lang): string {
  const meters = Number(value);
  if (lang === "pt") {
    if (meters >= 1000 && meters % 1000 === 0) {
      const thousands = meters / 1000;
      return `${thousands === 1 ? "MIL" : `${PT_CARDINAL[thousands]} MIL`} METROS`;
    }
    return `${digits(value, "pt")} METROS`;
  }
  if (meters % 100 !== 0) return `${bare(value)} METERS`;
  if (meters < 1000) return `${EN_DIGIT[meters / 100]} HUNDRED METERS`;
  if (meters >= 5000 && meters % 1000 === 0) return `${EN_DIGIT[meters / 1000]} KILOMETERS`;
  const hundreds = (meters % 1000) / 100;
  return `${EN_DIGIT[Math.floor(meters / 1000)]} THOUSAND${hundreds ? ` ${EN_DIGIT[hundreds]} HUNDRED` : ""} METERS`;
}

function visibility(value: string, lang: Lang): string {
  if (value === "0000") return lang === "pt" ? "MENOR QUE CINCO ZERO METROS" : "BELOW FIVE ZERO METERS";
  if (value === "9999") return lang === "pt" ? "UNO ZERO MIL METROS OU MAIS" : "ONE ZERO KILOMETERS OR MORE";
  return distance(value, lang);
}

/** Cloud heights: ICA 105-12, 2.7. `value` is in hundreds of feet. */
function height(value: string, lang: Lang): string {
  if (lang === "pt") return digits(value, "pt");
  const hundreds = Number(value);
  const parts: string[] = [];
  if (hundreds >= 10) parts.push(`${bare(String(Math.floor(hundreds / 10)))} THOUSAND`);
  if (hundreds % 10) parts.push(`${EN_DIGIT[hundreds % 10]} HUNDRED`);
  return `${parts.length ? parts.join(" ") : "ZERO"} FEET`;
}

const runway = (ident: string, lang: Lang) => {
  const side = {
    L: ["ESQUERDA", "LEFT"],
    C: ["CENTRO", "CENTER"],
    R: ["DIREITA", "RIGHT"],
  }[ident[2] as "L" | "C" | "R"];
  return `${digits(ident.slice(0, 2), lang)}${side ? ` ${side[lang === "pt" ? 0 : 1]}` : ""}`;
};

const COMPASS: Record<Compass, [string, string, string]> = {
  N: ["NORTE", "NORTH", "norte"],
  NE: ["NORDESTE", "NORTHEAST", "nordeste"],
  E: ["ESTE", "EAST", "leste"],
  SE: ["SUDESTE", "SOUTHEAST", "sudeste"],
  S: ["SUL", "SOUTH", "sul"],
  SW: ["SUDOESTE", "SOUTHWEST", "sudoeste"],
  W: ["OESTE", "WEST", "oeste"],
  NW: ["NOROESTE", "NORTHWEST", "noroeste"],
};

// ICA 105-12, 3.2.7.4. Gender decides the agreement of LEVE/MODERADO/FORTE.
const PHENOMENON: Record<WeatherPhenomenon, { pt: string; en: string; feminine: boolean; plain: string }> = {
  BR: { pt: "NÉVOA ÚMIDA", en: "MIST", feminine: true, plain: "névoa úmida" },
  DS: { pt: "TEMPESTADE DE POEIRA", en: "DUSTSTORM", feminine: true, plain: "tempestade de poeira" },
  DU: { pt: "POEIRA", en: "DUST", feminine: true, plain: "poeira" },
  DZ: { pt: "CHUVISCO", en: "DRIZZLE", feminine: false, plain: "chuvisco" },
  FC: { pt: "NUVEM FUNIL", en: "FUNNEL CLOUD", feminine: true, plain: "nuvem funil" },
  FG: { pt: "NEVOEIRO", en: "FOG", feminine: false, plain: "nevoeiro" },
  FU: { pt: "FUMAÇA", en: "SMOKE", feminine: true, plain: "fumaça" },
  GR: { pt: "GRANIZO", en: "HAIL", feminine: false, plain: "granizo" },
  GS: { pt: "GRANIZO PEQUENO", en: "SMALL HAIL", feminine: false, plain: "granizo pequeno" },
  HZ: { pt: "NÉVOA SECA", en: "HAZE", feminine: true, plain: "névoa seca" },
  PL: { pt: "PELOTAS DE GELO", en: "ICE PELLETS", feminine: true, plain: "pelotas de gelo" },
  PO: { pt: "POEIRA OU AREIA EM REDEMOINHOS", en: "DUST WHIRLS", feminine: true, plain: "redemoinhos de poeira ou areia" },
  RA: { pt: "CHUVA", en: "RAIN", feminine: true, plain: "chuva" },
  SA: { pt: "AREIA", en: "SAND", feminine: true, plain: "areia" },
  SG: { pt: "GRÃOS DE NEVE", en: "SNOW GRAINS", feminine: false, plain: "grãos de neve" },
  SN: { pt: "NEVE", en: "SNOW", feminine: true, plain: "neve" },
  SQ: { pt: "TEMPESTADES", en: "SQUALL", feminine: true, plain: "rajadas de vento (squall)" },
  SS: { pt: "TEMPESTADE DE AREIA", en: "SANDSTORM", feminine: true, plain: "tempestade de areia" },
  VA: { pt: "CINZAS VULCÂNICAS", en: "VOLCANIC ASH", feminine: true, plain: "cinzas vulcânicas" },
};

const PRECIPITATION = new Set<WeatherPhenomenon>(["DZ", "RA", "SN", "SG", "PL", "GR", "GS"]);

const DESCRIPTOR_PLAIN: Record<WeatherDescriptor, string> = {
  MI: "baixo",
  BC: "em bancos",
  PR: "parcial",
  DR: "flutuante (abaixo de 2 m)",
  BL: "soprada (a 2 m ou mais)",
  SH: "em pancadas",
  TS: "com trovoada",
  FZ: "congelante",
};

type Weather = Extract<MetarGroup, { kind: "weather" }>;

/** ICA 105-12, 3.2.7 and 3.2.11.1. */
function weather(group: Weather, lang: Lang): string {
  const { descriptor, phenomena, intensity, vicinity, recent } = group;
  const several = phenomena.length > 1;

  // The ICA gives an intensity to precipitation, to dust and sand storms and
  // to blowing phenomena ("RA: CHUVA MODERADA"), and none to fog, mist and
  // the like, to drifting snow or sand, to anything in the vicinity or to
  // recent weather.
  const graded =
    !vicinity &&
    !recent &&
    descriptor !== "DR" &&
    (descriptor === "BL" || phenomena.some((p) => PRECIPITATION.has(p) || p === "DS" || p === "SS"));

  if (lang === "pt") {
    const names = phenomena.map((p) => PHENOMENON[p].pt).join(" E ");
    let phrase =
      descriptor === "MI" ? `${names} BAIXO`
      : descriptor === "BC" ? `BANCOS DE ${names}`
      : descriptor === "PR" ? `${names} PARCIAL`
      : descriptor === "DR" ? `${names} FLUTUANTE`
      : descriptor === "BL" ? `${names} SOPRADA`
      : descriptor === "SH" ? (names ? `PANCADAS DE ${names}` : "PANCADAS")
      : descriptor === "TS" ? (names ? `TROVOADA COM ${names}` : "TROVOADA")
      : descriptor === "FZ" ? `${names} CONGELANTE`
      : names;

    if (intensity === "+" && phenomena.includes("FC")) phrase += " BEM-DESENVOLVIDO";
    else if (graded) {
      const feminine = phenomena.every((p) => PHENOMENON[p].feminine);
      const plural = several ? "S" : "";
      phrase +=
        intensity === "-" ? ` LEVE${plural}`
        : intensity === "+" ? ` FORTE${plural}`
        : ` MODERAD${feminine ? "A" : "O"}${plural}`;
    }
    if (vicinity) phrase += " NA VIZINHANÇA";
    if (recent) phrase += several || phenomena.includes("VA") ? " RECENTES" : " RECENTE";
    return phrase;
  }

  const names = phenomena.map((p) => PHENOMENON[p].en).join(" AND ");
  const grade =
    intensity === "+" && phenomena.includes("FC") ? "WELL-DEVELOPED "
    : !graded ? ""
    : intensity === "-" ? "LIGHT "
    : intensity === "+" ? "HEAVY "
    : "MODERATE ";
  let phrase =
    descriptor === "MI" ? `SHALLOW ${names}`
    : descriptor === "BC" ? `${names} PATCHES`
    : descriptor === "PR" ? `AERODROME PARTIALLY COVERED BY ${names}`
    : descriptor === "DR" ? `LOW DRIFTING ${names}`
    : descriptor === "BL" ? `${grade}BLOWING ${names}`
    : descriptor === "SH" ? (names ? `${grade}${names} SHOWERS` : "SHOWERS")
    : descriptor === "TS" ? (names ? `THUNDERSTORM WITH ${grade}${names}` : "THUNDERSTORM")
    : descriptor === "FZ" ? `${grade}FREEZING ${names}`
    : `${grade}${names}`;
  if (vicinity) phrase += " IN VICINITY";
  if (recent) phrase = `RECENT WEATHER ${phrase}`;
  return phrase;
}

function weatherPlain(group: Weather): string {
  const names = group.phenomena.map((p) => PHENOMENON[p].plain).join(" e ");
  const parts = [
    names || (group.descriptor === "TS" ? "trovoada" : "pancadas"),
    group.descriptor && names ? DESCRIPTOR_PLAIN[group.descriptor] : null,
    group.intensity === "-" ? "intensidade leve" : group.intensity === "+" ? "intensidade forte" : null,
    group.vicinity ? "na vizinhança do aeródromo (8 a 16 km)" : null,
    group.recent ? "na última hora, não mais no momento da observação" : null,
  ];
  const text = parts.filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const AMOUNT: Record<CloudAmount, { pt: string; en: string; plain: string }> = {
  FEW: { pt: "POUCAS NUVENS", en: "FEW", plain: "poucas nuvens (1 a 2 oitavos)" },
  SCT: { pt: "ESPARSO", en: "SCATTERED", plain: "nuvens esparsas (3 a 4 oitavos)" },
  BKN: { pt: "NUBLADO", en: "BROKEN", plain: "nublado (5 a 7 oitavos)" },
  OVC: { pt: "ENCOBERTO", en: "OVERCAST", plain: "encoberto (8 oitavos)" },
};

const feet = (hundreds: string) => `${(Number(hundreds) * 100).toLocaleString("pt-BR")} ft`;
const t = (lang: Lang, pt: string, en: string) => (lang === "pt" ? pt : en);
const NOT_IN_ICA = "A ICA 105-12 não traz fraseologia para este grupo.";

/**
 * One row per group, in the order of the report. `stationName` gives the name
 * an aerodrome is called by ("GALEÃO"); without one the indicator is kept.
 */
export function readMetar(
  groups: MetarGroup[],
  lang: Lang,
  stationName: (icao: string) => string | null = () => null
): MetarRow[] {
  const rows: MetarRow[] = [];
  let rvrSaid = false;
  let cloudSaid = false;

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const add = (row: Omit<MetarRow, "raw" | "trend"> & { raw?: string }) =>
      rows.push({ raw: group.raw, trend: group.trend, ...row });

    switch (group.kind) {
      case "type":
        add({
          label: "Tipo",
          meaning: group.report === "METAR" ? "Observação regular de aeródromo" : "Observação especial, fora do horário regular",
          spoken: lang === "pt" ? group.report : group.report === "METAR" ? "WEATHER REPORT" : "SPECIAL WEATHER REPORT",
        });
        break;

      case "cor":
        add({ label: "Correção", meaning: "Corrige uma observação anterior", spoken: null, note: "A ICA 105-12 manda não transmitir COR." });
        break;

      case "station": {
        const name = stationName(group.icao);
        add({
          label: "Aeródromo",
          meaning: name ? `${name} (${group.icao})` : group.icao,
          spoken: (name ?? group.icao).toUpperCase(),
        });
        break;
      }

      case "time":
        add({
          label: "Dia e hora",
          meaning: `Dia ${group.day}, ${group.hour}:${group.minute} UTC`,
          spoken: digits(group.hour + group.minute, lang),
          note: "O dia não é transmitido, só a hora.",
        });
        break;

      case "auto":
        add({ label: "Automática", meaning: "Observação feita por estação automática, sem observador", spoken: t(lang, "AUTOMÁTICA", "AUTOMATIC") });
        break;

      case "nil":
        add({ label: "Ausente", meaning: "Observação não disponível", spoken: t(lang, "AUSENTE", "NIL REPORT") });
        break;

      case "wind": {
        const unit = group.unit === "KT" ? t(lang, "NÓS", "KNOTS") : t(lang, "METROS POR SEGUNDO", "METERS PER SECOND");
        const unitPlain = group.unit === "KT" ? "kt" : "m/s";
        const speed = (value: string) => (lang === "pt" ? digits(value, "pt") : bare(value));
        let spoken: string;
        let meaning: string;

        if (group.direction === null && group.speed === null) {
          spoken = t(lang, "VENTO AUSENTE", "WIND NOT AVAILABLE");
          meaning = "Vento não disponível";
        } else if (group.speed !== null && Number(group.speed) === 0 && group.direction === "000") {
          spoken = t(lang, "VENTO CALMO", "WIND CALM");
          meaning = "Vento calmo";
        } else {
          const from =
            group.direction === "VRB" ? t(lang, "VARIÁVEL", "VARIABLE")
            : group.direction === null ? t(lang, "DIREÇÃO AUSENTE", "DIRECTION NOT AVAILABLE")
            : `${digits(group.direction, lang)} ${t(lang, "GRAUS", "DEGREES")}`;
          const force =
            group.speed === null ? t(lang, "VELOCIDADE AUSENTE", "SPEED NOT AVAILABLE") : `${speed(group.speed)} ${unit}`;
          spoken = `${t(lang, "VENTO", "WIND")} ${from} ${force}`;
          if (group.gust) {
            spoken += group.gustAbove
              ? t(lang, ` RAJADAS ACIMA DE ${speed(group.gust)} ${unit}`, ` GUSTING TO ABOVE ${speed(group.gust)} ${unit}`)
              : t(lang, ` RAJADAS DE ${speed(group.gust)} ${unit}`, ` GUSTING TO ${speed(group.gust)} ${unit}`);
          }
          meaning =
            (group.direction === "VRB" ? "Direção variável"
              : group.direction === null ? "Direção não disponível"
              : `De ${group.direction}° (verdadeiro)`) +
            (group.speed === null ? ", velocidade não disponível" : `, ${Number(group.speed)} ${unitPlain}`) +
            (group.gust ? `, rajadas ${group.gustAbove ? "acima de" : "de"} ${Number(group.gust)} ${unitPlain}` : "");
        }
        add({ label: "Vento", meaning, spoken });
        break;
      }

      case "windVariation":
        add({
          label: "Variação do vento",
          meaning: `Direção variando entre ${group.from}° e ${group.to}°`,
          spoken: t(
            lang,
            `VARIANDO ENTRE ${digits(group.from, "pt")} E ${digits(group.to, "pt")} GRAUS`,
            `VARYING BETWEEN ${digits(group.from, "en")} AND ${digits(group.to, "en")} DEGREES`
          ),
        });
        break;

      case "cavok":
        add({
          label: "CAVOK",
          meaning: "Visibilidade de 10 km ou mais, nenhuma nuvem abaixo de 5.000 ft (ou da MSA mais alta), sem CB nem TCU e sem tempo significativo",
          spoken: t(lang, "CAVOK", "KAV-OH-KAY"),
        });
        break;

      case "visibility":
        add({
          label: "Visibilidade",
          meaning:
            group.meters === null ? "Não disponível"
            : group.meters === "9999" ? "10 km ou mais"
            : group.meters === "0000" ? "Menor que 50 m"
            : `${Number(group.meters).toLocaleString("pt-BR")} m` + (group.ndv ? " (sem variação direcional detectada)" : ""),
          spoken:
            group.meters === null
              ? t(lang, "VISIBILIDADE AUSENTE", "VISIBILITY NOT AVAILABLE")
              : `${t(lang, "VISIBILIDADE", "VISIBILITY")} ${visibility(group.meters, lang)}`,
        });
        break;

      case "minimumVisibility": {
        const [pt, en, plain] = COMPASS[group.direction];
        add({
          label: "Visibilidade mínima",
          meaning: `${Number(group.meters).toLocaleString("pt-BR")} m no setor ${plain}`,
          spoken: t(
            lang,
            `VISIBILIDADE MÍNIMA ${visibility(group.meters, "pt")} ${pt}`,
            `MINIMUM VISIBILITY ${visibility(group.meters, "en")} TO ${en}`
          ),
        });
        break;
      }

      case "rvr": {
        const whole = Number(group.meters) >= 1000 && Number(group.meters) % 1000 === 0;
        const range =
          group.bound === "M" ? t(lang, `MENOR QUE ${digits(group.meters, "pt")} METROS`, `BELOW ${bare(group.meters)} METERS`)
          : group.bound === "P"
            ? t(
                lang,
                `MAIOR QUE ${distance(group.meters, "pt")}`,
                // The ICA's own example gives whole thousands in kilometres here.
                `ABOVE ${whole ? `${EN_DIGIT[Number(group.meters) / 1000]} KILOMETERS` : distance(group.meters, "en")}`
              )
            : distance(group.meters, lang);
        const tendency =
          group.tendency === "U" ? t(lang, " TENDÊNCIA AUMENTANDO", " UPWARD TENDENCY")
          : group.tendency === "D" ? t(lang, " TENDÊNCIA DIMINUINDO", " DOWNWARD TENDENCY")
          : group.tendency === "N" ? t(lang, " SEM TENDÊNCIA", " NO DISTINCT TENDENCY")
          : "";
        const lead = rvrSaid ? "" : t(lang, "RVR ", "RUNWAY VISUAL RANGE ");
        rvrSaid = true;
        add({
          label: "Alcance visual na pista",
          meaning:
            `Pista ${group.runway}: ${group.bound === "M" ? "menor que " : group.bound === "P" ? "maior que " : ""}` +
            `${Number(group.meters).toLocaleString("pt-BR")} m` +
            (group.tendency === "U" ? ", aumentando" : group.tendency === "D" ? ", diminuindo" : group.tendency === "N" ? ", sem tendência" : ""),
          spoken: `${lead}${t(lang, "PISTA", "RUNWAY")} ${runway(group.runway, lang)} ${range}${tendency}`,
        });
        break;
      }

      case "weather": {
        if (group.recent) {
          add({ label: "Tempo recente", meaning: weatherPlain(group), spoken: weather(group, lang) });
          break;
        }
        // Consecutive groups are read as one list: "A, B AND C".
        const run: Weather[] = [group];
        while (true) {
          const next = groups[i + 1];
          if (!next || next.kind !== "weather" || next.recent || next.trend !== group.trend) break;
          run.push(next);
          i++;
        }
        const phrases = run.map((g) => weather(g, lang));
        const and = t(lang, " E ", " AND ");
        add({
          raw: run.map((g) => g.raw).join(" "),
          label: group.trend ? "Tempo previsto" : "Tempo presente",
          meaning: run.map(weatherPlain).join("; "),
          spoken: phrases.length === 1 ? phrases[0] : `${phrases.slice(0, -1).join(", ")}${and}${phrases[phrases.length - 1]}`,
        });
        break;
      }

      case "cloud": {
        const kind = group.type === "CB" ? "CUMULUNIMBUS" : group.type === "TCU" ? t(lang, "GRANDE CUMULUS", "TOWERING CUMULUS") : null;
        let spoken: string;
        if (lang === "pt") {
          const amount =
            !kind ? AMOUNT[group.amount].pt
            : group.amount === "FEW" ? `POUCOS ${kind}`
            : `${kind} ${AMOUNT[group.amount].pt}`;
          spoken = `${amount} ${height(group.height, "pt")}`;
        } else {
          spoken = `${cloudSaid ? "" : "CLOUD "}${AMOUNT[group.amount].en}${kind ? ` ${kind}` : ""} ${height(group.height, "en")}`;
        }
        cloudSaid = true;
        add({
          label: "Nuvens",
          meaning:
            `${AMOUNT[group.amount].plain.charAt(0).toUpperCase()}${AMOUNT[group.amount].plain.slice(1)} a ${feet(group.height)}` +
            (group.type === "CB" ? ", cumulonimbus" : group.type === "TCU" ? ", cumulus congestus (TCU)" : ""),
          spoken,
        });
        break;
      }

      case "convectiveCloudMissing": {
        const name = group.type === "CB" ? "CUMULUNIMBUS" : t(lang, "GRANDE CUMULUS", "TOWERING CUMULUS");
        add({
          label: "Nuvens",
          meaning: `${group.type === "CB" ? "Cumulonimbus" : "Cumulus congestus (TCU)"} detectado, quantidade e altura não disponíveis`,
          spoken: t(lang, `NUVENS ${name} QUANTIDADE E ALTURA AUSENTES`, `${name} AMOUNT AND HEIGHT NOT AVAILABLE`),
        });
        break;
      }

      case "verticalVisibility":
        add({
          label: "Visibilidade vertical",
          meaning: group.height === null ? "Céu obscurecido, visibilidade vertical não disponível" : `Céu obscurecido, visibilidade vertical de ${feet(group.height)}`,
          spoken:
            group.height === null
              ? t(lang, "VISIBILIDADE VERTICAL AUSENTE", "VERTICAL VISIBILITY NOT AVAILABLE")
              : `${t(lang, "VISIBILIDADE VERTICAL", "VERTICAL VISIBILITY")} ${height(group.height, lang)}`,
        });
        break;

      case "noCloud":
        add({
          label: "Nuvens",
          meaning:
            group.code === "NSC"
              ? "Sem nuvens significativas: nada abaixo de 5.000 ft (ou da MSA mais alta), sem CB nem TCU"
              : "Nenhuma nuvem detectada pela estação automática",
          spoken:
            group.code === "NSC"
              ? t(lang, "SEM NUVENS SIGNIFICATIVAS", "NIL SIGNIFICANT CLOUD")
              : t(lang, "SEM NUVENS DETECTADAS", "NO CLOUDS DETECTED"),
        });
        break;

      case "temperature": {
        const say = (value: number | null) => {
          if (value === null) return t(lang, "AUSENTE", "NOT AVAILABLE");
          const magnitude = String(Math.abs(value));
          const sign = value < 0 ? t(lang, "NEGATIVO ", "MINUS ") : "";
          return sign + (lang === "pt" ? digits(magnitude.padStart(2, "0"), "pt") : bare(magnitude));
        };
        const plain = (value: number | null) => (value === null ? "não disponível" : `${value} °C`);
        add({
          label: "Temperatura",
          meaning: `Ar ${plain(group.temperature)}, ponto de orvalho ${plain(group.dewPoint)}`,
          spoken: t(
            lang,
            `TEMPERATURA ${say(group.temperature)} PONTO DE ORVALHO ${say(group.dewPoint)}`,
            `TEMPERATURE ${say(group.temperature)} DEW POINT ${say(group.dewPoint)}`
          ),
        });
        break;
      }

      case "qnh":
        add({
          label: "Ajuste do altímetro",
          meaning: group.hpa === null ? "QNH não disponível" : `QNH ${Number(group.hpa)} hPa`,
          spoken:
            group.hpa === null
              ? t(lang, "AJUSTE DO ALTÍMETRO AUSENTE", "ALTIMETER SETTING NOT AVAILABLE")
              : `QNH ${digits(group.hpa, lang)}` +
                // Below 1000 the ICA's example adds the unit, so the leading zero is not misheard.
                (Number(group.hpa) < 1000 ? t(lang, " HECTOPASCAIS", " HECTOPASCALS") : ""),
        });
        break;

      case "altimeter": {
        const inches = Number(group.inHg) / 100;
        add({
          label: "Ajuste do altímetro",
          meaning: `${inches.toFixed(2)} inHg (${Math.round(inches * 33.8639)} hPa)`,
          spoken: null,
          note: "Ajuste em polegadas não é usado no Brasil. " + NOT_IN_ICA,
        });
        break;
      }

      case "windShear":
        add({
          label: "Cortante do vento",
          meaning: group.runway ? `Cortante do vento na pista ${group.runway}` : "Cortante do vento em todas as pistas",
          spoken: group.runway
            ? `${t(lang, "CORTANTE DO VENTO PISTA", "WIND SHEAR RUNWAY")} ${runway(group.runway, lang)}`
            : t(lang, "CORTANTE DO VENTO EM TODAS AS PISTAS", "WIND SHEAR ALL RUNWAYS"),
        });
        break;

      case "trendIndicator":
        if (group.indicator === "NOSIG") {
          add({ label: "Tendência", meaning: "Sem mudança significativa prevista nas próximas 2 horas", spoken: null, note: NOT_IN_ICA });
        } else {
          add({
            label: "Tendência",
            meaning:
              group.indicator === "BECMG"
                ? "Mudança prevista nas próximas 2 horas, que permanece"
                : "Mudança temporária prevista nas próximas 2 horas (menos de 1 hora cada vez)",
            spoken:
              group.indicator === "BECMG" ? t(lang, "TORNANDO-SE", "BECOMING") : t(lang, "MUDANÇA TEMPORÁRIA", "TEMPORARY"),
          });
        }
        break;

      case "trendTime":
        add({
          label: "Horário da tendência",
          meaning: `${{ FM: "A partir de", TL: "Até", AT: "Às" }[group.indicator]} ${group.hour}:${group.minute} UTC`,
          spoken: null,
          note: "A ICA 105-12 só traz os horários no formato do TAF.",
        });
        break;

      case "remark":
        add({ label: "Observações", meaning: group.text || "(vazio)", spoken: null, note: "Informação complementar (RMK), não faz parte da leitura." });
        break;

      case "unknown":
        add({ label: "Não reconhecido", meaning: "Grupo fora do formato esperado", spoken: null, unknown: true });
        break;
    }
  }

  return rows;
}

/** The whole reading, in order, as one line. */
export function speakMetar(rows: MetarRow[]): string {
  return rows.flatMap((row) => (row.spoken ? [row.spoken] : [])).join(" ");
}
