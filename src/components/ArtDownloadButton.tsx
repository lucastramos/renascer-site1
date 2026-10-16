import { useState } from 'react';
import { Download } from 'lucide-react';
import { getErrorMessage } from '../lib/errors';
import { getArtDownloadUrl } from '../services/storageService';
import { Spinner } from './ui';

export function ArtDownloadButton({ path, fileName }: { path: string; fileName: string | null }) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      const url = await getArtDownloadUrl(path, fileName);
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      alert(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <button type="button" onClick={handleClick} disabled={loading} className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
      {loading ? <Spinner /> : <Download className="h-4 w-4 shrink-0" />}
      <span className="truncate">{fileName ?? 'Baixar arquivo'}</span>
    </button>
  );
}
