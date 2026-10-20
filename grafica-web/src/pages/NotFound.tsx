import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <div className="container-page py-16">
      <EmptyState
        icon={<SearchX className="h-6 w-6" />}
        title="Página não encontrada"
        description="O endereço acessado não existe ou foi alterado."
        action={
          <Link to="/" className="btn-primary">
            Voltar ao início
          </Link>
        }
      />
    </div>
  );
}
