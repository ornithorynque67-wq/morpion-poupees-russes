import { NAME_MAX_LENGTH } from "../../shared/protocol.ts";

export function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span>Votre prénom ou pseudo</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={NAME_MAX_LENGTH}
        autoFocus autoComplete="nickname" />
    </label>
  );
}
