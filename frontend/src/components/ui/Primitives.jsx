import { forwardRef, useId } from 'react';
import { Slot, Tabs as TabsPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui';
import { Check, ChevronDown, LoaderCircle } from 'lucide-react';
import { cn, clamp } from '../../lib/utils';

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled,
    asChild = false,
    children,
    className,
    type = 'button',
    onClick,
    ...props
  },
  ref,
) {
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      ref={ref}
      type={asChild ? undefined : type}
      disabled={asChild ? undefined : disabled || loading}
      aria-disabled={disabled || loading || undefined}
      aria-busy={loading || undefined}
      className={cn('ui-button', `ui-button-${variant}`, `ui-button-${size}`, className)}
      {...props}
      tabIndex={asChild && (disabled || loading) ? -1 : props.tabIndex}
      onClick={(event) => {
        if (disabled || loading) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        onClick?.(event);
      }}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <LoaderCircle className="ui-spin" size={18} aria-hidden="true" />}
          {children}
        </>
      )}
    </Component>
  );
});

function ControlField({ id, label, error, hint, required, children, className }) {
  const message = typeof error === 'string' ? error : error?.message;
  return (
    <div className={cn('ui-field', className)}>
      {label && (
        <label htmlFor={id}>
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {(message || hint) && (
        <p id={`${id}-help`} className={message ? 'ui-field-error' : 'ui-hint'}>
          {message || hint}
        </p>
      )}
    </div>
  );
}
const Control = forwardRef(function Control(
  {
    as: Component = 'input',
    label,
    error,
    hint,
    id: providedId,
    required,
    className,
    fieldClassName,
    'aria-describedby': describedBy,
    children,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  return (
    <ControlField {...{ id, label, error, hint, required }} className={fieldClassName}>
      <div className={Component === 'select' ? 'ui-select-wrap' : undefined}>
        <Component
          ref={ref}
          id={id}
          required={required}
          className={cn('ui-input', Component === 'textarea' && 'ui-textarea', className)}
          aria-invalid={!!error}
          aria-describedby={
            [describedBy, error || hint ? `${id}-help` : ''].filter(Boolean).join(' ') || undefined
          }
          {...props}
        >
          {children}
        </Component>
        {Component === 'select' && <ChevronDown size={16} aria-hidden="true" />}
      </div>
    </ControlField>
  );
});
export const Input = forwardRef(function Input(props, ref) {
  return <Control ref={ref} {...props} />;
});
export const Select = forwardRef(function Select(props, ref) {
  return <Control as="select" ref={ref} {...props} />;
});
export const Textarea = forwardRef(function Textarea(props, ref) {
  return <Control as="textarea" rows={4} ref={ref} {...props} />;
});
export const DatePicker = forwardRef(function DatePicker({ withTime = false, ...props }, ref) {
  return <Input ref={ref} type={withTime ? 'datetime-local' : 'date'} {...props} />;
});
export const DateTime = forwardRef(function DateTime(props, ref) {
  return <DatePicker ref={ref} withTime {...props} />;
});
export const Checkbox = forwardRef(function Checkbox(
  { label, description, indeterminate = false, className, ...props },
  ref,
) {
  const id = useId();
  return (
    <label className={cn('ui-check', className)}>
      <span className="ui-check-control">
        <input
          type="checkbox"
          {...props}
          aria-checked={indeterminate ? 'mixed' : undefined}
          aria-describedby={description ? `${id}-description` : undefined}
          ref={(node) => {
            if (node) node.indeterminate = indeterminate;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
        />
        <Check size={13} aria-hidden="true" />
      </span>
      <span>
        <span className="ui-check-label">{label}</span>
        {description && (
          <span className="ui-hint block" id={`${id}-description`}>
            {description}
          </span>
        )}
      </span>
    </label>
  );
});
export const RadioCard = forwardRef(function RadioCard(
  { label, description, letter, className, ...props },
  ref,
) {
  return (
    <label className={cn('ui-radio-card', className)}>
      <input ref={ref} type="radio" {...props} />
      {letter && (
        <span className="ui-option-letter" aria-hidden="true">
          {letter}
        </span>
      )}
      <span>
        <strong>{label}</strong>
        {description && <span className="ui-hint block">{description}</span>}
      </span>
      <span className="ui-radio-indicator" aria-hidden="true">
        <Check size={14} />
      </span>
    </label>
  );
});
export function Badge({ children, tone = 'neutral', icon: Icon, className }) {
  return (
    <span className={cn('ui-badge', `ui-tone-${tone}`, className)}>
      {Icon && <Icon size={13} aria-hidden="true" />}
      {children}
    </span>
  );
}
export const Chip = Badge;
export function Avatar({ name = 'Student', size = 'md', className }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return (
    <span role="img" aria-label={name} className={cn('ui-avatar', `ui-avatar-${size}`, className)}>
      {initials || 'S'}
    </span>
  );
}
export function Card({ children, className, as: Component = 'section', ...props }) {
  return (
    <Component className={cn('ui-card', className)} {...props}>
      {children}
    </Component>
  );
}
export function StatCard({ label, value, note, icon: Icon, change, tone = 'primary' }) {
  return (
    <Card className="ui-stat">
      <div className="ui-stat-heading">
        <span>{label}</span>
        {Icon && (
          <span className={cn('ui-stat-icon', `ui-tone-${tone}`)}>
            <Icon size={18} aria-hidden="true" />
          </span>
        )}
      </div>
      <strong className="ui-stat-value">{value ?? '—'}</strong>
      <div className="ui-stat-foot">
        {change && <Badge tone={change.tone || 'success'}>{change.label}</Badge>}
        {note && <span>{note}</span>}
      </div>
    </Card>
  );
}
export function Skeleton({ className, style, ...props }) {
  return (
    <span className={cn('ui-skeleton', className)} style={style} aria-hidden="true" {...props} />
  );
}
export function LoadingSkeleton({ rows = 3, label = 'Loading content' }) {
  return (
    <div role="status" aria-label={label} className="ui-skeleton-stack">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} style={{ height: i ? 48 : 24, width: i ? '100%' : '45%' }} />
      ))}
    </div>
  );
}
export function ProgressBar({ value, max = 100, label, showValue = false, tone = 'primary' }) {
  const percentage = clamp(max > 0 ? (Number(value) / max) * 100 : 0, 0, 100);
  return (
    <div className="ui-progress">
      <div className="ui-progress-caption">
        {label && <span>{label}</span>}
        {showValue && <strong>{Math.round(percentage)}%</strong>}
      </div>
      <div
        role="progressbar"
        aria-label={label || 'Progress'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        className="ui-progress-track"
      >
        <span
          style={{
            width: `${percentage}%`,
            background: `hsl(var(--${['primary', 'accent'].includes(tone) ? tone : ['success', 'warning', 'danger'].includes(tone) ? `${tone}-foreground` : 'primary'}))`,
          }}
        />
      </div>
    </div>
  );
}
export function CircularProgress({ value, max = 100, size = 120, label = 'Score', children }) {
  const percentage = clamp(max > 0 ? (Number(value) / max) * 100 : 0, 0, 100);
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      className="ui-score-ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${Math.round(percentage * 100) / 100}%`}
    >
      <svg viewBox="0 0 104 104" aria-hidden="true">
        <circle cx="52" cy="52" r={radius} className="ui-ring-track" />
        <circle
          cx="52"
          cy="52"
          r={radius}
          className="ui-ring-value"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percentage / 100)}
        />
      </svg>
      <span>
        {children || (
          <>
            <strong>
              {Math.round(percentage)}
              <small>%</small>
            </strong>
            <span>{label}</span>
          </>
        )}
      </span>
    </div>
  );
}
export function Tooltip({ content, children, side = 'top' }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content side={side} sideOffset={8} className="cep ui-tooltip">
          {content}
          <TooltipPrimitive.Arrow />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
export function Tabs({ items, value, defaultValue, onValueChange, label = 'Sections', className }) {
  return (
    <TabsPrimitive.Root
      value={value}
      defaultValue={defaultValue || items[0]?.value}
      onValueChange={onValueChange}
      className={cn('ui-tabs', className)}
    >
      <TabsPrimitive.List aria-label={label} className="ui-tab-list">
        {items.map((item) => (
          <TabsPrimitive.Trigger
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            className="ui-tab-trigger"
          >
            {item.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {items.map((item) => (
        <TabsPrimitive.Content key={item.value} value={item.value} className="ui-tab-content">
          {item.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
export function Stepper({ steps, current = 0, onStepChange }) {
  return (
    <nav aria-label="Form progress">
      <ol className="ui-stepper">
        {steps.map((step, index) => (
          <li
            key={step}
            aria-current={index === current ? 'step' : undefined}
            data-complete={index < current}
          >
            <button
              type="button"
              disabled={!onStepChange || index > current}
              onClick={() => onStepChange?.(index)}
            >
              <span className="ui-step-marker">
                {index < current ? <Check size={14} aria-hidden="true" /> : index + 1}
              </span>
              <span>{step}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
