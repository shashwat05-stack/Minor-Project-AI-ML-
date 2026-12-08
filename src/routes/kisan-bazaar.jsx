import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ShoppingBasket, Plus, Minus, ShieldCheck, TriangleAlert, Volume2 } from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import PrintedReceipt from "@/components/receipt/PrintedReceipt";
import StatusActionButton from "@/components/ui/StatusActionButton";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { PICK, PRODUCTS } from "@/lib/demoData";
import { resolveImage } from "@/lib/imageManifest";
import { createLocalRecord } from "@/lib/localData";
import { speak } from "@/lib/speech";
import { inr } from "@/lib/format";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/kisan-bazaar")({
  head: () => ({ meta: [{ title: "Kisan Bazaar — Kisan Sangwari" }] }),
  component: KisanBazaar,
});

const CATS = ["All", "Fertiliser", "Seed", "Bio-pesticide", "Pesticide", "Organic", "Tools"];

function KisanBazaar() {
  const { t, lang } = useI18n();
  const { cart, addToCart, setQty, clearCart, cartCount, cartTotal, persona } = useApp();
  const [cat, setCat] = useState("All");
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState(null);

  const list = useMemo(() => (cat === "All" ? PRODUCTS : PRODUCTS.filter((p) => p.category === cat)), [cat]);

  const checkout = async () => {
    setPlacing(true);
    const code = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const snapshot = cart.map((c) => ({ label: `${c.name} × ${c.qty}`, amount: c.price * c.qty }));
    const orderTotal = cartTotal;
    try {
      createLocalRecord("input-orders", {
        order_code: code,
        farmer_name: persona.name,
        farmer_id: persona.id,
        items: cart.map((c) => ({ name: c.name, qty: c.qty, price: c.price })),
        total: orderTotal,
        payment: "mock_upi",
        status: "placed",
      });
      setPlaced({ code, total: orderTotal, items: snapshot });
      clearCart();
      toast.success(t("bazaar.placed"));
      return true;
    } catch (error) {
      console.error("Could not save the input order.", error);
      toast.error("Could not save the order in this browser.");
      return false;
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("bazaar.title")}</h1>
          <p className="text-[13px] text-muted-foreground">{t("bazaar.sub")}</p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <button className="relative flex min-h-11 items-center gap-1.5 rounded-xl bg-forest px-3.5 text-[12.5px] font-extrabold text-[#FDF6E3] transition hover:scale-105 hover:shadow-lg active:scale-95">
              <ShoppingBasket className="h-4 w-4" /> {t("bazaar.cart")} ({cartCount})
            </button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto">
            <DialogTitle className="font-display text-xl text-forest">{t("bazaar.cart")}</DialogTitle>
            {placed ? (
              <div className="space-y-3 py-2">
                <PrintedReceipt
                  title="KISAN BAZAAR — ORDER RECEIPT"
                  code={placed.code}
                  date={new Date()}
                  farmerName={persona.name}
                  location={`${persona.village}, ${persona.district}`}
                  ownerName="Krishi Seva Kendra"
                  itemTitle="Agri-Inputs Order"
                  payMode="UPI (Demo)"
                  items={placed.items || []}
                  total={placed.total}
                  paid={placed.total}
                />
                <button
                  type="button"
                  onClick={() => setPlaced(null)}
                  className="w-full rounded-xl border border-forest/20 py-2 text-xs font-bold text-forest"
                >
                  Continue Shopping
                </button>
              </div>
            ) : cart.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-forest/50">Your cart is empty.</p>
            ) : (
              <div className="space-y-2">
                {cart.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-secondary p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-forest">{c.name}</p>
                      <p className="text-[11px] text-forest/55">{inr(c.price)} / {c.unit}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => setQty(c.id, c.qty - 1)} aria-label="Less" className="grid h-9 w-9 place-items-center rounded-lg bg-white text-forest"><Minus className="h-4 w-4" /></button>
                      <span className="w-5 text-center text-[13px] font-bold text-forest">{c.qty}</span>
                      <button onClick={() => setQty(c.id, c.qty + 1)} aria-label="More" className="grid h-9 w-9 place-items-center rounded-lg bg-white text-forest"><Plus className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-forest/10 pt-2 text-[14px] font-extrabold text-forest">
                  <span>{t("common.total")}</span><span>{inr(cartTotal)}</span>
                </div>
                <StatusActionButton
                  idleLabel={t("bazaar.checkout")}
                  successLabel={t("bazaar.placed")}
                  variant="gold"
                  disabled={placing}
                  onAction={checkout}
                  className="min-h-12 w-full text-[14px]"
                />
                <p className="text-center text-[11px] text-forest/45">Mock payment. No real money moves in this demo.</p>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {CATS.map((c) => (
          <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`min-h-11 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold ${cat === c ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 bg-white text-forest"}`}>
            {c}
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => {
          const title = PICK(lang, p.name, p.hi, p.cg);
          const resolved = resolveImage(p.imageId, lang);
          return (
            <article key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-forest/12 bg-white transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-md">
              <div className="img-zoom">
                <SmartImage
                  imageId={p.imageId}
                  src={resolved.src}
                  alt={resolved.alt || title}
                  itemTitle={title}
                  category={p.category}
                  fallbackLabel={p.category}
                  className="aspect-[4/3] w-full"
                />
              </div>
              <div className="flex flex-1 flex-col p-3.5">
                <div className="flex items-start justify-between gap-1">
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-bold text-forest/60">{p.category}</span>
                  {p.verified ? (
                    <span className="flex items-center gap-1 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-[#FDF6E3]"><ShieldCheck className="h-3 w-3" /> {t("bazaar.dealer")}</span>
                  ) : (
                    <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-bold text-[#7A4A05]">Farmer surplus</span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 min-h-[2.35rem] text-[13.5px] font-extrabold leading-snug text-forest">{title}</p>
                <p className="line-clamp-1 text-[11.5px] text-forest/55">{p.dealer} • {p.crop}</p>

                {p.activeIngredient && (
                  <p className="mt-1.5 rounded-lg bg-secondary/70 p-2 text-[11px] leading-snug text-forest/80">
                    <span className="font-bold text-forest">Active:</span> {p.activeIngredient}
                  </p>
                )}

                {p.safetyLabel && (
                  <p className="mt-1.5 flex items-start gap-1 rounded-lg bg-[#FEF2F2] p-1.5 text-[10.5px] leading-snug text-[#7F1D1D]">
                    <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" /> {p.safetyLabel}
                  </p>
                )}

                <div className="mt-auto pt-2.5">
                  <p className="text-[20px] font-extrabold leading-none text-forest">{inr(p.price)}<span className="text-[11px] font-semibold text-forest/50"> / {p.unit}</span></p>
                  <p className="mt-1 line-clamp-2 min-h-[2rem] text-[11px] leading-snug text-forest/55">
                    MRP {inr(p.mrp)} ({p.priceNote || "sample"}) • {t("bazaar.stock")} {p.stock}
                  </p>

                  <div className="mt-2 flex gap-1.5">
                    <button onClick={() => addToCart(p)} className="hover-lift flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg bg-forest text-[12.5px] font-bold text-[#FDF6E3] hover:bg-forest-mid">
                      <Plus className="h-4 w-4" /> {t("bazaar.add")}
                    </button>
                    <button onClick={() => speak(`${title}, ${p.price} rupees per ${p.unit}, ${p.dealer}`, lang)} aria-label={t("common.listen")} className="hover-lift grid h-11 w-11 place-items-center rounded-lg border border-forest/20 text-forest hover:border-gold">
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-3 rounded-xl bg-secondary p-3 text-[11.5px] text-forest/60">
        Restricted pesticides need a dealer licence and are never sold farmer-to-farmer. Subsidised urea shows the MRP cap so nobody can overcharge.
      </p>
    </div>
  );
}