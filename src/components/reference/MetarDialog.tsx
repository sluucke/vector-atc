"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CloudSun, X } from "lucide-react";
import Tooltip from "@/components/ui/Tooltip";
import { useAirportContext } from "@/providers/AirportContextProvider";
import { ceilingFeet, decodeMetar } from "@/lib/ops/metar-decode";
import { readMetar, speakMetar } from "@/lib/reference/metar-reading";
import { langStore, type Lang } from "@/lib/reference/lang";

interface Props {
  /** Indicator to the name each aerodrome is called by ("SBGL": "Galeão"). */
  stations: Record<string, string>;
  /** The aerodrome being worked, whose current report the panel opens on. */
  icao?: string;
  /** "header" sits with the other reference panels; "home" is the landing page's link. */
  variant?: "header" | "home";
}

export default function MetarDialog({ stations, icao, variant = "header" }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {variant === "header" ? (
        <Tooltip label="Ler um METAR por extenso, conforme a ICA 105-12">
          <button
            onClick={() => setOpen(true)}
            className="flex items-center gap-1.5 shrink-0 cursor-pointer px-2 py-1 rounded-md text-ink-dim hover:bg-hover hover:text-ink transition-colors duration-150"
          >
            <CloudSun className="size-3.5" />
            <span className="font-mono text-[10px]">METAR</span>
          </button>
        </Tooltip>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 cursor-pointer rounded-lg border border-line bg-panel/70 px-3 py-2 text-ink-dim hover:border-signal/50 hover:text-ink transition-colors duration-150"
        >
          <CloudSun className="size-4 text-signal" />
          <span className="text-xs font-medium">Leitor de METAR</span>
        </button>
      )}

      {open && <MetarSheet stations={stations} icao={icao} onClose={() => setOpen(false)} />}
    </>
  );
}

