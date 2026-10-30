import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Store } from 'lucide-react';
import { SERVICES, type Service } from '../lib/services';
import { whatsappLink } from '../lib/whatsapp';

/** Tempo de cada slide (10 segundos). */
const INTERVAL_MS = 10_000;

type Slide =
  | { kind: 'service'; key: string; title: string; cta: string; service: Service }
  | { kind: 'reseller'; key: string; title: string; cta: string };

// Um slide por produto + o slide do lojista (logo depois dos produtos com pedido online)
const online = SERVICES.filter((s) => s.to);
const quote = SERVICES.filter((s) => !s.to);
const toSlide = (s: Service): Slide => ({
  kind: 'service',
  key: s.slug,
  title: s.title,
  cta: s.to ? 'Calcular preço e pedir' : 'Pedir orçamento',
  service: s,
});
const SLIDES: Slide[] = [
  ...online.map(toSlide),
  { kind: 'reseller', key: 'lojista', title: 'Área do lojista', cta: 'Entrar como lojista' },
  ...quote.map(toSlide),
];

/** Destino do clique: página de compra, WhatsApp (orçamento) ou área do lojista. */
function SlideLink({ slide, children, className }: { slide: Slide; children: ReactNode; className: string }) {
  if (slide.kind === 'reseller') return <Link to="/lojista" className={className}>{children}</Link>;
  if (slide.service.to) return <Link to={slide.service.to} className={className}>{children}</Link>;
  const wa = whatsappLink(`Olá! Vim pelo site e gostaria de um orçamento de ${slide.service.title}.`);
  return wa ? (
    <a href={wa} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
  ) : (
    <Link to="/contato" className={className}>{children}</Link>
  );
}

function ResellerArt() {
  return (
    <div className="flex h-full flex-col justify-between bg-[radial-gradient(80%_60%_at_80%_10%,rgba(217,174,69,0.35),transparent_60%),linear-gradient(160deg,#141414,#0b0b0c)] p-7 text-white sm:p-9">
      <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#d9ae45] text-[#e8c463]">
        <Store className="h-6 w-6" />
      </span>
      <div>
        <p className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-[#e8c463]">Área do lojista</p>
        <p className="mt-3 font-display text-3xl font-extrabold uppercase leading-tight sm:text-4xl">
          Descontos para <span className="bg-[linear-gradient(180deg,#fbe7a6,#e2b451_48%,#a6741f)] bg-clip-text text-transparent">revendedores</span>
        </p>
        <p className="mt-3 max-w-xs text-sm text-white/75">
          Cadastre sua loja e compre pelo site com preço especial em todos os pedidos online.
        </p>
        <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#d9ae45] px-5 py-2 text-xs font-semibold uppercase tracking-wide text-[#f0d58c]">
          Entrar como lojista <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </div>
  );
}

function ServiceArt({ service }: { service: Service }) {
  return (
    <div className="relative h-full w-full bg-[#0b0b0c]">
      {/* Fundo desfocado da própria arte, para preencher sem cortar o texto da imagem */}
      <img src={service.image} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
      <img
        src={service.image}
        alt={`${service.title} — ${service.description}`}
        className="relative h-full w-full object-contain"
        draggable={false}
      />
    </div>
  );
}

/** Carrossel do topo: troca a cada 10 s, com setas, bolinhas e arraste no celular. */
export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const total = SLIDES.length;

  const go = useCallback((i: number) => setIndex(((i % total) + total) % total), [total]);
  const next = useCallback(() => go(index + 1), [go, index]);
  const prev = useCallback(() => go(index - 1), [go, index]);

  const current = SLIDES[index];

  return (
    <div
      className="relative mx-auto w-full max-w-md lg:max-w-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
        touchX.current = null;
      }}
      role="region"
      aria-roledescription="carrossel"
      aria-label="Nossos serviços"
    >
      <div className="relative overflow-hidden rounded-3xl border border-line shadow-gold">
        {/* Barra de tempo: quando termina, avança para o próximo slide */}
        <div className="absolute inset-x-0 top-0 z-20 h-1 bg-black/20">
          <div
            key={index}
            className="h-full bg-gold"
            style={{
              animation: `hero-progress ${INTERVAL_MS}ms linear forwards`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
            onAnimationEnd={next}
          />
        </div>

        <div className="relative aspect-[25/27]">
          {SLIDES.map((s, i) => (
            <SlideLink
              key={s.key}
              slide={s}
              className={`absolute inset-0 block transition-opacity duration-700 ${
                i === index ? 'z-10 opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <span className="sr-only">{`${s.title}: ${s.cta}`}</span>
              {s.kind === 'reseller' ? <ResellerArt /> : <ServiceArt service={s.service} />}
            </SlideLink>
          ))}

          <button
            type="button"
            onClick={prev}
            aria-label="Slide anterior"
            className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-card transition hover:bg-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Próximo slide"
            className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-card transition hover:bg-white"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Legenda com o produto atual e o botão de ação */}
        <SlideLink
          slide={current}
          className="relative z-20 flex items-center justify-between gap-3 border-t border-line bg-white px-5 py-4 transition hover:bg-brand-50"
        >
          <span className="min-w-0">
            <span className="block truncate font-display text-base font-bold uppercase">{current.title}</span>
            <span className="block text-xs text-ink-soft">
              {index + 1} de {total}
            </span>
          </span>
          <span className="btn-primary shrink-0 px-4 py-2">
            {current.cta} <ArrowRight className="h-4 w-4" />
          </span>
        </SlideLink>
      </div>

      {/* Bolinhas de navegação */}
      <div className="mt-4 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Escolher slide">
        {SLIDES.map((s, i) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={s.title}
            title={s.title}
            onClick={() => go(i)}
            className={`h-2.5 rounded-full transition-all ${i === index ? 'w-7 bg-brand-500' : 'w-2.5 bg-line-strong hover:bg-brand-300'}`}
          />
        ))}
      </div>
    </div>
  );
}
