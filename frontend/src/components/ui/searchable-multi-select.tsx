import * as React from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
  keywords?: string;
}

interface SearchableMultiSelectProps {
  values: string[];
  onValuesChange: (values: string[]) => void;
  options: MultiSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

function normalizeSearchText(text: string) {
  return text.toLowerCase().replace(/\s+/g, "");
}

function matchesSearch(query: string, option: MultiSelectOption) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  const haystack = normalizeSearchText(
    `${option.label} ${option.keywords ?? ""}`,
  );
  return haystack.includes(normalizedQuery);
}

export function SearchableMultiSelect({
  values,
  onValuesChange,
  options,
  placeholder = "Tanlang",
  searchPlaceholder = "Qidirish...",
  emptyMessage = "Natija topilmadi",
  disabled,
  className,
  id,
}: SearchableMultiSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const selectedOptions = options.filter((o) => values.includes(o.value));
  const filteredOptions = options.filter((option) =>
    matchesSearch(query, option),
  );

  const toggle = (value: string) => {
    onValuesChange(
      values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value],
    );
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setQuery("");
    setOpen(nextOpen);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <Popover open={open} onOpenChange={handleOpenChange} modal>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "min-w-0 w-full justify-between border border-input bg-card px-3 font-normal hover:bg-card dark:bg-muted dark:hover:bg-muted",
              !selectedOptions.length && "text-muted-foreground",
            )}
          >
            <span className="truncate">
              {selectedOptions.length
                ? `${selectedOptions.length} — ${selectedOptions
                    .map((o) => o.label)
                    .join(", ")}`
                : placeholder}
            </span>
            <ChevronDown className="size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[var(--radix-popover-trigger-width)] max-w-[var(--radix-popover-trigger-width)] p-0"
          align="start"
          side="bottom"
          sideOffset={4}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            window.requestAnimationFrame(() => inputRef.current?.focus());
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 size-4 shrink-0 opacity-50" />
            <Input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              className="h-10 border-0 bg-transparent px-0 shadow-none focus-visible:bg-transparent focus-visible:ring-0 dark:border-0 dark:bg-transparent dark:focus-visible:bg-transparent"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  setOpen(false);
                }
              }}
            />
          </div>
          <div className="max-h-64 overflow-y-auto overscroll-contain p-1">
            {filteredOptions.length ? (
              filteredOptions.map((option) => {
                const isSelected = values.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={cn(
                      "relative flex w-full cursor-default select-none items-center rounded-md py-2 pl-8 pr-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground",
                      isSelected && "bg-accent/60",
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => toggle(option.value)}
                  >
                    {isSelected && (
                      <span className="absolute left-2 flex size-3.5 items-center justify-center">
                        <Check className="size-4" />
                      </span>
                    )}
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {emptyMessage}
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Tanlanganlar — olib tashlanadigan chiplar */}
      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedOptions.map((o) => (
            <span
              key={o.value}
              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 py-1 pl-3 pr-1.5 text-xs text-primary"
            >
              {o.label}
              <button
                type="button"
                onClick={() => toggle(o.value)}
                className="flex size-4 items-center justify-center rounded-full hover:bg-primary/20"
                aria-label="remove"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
