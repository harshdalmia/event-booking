import type { ComponentProps, ReactNode } from 'react';

export const controlClass =
  'mt-1.5 w-full rounded-md border border-line bg-ink/60 px-3 py-2 text-bone placeholder:text-dim transition ' +
  'hover:border-ash/40 focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/25 ' +
  'aria-[invalid=true]:border-bad';

interface FieldShellProps {
  id: string;
  label: string;
  error?: string;
  /** Shown to the right of the label, e.g. a "Forgot password?" link. */
  labelAside?: ReactNode;
  /** Classes for the wrapper, e.g. a grid column span. */
  containerClassName?: string;
  children: ReactNode;
}

/** Label + control + error message, wired together for screen readers. */
function FieldShell({ id, label, error, labelAside, containerClassName, children }: FieldShellProps) {
  return (
    <div className={containerClassName}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="block text-[13px] font-medium text-ash">
          {label}
        </label>
        {labelAside}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-[13px] text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

function a11yProps(id: string, error?: string) {
  return { id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined };
}

type InputFieldProps = Omit<FieldShellProps, 'children'> & Omit<ComponentProps<'input'>, 'id'>;

/** A labelled input. Spread React Hook Form's register() into it: {...register('email')}. */
export function InputField({ id, label, error, labelAside, containerClassName, className, ...input }: InputFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error} labelAside={labelAside} containerClassName={containerClassName}>
      <input {...a11yProps(id, error)} className={className ?? controlClass} {...input} />
    </FieldShell>
  );
}

type SelectFieldProps = Omit<FieldShellProps, 'labelAside'> & Omit<ComponentProps<'select'>, 'id'>;

/** A labelled select; pass the <option>s as children. */
export function SelectField({ id, label, error, containerClassName, className, children, ...select }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error} containerClassName={containerClassName}>
      <select {...a11yProps(id, error)} className={className ?? controlClass} {...select}>
        {children}
      </select>
    </FieldShell>
  );
}

/** An error (announced immediately, role="alert") or a success notice (role="status"). */
export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return tone === 'error' ? (
    <p role="alert" className="rounded-md border-l-2 border-bad bg-bad/10 px-3 py-2.5 text-sm text-[#ffc2b8]">
      {children}
    </p>
  ) : (
    <p role="status" className="rounded-md border-l-2 border-ok bg-ok/10 px-3 py-2.5 text-sm text-[#cdeccf]">
      {children}
    </p>
  );
}
