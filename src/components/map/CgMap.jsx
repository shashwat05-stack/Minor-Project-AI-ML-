import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw, Tractor } from "lucide-react";
import {
  LEVEL_COLORS, MAP_DISTRICTS, PATHS, TOWNS, VIEWBOX, VIEWBOX_H, VIEWBOX_W,
  ZONE_COLORS, matchesCrop, project,
} from "@/lib/cgMapData";
import { useI18n } from "@/lib/i18n";

const GOLD = "#F59E0B";

export default function CgMap({
  variant = "full",
  interactive = true,
  cropFilter = null,
  zoneLayer = false,
  selected = null,
  onSelect,
  className = "",
}) {
  const { t, lang } = useI18n();
  const hero = variant === "hero";
  const bg = variant === "bg";
  const live = interactive && !bg;

  const [hoverId, setHoverId] = useState(null);
  const [pos, setPos] = useState(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [armed, setArmed] = useState(false);
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  const pinchRef = useRef(null);
  const pointers = useRef(new Map());

  const W = VIEWBOX_W;
  const H = VIEWBOX_H;
  const cx = W / 2;
  const cy = H / 2;

  const applyZoom = (next, keepPan = true) => {
    setView((v) => {
      const k = Math.min(6, Math.max(1, next));
      return { k, x: keepPan && k > 1 ? v.x : 0, y: keepPan && k > 1 ? v.y : 0 };
    });
  };

  useEffect(() => {
    const el = svgRef.current;
    if (!el || !live) return undefined;
    const onWheel = (e) => {
      if (!armed) return;
      e.preventDefault();
      applyZoom(view.k * (e.deltaY > 0 ? 0.88 : 1.14));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [live, armed, view.k]);

  const ordered = useMemo(() => {
    const list = MAP_DISTRICTS.filter((d) => PATHS[d.id]);
    if (!hoverId) return list;
    return [...list.filter((d) => d.id !== hoverId), ...list.filter((d) => d.id === hoverId)];
  }, [hoverId]);

  const fillOf = (d) => {
    if (zoneLayer) return ZONE_COLORS[d.zone] || LEVEL_COLORS.medium;
    if (cropFilter && !matchesCrop(d.crops, cropFilter)) return bg ? "#9AA79A" : "#DCD5C6";
    return LEVEL_COLORS[d.level];
  };

  const strokeOf = (d) => {
    if (d.id === selected) return GOLD;
    if (d.id === hoverId) return GOLD;
    if (bg) return "none";
    return hero ? "rgba(253,246,227,0.42)" : "#FDF9F0";
  };

  const label = (d) => (lang === "en" ? d.name : d.hi || d.name);
  const hovered = MAP_DISTRICTS.find((d) => d.id === hoverId);

  const movePointer = (e) => {
    if (!live || !wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    setPos({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
  };

  const onPointerDown = (e) => {
    if (!live) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchRef.current = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k };
      dragRef.current = null;
      return;
    }
    dragRef.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  };

  const onPointerMove = (e) => {
    movePointer(e);
    if (!live) return;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      applyZoom(pinchRef.current.k * (dist / (pinchRef.current.d || dist)));
      return;
    }
    const drag = dragRef.current;
    if (!drag || view.k <= 1 || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const dx = (e.clientX - drag.x) * (W / r.width);
    const dy = (e.clientY - drag.y) * (H / r.height);
    setView((v) => ({ ...v, x: drag.vx + dx, y: drag.vy + dy }));
  };

  const endPointer = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
    dragRef.current = null;
  };

  return (
    <div
      ref={wrapRef}
      className={`relative ${className}`}
      onMouseLeave={() => { setHoverId(null); setPos(null); }}
      onMouseMove={movePointer}
    >
      <svg
        ref={svgRef}
        viewBox={VIEWBOX}
        role={bg ? "presentation" : "img"}
        aria-label={t("home.mapTitle")}
        className={`block h-full w-full ${live ? "touch-none select-none" : ""}`}
        style={{ cursor: live && view.k > 1 ? "grab" : "default" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={endPointer}
        onClick={() => setArmed(true)}
      >
        <g transform={`translate(${view.x} ${view.y}) translate(${cx} ${cy}) scale(${view.k}) translate(${-cx} ${-cy})`}>
          {ordered.map((d) => {
            const active = d.id === selected || d.id === hoverId;
            return (
              <path
                key={d.id}
                d={PATHS[d.id]}
                fill={fillOf(d)}
                stroke={strokeOf(d)}
                strokeWidth={active ? 2.4 / Math.sqrt(view.k) : (hero ? 0.9 : 1.1) / Math.sqrt(view.k)}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                opacity={hoverId && hoverId !== d.id ? 0.72 : 1}
                className={`cg-district ${hoverId === d.id ? "is-hover" : ""}`}
                tabIndex={live ? 0 : -1}
                role={live ? "button" : undefined}
                aria-label={`${label(d)} — ${d.machines}`}
                onMouseEnter={() => live && setHoverId(d.id)}
                onFocus={() => live && setHoverId(d.id)}
                onBlur={() => setHoverId(null)}
                onClick={() => live && onSelect?.(d.id)}
                onKeyDown={(e) => {
                  if (live && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelect?.(d.id);
                  }
                }}
              />
            );
          })}

          {live && view.k >= 1.6 &&
            TOWNS.map((town) => {
              const [x, y] = project(town.lng, town.lat);
              return (
                <g key={town.name} pointerEvents="none">
                  <circle cx={x} cy={y} r={2.6} fill={GOLD} stroke="#17340F" strokeWidth="0.8" />
                  <text x={x + 5} y={y + 2.4} fontSize="9" fontWeight="700" fill={hero ? "#FDF6E3" : "#17340F"}>
                    {town.name}
                  </text>
                </g>
              );
            })}
        </g>
      </svg>

      {live && (
        <div className="absolute bottom-2 right-2 z-10 flex flex-col gap-1">
          {[
            { icon: Plus, action: () => applyZoom(view.k * 1.35), label: "Zoom in" },
            { icon: Minus, action: () => applyZoom(view.k / 1.35), label: "Zoom out" },
            { icon: RotateCcw, action: () => setView({ k: 1, x: 0, y: 0 }), label: "Reset" },
          ].map(({ icon: Icon, action, label: al }) => (
            <button
              key={al}
              type="button"
              onClick={action}
              aria-label={al}
              className={`grid h-8 w-8 place-items-center rounded-lg border shadow-sm transition ${
                hero
                  ? "border-gold/40 bg-[#0E2A12]/80 text-[#FDF6E3] hover:bg-[#173A1B]"
                  : "border-forest/15 bg-white/95 text-forest hover:bg-secondary"
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {live && hovered && pos && (
        <div
          className="pointer-events-none absolute z-20 w-[210px] -translate-x-1/2 -translate-y-full rounded-xl border p-2.5 text-left shadow-xl"
          style={{
            left: Math.min(Math.max(pos.x, 110), Math.max(pos.w - 110, 110)),
            top: Math.max(pos.y - 10, 96),
            borderColor: hero ? "rgba(245,158,11,0.5)" : "rgba(27,67,30,0.15)",
            background: hero ? "#0E2A12" : "#FFFFFF",
            color: hero ? "#FDF6E3" : "#17340F",
          }}
        >
          <p className="text-[13px] font-extrabold leading-tight">{label(hovered)}</p>
          <p className="mt-0.5 text-[11px] opacity-75">{hovered.crops.join(" • ")}</p>
          <p className={`mt-1 flex items-center gap-1 text-[11.5px] font-bold ${hero ? "text-gold" : "text-forest-mid"}`}>
            <Tractor className="h-3.5 w-3.5" /> {hovered.machines} {t("home.machines")}
          </p>
          <p className={`mt-1 text-[11px] font-bold underline ${hero ? "text-gold" : "text-forest"}`}>
            {t("common.viewMachines")} →
          </p>
        </div>
      )}
    </div>
  );
}