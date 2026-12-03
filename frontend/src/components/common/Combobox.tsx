import { Combobox as Base } from '@base-ui/react/combobox';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  value: number;
  label: string;
  description?: string;
}

interface Props {
  options: ComboboxOption[];
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
  empty?: string;
  // Passed by FormField: label, hint and error wiring.
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
}

/** Searchable single choice (design-system §7: system and office lists), on Base UI's ARIA combobox. */
export function Combobox({
  options,
  value,
  onChange,
  placeholder,
  disabled,
  empty = 'No matches.',
  ...aria
}: Props) {
  const selected = options.find((o) => o.value === value) ?? null;
  return (
    <Base.Root
      items={options}
      value={selected}
      onValueChange={(o) => onChange((o as ComboboxOption | null)?.value ?? null)}
      isItemEqualToValue={(a: ComboboxOption, b: ComboboxOption) => a.value === b.value}
      disabled={disabled}
    >
      <Base.InputGroup className="relative">
        <Base.Input
          {...aria}
          placeholder={placeholder}
          className={cn(
            'h-9 w-full rounded-md border border-input bg-white pr-16 pl-2.5 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive md:text-sm',
          )}
        />
        <div className="absolute inset-y-0 right-1 flex items-center">
          {selected && (
            <Base.Clear
              aria-label="Clear"
              className="flex size-7 items-center justify-center text-slate-600"
            >
              <X aria-hidden className="size-4" />
            </Base.Clear>
          )}
          <Base.Trigger
            aria-label="Show options"
            className="flex size-7 items-center justify-center text-slate-600"
          >
            <ChevronDown aria-hidden className="size-4" />
          </Base.Trigger>
        </div>
      </Base.InputGroup>
      <Base.Portal>
        <Base.Positioner sideOffset={4} className="z-50">
          <Base.Popup className="w-[var(--anchor-width)] max-w-[var(--available-width)] rounded-md border border-slate-200 bg-white shadow-lg">
            <Base.Empty className="p-3 text-slate-600 empty:hidden">{empty}</Base.Empty>
            <Base.List className="max-h-[min(20rem,var(--available-height))] overflow-y-auto py-1">
              {(o: ComboboxOption) => (
                <Base.Item
                  key={o.value}
                  value={o}
                  className="grid cursor-default grid-cols-[1rem_1fr] items-start gap-2 px-2 py-1.5 outline-none select-none data-highlighted:bg-navy-50"
                >
                  <Base.ItemIndicator className="col-start-1 mt-0.5">
                    <Check aria-hidden className="size-4" />
                  </Base.ItemIndicator>
                  <span className="col-start-2">
                    <span className="block">{o.label}</span>
                    {o.description && (
                      <span className="block text-sm text-slate-600">{o.description}</span>
                    )}
                  </span>
                </Base.Item>
              )}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
