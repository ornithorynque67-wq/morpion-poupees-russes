import { VARIANTS, type Variant } from "../../engine/variants.ts";
import { VARIANT_NAMES } from "../text.ts";

const HINTS: Record<Variant, string> = { small: "Rapide, 3 à aligner", large: "Stratégique, 4 à aligner" };

export function VariantField({ value, onChange }: { value: Variant; onChange: (value: Variant) => void }) {
  return (
    <fieldset className="variants">
      <legend>Plateau</legend>
      {VARIANTS.map((variant) => (
        <label key={variant} className="variant">
          <input type="radio" name="variant" checked={value === variant} onChange={() => onChange(variant)} />
          <strong>{VARIANT_NAMES[variant]}</strong>
          <span>{HINTS[variant]}</span>
        </label>
      ))}
    </fieldset>
  );
}
