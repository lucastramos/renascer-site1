import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, CreditCard, FileUp, MessageCircle, PackageCheck, Ruler, ShieldCheck, Truck } from 'lucide-react';
import { whatsappLink } from '../lib/whatsapp';
import { SERVICES, type Service } from '../lib/services';

const STEPS = [
  { icon: Ruler, title: 'Escolha e configure', text: 'Selecione o produto e informe medidas e quantidade. O preço aparece na hora.' },
  { icon: FileUp, title: 'Envie sua arte', text: 'Anexe o arquivo em PDF, PNG, JPG ou STL direto no pedido.' },
  { icon: CreditCard, title: 'Pague via PIX', text: 'Envie o comprovante pelo site. Conferimos e liberamos a produção.' },
  { icon: PackageCheck, title: 'Receba ou retire', text: 'Acompanhe cada etapa em "Meus Pedidos" e escolha entrega ou retirada.' },
];

const HIGHLIGHTS = [
  { icon: Calculator, text: 'Preço na hora para banners e adesivos' },
  { icon: ShieldCheck, text: 'Pagamento via PIX com comprovante' },
  { icon: Truck, text: 'Entrega ou retirada no local' },
];

const quoteLink = (title: string) => whatsappLink(`Olá! Vim pelo site e gostaria de um orçamento de ${title}.`);

function ServiceCard({ service }: { service: Service }) {
  const content = (
    <>
      <img
        src={service.image}
        alt={`${service.title} — ${service.description}`}
        loading="lazy"
        className="block w-full transition duration-500 group-hover:scale-[1.03]"
      />
      <span className="flex items-center justify-between gap-2 border-t border-line bg-panel px-4 py-3 text-sm font-medium">
        <span className="text-ink">{service.to ? 'Calcular preço e pedir' : 'Orçamento pelo WhatsApp'}</span>
        <ArrowRight className="h-4 w-4 text-brand-600 transition group-hover:translate-x-1" />
      </span>
    </>
  );
  const className =
    'group mb-4 block break-inside-avoid overflow-hidden rounded-2xl border border-line bg-panel transition hover:-translate-y-1 hover:border-brand-400/60 hover:shadow-gold';

  if (service.to) {
    return (
      <Link to={service.to} className={className}>
        {content}
      </Link>
    );
  }
  const href = quoteLink(service.title);
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {content}
    </a>
  ) : (
    <Link to="/contato" className={className}>
      {content}
    </Link>
  );
}

export default function Home() {
  const wa = whatsappLink('Olá! Vim pelo site e gostaria de fazer um orçamento.');

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 60% at 80% 30%, rgba(217,174,69,0.18) 0%, rgba(11,11,12,0) 60%), radial-gradient(40% 50% at 0% 100%, rgba(217,174,69,0.08) 0%, rgba(11,11,12,0) 60%)',
          }}
        />
        <div className="container-page relative grid gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <p className="eyebrow">Gráfica · Comunicação visual · Impressão 3D</p>
            <h1 className="mt-5 font-display text-4xl font-extrabold uppercase leading-[1.05] tracking-tight sm:text-6xl">
              Sua marca com <span className="text-gold">acabamento de alto nível</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-ink-soft">
              Banners, lonas, adesivos, placas, fachadas, cartões, panfletos e impressão 3D. Calcule online, envie sua arte e
              acompanhe o pedido pelo site.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#servicos" className="btn-primary px-6 py-3 text-base">
                Fazer pedido online <ArrowRight className="h-4 w-4" />
              </a>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-outline-gold px-6 py-3 text-base">
                  <MessageCircle className="h-4 w-4" /> Orçamento pelo WhatsApp
                </a>
              ) : (
                <Link to="/contato" className="btn-outline-gold px-6 py-3 text-base">
                  Fale conosco
                </Link>
              )}
            </div>
            <ul className="mt-10 grid gap-3 sm:grid-cols-3">
              {HIGHLIGHTS.map((h) => (
                <li key={h.text} className="flex items-start gap-2 text-sm text-ink-soft">
                  <h.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  {h.text}
                </li>
              ))}
            </ul>
          </div>

          {/* Colagem com as artes da marca */}
          <div className="relative mx-auto grid w-full max-w-md grid-cols-[1.15fr_1fr] items-center gap-4 lg:max-w-none" aria-hidden>
            <img src="/servicos/placas-fachadas.jpg" alt="" className="w-full rounded-2xl border border-line shadow-gold" />
            <div className="grid gap-4">
              <img src="/servicos/banners.jpg" alt="" className="w-full rounded-2xl border border-line" />
              <img src="/servicos/adesivos.jpg" alt="" className="w-full rounded-2xl border border-line" />
            </div>
          </div>
        </div>
      </section>

      {/* SERVIÇOS */}
      <section id="servicos" className="container-page scroll-mt-20 py-16 sm:py-20">
        <div className="mb-10 max-w-2xl">
          <p className="eyebrow">Nossos serviços</p>
          <h2 className="mt-3 font-display text-3xl font-bold uppercase tracking-tight sm:text-4xl">
            Tudo o que sua marca <span className="text-gold">precisa</span>
          </h2>
          <p className="mt-3 text-ink-soft">
            Banners, adesivos e impressão 3D você pede direto pelo site. Para os demais, é só clicar e pedir seu orçamento pelo
            WhatsApp.
          </p>
        </div>
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-4">
          {SERVICES.map((s) => (
            <ServiceCard key={s.slug} service={s} />
          ))}
        </div>
      </section>

      {/* COMO FUNCIONA */}
      <section className="border-y border-line bg-panel/50">
        <div className="container-page py-16 sm:py-20">
          <p className="eyebrow">Pedido online</p>
          <h2 className="mt-3 font-display text-3xl font-bold uppercase tracking-tight">Como funciona</h2>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card relative overflow-hidden">
                <span className="text-gold absolute -right-1 -top-4 font-display text-7xl font-extrabold opacity-20">{i + 1}</span>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-400/10 text-brand-600">
                  <s.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-ink-soft">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* CTA */}
      <section className="container-page py-16 sm:py-20">
        <div className="border-gold-gradient flex flex-col items-start gap-6 rounded-3xl p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight sm:text-3xl">
              Tem um projeto <span className="text-gold">diferente?</span>
            </h2>
            <p className="mt-2 max-w-xl text-ink-soft">Conte o que você precisa e receba um orçamento sob medida.</p>
          </div>
          {wa ? (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary shrink-0 px-6 py-3 text-base">
              <MessageCircle className="h-4 w-4" /> Solicitar orçamento
            </a>
          ) : (
            <Link to="/contato" className="btn-primary shrink-0 px-6 py-3 text-base">
              Fale conosco
            </Link>
          )}
        </div>
      </section>
    </>
  );
}
