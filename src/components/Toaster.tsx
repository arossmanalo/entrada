import { Check } from 'lucide-react';
import { useToasts } from './toast';
import './Toaster.css';

/** Where showToast's messages appear; screen readers hear each one as it arrives. */
export function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <p key={toast.id} className="toast" data-leaving={toast.leaving ? '' : undefined}>
          <Check size={16} aria-hidden="true" />
          {toast.message}
        </p>
      ))}
    </div>
  );
}
