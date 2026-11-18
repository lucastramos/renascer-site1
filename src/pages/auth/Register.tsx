import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Spinner } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { getErrorMessage } from '../../lib/errors';
import { ConfirmEmailHelp } from '../../components/ConfirmEmailHelp';
import { AuthCard } from './AuthCard';

export default function Register() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.fullName.trim().length < 3) return setError('Informe seu nome completo.');
    const phoneDigits = form.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 13) return setError('Informe um telefone válido com DDD.');
    if (form.password.length < 6) return setError('A senha deve ter pelo menos 6 caracteres.');
    if (form.password !== form.confirm) return setError('As senhas não coincidem.');

    setSubmitting(true);
    try {
      const { needsConfirmation } = await signUp({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      if (needsConfirmation) setSuccess(true);
      else navigate(from, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <AuthCard title="Confirme seu e-mail">
        <Alert variant="success">
          Enviamos um link de confirmação para <strong>{form.email}</strong>. Abra o e-mail e clique no link. Depois é só
          entrar.
        </Alert>
        <ConfirmEmailHelp email={form.email.trim()} />
        <Link to="/entrar" className="btn-primary mt-6 w-full">Ir para o login</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Criar conta"
      subtitle="Leva menos de um minuto."
      footer={
        <>
          Já tem conta?{' '}
          <Link to="/entrar" state={location.state} className="font-semibold text-ink hover:underline">Entrar</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="label" htmlFor="name">Nome completo</label>
          <input id="name" className="input" autoComplete="name" value={form.fullName} onChange={set('fullName')} />
        </div>
        <div>
          <label className="label" htmlFor="phone">Telefone / WhatsApp</label>
          <input id="phone" type="tel" className="input" autoComplete="tel" placeholder="(DDD) 90000-0000" value={form.phone} onChange={set('phone')} />
        </div>
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input id="email" type="email" className="input" autoComplete="email" value={form.email} onChange={set('email')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="password">Senha</label>
            <input id="password" type="password" className="input" autoComplete="new-password" value={form.password} onChange={set('password')} />
          </div>
          <div>
            <label className="label" htmlFor="confirm">Confirmar senha</label>
            <input id="confirm" type="password" className="input" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
          </div>
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
          {submitting && <Spinner />} Criar conta
        </button>
      </form>
    </AuthCard>
  );
}
