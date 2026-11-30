import { useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { AlertCircle, CloudRain, Layers, Minus, Plus, RefreshCw, RotateCcw, Tractor } from "lucide-react";
import { CROP_FILTERS, LEVEL_COLORS, MAP_DISTRICTS, ZONE_COLORS } from "@/lib/cgMapData";
import { useI18n } from "@/lib/i18n";

const MAP_TOWNS = [
  { name: "Raipur", lng: 81.63, lat: 21.25 },
  { name: "Bhilai-Durg", lng: 81.33, lat: 21.2 },
  { name: "Bilaspur", lng: 82.14, lat: 22.08 },
  { name: "Dhamtari", lng: 81.55, lat: 20.71 },
  { name: "Jagdalpur", lng: 82.02, lat: 19.07 },
  { name: "Ambikapur", lng: 83.19, lat: 23.12 },
];

const slug = (name) =>
  String(name)
    .toLowerCase()
    .replace(/uttar bastar /i, "")
    .replace(/dakshin bastar /i, "")
    .replace(/kabeerdham/i, "kabirdham")
    .replace(/bametara/i, "bemetara")
    .replace(/janjgir champa/i, "janjgir")
    .replace(/baloda bazar/i, "balodabazar")
    .replace(/[^a-z]/g, "");

function getDistrictFill(props, layer, cropFilter) {
  if (layer === "zone") return ZONE_COLORS[props.zone] || ZONE_COLORS.plains;
  if (layer === "machines") {
    const m = Number(props.machines || 0);
    if (m >= 30) return "#14532D";
    if (m >= 15) return "#22C55E";
    return "#86EFAC";
  }
  if (layer === "rain") {
    if (props.rainfall === "high") return "#1E3A8A";
    if (props.rainfall === "medium") return "#3B82F6";
    return "#93C5FD";
  }
  if (cropFilter) {
    const hasCrop = String(props.crops || "").toLowerCase().includes(cropFilter.toLowerCase());
    if (!hasCrop) return "#E5E7EB";
  }
  return LEVEL_COLORS[props.cropLevel] || LEVEL_COLORS.medium;
}

export default function KrishiMap2D({ onSelect }) {
  const { t, lang } = useI18n();
  const wrapRef = useRef(null);
  const frameRef = useRef(null);
  const pointers = useRef(new Map());
  const dragRef = useRef(null);
  const pinchRef = useRef(null);

  const [inView, setInView] = useState(false);
  const [geo, setGeo] = useState(null);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [size, setSize] = useState({ w: 640, h: 440 });

  const [layer, setLayer] = useState("crop");
  const [cropFilter, setCropFilter] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [armed, setArmed] = useState(false);

  // Lazy-load when scrolled into view
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "160px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Fetch simplified 33-district GeoJSON
  useEffect(() => {
    if (!inView) return undefined;
    let cancelled = false;
    setError(false);
    fetch("/data/cg-districts.geojson")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setGeo(data);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [inView, retryKey]);

  // Re-fit projection on container resize
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const measure = () => {
      const w = el.clientWidth || 640;
      const h = el.clientHeight || 440;
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Wheel zoom only when map is clicked or Ctrl is held
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (!armed && !e.ctrlKey) return;
      e.preventDefault();
      setView((v) => {
        const k = Math.min(5, Math.max(1, v.k * (e.deltaY > 0 ? 0.88 : 1.14)));
        return { k, x: k > 1 ? v.x : 0, y: k > 1 ? v.y : 0 };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [armed]);

  const hiMap = useMemo(() => {
    const m = new Map();
    MAP_DISTRICTS.forEach((d) => m.set(d.id, d.hi));
    return m;
  }, []);

  const { features, towns } = useMemo(() => {
    if (!geo?.features?.length) return { features: [], towns: [] };
    const pad = 24;
    const w = Math.max(240, size.w);
    const h = Math.max(240, size.h);
    const projection = geoMercator().fitExtent([[pad, pad], [w - pad, h - pad]], geo);
    const pathGen = geoPath(projection);

    const list = geo.features.map((f) => {
      const name = f.properties?.district || "District";
      const id = slug(name);
      return {
        id,
        name,
        hi: hiMap.get(id) || name,
        props: f.properties || {},
        d: pathGen(f) || "",
      };
    });

    const projectedTowns = MAP_TOWNS.map((tw) => {
      const pt = projection([tw.lng, tw.lat]);
      return pt ? { ...tw, x: pt[0], y: pt[1] } : null;
    }).filter(Boolean);

    return { features: list, towns: projectedTowns };
  }, [geo, size.w, size.h, hiMap]);

  // Bring hovered or selected district to the front of SVG paint order
  const ordered = useMemo(() => {
    return [...features].sort((a, b) => {
      const score = (id) => (id === hoveredId ? 2 : id === selectedId ? 1 : 0);
      return score(a.id) - score(b.id);
    });
  }, [features, hoveredId, selectedId]);

  const hoveredItem = useMemo(() => features.find((f) => f.id === hoveredId) || null, [features, hoveredId]);
  const selectedItem = useMemo(() => features.find((f) => f.id === selectedId) || null, [features, selectedId]);

  const zoomBy = (factor) => {
    setView((v) => {
      const k = Math.min(5, Math.max(1, v.k * factor));
      return { k, x: k > 1 ? v.x : 0, y: k > 1 ? v.y : 0 };
    });
  };

  const resetView = () => {
    setView({ k: 1, x: 0, y: 0 });
    setSelectedId(null);
  };

  const onPointerDown = (e) => {
    setArmed(true);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [p1, p2] = Array.from(pointers.current.values());
      pinchRef.current = { dist: Math.hypot(p2.x - p1.x, p2.y - p1.y), k: view.k };
      dragRef.current = null;
    } else if (view.k > 1) {
      dragRef.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    }
  };

  const onPointerMove = (e) => {
    if (frameRef.current) {
      const rect = frameRef.current.getBoundingClientRect();
      setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    if (pointers.current.has(e.pointerId)) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointers.current.size === 2 && pinchRef.current) {
      const [p1, p2] = Array.from(pointers.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const k = Math.min(5, Math.max(1, pinchRef.current.k * (dist / (pinchRef.current.dist || 1))));
      setView((v) => ({ ...v, k }));
      return;
    }
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      setView((v) => ({ ...v, x: dragRef.current.vx + dx, y: dragRef.current.vy + dy }));
    }
  };

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
    dragRef.current = null;
  };

  const zoneLabel = (zone) => {
    if (zone === "bastar") return t("map.zoneBastar");
    if (zone === "hills") return t("map.zoneHills");
    return t("map.zonePlains");
  };

  const rainLabel = (rain) => {
    if (rain === "high") return t("map.rainHigh");
    if (rain === "medium") return t("map.rainMed");
    return t("map.rainLow");
  };

  const levelLabel = (lvl) => {
    if (lvl === "high") return t("home.high");
    if (lvl === "medium") return t("home.medium");
    return t("home.low");
  };

  const legendItems = useMemo(() => {
    if (layer === "zone") {
      return [
        [ZONE_COLORS.plains, t("map.zonePlains")],
        [ZONE_COLORS.bastar, t("map.zoneBastar")],
        [ZONE_COLORS.hills, t("map.zoneHills")],
      ];
    }
    if (layer === "machines") {
      return [
        ["#86EFAC", t("map.machinesLow")],
        ["#22C55E", t("map.machinesMed")],
        ["#14532D", t("map.machinesHigh")],
      ];
    }
    if (layer === "rain") {
      return [
        ["#93C5FD", t("map.rainLow")],
        ["#3B82F6", t("map.rainMed")],
        ["#1E3A8A", t("map.rainHigh")],
      ];
    }
    return [
      [LEVEL_COLORS.high, t("home.high")],
      [LEVEL_COLORS.medium, t("home.medium")],
      [LEVEL_COLORS.low, t("home.low")],
    ];
  }, [layer, t]);

  const totalMachines = useMemo(
    () => features.reduce((sum, f) => sum + Number(f.props.machines || 0), 0),
    [features]
  );

  const cx = size.w / 2;
  const cy = size.h / 2;

  return (
    <div ref={wrapRef} className="grid gap-5 lg:grid-cols-[60%_40%]">
      {/* Left 60%: Flat 2D D3-geo SVG Map Card */}
      <div className="space-y-2">
        <div
          ref={frameRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onMouseLeave={() => {
            setHoveredId(null);
            dragRef.current = null;
          }}
          className="relative h-[320px] w-full overflow-hidden rounded-[16px] border border-forest/15 bg-[#FAF7EE] shadow-sm select-none sm:h-[clamp(360px,52vh,500px)]"
        >
          {/* Loading skeleton silhouette */}
          {!geo && !error && (
            <div className="flex h-full w-full items-center justify-center p-8">
              <div className="h-[80%] w-[46%] animate-pulse rounded-[36%] bg-forest/10" />
            </div>
          )}

          {/* Friendly error card inside map frame */}
          {error && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertCircle className="h-8 w-8 text-bastar" />
              <p className="text-sm font-bold text-forest">{t("map.loadErr")}</p>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-forest px-4 text-xs font-bold text-[#FDF6E3]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> {t("map.retry")}
              </button>
            </div>
          )}

          {/* D3-geo SVG Map */}
          {geo && !error && (
            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${size.w} ${size.h}`}
              role="img"
              aria-label={t("home.bhoomiTitle")}
              className="h-full w-full touch-none"
            >
              <defs>
                <filter id="cg-state-shadow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#1B431E" floodOpacity="0.16" />
                </filter>
              </defs>

              <g
                transform={`translate(${cx + view.x}, ${cy + view.y}) scale(${view.k}) translate(${-cx}, ${-cy})`}
                style={{ transition: dragRef.current ? "none" : "transform 280ms ease-out" }}
                filter="url(#cg-state-shadow)"
              >
                {ordered.map((f) => {
                  const isHover = hoveredId === f.id;
                  const isSel = selectedId === f.id;
                  const dimmed = hoveredId && !isHover && !isSel;
                  const fill = getDistrictFill(f.props, layer, cropFilter);
                  const displayName = lang === "en" ? f.name : f.hi;
                  return (
                    <path
                      key={f.id}
                      d={f.d}
                      fill={fill}
                      fillOpacity={dimmed ? 0.62 : 0.94}
                      stroke={isHover || isSel ? "#F59E0B" : "#FFFFFF"}
                      strokeWidth={(isHover || isSel ? 2.4 : 1.05) / Math.sqrt(view.k)}
                      tabIndex={0}
                      role="button"
                      aria-label={`${displayName} — ${f.props.crops || ""}`}
                      onMouseEnter={() => setHoveredId(f.id)}
                      onFocus={() => setHoveredId(f.id)}
                      onBlur={() => setHoveredId(null)}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedId(f.id);
                      }}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" || ev.key === " ") {
                          ev.preventDefault();
                          setSelectedId(f.id);
                        }
                      }}
                      style={{
                        cursor: "pointer",
                        transformBox: "fill-box",
                        transformOrigin: "center",
                        transform: isHover ? "scale(1.04) translateY(-1.5px)" : "scale(1)",
                        transition: "transform 200ms ease, fill 200ms ease, fill-opacity 200ms ease",
                      }}
                    />
                  );
                })}

                {/* Town labels shown when zoomed in */}
                {view.k >= 1.45 &&
                  towns.map((tw) => (
                    <g key={tw.name} className="pointer-events-none">
                      <circle
                        cx={tw.x}
                        cy={tw.y}
                        r={3.2 / view.k}
                        fill="#F59E0B"
                        stroke="#1B431E"
                        strokeWidth={1 / view.k}
                      />
                      <text
                        x={tw.x + 5 / view.k}
                        y={tw.y + 3 / view.k}
                        fontSize={10.5 / view.k}
                        fontWeight="700"
                        fill="#1B431E"
                        stroke="#FAF7EE"
                        strokeWidth={2.5 / view.k}
                        paintOrder="stroke"
                      >
                        {tw.name}
                      </text>
                    </g>
                  ))}
              </g>
            </svg>
          )}

          {/* Cursor-following hover tooltip */}
          {hoveredItem && (
            <div
              className="pointer-events-none absolute z-20 max-w-[230px] rounded-xl border border-gold/60 bg-white/95 px-3 py-2 text-[12px] text-forest shadow-lg backdrop-blur"
              style={{
                left: Math.min(Math.max(cursor.x + 14, 10), Math.max(10, size.w - 240)),
                top: Math.min(Math.max(cursor.y - 12, 10), Math.max(10, size.h - 110)),
              }}
            >
              <p className="font-extrabold leading-snug text-forest break-words">
                {lang === "en" ? hoveredItem.name : hoveredItem.hi}
              </p>
              <p className="mt-0.5 text-[11px] text-forest/75">{hoveredItem.props.crops}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-semibold text-forest/85">
                <span>{levelLabel(hoveredItem.props.cropLevel)}</span>
                <span>• {hoveredItem.props.machines} {t("home.machines")}</span>
                <span>• {zoneLabel(hoveredItem.props.zone)}</span>
              </div>
            </div>
          )}

          {/* Zoom & Reset controls */}
          <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => zoomBy(1.35)}
              aria-label="Zoom in"
              className="grid h-9 w-9 place-items-center rounded-lg border border-forest/15 bg-white/95 text-forest shadow-sm hover:bg-secondary"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(0.74)}
              aria-label="Zoom out"
              className="grid h-9 w-9 place-items-center rounded-lg border border-forest/15 bg-white/95 text-forest shadow-sm hover:bg-secondary"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset map view"
              className="grid h-9 w-9 place-items-center rounded-lg border border-forest/15 bg-white/95 text-forest shadow-sm hover:bg-secondary"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px] text-forest/65">
          <span>{t("map.sampleNote")}</span>
          <span>{t("map.tapHint")}</span>
        </div>
      </div>

      {/* Right 40%: Layer Switcher, Crop Chips, Legend, District Details & Quick Stats */}
      <div className="flex flex-col gap-3.5 rounded-[16px] border border-forest/12 bg-white p-4 shadow-sm">
        {/* Layer switcher segmented control */}
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-forest/65">
            <Layers className="h-3.5 w-3.5" /> {t("home.zoneLayer")}
          </p>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-secondary p-1 sm:grid-cols-4">
            {[
              ["crop", t("map.layerCrop")],
              ["zone", t("map.layerZone")],
              ["machines", t("map.layerMachines")],
              ["rain", t("map.layerRain")],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLayer(id)}
                className={`rounded-lg px-2 py-2 text-[12px] font-bold transition ${
                  layer === id ? "bg-forest text-[#FDF6E3] shadow-sm" : "text-forest/80 hover:bg-white/70"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Crop-type filter chips for Crop Area layer */}
        {layer === "crop" && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCropFilter(null)}
              className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold transition ${
                !cropFilter ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 bg-[#FAF7EE] text-forest/80"
              }`}
            >
              {t("map.allDistricts")}
            </button>
            {CROP_FILTERS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCropFilter((prev) => (prev === c ? null : c))}
                className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold transition ${
                  cropFilter === c ? "bg-gold text-forest" : "border border-forest/15 bg-[#FAF7EE] text-forest/80"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {/* Legend beside the map */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-[#FAF7EE] px-3 py-2 text-[12px] font-semibold text-forest">
          {legendItems.map(([color, label]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-black/10" style={{ backgroundColor: color }} />
              {label}
            </span>
          ))}
        </div>

        {/* Selected District Details Card */}
        {selectedItem ? (
          <div className="rounded-xl border border-gold/50 bg-[#FFFDF7] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-extrabold leading-snug text-forest">
                  {lang === "en" ? selectedItem.name : selectedItem.hi}
                </h3>
                <p className="text-[12px] font-semibold text-forest/70">{zoneLabel(selectedItem.props.zone)}</p>
              </div>
              <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-[11px] font-bold text-forest">
                {levelLabel(selectedItem.props.cropLevel)}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px] text-forest/85">
              <div className="rounded-lg bg-white px-2.5 py-1.5">
                <p className="text-[10.5px] font-bold uppercase text-forest/55">{t("home.cropArea")}</p>
                <p className="font-bold">{selectedItem.props.crops}</p>
              </div>
              <div className="rounded-lg bg-white px-2.5 py-1.5">
                <p className="text-[10.5px] font-bold uppercase text-forest/55">{t("map.layerRain")}</p>
                <p className="inline-flex items-center gap-1 font-bold">
                  <CloudRain className="h-3.5 w-3.5 text-blue-600" /> {rainLabel(selectedItem.props.rainfall)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelect?.(selectedItem.id)}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 text-[13px] font-extrabold text-[#FDF6E3] hover:bg-forest-mid"
            >
              <Tractor className="h-4 w-4 text-gold" />
              {t("map.viewMachines")} {lang === "en" ? selectedItem.name : selectedItem.hi}
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-forest/20 bg-[#FAF7EE]/60 p-3.5 text-[12.5px] text-forest/75">
            {t("map.selectHint")}
          </div>
        )}

        {/* Small stats list */}
        <div className="mt-auto grid grid-cols-3 gap-2 border-t border-forest/10 pt-3 text-center">
          <div className="rounded-lg bg-[#FAF7EE] py-2">
            <p className="font-display text-[20px] leading-none text-forest">{features.length || 33}</p>
            <p className="mt-1 text-[10.5px] font-bold uppercase text-forest/65">{t("common.district")}</p>
          </div>
          <div className="rounded-lg bg-[#FAF7EE] py-2">
            <p className="font-display text-[20px] leading-none text-forest">{totalMachines || 639}</p>
            <p className="mt-1 text-[10.5px] font-bold uppercase text-forest/65">{t("home.machines")}</p>
          </div>
          <div className="rounded-lg bg-[#FAF7EE] py-2">
            <p className="font-display text-[20px] leading-none text-forest">3</p>
            <p className="mt-1 text-[10.5px] font-bold uppercase text-forest/65">{t("map.layerZone")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
