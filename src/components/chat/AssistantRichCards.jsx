import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CloudRain,
  ExternalLink,
  Landmark,
  Lock,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Tractor,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { inr } from "@/lib/format";

function renderInlineMarkdown(text) {
  const tokens = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return <strong key={i} className="font-extrabold text-forest">{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return <code key={i} className="rounded bg-forest/10 px-1 py-0.5 font-mono text-[11.5px]">{tok.slice(1, -1)}</code>;
    }
    return <span key={i}>{tok}</span>;
  });
}

export function MarkdownContent({ text }) {
  const lines = String(text || "").split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Markdown Table block
    const isSepLine = (s) => {
      const tr = s.trim();
      if (!tr.startsWith("|") || !tr.includes("-")) return false;
      for (const ch of tr) {
        if (ch !== "|" && ch !== "-" && ch !== ":" && ch !== " " && ch !== "\t") return false;
      }
      return true;
    };
    if (line.trim().startsWith("|") && i + 1 < lines.length && isSepLine(lines[i + 1])) {
      const headers = line.split("|").slice(1, -1).map((c) => c.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered or ordered list block
    if (/^\s*(?:[-*]|\d+\.)\s+/.test(line)) {
      const items = [];
      const ordered = /^\s*\d+\.\s+/.test(line);
      while (i < lines.length && /^\s*(?:[-*]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*(?:[-*]|\d+\.)\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // Heading
    if (line.startsWith("### ") || line.startsWith("## ")) {
      blocks.push({ type: "heading", content: line.replace(/^#{2,3}\s+/, "") });
      i += 1;
      continue;
    }

    // Paragraph lines
    const para = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("|") &&
      !/^\s*(?:[-*]|\d+\.)\s+/.test(lines[i]) &&
      !lines[i].startsWith("#")
    ) {
      para.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "para", content: para.join(" ") });
  }

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed">
      {blocks.map((b, idx) => {
        if (b.type === "heading") {
          return <h4 key={idx} className="text-[14px] font-extrabold text-forest">{renderInlineMarkdown(b.content)}</h4>;
        }
        if (b.type === "list") {
          const Tag = b.ordered ? "ol" : "ul";
          return (
            <Tag key={idx} className={`${b.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
              {b.items.map((it, j) => (
                <li key={j}>{renderInlineMarkdown(it)}</li>
              ))}
            </Tag>
          );
        }
        if (b.type === "table") {
          return (
            <div key={idx} className="overflow-x-auto rounded-lg border border-forest/15">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-secondary/70 font-bold text-forest">
                  <tr>
                    {b.headers.map((h, hi) => <th key={hi} className="px-2.5 py-1.5">{renderInlineMarkdown(h)}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest/10 bg-white">
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((cell, ci) => <td key={ci} className="px-2.5 py-1.5">{renderInlineMarkdown(cell)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(b.content)}</p>;
      })}
    </div>
  );
}

export function AssistantRichCards({ cards = [], lang = "en" }) {
  if (!cards?.length) return null;

  return (
    <div className="mt-2.5 space-y-2.5">
      {cards.map((card, idx) => {
        if (card.type === "weather") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px] shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-extrabold text-forest">
                  <CloudRain className="h-4 w-4 text-sky-600" />
                  {lang === "en" ? card.district : card.district_hi || card.district} Weather
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-forest">
                  {card.temp_c}°C • {card.imd_label}
                </span>
              </div>
              <p className="mt-1 text-forest/80">
                {card.condition} • Rain today: <strong>{card.today_rain_mm} mm</strong> • Wind{" "}
                <strong>{card.wind_kmh} km/h</strong>
              </p>
              {card.alert && (
                <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[11.5px] font-bold text-amber-900">
                  {card.alert}
                </p>
              )}
              <Link to={card.route || "/mausam"} className="mt-2 inline-flex items-center gap-1 text-[12px] font-extrabold text-forest-mid hover:underline">
                Open full Mausam Advisor <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "mandi_price") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px] shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-extrabold text-forest">
                  <TrendingUp className="h-4 w-4 text-gold" /> Mandi Rates ({card.district})
                </span>
                <span className="text-[11px] text-forest/60">As of {card.as_of}</span>
              </div>
              <div className="mt-2 divide-y divide-forest/10">
                {(card.items || []).map((it) => (
                  <div key={it.name} className="flex items-center justify-between py-1.5">
                    <div>
                      <p className="font-bold text-forest">{lang === "en" ? it.name : it.hi || it.name}</p>
                      <p className="text-[10.5px] text-forest/65">{it.msp_season || "Sample local rate"}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-forest">{inr(it.local_inr)}/qtl</p>
                      {it.msp_inr && <p className="text-[10.5px] text-emerald-800">MSP {inr(it.msp_inr)}</p>}
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/mandi" className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-extrabold text-forest-mid hover:underline">
                Open Van-Mitra &amp; Mandi <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "machines") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-extrabold text-forest">
                  <Tractor className="h-4 w-4 text-bastar" /> Machines Found ({card.total_found})
                </span>
                {card.browse_url && (
                  <Link to={card.browse_url} className="text-[11.5px] font-bold text-forest-mid hover:underline">
                    View all →
                  </Link>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(card.items || []).map((m) => (
                  <div key={m.id} className="flex flex-col justify-between rounded-lg border border-forest/10 bg-secondary/35 p-2.5">
                    <div>
                      <p className="font-extrabold text-forest">{lang === "en" ? m.name : m.hi || m.name}</p>
                      <p className="text-[11px] text-forest/70">
                        {m.district} • {m.village} • ★ {m.rating}
                      </p>
                      <p className="mt-1 text-[12px] font-bold text-forest">
                        {inr(m.price_hour)}/hr • {inr(m.price_acre)}/acre
                      </p>
                    </div>
                    <Link
                      to={m.rent_url || "/rent"}
                      className="mt-2 inline-flex min-h-8 items-center justify-center gap-1 rounded-lg bg-forest px-2.5 text-[11.5px] font-bold text-[#FDF6E3]"
                    >
                      Rent Now <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (card.type === "rent_estimate") {
          return (
            <div key={idx} className="rounded-xl border border-gold/50 bg-[#FFFDF7] p-3 text-[12.5px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-extrabold text-forest">
                  <Wallet className="h-4 w-4 text-gold" /> Estimate: {card.machine_name}
                </span>
                <span className="rounded-full bg-gold/25 px-2 py-0.5 text-[10.5px] font-bold text-[#7A4A05]">
                  {card.quantity_label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[11.5px] text-forest/80">
                <span>Base rent: <strong>{inr(card.base_inr)}</strong></span>
                <span>Operator: <strong>{inr(card.operator_inr)}</strong></span>
                <span>Fuel (est): <strong>{inr(card.fuel_inr)}</strong></span>
                <span>Total Rent: <strong className="text-forest">{inr(card.total_inr)}</strong></span>
              </div>
              {card.installments_eligible && (
                <p className="text-[11px] font-semibold text-emerald-900">
                  Installment option ({card.installment_count}x): Down {inr(card.down_inr)} ({card.down_percent}%) + ~{inr(card.per_installment_inr)}/installment
                </p>
              )}
              <Link
                to={card.book_url || "/rent"}
                className="mt-1 inline-flex min-h-8 items-center gap-1 rounded-lg bg-gold px-3 text-[11.5px] font-extrabold text-forest"
              >
                Review &amp; Confirm in Booking <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "crop_recommendation" && card.status === "OK") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px]">
              <p className="flex items-center gap-1.5 font-extrabold text-forest">
                <Sprout className="h-4 w-4 text-emerald-700" /> Top-3 ML Crop Suggestions ({card.model_version})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(card.recommendations || []).map((r) => (
                  <span key={r.crop} className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11.5px] font-extrabold text-emerald-900">
                    {r.crop} ({r.probability_pct}%)
                  </span>
                ))}
              </div>
              <Link to="/ai?tab=crop" className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-bold text-forest-mid hover:underline">
                Adjust NPK &amp; Rainfall in Crop Finder <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "disease_result") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-extrabold text-forest">
                  <Stethoscope className="h-4 w-4 text-bastar" /> Real Leaf Model Scan
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-bold text-forest">
                  {card.model_version}
                </span>
              </div>
              <p className="text-[13px] font-extrabold text-forest">
                {card.predicted_class} ({card.confidence_pct}%)
              </p>
              {card.deferred_to_expert && (
                <p className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-900">
                  Low confidence — confirm with KVK officer (1800-180-1551).
                </p>
              )}
              <Link to="/ai?tab=disease" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-forest-mid hover:underline">
                Open Fasal Disease Lab <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "schemes") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px] space-y-2">
              <p className="flex items-center gap-1.5 font-extrabold text-forest">
                <Landmark className="h-4 w-4 text-forest" /> Government Scheme Match
              </p>
              {(card.items || []).map((s) => (
                <div key={s.id} className="rounded-lg border border-forest/10 bg-secondary/35 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-forest">{lang === "en" ? s.name : s.hi || s.name}</strong>
                    {s.official_url && (
                      <a href={s.official_url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-forest-mid hover:underline">
                        Portal <ExternalLink className="inline h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-forest/80">{s.benefit}</p>
                </div>
              ))}
              <Link to="/yojana" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-forest-mid hover:underline">
                View all Sarkari Yojana <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "auth_required") {
          return (
            <div key={idx} className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px]">
              <span className="flex items-center gap-1.5 font-semibold text-amber-950">
                <Lock className="h-4 w-4 shrink-0" /> {card.message}
              </span>
              <Link to="/login" className="rounded-lg bg-forest px-3 py-1.5 text-[11.5px] font-bold text-[#FDF6E3]">
                Login
              </Link>
            </div>
          );
        }

        if (card.type === "bookings" || card.type === "installments") {
          return (
            <div key={idx} className="rounded-xl border border-forest/15 bg-white p-3 text-[12.5px]">
              <p className="flex items-center gap-1.5 font-extrabold text-forest">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />{" "}
                {card.type === "bookings" ? `My Bookings (${card.count})` : `Installment Plans (${card.active_count}/3 max pending)`}
              </p>
              <Link to="/bookings" className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-bold text-forest-mid hover:underline">
                Open Bookings &amp; Installments <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          );
        }

        if (card.type === "navigation") {
          return (
            <Link
              key={idx}
              to={card.route || "/"}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-forest px-3.5 text-[12px] font-bold text-[#FDF6E3]"
            >
              {card.label} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          );
        }

        return null;
      })}
    </div>
  );
}
