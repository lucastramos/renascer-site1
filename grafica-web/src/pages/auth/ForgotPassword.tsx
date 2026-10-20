import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Spinner } from '../../components/ui';
import { getErrorMessage } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { AuthCard } from './AuthCard';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
    setSubmitting(false);
    if (err) setError(getErrorMessage(err));
    else setSent(true);
  };

  return (
    <AuthCard
      title="Recuperar senha"
      subtitle="Enviaremos um link para você criar uma nova senha."
      footer={<Link to="/entrar" className="font-semibold text-ink hover:underline">Voltar para o login</Link>}
    >
      {sent ? (
        <Alert variant="success">
          Se existir uma conta com <strong>{email}</strong>, você receberá o link em instantes. Verifique também o spam.
        </Alert>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">E-mail</label>
            <input id="email" type="email" className="input" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && <Alert variant="error">{error}</Alert>}
          <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
            {submitting && <Spinner />} Enviar link
          </button>
        </form>
      )}
    </AuthCard>
  );
}
