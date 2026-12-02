import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Layers, MessageCircle, Minus, Plus, ShoppingBag, ShoppingCart, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import type { CartCatalogPiece } from '../types';
import { useAsync } from '../hooks/useAsync';
import { formatCurrency } from '../lib/format';
import { catalogUnitPrice } from '../lib/pricing';
import { whatsappLink } from '../lib/whatsapp';
import { catalogPhotoUrl, listCatalog, listQuantityTiers, type CatalogItem, type QuantityTier } from '../services/catalogService';

export const priceLabel = (it: CatalogItem) =>
  it.price_from != null ? `Valor: ${formatCurrency(it.price_from)}` : 'Sem valor';

// Faixas de preço por quantidade: uma única consulta compartilhada pela vitrine,
// pela página inicial e pela janela da peça.
let tiersRequest: Promise<Record<string, QuantityTier[]>> | null = null;
const loadTiers = () => (tiersRequest ??= listQuantityTiers().catch(() => ({})));

/** Faixas de preço por quantidade de todas as peças (vazio enquanto carrega). */
export function useQuantityTiers(): Record<string, QuantityTier[]> {
  const { data } = useAsync(loadTiers, []);
  return data ?? {};
}

/** Menor preço por unidade nas faixas (para o selo do card). */
export const lowestTier = (tiers?: QuantityTier[]) => (tiers?.length ? Math.min(...tiers.map((t) => t.unit_price)) : null);

/** Selo do card: "Leve mais: a partir de R$ X/un." */
export function TierBadge({ tiers }: { tiers?: QuantityTier[] }) {
  const low = lowestTier(tiers);
  if (low == null) return null;
  return (
    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
      <Layers className="h-3 w-3" /> Leve mais: até {formatCurrency(low)}/un.
    </p>
  );
}

