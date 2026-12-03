/**
 * Splits a METAR or SPECI into its groups (WMO FM 15 / FM 16, as used by
 * DECEA). Pure and offline: it reads the text the controller pasted and never
 * guesses. A group it does not recognise comes back as `unknown`, untouched.
 */

export type WeatherDescriptor = "MI" | "BC" | "PR" | "DR" | "BL" | "SH" | "TS" | "FZ";

export type WeatherPhenomenon =
  | "DZ" | "RA" | "SN" | "SG" | "PL" | "GR" | "GS"
  | "BR" | "FG" | "FU" | "VA" | "DU" | "SA" | "HZ"
  | "PO" | "SQ" | "FC" | "SS" | "DS";

export type CloudAmount = "FEW" | "SCT" | "BKN" | "OVC";
export type Compass = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

interface Base {
  /** The group exactly as written. */
  raw: string;
  /** True for groups after BECMG or TEMPO: a forecast, not the observation. */
  trend: boolean;
}

export type MetarGroup = Base &
  (
    | { kind: "type"; report: "METAR" | "SPECI" }
    | { kind: "cor" }
    | { kind: "station"; icao: string }
    | { kind: "time"; day: string; hour: string; minute: string }
    | { kind: "auto" }
    | { kind: "nil" }
    | {
        kind: "wind";
        /** Degrees true, "VRB", or null when the report omits it. */
        direction: string | null;
        /** Digits as written ("08"), or null when omitted. */
        speed: string | null;
        gust: string | null;
        /** "GP99": the gust is above the value given. */
        gustAbove: boolean;
        unit: "KT" | "MPS";
      }
    | { kind: "windVariation"; from: string; to: string }
    | { kind: "cavok" }
    | { kind: "visibility"; meters: string | null; ndv: boolean }
    | { kind: "minimumVisibility"; meters: string; direction: Compass }
    | {
        kind: "rvr";
        runway: string;
        meters: string;
        bound: "M" | "P" | null;
        tendency: "U" | "D" | "N" | null;
      }
    | {
        kind: "weather";
        intensity: "-" | "+" | null;
        vicinity: boolean;
        descriptor: WeatherDescriptor | null;
        phenomena: WeatherPhenomenon[];
        recent: boolean;
      }
    | {
        kind: "cloud";
        amount: CloudAmount;
        /** Hundreds of feet, as written ("035"). */
        height: string;
        type: "CB" | "TCU" | null;
      }
    | { kind: "convectiveCloudMissing"; type: "CB" | "TCU" }
    | { kind: "verticalVisibility"; height: string | null }
    | { kind: "noCloud"; code: "NSC" | "NCD" }
    | { kind: "temperature"; temperature: number | null; dewPoint: number | null }
    | { kind: "qnh"; hpa: string | null }
    | { kind: "altimeter"; inHg: string }
    | { kind: "windShear"; runway: string | null }
    | { kind: "trendIndicator"; indicator: "NOSIG" | "BECMG" | "TEMPO" }
    | { kind: "trendTime"; indicator: "FM" | "TL" | "AT"; hour: string; minute: string }
    | { kind: "remark"; text: string }
    | { kind: "unknown" }
  );

const WEATHER =
  /^(RE)?([+-]|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|PL|GR|GS|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS){0,3})$/;

const signed = (value: string): number | null =>
  value === "//" ? null : value.startsWith("M") ? -Number(value.slice(1)) : Number(value);

