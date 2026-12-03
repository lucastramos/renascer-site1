import { ArrowRight, Calculator, CreditCard, FileUp, Lock, PackageCheck, ShieldCheck, Truck, type LucideIcon } from 'lucide-react';
import { paymentsEnabled } from '../services/paymentService';
import { MAX_FILE_MB } from '../services/storageService';

interface Step {
  icon: LucideIcon;
  title: string;
  text: string;
  tag: string;
}

const STEPS: Step[] = [
  {
    icon: Calculator,
    title: 'Escolha o produto',
    text: 'Em banners e adesivos, informe as medidas e a quantidade. Na impressão 3D, escolha a peça no catálogo.',
    tag: 'Preço calculado na hora',
  },
  {
    icon: FileUp,
    title: 'Envie sua arte',
    text: 'Anexe o arquivo ao configurar o produto e adicione ao carrinho. Peças do catálogo 3D não precisam de arte.',
    tag: `PDF, PNG, JPG ou STL · até ${MAX_FILE_MB} MB`,
  },
  paymentsEnabled
    ? {
        icon: CreditCard,
        title: 'Pague com segurança',
        text: 'Pix, cartão de crédito ou débito, sem sair do site. Pagamento aprovado, seu pedido entra em produção.',
        tag: 'Processado pelo Mercado Pago',
      }
    : {
        icon: CreditCard,
        title: 'Pague via Pix',
        text: 'Pague pela chave Pix e envie o comprovante na página do pedido. Conferimos e liberamos a produção.',
        tag: 'Confirmação pela nossa equipe',
      },
  {
    icon: PackageCheck,
    title: 'Acompanhe e receba',
    text: 'Veja cada etapa em "Meus Pedidos", da produção até ficar pronto, e receba em casa ou retire no local.',
    tag: 'Entrega ou retirada',
  },
];

const TRUST = [
  { icon: Lock, text: paymentsEnabled ? 'Os dados do cartão não passam pelo nosso site' : 'Comprovante visto só pela nossa equipe' },
  { icon: ShieldCheck, text: 'Seus arquivos ficam protegidos na sua conta' },
  { icon: Truck, text: 'Entrega ou retirada, você escolhe' },
];

/** "Como funciona": o caminho da compra pelo site, em 4 passos. */
export function HowItWorks() {
  return (
    <section className="relative overflow-hidden bg-[#0d0d0e] text-white" aria-labelledby="como-funciona">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(50% 60% at 90% 0%, rgba(217,174,69,0.18) 0%, rgba(13,13,14,0) 60%), radial-gradient(40% 50% at 0% 100%, rgba(217,174,69,0.08) 0%, rgba(13,13,14,0) 60%)',
        }}
      />
      <div className="container-page relative py-16 sm:py-20">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">Compra pelo site</p>
            <h2 id="como-funciona" className="mt-3 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-4xl">
              Do pedido à entrega <span className="text-brand-300">em 4 passos</span>
            </h2>
            <p className="mt-4 text-base text-white/65">
              Tudo pelo site, sem precisar ligar ou mandar mensagem. Você vê o preço antes de pagar e acompanha o pedido até o fim.
            </p>
          </div>
          <a href="#servicos" className="btn-primary shrink-0 self-start px-6 py-3 text-base lg:self-auto">
            Começar meu pedido <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <ol className="mt-12 grid gap-8 lg:mt-14 lg:grid-cols-4 lg:gap-10">
          {STEPS.map((s, i) => {
            const last = i === STEPS.length - 1;
            return (
              <li key={s.title} className="relative flex gap-5 lg:block">
                {/* Linha que liga os passos: vertical no celular, horizontal no computador */}
                {!last && (
                  <>
                    <span aria-hidden className="absolute -bottom-8 left-7 top-16 w-px bg-gradient-to-b from-brand-400/60 to-brand-400/10 lg:hidden" />
                    <span aria-hidden className="absolute -right-8 left-[4.5rem] top-7 hidden h-px bg-gradient-to-r from-brand-400/60 to-brand-400/10 lg:block" />
                  </>
                )}

                <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-brand-400/50 bg-[#151515] text-brand-300 shadow-[0_0_0_6px_rgba(217,174,69,0.06)]">
                  <s.icon className="h-6 w-6" />
                </span>

                <div className="min-w-0 pb-1 lg:mt-6">
                  <p className="font-display text-xs font-bold tracking-[0.2em] text-brand-300">PASSO {String(i + 1).padStart(2, '0')}</p>
                  <h3 className="mt-1.5 font-display text-lg font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/65">{s.text}</p>
                  <p className="mt-4 inline-flex rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">{s.tag}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <ul className="mt-14 grid gap-4 border-t border-white/10 pt-8 sm:grid-cols-3">
          {TRUST.map((t) => (
            <li key={t.text} className="flex items-center gap-3 text-sm text-white/70">
              <t.icon className="h-4 w-4 shrink-0 text-brand-300" />
              {t.text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