function MetarSheet({
  stations,
  icao,
  onClose,
}: Pick<Props, "stations" | "icao"> & { onClose: () => void }) {
  // Outside an aerodrome the context is the empty default: no current report.
  const { data } = useAirportContext();
  const current = (icao && data?.metar?.raw) || null;
  /** The group under the pointer, lit in the report, the reading and the list at once. */
  const [active, setActive] = useState<number | null>(null);
  const stored = useSyncExternalStore(langStore.subscribe, langStore.get, () => "pt" as Lang);
  const [lang, setLang] = useState<Lang>(stored);
  // Opens on this aerodrome's own report, so there is something to read at once.
  const [text, setText] = useState(current ?? "");

  // Escape has to work wherever focus landed, so it is bound to the document.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function choose(next: Lang) {
    setLang(next);
    langStore.set(next);
  }

  const { rows, reading, ceiling, unread } = useMemo(() => {
    const groups = decodeMetar(text);
    // The name the aerodrome is called by, as in the ICA's "SBGL: GALEÃO".
    const rows = readMetar(groups, lang, (code) => stations[code] ?? null);
    return {
      rows,
      reading: speakMetar(rows),
      ceiling: ceilingFeet(groups),
      unread: rows.filter((row) => row.unknown).length,
    };
  }, [text, lang, stations]);

  const hover = (i: number) => ({
    onMouseEnter: () => setActive(i),
    onMouseLeave: () => setActive(null),
  });

  const t = (pt: string, en: string) => (lang === "pt" ? pt : en);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-start justify-center sm:pt-[8vh] px-0 sm:px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl h-full sm:h-auto sm:max-h-[84vh] flex flex-col sm:rounded-xl bg-raised border border-line-strong shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-line">
          <CloudSun className="size-4 shrink-0 text-signal" />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">Leitor de METAR</p>
            <p className="font-mono text-[10px] text-ink-faint truncate">
              Cole um METAR ou SPECI · leitura conforme a ICA 105-12
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2 shrink-0">
            <div className="flex gap-0.5 p-0.5 rounded-lg bg-inset">
              {(
                [
                  ["pt", "PT-BR"],
                  ["en", "EN-US"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => choose(id)}
                  className={`cursor-pointer px-2 py-1 rounded-md font-mono text-[10px] font-medium transition-colors duration-150 ${
                    lang === id ? "bg-signal/15 text-signal" : "text-ink-faint hover:text-ink-dim"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={onClose}
              aria-label="Fechar"
              className="grid place-items-center size-7 cursor-pointer rounded-md text-ink-faint hover:bg-hover hover:text-ink transition-colors duration-150"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          <div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              autoFocus
              spellCheck={false}
              placeholder="METAR SBBR 031500Z 09008KT 9999 SCT035 28/17 Q1018"
              aria-label="METAR"
              className="w-full resize-y rounded-lg border border-line bg-inset px-3 py-2 font-mono text-[13px] uppercase leading-relaxed text-ink placeholder:normal-case placeholder:text-ink-faint focus:outline-none focus:border-signal/60"
            />
            <div className="mt-1.5 flex items-center gap-3 font-mono text-[10px] text-ink-faint">
              {current && current !== text.trim() && (
                <button onClick={() => setText(current)} className="cursor-pointer text-signal hover:underline">
                  Usar o METAR atual de {icao}
                </button>
              )}
              {text && (
                <button onClick={() => setText("")} className="cursor-pointer hover:text-ink-dim">
                  Limpar
                </button>
              )}
            </div>
          </div>

          {rows.length > 0 && (
            <>
              <section>
                <h3 className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Grupos</h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {rows.map((row, i) => (
                    <span
                      key={i}
                      {...hover(i)}
                      className={`rounded-md border px-2 py-1 font-mono text-[12px] transition-colors duration-100 ${
                        active === i
                          ? "border-signal bg-signal/15 text-signal"
                          : row.unknown
                            ? "border-warn/40 text-warn"
                            : row.spoken
                              ? "border-line bg-panel text-ink"
                              : "border-dashed border-line text-ink-faint"
                      }`}
                    >
                      {row.raw}
                    </span>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                  {t("Leitura por extenso", "Reading")}
                </h3>
                <p
                  aria-label={reading}
                  className="mt-1.5 flex flex-wrap gap-y-1.5 rounded-lg border border-line bg-panel px-2 py-2.5 font-mono text-[13px] leading-relaxed text-ink"
                >
                  {reading
                    ? rows.map(
                        (row, i) =>
                          row.spoken && (
                            <span
                              key={i}
                              {...hover(i)}
                              className={`border-l border-line-strong px-2 first:border-l-0 rounded-sm transition-colors duration-100 ${
                                active === i ? "bg-signal/15 text-signal" : ""
                              }`}
                            >
                              {row.spoken}
                            </span>
                          )
                      )
                    : "—"}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-ink-faint">
                  <span>
                    Teto:{" "}
                    <span className="text-ink-dim">
                      {ceiling === null ? "sem camada BKN/OVC" : `${ceiling.toLocaleString("pt-BR")} ft`}
                    </span>
                  </span>
                  {unread > 0 && (
                    <span className="text-warn">
                      {unread} grupo{unread > 1 ? "s" : ""} não reconhecido{unread > 1 ? "s" : ""}, fora da leitura
                    </span>
                  )}
                </div>
              </section>

              <section>
                <h3 className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Informações obtidas</h3>
                <ul className="mt-1.5 rounded-lg border border-line divide-y divide-line overflow-hidden">
                  {rows.map((row, i) => (
                    <li
                      key={i}
                      {...hover(i)}
                      className={`grid grid-cols-[7.5rem_1fr] sm:grid-cols-[9.5rem_1fr] gap-3 px-3 py-2 transition-colors duration-100 ${
                        active === i ? "bg-signal/10" : "bg-panel"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`font-mono text-[12px] break-words ${row.unknown ? "text-warn" : "text-signal"}`}>
                          {row.raw}
                        </p>
                        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wide text-ink-faint">
                          {row.trend && row.label !== "Tendência" ? `${row.label} · tendência` : row.label}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-ink leading-relaxed">{row.meaning}</p>
                        {row.spoken && (
                          <p className="mt-0.5 font-mono text-[11px] text-ink-dim leading-relaxed">{row.spoken}</p>
                        )}
                        {row.note && <p className="mt-0.5 text-[11px] text-ink-faint leading-relaxed">{row.note}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>

        <footer className="shrink-0 px-4 py-2 border-t border-line">
          <p className="font-mono text-[10px] text-ink-faint leading-relaxed">
            Fraseologia conforme a ICA 105-12 (Fraseologia VOLMET) do DECEA. Material de estudo para simulação — não
            usar para navegação real.
          </p>
        </footer>
      </div>
    </div>
  );
}
