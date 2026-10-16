import type { ReactNode } from 'react';
import { Clock, Mail, MapPin, MessageCircle } from 'lucide-react';
import { EmptyState, PageHeader } from '../components/ui';
import { config } from '../lib/config';
import { whatsappLink } from '../lib/whatsapp';

export default function Contact() {
  const wa = whatsappLink('Olá! Vim pelo site e gostaria de mais informações.');
  const formattedPhone = config.whatsappNumber.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

  const items = [
    wa && {
      icon: MessageCircle,
      title: 'WhatsApp',
      value: formattedPhone,
      action: (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary mt-3">
          Chamar no WhatsApp
        </a>
      ),
    },
    config.contactEmail && {
      icon: Mail,
      title: 'E-mail',
      value: config.contactEmail,
      action: (
        <a href={`mailto:${config.contactEmail}`} className="btn-secondary mt-3">
          Enviar e-mail
        </a>
      ),
    },
    config.contactAddress && { icon: MapPin, title: 'Endereço', value: config.contactAddress },
    config.contactHours && { icon: Clock, title: 'Horário de atendimento', value: config.contactHours },
  ].filter(Boolean) as { icon: typeof Mail; title: string; value: string; action?: ReactNode }[];

  return (
    <div className="container-page py-10">
      <PageHeader title="Contato" subtitle="Fale com a gente para dúvidas, prazos e orçamentos." />
      {items.length === 0 ? (
        <EmptyState title="Contato em breve" description="As informações de contato ainda não foram configuradas." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((i) => (
            <div key={i.title} className="card flex flex-col">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <i.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-semibold">{i.title}</h2>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-soft">{i.value}</p>
              {i.action && <div>{i.action}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
