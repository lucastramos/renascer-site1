import { useEffect, useState } from 'react';
import { MailCheck, MailWarning, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getErrorMessage } from '../lib/errors';
import { Spinner } from './ui';

const COOLDOWN = 60;

/**
 * Ajuda para quem não achou o e-mail de confirmação:
 * onde procurar (Spam/Promoções), como marcar "Não é spam" e reenviar o link.
 */
export function ConfirmEmailHelp({ email, compact = false }: { email: string; compact?: boolean }) {
  const [wait, setWait] = useState(compact ? 0 : COOLDOWN);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    setMsg(null);
    setSending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: `${window.location.origin}/entrar` },
      });
      if (error) throw error;
      setMsg({ ok: true, text: `Enviamos de novo para ${email}.` });
      setWait(COOLDOWN);
    } catch (e) {
      setMsg({ ok: false, text: getErrorMessage(e) });
      setWait(COOLDOWN);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`rounded-xl border border-line bg-muted/60 p-4 text-sm ${compact ? 'mt-3' : 'mt-5'}`}>
      <p className="flex items-center gap-2 font-semibold">
        <MailWarning className="h-4 w-4 text-brand-600" /> Não achou o e-mail?
      </p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink-soft">
        <li>
          Procure na pasta <strong>Spam</strong> (ou <strong>Lixo eletrônico</strong>) e, no Gmail, também em{' '}
          <strong>Promoções</strong>. O remetente é <strong>Renascer Gráfica</strong>.
        </li>
        <li>
          Se estiver no spam, abra e toque em <strong>"Não é spam"</strong> antes de clicar no link. Assim os próximos e-mails
          chegam na caixa de entrada.
        </li>
        <li>O e-mail pode levar alguns minutos para chegar.</li>
      </ol>
      <button
        type="button"
        className="btn-secondary mt-3 w-full"
        onClick={resend}
        disabled={sending || wait > 0 || !email}
      >
        {sending ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
        {wait > 0 ? `Reenviar e-mail (aguarde ${wait}s)` : 'Reenviar e-mail de confirmação'}
      </button>
      {msg && (
        <p className={`mt-2 flex items-center gap-1.5 text-xs ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>
          {msg.ok && <MailCheck className="h-3.5 w-3.5" />} {msg.text}
        </p>
      )}
    </div>
  );
}
