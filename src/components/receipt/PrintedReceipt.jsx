import { Printer, Download, Share2 } from "lucide-react";
import { jsPDF } from "jspdf";
import Flag from "@/components/Flag";
import { inr, fmtDate } from "@/lib/format";
import { waShare } from "@/lib/speech";
import { useI18n } from "@/lib/i18n";

function PerforatedEdge({ flip = false }) {
  return (
    <svg
      viewBox="0 0 320 10"
      preserveAspectRatio="none"
      className={`h-2.5 w-full text-[#FAF8F2] ${flip ? "rotate-180" : ""}`}
      aria-hidden="true"
    >
      <path
        d="M0,10 L8,0 L16,10 L24,0 L32,10 L40,0 L48,10 L56,0 L64,10 L72,0 L80,10 L88,0 L96,10 L104,0 L112,10 L120,0 L128,10 L136,0 L144,10 L152,0 L160,10 L168,0 L176,10 L184,0 L192,10 L200,0 L208,10 L216,0 L224,10 L232,0 L240,10 L248,0 L256,10 L264,0 L272,10 L280,0 L288,10 L296,0 L304,10 L312,0 L320,10 Z"
        fill="currentColor"
      />
    </svg>
  );
}

function QrSvg({ code }) {
  // Deterministic decorative QR matrix for booking/order verification
  const cells = [];
  let seed = 0;
  for (let i = 0; i < code.length; i++) seed = (seed * 31 + code.charCodeAt(i)) % 997;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
      const fill = corner || ((r * 7 + c * 13 + seed) % 3 === 0);
      if (fill) cells.push(<rect key={`${r}-${c}`} x={c * 5 + 2} y={r * 5 + 2} width="4" height="4" fill="#17340F" />);
    }
  }
  return (
    <svg viewBox="0 0 49 49" className="h-14 w-14 rounded border border-forest/15 bg-white p-1" role="img" aria-label={`QR ${code}`}>
      {cells}
    </svg>
  );
}

function BarcodeSvg({ code }) {
  const bars = [];
  let x = 2;
  for (let i = 0; i < 28; i++) {
    const w = ((code.charCodeAt(i % code.length) + i) % 3) + 1;
    bars.push(<rect key={i} x={x} y="2" width={w} height="22" fill="#1F2937" />);
    x += w + 2;
  }
  return (
    <svg viewBox={`0 0 ${x + 2} 26`} className="h-6 w-36" aria-hidden="true">
      {bars}
    </svg>
  );
}

