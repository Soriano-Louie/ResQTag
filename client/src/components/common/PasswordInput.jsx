import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { twMerge } from 'tailwind-merge';

export default function PasswordInput({ visibilityLabel = 'password', className = '', ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <input {...props} type={visible ? 'text' : 'password'} className={twMerge(className, 'pr-12')} />
      <button
        type="button"
        onClick={() => setVisible(current => !current)}
        aria-label={`${visible ? 'Hide' : 'Show'} ${visibilityLabel}`}
        aria-pressed={visible}
        title={`${visible ? 'Hide' : 'Show'} ${visibilityLabel}`}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-500 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </>
  );
}
