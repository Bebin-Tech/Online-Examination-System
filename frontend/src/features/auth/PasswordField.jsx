import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Input, ProgressBar } from '../../components/ui/index.js';

export function PasswordField({ label = 'Password', registration, error, autoComplete, hint }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="portal-password">
      <Input
        label={label}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        error={error}
        hint={hint}
        {...registration}
      />
      <Button
        size="icon"
        variant="ghost"
        aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </Button>
    </div>
  );
}
export function PasswordStrength({ value = '' }) {
  const length = Array.from(value).length;
  const valid =
    length >= 12 && new TextEncoder().encode(value).length <= 72 && !value.includes('\0');
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((pattern) =>
    pattern.test(value),
  ).length;
  const score = !value ? 0 : !valid ? 1 : length >= 16 && variety >= 3 ? 4 : variety >= 2 ? 3 : 2;
  const labels = [
    'Not entered',
    'Keep going',
    'Meets length rules',
    'Good length and variety',
    'Strong length and variety',
  ];
  return (
    <div className="portal-strength">
      <ProgressBar
        value={score}
        max={4}
        label="Password strength"
        showValue={false}
        tone={score >= 3 ? 'success' : score >= 2 ? 'accent' : 'warning'}
      />
      <p>
        {labels[score]}
        <span>Use a unique password or passphrase.</span>
      </p>
    </div>
  );
}
