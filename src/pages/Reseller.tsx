import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BadgePercent, Boxes, Clock, Store, Tags, UserPlus } from 'lucide-react';
import { Alert, Spinner } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { getErrorMessage } from '../lib/errors';
import { requestReseller } from '../services/resellerService';

const BENEFITS = [
  { icon: BadgePercent, title: 'Preço de revendedor', text: 'Depois de aprovado, os produtos com preço por m² já aparecem com o preço especial de revenda.' },
  { icon: Boxes, title: 'Preço por quantidade no 3D', text: 'No catálogo de peças 3D, você vê a tabela de preço por quantidade exclusiva para revendedores.' },
  { icon: Tags, title: 'Mesmo pedido online', text: 'Você configura, envia a arte e paga do mesmo jeito, só que pagando menos.' },
  { icon: Clock, title: 'Acompanhamento', text: 'Veja o status de cada pedido em "Meus Pedidos", do pagamento à entrega.' },
];

function RequestForm({ onDone }: { onDone: () => void }) {
  const [company, setCompany] = useState('');
  const [document, setDocument] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (company.trim().length < 2) return setError('Informe o nome da loja ou empresa.');
    const digits = document.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) return setError('Informe um CNPJ ou CPF válido.');
    setSending(true);
    try {
      await requestReseller(company.trim(), digits);
      onDone();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label className="label" htmlFor="company">Nome da loja / empresa</label>
        <input id="company" className="input" value={company} maxLength={120} onChange={(e) => setCompany(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="document">CNPJ ou CPF</label>
        <input id="document" className="input" inputMode="numeric" placeholder="00.000.000/0000-00" value={document} onChange={(e) => setDocument(e.target.value)} />
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <button type="submit" className="btn-primary w-full py-3" disabled={sending}>
        {sending && <Spinner />} Solicitar cadastro de revendedor
      </button>
    </form>
  );
}

export default function Reseller() {
  const { session, profile, isAdmin, loading, refreshProfile } = useAuth();
  const status = profile?.reseller_status ?? 'nenhum';

  let panel;
  if (loading) {
    panel = <div className="flex justify-center py-10"><Spinner className="h-6 w-6 text-brand-500" /></div>;
  } else if (!session) {
    panel = (
      <div className="space-y-3">
        <p className="text-sm text-ink-soft">Para se cadastrar como revendedor, entre na sua conta ou crie uma.</p>
        <Link to="/cadastro" state={{ from: '/revendedor' }} className="btn-primary w-full py-3">
          <UserPlus className="h-4 w-4" /> Criar conta de revendedor
        </Link>
        <Link to="/entrar" state={{ from: '/revendedor' }} className="btn-secondary w-full py-3">
          Já tenho conta — entrar
        </Link>
      </div>
    );
  } else if (isAdmin) {
    panel = (
      <Alert variant="info">
        Você está como proprietário. As solicitações de revendedores aparecem em{' '}
        <Link to="/admin/clientes" className="font-semibold underline">Painel → Clientes</Link>.
      </Alert>
    );
  } else if (status === 'aprovado') {
    panel = (
      <div className="space-y-4">
        <Alert variant="success">
          <p className="font-semibold">Você é revendedor{profile?.company_name ? ` — ${profile.company_name}` : ''}!</p>
          <p className="mt-1">
            Os preços de revendedor já aparecem nos produtos do site
            {Number(profile?.reseller_discount ?? 0) > 0 && <> (com desconto de <strong>{Number(profile?.reseller_discount)}%</strong> onde não há preço de revendedor)</>}.
          </p>
        </Alert>
        <Link to="/produtos/banners" className="btn-primary w-full py-3">Fazer um pedido</Link>
      </div>
    );
  } else if (status === 'pendente') {
    panel = (
      <Alert variant="info">
        <p className="font-semibold">Solicitação em análise</p>
        <p className="mt-1">Recebemos o cadastro de {profile?.company_name ?? 'sua loja'}. Assim que for aprovado, o desconto passa a valer automaticamente.</p>
      </Alert>
    );
  } else {
    panel = (
      <div className="space-y-4">
        {status === 'recusado' && (
          <Alert variant="warning">Sua solicitação anterior não foi aprovada. Confira os dados e envie novamente, ou fale com a gente.</Alert>
        )}
        <RequestForm onDone={() => void refreshProfile()} />
      </div>
    );
  }

  return (
    <div className="container-page py-12 sm:py-16">
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-start">
        <div>
          <p className="eyebrow">Área do revendedor</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
            Descontos para <span className="text-gold">revendedores</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">
            Revende comunicação visual ou compra com frequência? Cadastre sua loja e, após a aprovação, compre pelo site com
            preço especial de revendedor.
          </p>
          <ul className="mt-8 space-y-4">
            {BENEFITS.map((b) => (
              <li key={b.title} className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <b.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold">{b.title}</span>
                  <span className="block text-sm text-ink-soft">{b.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <section className="card p-6 sm:p-8">
          <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold">
            <Store className="h-5 w-5 text-brand-600" /> Entrar como revendedor
          </h2>
          {panel}
        </section>
      </div>
    </div>
  );
}
