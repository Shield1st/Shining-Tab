import { switchClass } from './styles';

export function Switch({
  id,
  checked,
  onChange,
  testId,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  testId?: string;
}) {
  return (
    <input
      id={id}
      data-testid={testId}
      type="checkbox"
      role="switch"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className={switchClass}
    />
  );
}
