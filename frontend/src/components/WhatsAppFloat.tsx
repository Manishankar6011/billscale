import React from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { formatWhatsAppPhone } from '../utils/whatsapp';
import { trackEvent } from '../utils/analytics';

const PUBLIC_PATHS = new Set(['/', '/pricing', '/register', '/login', '/contact']);
const SUPPORT_WHATSAPP = import.meta.env.VITE_SUPPORT_WHATSAPP || '917061338807';

const WhatsAppFloat: React.FC = () => {
  const { pathname } = useLocation();

  if (!PUBLIC_PATHS.has(pathname)) {
    return null;
  }

  const phone = formatWhatsAppPhone(SUPPORT_WHATSAPP) || '917061338807';
  const message = encodeURIComponent(
    'Namaste! Mujhe BillScale GST Billing & Digital Catalog ka 30-sec demo chahiye.'
  );
  const href = `https://wa.me/${phone}?text=${message}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackEvent('Lead', { source: 'whatsapp_float', path: pathname })}
      aria-label="WhatsApp Demo and Help"
      className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-[0_14px_30px_-8px_rgba(5,150,105,0.6)] hover:-translate-y-0.5 active:scale-95 transition-all"
    >
      <MessageCircle size={18} className="shrink-0" />
      <span className="hidden sm:inline">Demo on WhatsApp</span>
      <span className="sm:hidden">WhatsApp</span>
    </a>
  );
};

export default WhatsAppFloat;
