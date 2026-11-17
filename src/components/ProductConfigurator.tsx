import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FileUp, ShoppingCart, TriangleAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { getErrorMessage } from '../lib/errors';
import { formatArea, formatCurrency, parseDecimal } from '../lib/format';
import { calcArea, calcSubtotal, isPricedByArea, unitPrice } from '../lib/pricing';
import { ACCEPT_ATTR, MAX_FILE_MB, uploadArt, validateArtFile } from '../services/storageService';
import type { Product } from '../types';
import { Alert, Spinner } from './ui';

const MAX_DIMENSION_M = 100;

/** Texto para pré-preencher as observações (ex.: peça escolhida no catálogo). `nonce` muda a cada clique. */
export type PresetNotes = { text: string; nonce: number };

export function ProductConfigurator({ product, presetNotes }: { product: Product; presetNotes?: PresetNotes | null }) {
  const { session, priceTier } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(false);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!presetNotes) return;
    setNotes(presetNotes.text);
    setAdded(false);
    const el = notesRef.current;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => el.focus({ preventScroll: true }), 400);
    }
  }, [presetNotes]);

  const needsSize = product.pricing_type === 'm2';
  const priced = isPricedByArea(product);
  const w = parseDecimal(width);
  const h = parseDecimal(height);
  const qty = Number(quantity);
  const validW = Number.isFinite(w) && w > 0 ? w : null;
  const validH = Number.isFinite(h) && h > 0 ? h : null;
  const area = calcArea(validW, validH);
  const subtotal = calcSubtotal(product, validW, validH, Number.isInteger(qty) ? qty : 0, priceTier);
  const myUnit = unitPrice(product, priceTier);
  const discounted = priced && priceTier.reseller && myUnit != null && myUnit < Number(product.price_per_m2);

  const handleFile = (f: File | null) => {
    setError(null);
    if (f) {
      const msg = validateArtFile(f);
      if (msg) {
        setError(msg);
        setFile(null);
        return;
      }
    }
    setFile(f);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setAdded(false);

    if (!session) {
      navigate('/entrar', { state: { from: location.pathname } });
      return;
    }
    if (needsSize) {
      if (!validW || !validH) return setError('Informe largura e altura válidas, em metros (ex.: 1,20).');
      if (validW > MAX_DIMENSION_M || validH > MAX_DIMENSION_M)
        return setError(`As medidas devem ser de até ${MAX_DIMENSION_M} m.`);
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 10000) return setError('Informe uma quantidade entre 1 e 10.000.');
    if (!needsSize && !file && !notes.trim())
      return setError('Envie o arquivo do modelo ou descreva o que precisa nas observações.');

    setSaving(true);
    try {
      const filePath = file ? await uploadArt(session.user.id, file) : null;
      addItem({
        product,
        width_m: needsSize ? validW : null,
        height_m: needsSize ? validH : null,
        quantity: qty,
        notes: notes.trim(),
        file_path: filePath,
        file_name: file?.name ?? null,
      });
      setWidth('');
      setHeight('');
      setQuantity('1');
      setNotes('');
      setFile(null);
      setAdded(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="card flex flex-col gap-5" noValidate>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-[10rem] flex-1">
          <h2 className="text-lg font-semibold">{product.name}</h2>
          {product.description && <p className="mt-1 text-sm text-ink-soft">{product.description}</p>}
        </div>
        <div className="max-w-full text-left sm:text-right">
          {discounted && (
            <span className="block text-xs text-ink-faint line-through">{formatCurrency(product.price_per_m2)}/m²</span>
          )}
          <span className="inline-block rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">
            {priced ? `${formatCurrency(myUnit)}/m²` : 'Sob orçamento'}
          </span>
          {discounted && (
            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wide text-green-700">
              Preço de revendedor
            </span>
          )}
        </div>
      </div>

      {needsSize && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor={`w-${product.id}`}>
              Largura (m)
            </label>
            <input
              id={`w-${product.id}`}
              className="input"
              inputMode="decimal"
              placeholder="Ex.: 1,20"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor={`h-${product.id}`}>
              Altura (m)
            </label>
            <input
              id={`h-${product.id}`}
              className="input"
              inputMode="decimal"
              placeholder="Ex.: 0,80"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[140px_1fr]">
        <div>
          <label className="label" htmlFor={`q-${product.id}`}>
            Quantidade
          </label>
          <input
            id={`q-${product.id}`}
            className="input"
            type="number"
            min={1}
            step={1}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className="label">{needsSize ? 'Arquivo da arte' : 'Arquivo do modelo'}</span>
          <label className="input flex cursor-pointer items-center gap-2 text-ink-soft hover:border-brand-400">
            <FileUp className="h-4 w-4 shrink-0" />
            <span className="truncate">{file ? file.name : `PDF, PNG, JPG ou STL (até ${MAX_FILE_MB} MB)`}</span>
            <input
              type="file"
              accept={ACCEPT_ATTR}
              className="sr-only"
              onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      </div>

      <p className="flex items-center gap-2 rounded-lg border border-brand-400/30 bg-brand-400/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-brand-700">
        <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Verifique a qualidade da imagem antes de enviar o pagamento!
      </p>

      <div>
        <label className="label" htmlFor={`n-${product.id}`}>
          Observações {needsSize ? '(opcional)' : ''}
        </label>
        <textarea
          id={`n-${product.id}`}
          ref={notesRef}
          className="input min-h-[80px]"
          placeholder={needsSize ? 'Acabamento, ilhós, prazo desejado...' : 'Material, cor, tamanho aproximado, finalidade...'}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={1000}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl bg-muted p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm">
          {needsSize && area != null && <p className="text-ink-soft">Área: {formatArea(area)}</p>}
          <p className="text-base font-semibold">
            {priced
              ? subtotal != null
                ? formatCurrency(subtotal)
                : 'Informe as medidas para ver o preço'
              : 'Valor definido após análise'}
          </p>
        </div>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? <Spinner /> : <ShoppingCart className="h-4 w-4" />}
          {session ? (saving ? 'Enviando arquivo...' : 'Adicionar ao carrinho') : 'Entrar para pedir'}
        </button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {added && (
        <Alert variant="success">
          <span className="inline-flex flex-wrap items-center gap-x-2">
            Item adicionado ao carrinho.
            <Link to="/carrinho" className="font-semibold underline">
              Ver carrinho
            </Link>
          </span>
        </Alert>
      )}
    </form>
  );
}
