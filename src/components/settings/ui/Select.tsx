import type { ChangeEvent, ReactNode } from 'react';
import { selectClass } from './styles';

export function Select({
  id,
  value,
  onChange,
  children,
  disabled,
  testId,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <select
      id={id}
      data-testid={testId}
      value={value}
      disabled={disabled}
      onChange={(event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value)}
      className={selectClass}
    >
      {children}
    </select>
  );
}
