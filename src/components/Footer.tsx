import { Link } from 'react-router-dom';
import { Clock, Mail, MapPin, MessageCircle } from 'lucide-react';
import { CATEGORIES } from '../lib/categories';
import { config } from '../lib/config';
import { whatsappLink } from '../lib/whatsapp';
import { Logo } from './Logo';

export function Footer() {
  const wa = whatsappLink('Olá! Vim pelo site.');
  const phone = config.whatsappNumber.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

  return (
    <footer className="mt-auto border-t border-line bg-muted">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm text-ink-soft">
            Comunicação visual, impressos e impressão 3D com acabamento profissional.
          </p>
        </div>

        <nav aria-label="Rodapé">
          <h3 className="eyebrow">Peça online</h3>
          <ul className="mt-4 space-y-2 text-sm text-ink-soft">
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link to={`/produtos/${c.slug}`} className="inline-block py-1.5 hover:text-brand-700">{c.label}</Link>
              </li>
            ))}
            <li>
              <Link to="/meus-pedidos" className="inline-block py-1.5 hover:text-brand-700">Meus pedidos</Link>
            </li>
            <li>
              <Link to="/enderecos" className="inline-block py-1.5 hover:text-brand-700">Meus endereços</Link>
            </li>
          </ul>
        </nav>

        <div>
          <h3 className="eyebrow">Contato</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-ink-soft">
            {wa && (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 py-1.5 hover:text-brand-700">
                  <MessageCircle className="h-4 w-4 text-brand-600" /> {phone}
                </a>
              </li>
            )}
            {config.contactEmail && (
              <li>
                <a href={`mailto:${config.contactEmail}`} className="flex items-center gap-2 break-all py-1.5 hover:text-brand-700">
                  <Mail className="h-4 w-4 shrink-0 text-brand-600" /> {config.contactEmail}
                </a>
              </li>
            )}
            {config.contactAddress && (
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {config.contactAddress}
              </li>
            )}
            {config.contactHours && (
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {config.contactHours}
              </li>
            )}
            <li>
              <Link to="/contato" className="inline-block py-1.5 font-medium text-brand-700 hover:underline">Todos os contatos →</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="container-page py-5 text-xs text-ink-faint">
          © {new Date().getFullYear()} {config.businessName}. Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
