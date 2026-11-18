import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Spinner } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { getErrorMessage } from '../../lib/errors';
import { ConfirmEmailHelp } from '../../components/ConfirmEmailHelp';
import { AuthCard } from './AuthCard';

export default function Login() {
  const { signIn, session, profile, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notConfirmed, setNotConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Após entrar: admin vai para o painel; cliente volta para onde estava
  useEffect(() => {
    if (!loading && session && profile) {
      navigate(from ?? (profile.role === 'admin' ? '/admin' : '/'), { replace: true });
    }
  }, [loading, session, profile, from, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setNotConfirmed(/not confirmed/i.test((err as { message?: string })?.message ?? ''));
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Entrar"
      subtitle="Acesse para fazer e acompanhar seus pedidos."
      footer={
        <>
          Ainda não tem conta?{' '}
          <Link to="/cadastro" state={location.state} className="font-semibold text-ink hover:underline">
            Criar conta
          </Link>
          <span className="mt-2 block">
            É revendedor?{' '}
            <Link to="/revendedor" className="font-semibold text-brand-700 hover:underline">
              Conheça a área do revendedor
            </Link>
          </span>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="email" className="input" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label" htmlFor="password">Senha</label>
            <Link to="/esqueci-senha" className="mb-1.5 text-xs font-medium text-brand-700 hover:underline">
              Esqueci minha senha
            </Link>
          </div>
          <input id="password" type="password" autoComplete="current-password" className="input" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        {notConfirmed && <ConfirmEmailHelp email={email.trim()} compact />}
        <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
          {submitting && <Spinner />} Entrar
        </button>
      </form>
    </AuthCard>
  );
}
