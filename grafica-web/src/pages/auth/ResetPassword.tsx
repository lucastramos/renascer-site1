import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, LoadingState, Spinner } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { getErrorMessage } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { AuthCard } from './AuthCard';

/** O link do e-mail abre esta página já com uma sessão de recuperação. */
export default function ResetPassword() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <LoadingState />;

  if (!session) {
    return (
      <AuthCard title="Link inválido ou expirado">
        <p className="text-sm text-ink-soft">Solicite um novo link de recuperação de senha.</p>
        <Link to="/esqueci-senha" className="btn-primary mt-6 w-full">Solicitar novo link</Link>
      </AuthCard>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) return setError('A senha deve ter pelo menos 6 caracteres.');
    if (password !== confirm) return setError('As senhas não coincidem.');
    setSubmitting(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (err) setError(getErrorMessage(err));
    else navigate('/', { replace: true });
  };

  return (
    <AuthCard title="Nova senha">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="password">Nova senha</label>
          <input id="password" type="password" className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="confirm">Confirmar nova senha</label>
          <input id="confirm" type="password" className="input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
          {submitting && <Spinner />} Salvar nova senha
        </button>
      </form>
    </AuthCard>
  );
}
