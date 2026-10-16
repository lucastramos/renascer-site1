import { Link } from 'react-router-dom';
import { ArrowRight, Box, ClipboardCheck, FileUp, Flag, PackageCheck, Ruler, Sticker } from 'lucide-react';
import { CATEGORIES } from '../lib/categories';
import type { Category } from '../types';

const ICONS: Record<Category, typeof Flag> = { banner: Flag, adesivo: Sticker, impressao_3d: Box };

const STEPS = [
  { icon: Ruler, title: 'Escolha e configure', text: 'Selecione o produto e informe as medidas e a quantidade.' },
  { icon: FileUp, title: 'Envie sua arte', text: 'Anexe o arquivo em PDF, PNG, JPG ou STL direto no pedido.' },
  { icon: ClipboardCheck, title: 'Acompanhe online', text: 'Veja cada etapa do pedido na área "Meus Pedidos".' },
  { icon: PackageCheck, title: 'Receba ou retire', text: 'Escolha entrega no seu endereço ou retirada no local.' },
];

export default function Home() {
  return (
    <>
      <section className="border-b border-gray-200 bg-white">
        <div className="container-page grid gap-10 py-16 sm:py-24 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-700">
              Pedidos 100% online
            </span>
            <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Impressão sob medida, <span className="text-brand-600">sem complicação</span>.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-soft">
              Banners, adesivos e impressão 3D. Calcule o preço na hora, envie sua arte e acompanhe o pedido pelo navegador.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/produtos/banners" className="btn-primary px-6 py-3 text-base">
                Fazer um pedido <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/contato" className="btn-secondary px-6 py-3 text-base">
                Falar conosco
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3" aria-hidden>
            <div className="aspect-square rounded-3xl bg-brand-400" />
            <div className="aspect-square rounded-3xl border border-gray-200 bg-gray-50" />
            <div className="aspect-square rounded-3xl bg-ink" />
            <div className="aspect-square rounded-3xl bg-brand-100" />
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <h2 className="text-2xl font-semibold tracking-tight">O que fazemos</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {CATEGORIES.map((c) => {
            const Icon = ICONS[c.category];
            return (
              <Link
                key={c.slug}
                to={`/produtos/${c.slug}`}
                className="card group flex flex-col gap-4 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{c.label}</h3>
                  <p className="mt-1 text-sm text-ink-soft">{c.tagline}</p>
                </div>
                <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                  Configurar pedido <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="container-page pb-4">
        <h2 className="text-2xl font-semibold tracking-tight">Como funciona</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <s.icon className="h-5 w-5 text-brand-600" />
              </div>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