export default function PrintedReceipt({
  title = "TAX INVOICE / BOOKING RECEIPT",
  code,
  date,
  farmerName,
  location,
  ownerName,
  itemTitle,
  regNumber,
  payMode = "UPI",
  items = [],
  total = 0,
  paid = 0,
  deposit = 0,
  installments = null,
}) {
  const { t } = useI18n();
  const balance = Math.max(0, total - paid);
  const stampText = balance === 0 ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING";
  const stampColor = balance === 0 ? "border-[#16A34A] text-[#16A34A]" : paid > 0 ? "border-[#D97706] text-[#D97706]" : "border-[#DC2626] text-[#DC2626]";
  const receiptNo = `RCP-${String(code).replace(/[^A-Z0-9]/gi, "").slice(-6)}`;
  const txnRef = `UPI${String(code).replace(/\D/g, "").padStart(6, "4")}8821`;

  const downloadPdf = () => {
    const doc = new jsPDF({ unit: "pt", format: "a5" });
    doc.setFont("courier", "bold");
    doc.setFontSize(14);
    doc.text("KISAN SANGWARI - RECEIPT", 40, 42);
    doc.setFont("courier", "normal");
    doc.setFontSize(10);
    doc.text(`Receipt No: ${receiptNo}   ID: ${code}`, 40, 62);
    doc.text(`Date: ${fmtDate(date)}   Mode: ${payMode}`, 40, 78);
    doc.text(`Farmer: ${farmerName} (${location})`, 40, 96);
    if (ownerName) doc.text(`Provider: ${ownerName}`, 40, 112);
    doc.text(`Item: ${itemTitle}${regNumber ? ` (${regNumber})` : ""}`, 40, 128);
    doc.line(40, 140, 380, 140);
    let y = 158;
    for (const row of items) {
      doc.text(`${row.label}`, 40, y);
      doc.text(`Rs. ${row.amount}`, 320, y, { align: "right" });
      y += 16;
    }
    doc.line(40, y, 380, y);
    y += 18;
    doc.setFont("courier", "bold");
    doc.text(`Total: Rs. ${total}   Paid: Rs. ${paid}   Balance: Rs. ${balance}`, 40, y);
    y += 24;
    doc.setFont("courier", "normal");
    doc.setFontSize(8);
    doc.text("Computer-generated receipt. Mock receipt for demo, no real money moved.", 40, y);
    doc.save(`${code}-receipt.pdf`);
  };

  return (
    <div className="receipt-enter receipt-printable mx-auto w-full max-w-md text-[#1F2937]">
      <PerforatedEdge />
      <div className="relative border-x border-stone-300 bg-[#FAF8F2] px-5 py-4 shadow-md">
        {/* Rubber Stamp */}
        <div
          className={`pointer-events-none absolute right-5 top-20 -rotate-12 rounded-md border-2 px-2.5 py-0.5 font-mono text-xs font-extrabold tracking-widest opacity-80 ${stampColor}`}
        >
          {stampText}
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-dashed border-stone-300 pb-3">
          <div className="flex items-center gap-2">
            <Flag className="h-7 w-9" />
            <div>
              <p className="font-display text-lg leading-none text-forest">Kisan Sangwari</p>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-stone-500">Apan Gaon, Apan Yantra</p>
            </div>
          </div>
          <div className="text-right font-mono text-[10px] text-stone-600">
            <p className="font-bold text-stone-800">{receiptNo}</p>
            <p>{fmtDate(date)}</p>
          </div>
        </div>

        <p className="mt-2 text-center font-mono text-[11px] font-bold tracking-widest text-stone-700">
          {title}
        </p>

        {/* Meta */}
        <div className="mt-2.5 space-y-1 border-b border-dashed border-stone-300 pb-2.5 font-mono text-[11px]">
          <div className="flex justify-between">
            <span className="text-stone-500">ID / Ref:</span>
            <span className="font-bold">{code} • {txnRef}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Farmer:</span>
            <span className="font-semibold">{farmerName} • +91 98•••• 1240</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Location:</span>
            <span>{location}</span>
          </div>
          {ownerName && (
            <div className="flex justify-between">
              <span className="text-stone-500">Owner / Seller:</span>
              <span>{ownerName}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-stone-500">Item:</span>
            <span className="max-w-[210px] truncate text-right font-semibold">{itemTitle}</span>
          </div>
          {regNumber && (
            <div className="flex justify-between">
              <span className="text-stone-500">Reg No:</span>
              <span>{regNumber}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-stone-500">Pay Mode:</span>
            <span>{payMode}</span>
          </div>
        </div>

        {/* Itemised Table */}
        <div className="mt-2.5 space-y-1 border-b border-dashed border-stone-300 pb-2.5 font-mono text-[11.5px]">
          {items.map((row, idx) => (
            <div key={idx} className="flex justify-between">
              <span className="text-stone-600">{row.label}</span>
              <span className="font-semibold">{inr(row.amount)}</span>
            </div>
          ))}
          {deposit > 0 && (
            <div className="flex justify-between text-stone-500">
              <span>{t("book.deposit")}</span>
              <span>{inr(deposit)}</span>
            </div>
          )}
        </div>

        {/* Totals */}
        <div className="mt-2.5 space-y-1 border-b border-dashed border-stone-300 pb-2.5 font-mono text-[12px]">
          <div className="flex justify-between font-bold text-stone-900">
            <span>{t("common.total")}</span>
            <span>{inr(total)}</span>
          </div>
          <div className="flex justify-between text-[#166534]">
            <span>{t("inst.paid")}</span>
            <span>{inr(paid)}</span>
          </div>
          <div className="flex justify-between font-bold text-stone-800">
            <span>Balance Due</span>
            <span>{inr(balance)}</span>
          </div>
        </div>

        {/* Installment Schedule */}
        {installments?.length > 0 && (
          <div className="mt-2.5 border-b border-dashed border-stone-300 pb-2.5 font-mono text-[10.5px]">
            <p className="mb-1 font-bold uppercase text-stone-600">{t("book.plans")}</p>
            {installments.map((r) => (
              <div key={r.seq} className="flex justify-between text-stone-700">
                <span>#{r.seq} • {fmtDate(r.dueDate)}</span>
                <span>{inr(r.amount)} ({r.status})</span>
              </div>
            ))}
          </div>
        )}

        {/* QR & Barcode */}
        <div className="mt-3 flex items-center justify-between gap-3">
          <QrSvg code={code} />
          <div className="flex flex-1 flex-col items-end">
            <BarcodeSvg code={code} />
            <p className="mt-1 text-right font-mono text-[9px] text-stone-500">
              Computer-generated receipt, valid without signature.
            </p>
          </div>
        </div>

        <p className="mt-2 text-center font-mono text-[9.5px] text-stone-400">
          Mock receipt for demo, no real money moved.
        </p>

        {/* Actions */}
        <div className="no-print mt-3 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="hover-lift flex min-h-10 items-center justify-center gap-1 rounded-lg border border-forest/20 bg-white text-[11.5px] font-bold text-forest"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
          <button
            type="button"
            onClick={downloadPdf}
            className="hover-lift flex min-h-10 items-center justify-center gap-1 rounded-lg bg-forest text-[11.5px] font-bold text-[#FDF6E3]"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() =>
              waShare(`🧾 Kisan Sangwari Receipt\nID: ${code}\nItem: ${itemTitle}\nTotal: ${inr(total)} | Paid: ${inr(paid)}`)
            }
            className="hover-lift flex min-h-10 items-center justify-center gap-1 rounded-lg bg-gold text-[11.5px] font-bold text-forest"
          >
            <Share2 className="h-3.5 w-3.5" /> WhatsApp
          </button>
        </div>
      </div>
      <PerforatedEdge flip />
    </div>
  );
}
