import { useState } from 'react';
import { FileText } from 'lucide-react';
import { getErrorMessage } from '../lib/errors';
import { getProofUrl } from '../services/storageService';
import { Spinner } from './ui';

/** Abre o comprovante numa nova aba (link temporário, só dono e admin conseguem gerar). */
export function ProofViewButton({ path, fileName, className = 'btn-secondary' }: {
  path: string;
  fileName?: string | null;
  className?: string;
}) {
  const [loading, setLoading] = useState(false);

  const open = async () => {
    // Abre a aba já no clique (evita bloqueio de pop-up no celular) e depois carrega o link
    const tab = window.open('', '_blank');
    setLoading(true);
    try {
      const url = await getProofUrl(path);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (e) {
      tab?.close();
      alert(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <button type="button" className={className} onClick={open} disabled={loading}>
      {loading ? <Spinner /> : <FileText className="h-4 w-4 shrink-0" />}
      <span className="truncate">{fileName ? `Ver comprovante (${fileName})` : 'Ver comprovante'}</span>
    </button>
  );
}
