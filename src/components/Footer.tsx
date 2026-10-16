import { Link } from 'react-router-dom';
import { CATEGORIES } from '../lib/categories';
import { config } from '../lib/config';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-gray-200 bg-white">
      <div className="container-page flex flex-col gap-6 py-8 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {config.businessName}
        </p>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Rodapé">
          {CATEGORIES.map((c) => (
            <Link key={c.slug} to={`/produtos/${c.slug}`} className="hover:text-ink">
              {c.label}
            </Link>
          ))}
          <Link to="/contato" className="hover:text-ink">
            Contato
          </Link>
        </nav>
      </div>
    </footer>
  );
}