/** Tabela "Preço por quantidade", com a faixa da quantidade escolhida em destaque. */
function QuantityTable({ price, tiers, qty, onPick }: { price: number; tiers: QuantityTier[]; qty: number; onPick: (q: number) => void }) {
  const rows = [{ min_qty: 1, unit_price: price }, ...tiers.filter((t) => t.min_qty > 1)];
  const activeQty = [...rows].reverse().find((r) => r.min_qty <= qty)?.min_qty;
  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
        <Layers className="h-3.5 w-3.5" /> Preço por quantidade
      </p>
      <table className="w-full text-sm">
        <tbody>
          {rows.map((t, i) => {
            const next = rows[i + 1];
            const active = t.min_qty === activeQty;
            return (
              <tr
                key={t.min_qty}
                className={`cursor-pointer border-t border-brand-200/70 first:border-0 ${active ? 'font-semibold text-ink' : 'text-ink-soft hover:text-ink'}`}
                onClick={() => onPick(t.min_qty)}
                title={`Escolher ${t.min_qty} un.`}
              >
                <td className="py-1.5">
                  {active && <Check className="-ml-0.5 mr-1 inline h-3.5 w-3.5 text-green-700" />}
                  {next ? (t.min_qty === next.min_qty - 1 ? `${t.min_qty} un.` : `${t.min_qty} a ${next.min_qty - 1} un.`) : `${t.min_qty}+ un.`}
                </td>
                <td className="py-1.5 text-right">
                  {formatCurrency(t.unit_price)} <span className="text-xs font-normal text-ink-soft">/un.</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Quantidade + "Adicionar ao carrinho" para peça com Valor definido. */
function AddPieceToCart({ item }: { item: CatalogItem }) {
  const tiers = useQuantityTiers()[item.id];
  const { session } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const piece: CartCatalogPiece = {
    id: item.id,
    name: item.name,
    image: item.images[0] ?? null,
    price: Number(item.price_from),
    tiers: tiers?.length ? tiers : undefined,
  };
  const unit = catalogUnitPrice(piece, qty);
  const nextTier = tiers?.find((t) => t.min_qty > qty && t.unit_price < unit);
  const change = (n: number) => {
    setAdded(false);
    setQty(Math.min(10000, Math.max(1, Math.round(n) || 1)));
  };

  const add = () => {
    if (!session) {
      navigate('/entrar', { state: { from: location.pathname } });
      return;
    }
    addItem({ catalog: piece, width_m: null, height_m: null, quantity: qty, notes: '', file_path: null, file_name: null });
    setAdded(true);
  };

  return (
    <div className="space-y-2">
      {tiers?.length ? <QuantityTable price={piece.price} tiers={tiers} qty={qty} onPick={change} /> : null}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-xl border border-line">
          <button type="button" className="px-3 py-2 text-ink-soft hover:text-ink disabled:opacity-40" onClick={() => change(qty - 1)} disabled={qty <= 1} aria-label="Diminuir quantidade">
            <Minus className="h-4 w-4" />
          </button>
          <input
            className="w-14 border-0 bg-transparent p-0 text-center text-sm font-medium focus:ring-0"
            inputMode="numeric"
            value={qty}
            onChange={(e) => change(Number(e.target.value.replace(/\D/g, '')))}
            aria-label="Quantidade"
          />
          <button type="button" className="px-3 py-2 text-ink-soft hover:text-ink" onClick={() => change(qty + 1)} aria-label="Aumentar quantidade">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{formatCurrency(unit * qty)}</p>
          {qty > 1 && (
            <p className="text-xs text-ink-soft">
              {unit < piece.price && <span className="mr-1 line-through">{formatCurrency(piece.price)}</span>}
              {formatCurrency(unit)} /un.
            </p>
          )}
        </div>
      </div>
      {nextTier && (
        <button type="button" className="w-full text-left text-xs font-medium text-brand-700 hover:underline" onClick={() => change(nextTier.min_qty)}>
          Leve {nextTier.min_qty} ou mais e pague {formatCurrency(nextTier.unit_price)} cada.
        </button>
      )}
      <button type="button" className="btn-primary w-full py-3" onClick={add}>
        <ShoppingCart className="h-4 w-4" /> {session ? 'Adicionar ao carrinho' : 'Entrar para comprar'}
      </button>
      {added && (
        <Link to="/carrinho" className="flex items-center justify-center gap-1.5 rounded-xl bg-green-50 px-3 py-2 text-sm font-medium text-green-800 ring-1 ring-inset ring-green-200">
          <Check className="h-4 w-4" /> Adicionado! Ver carrinho
        </Link>
      )}
    </div>
  );
}

export function CatalogLightbox({
  item,
  onClose,
  onOrder,
}: {
  item: CatalogItem;
  onClose: () => void;
  onOrder?: (item: CatalogItem) => void;
}) {
  const [index, setIndex] = useState(0);
  const total = item.images.length;
  const go = useCallback((d: number) => setIndex((i) => (i + d + total) % total), [total]);
  const touchX = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose]);

  const wa = whatsappLink(`Olá! Vi no site a peça "${item.name}" e gostaria de saber mais.`);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="relative flex min-w-0 shrink-0 items-center justify-center bg-muted md:min-h-0 md:flex-1 md:shrink"
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current == null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
            touchX.current = null;
          }}
        >
          <img
            src={catalogPhotoUrl(item.images[index])}
            alt={`${item.name} — foto ${index + 1} de ${total}`}
            className="max-h-[45vh] w-full object-contain sm:max-h-[55vh] md:max-h-[85vh]"
          />
          {total > 1 && (
            <>
              <button type="button" onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow hover:bg-white" aria-label="Foto anterior">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button type="button" onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow hover:bg-white" aria-label="Próxima foto">
                <ChevronRight className="h-5 w-5" />
              </button>
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2.5 py-0.5 text-xs text-white">
                {index + 1} / {total}
              </span>
            </>
          )}
        </div>

        <div className="flex w-full min-w-0 flex-col gap-4 overflow-y-auto p-5 md:w-80 md:shrink-0 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">Peça produzida por nós</p>
              <h3 className="mt-1 font-display text-xl font-bold [overflow-wrap:anywhere]">{item.name}</h3>
              <p className="mt-1 font-semibold text-brand-700">{priceLabel(item)}</p>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} className="btn-ghost -mr-2 -mt-1 px-2" aria-label="Fechar">
              <X className="h-5 w-5" />
            </button>
          </div>
          {item.description && <p className="whitespace-pre-line text-sm text-ink-soft">{item.description}</p>}

          {total > 1 && (
            <div className="grid grid-cols-4 gap-2">
              {item.images.map((p, i) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`overflow-hidden rounded-lg border-2 ${i === index ? 'border-brand-500' : 'border-transparent opacity-70 hover:opacity-100'}`}
                  aria-label={`Ver foto ${i + 1}`}
                >
                  <img src={catalogPhotoUrl(p)} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}

          <div className="sticky bottom-0 -mx-5 -mb-5 mt-auto space-y-2 border-t border-line bg-white p-4 md:static md:m-0 md:border-0 md:p-0 md:pt-2">
            {item.price_from != null ? (
              <AddPieceToCart item={item} />
            ) : onOrder && (
              <button type="button" className="btn-primary w-full py-3" onClick={() => onOrder(item)}>
                <ShoppingBag className="h-4 w-4" /> Quero esta peça
              </button>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer" className="btn-secondary w-full py-3">
                <MessageCircle className="h-4 w-4" /> Perguntar no WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Vitrine das peças 3D já produzidas (cadastradas em Painel → Catálogo 3D).
 * Não aparece nada se o catálogo estiver vazio ou ainda não existir no banco.
 */
export function CatalogGallery({ onOrder }: { onOrder?: (item: CatalogItem) => void }) {
  const { data } = useAsync(() => listCatalog().catch(() => [] as CatalogItem[]), []);
  const [open, setOpen] = useState<CatalogItem | null>(null);
  const tiers = useQuantityTiers();

  const items = data?.filter((it) => it.images.length > 0) ?? [];
  if (items.length === 0) return null;

  return (
    <section id="catalogo" className="mb-12 scroll-mt-24">
      <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Catálogo</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
            Peças que <span className="text-gold">já produzimos</span>
          </h2>
        </div>
        <p className="text-sm text-ink-soft">Toque numa peça para ver as fotos. Fazemos sob medida, com a sua marca.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setOpen(it)}
            className="group card overflow-hidden p-0 text-left transition hover:-translate-y-0.5 hover:shadow-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <div className="relative overflow-hidden bg-muted">
              <img
                src={catalogPhotoUrl(it.images[0])}
                alt={it.name}
                loading="lazy"
                className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
              />
              {it.images.length > 1 && (
                <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">
                  +{it.images.length - 1} foto{it.images.length > 2 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="p-3 sm:p-4">
              <h3 className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere] sm:text-base">{it.name}</h3>
              <p className="mt-0.5 text-xs font-medium text-brand-700 sm:text-sm">{priceLabel(it)}</p>
              {it.price_from != null && <TierBadge tiers={tiers[it.id]} />}
            </div>
          </button>
        ))}
      </div>

      {open && (
        <CatalogLightbox
          item={open}
          onClose={() => setOpen(null)}
          onOrder={
            onOrder &&
            ((it) => {
              setOpen(null);
              onOrder(it);
            })
          }
        />
      )}
    </section>
  );
}