export function decodeMetar(text: string): MetarGroup[] {
  const tokens = text
    .toUpperCase()
    .replace(/=+\s*$/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const groups: MetarGroup[] = [];
  let trend = false;
  let station = false;
  let visibility = false;

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const push = (group: object, text = raw) =>
      groups.push({ raw: text, trend, ...group } as MetarGroup);
    let m: RegExpMatchArray | null;

    if (raw === "RMK") {
      const rest = tokens.slice(i).join(" ");
      push({ kind: "remark", text: tokens.slice(i + 1).join(" ") }, rest);
      break;
    }

    if (raw === "NOSIG" || raw === "BECMG" || raw === "TEMPO") {
      if (raw !== "NOSIG") {
        trend = true;
        visibility = false;
      }
      push({ kind: "trendIndicator", indicator: raw });
    } else if ((m = raw.match(/^(FM|TL|AT)(\d{2})(\d{2})$/)) && trend) {
      push({ kind: "trendTime", indicator: m[1], hour: m[2], minute: m[3] });
    } else if (raw === "METAR" || raw === "SPECI") {
      push({ kind: "type", report: raw });
    } else if (raw === "COR") {
      push({ kind: "cor" });
    } else if (raw === "AUTO") {
      push({ kind: "auto" });
    } else if (raw === "NIL") {
      push({ kind: "nil" });
    } else if (!station && /^[A-Z]{4}$/.test(raw) && /^\d{6}Z$/.test(tokens[i + 1] ?? "")) {
      station = true;
      push({ kind: "station", icao: raw });
    } else if ((m = raw.match(/^(\d{2})(\d{2})(\d{2})Z$/))) {
      push({ kind: "time", day: m[1], hour: m[2], minute: m[3] });
    } else if ((m = raw.match(/^(\d{3}|VRB|\/\/\/)(\d{2,3}|\/\/)(?:G(P)?(\d{2,3}))?(KT|MPS)$/))) {
      push({
        kind: "wind",
        direction: m[1] === "///" ? null : m[1],
        speed: m[2] === "//" ? null : m[2],
        gust: m[4] ?? null,
        gustAbove: Boolean(m[3]),
        unit: m[5],
      });
    } else if ((m = raw.match(/^(\d{3})V(\d{3})$/))) {
      push({ kind: "windVariation", from: m[1], to: m[2] });
    } else if (raw === "CAVOK") {
      push({ kind: "cavok" });
    } else if ((m = raw.match(/^(\d{4}|\/\/\/\/)(NDV)?$/)) && !visibility) {
      visibility = true;
      push({ kind: "visibility", meters: m[1] === "////" ? null : m[1], ndv: Boolean(m[2]) });
    } else if ((m = raw.match(/^(\d{4})(NE|NW|SE|SW|N|E|S|W)$/))) {
      push({ kind: "minimumVisibility", meters: m[1], direction: m[2] });
    } else if ((m = raw.match(/^R(\d{2}[LCR]?)\/([MP])?(\d{4})([UDN])?$/))) {
      push({ kind: "rvr", runway: m[1], bound: m[2] ?? null, meters: m[3], tendency: m[4] ?? null });
    } else if (raw === "WS" && tokens[i + 1] === "ALL" && tokens[i + 2] === "RWY") {
      push({ kind: "windShear", runway: null }, "WS ALL RWY");
      i += 2;
    } else if (raw === "WS" && (m = (tokens[i + 1] ?? "").match(/^R(\d{2}[LCR]?)$/))) {
      push({ kind: "windShear", runway: m[1] }, `WS ${tokens[i + 1]}`);
      i += 1;
    } else if ((m = raw.match(/^(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?$/))) {
      push({ kind: "cloud", amount: m[1], height: m[2], type: m[3] ?? null });
    } else if ((m = raw.match(/^\/{6}(CB|TCU)$/))) {
      push({ kind: "convectiveCloudMissing", type: m[1] });
    } else if ((m = raw.match(/^VV(\d{3}|\/\/\/)$/))) {
      push({ kind: "verticalVisibility", height: m[1] === "///" ? null : m[1] });
    } else if (raw === "NSC" || raw === "NCD") {
      push({ kind: "noCloud", code: raw });
    } else if ((m = raw.match(/^(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)$/))) {
      push({ kind: "temperature", temperature: signed(m[1]), dewPoint: signed(m[2]) });
    } else if ((m = raw.match(/^Q(\d{4}|\/\/\/\/)$/))) {
      push({ kind: "qnh", hpa: m[1] === "////" ? null : m[1] });
    } else if ((m = raw.match(/^A(\d{4})$/))) {
      push({ kind: "altimeter", inHg: m[1] });
    } else if ((m = raw.match(WEATHER)) && (m[3] || m[4])) {
      const descriptor = (m[3] ?? null) as WeatherDescriptor | null;
      const phenomena = (m[4].match(/../g) ?? []) as WeatherPhenomenon[];
      // A descriptor only stands alone as TS, or as SH in the vicinity.
      const alone = phenomena.length === 0;
      if (alone && !(descriptor === "TS" || (descriptor === "SH" && m[2] === "VC"))) {
        push({ kind: "unknown" });
      } else {
        push({
          kind: "weather",
          recent: Boolean(m[1]),
          intensity: m[2] === "+" || m[2] === "-" ? m[2] : null,
          vicinity: m[2] === "VC",
          descriptor,
          phenomena,
        });
      }
    } else {
      push({ kind: "unknown" });
    }
  }

  return groups;
}

/** Lowest BKN, OVC or vertical visibility of the observation, in feet. */
export function ceilingFeet(groups: MetarGroup[]): number | null {
  const heights = groups.flatMap((g) => {
    if (g.trend) return [];
    if (g.kind === "cloud" && (g.amount === "BKN" || g.amount === "OVC")) return [Number(g.height) * 100];
    if (g.kind === "verticalVisibility" && g.height !== null) return [Number(g.height) * 100];
    return [];
  });
  return heights.length > 0 ? Math.min(...heights) : null;
}
