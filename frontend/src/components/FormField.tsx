import type { ComponentProps, ReactNode } from 'react';

const controlClass = 'mt-1 w-full rounded border px-3 py-2';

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
        <label htmlFor={id} className="block text-sm font-medium">
          {label}
        </label>
        {labelAside}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-600">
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
    <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
      {children}
    </p>
  ) : (
    <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-800">
      {children}
    </p>
  );
}
