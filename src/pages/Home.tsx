import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, CreditCard, FileUp, MessageCircle, PackageCheck, Ruler, ShieldCheck, Truck } from 'lucide-react';
import { HomeCatalogShowcase } from '../components/HomeCatalogShowcase';
import { ProductIndex } from '../components/ProductIndex';
import { whatsappLink } from '../lib/whatsapp';
import { paymentsEnabled } from '../services/paymentService';

const STEPS = [
  { icon: Ruler, title: 'Escolha e configure', text: 'Selecione o produto e informe medidas e quantidade. O preço aparece na hora.' },
  { icon: FileUp, title: 'Envie sua arte', text: 'Anexe o arquivo em PDF, PNG, JPG ou STL direto no pedido.' },
  paymentsEnabled
    ? { icon: CreditCard, title: 'Pague pelo site', text: 'Pix, cartão de crédito ou débito. Aprovou, entra em produção.' }
    : { icon: CreditCard, title: 'Pague via PIX', text: 'Envie o comprovante pelo site. Conferimos e liberamos a produção.' },
  { icon: PackageCheck, title: 'Receba ou retire', text: 'Acompanhe cada etapa em "Meus Pedidos" e escolha entrega ou retirada.' },
];

const HIGHLIGHTS = [
  { icon: Calculator, text: 'Preço na hora para banners e adesivos' },
  { icon: ShieldCheck, text: paymentsEnabled ? 'Pagamento seguro: Pix ou cartão' : 'Pagamento via PIX com comprovante' },
  { icon: Truck, text: 'Entrega ou retirada no local' },
];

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
              'radial-gradient(60% 60% at 85% 20%, rgba(232,196,99,0.22) 0%, rgba(255,255,255,0) 60%), linear-gradient(180deg, #FFFDF8 0%, #FFFFFF 100%)',
          }}
        />
        <div className="container-page relative grid gap-12 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:items-center">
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

          {/* Vitrine das peças 3D já produzidas (Painel → Catálogo 3D) */}
          <HomeCatalogShowcase />
        </div>
      </section>

      {/* ÍNDICE DE PRODUTOS (com as artes de cada serviço) */}
      <ProductIndex />

      {/* COMO FUNCIONA */}
      <section className="border-y border-line bg-muted">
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
