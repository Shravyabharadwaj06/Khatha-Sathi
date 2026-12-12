import React from 'react';
import { Check, AlertCircle } from 'lucide-react';

export default function Toast({ toast }) {
  if (!toast) return null;
  const Icon = toast.tone === 'error' ? AlertCircle : Check;
  return (
    <div className={`toast toast--${toast.tone || 'ok'}`} role="status" aria-live="polite">
      <Icon size={19} strokeWidth={2.5} aria-hidden="true" />
      <span>{toast.message}</span>
    </div>
  );
}
