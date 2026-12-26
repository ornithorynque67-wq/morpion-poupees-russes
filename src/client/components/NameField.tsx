import { NAME_MAX_LENGTH } from "../../shared/protocol.ts";

export function NameField({ value, onChange, focus = true, ranked = false }: {
  value: string; onChange: (value: string) => void; focus?: boolean;
  /** Ce pseudo sera affiché dans le classement général. */
  ranked?: boolean;
}) {
  return (
    <label className="field">
      <span>Votre pseudo{ranked && ", affiché dans le classement"}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={NAME_MAX_LENGTH}
        autoFocus={focus} autoComplete="nickname" />
    </label>
  );
}
