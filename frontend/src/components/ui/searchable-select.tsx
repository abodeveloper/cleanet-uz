import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface SearchableSelectOption {
  value: string;
  label: string;
  keywords?: string;
}

interface SearchableSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  emptyValue?: string;
  className?: string;
  id?: string;
}

function normalizeSearchText(text: string) {
  return text.toLowerCase().replace(/\s+/g, "");
}

function matchesSearch(query: string, option: SearchableSelectOption) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const haystack = normalizeSearchText(
    `${option.label} ${option.keywords ?? ""}`,
  );
  return haystack.includes(normalizedQuery);
}

export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder = "Tanlang",
  searchPlaceholder = "Qidirish...",
  emptyMessage = "Natija topilmadi",
  disabled,
  emptyValue = "__empty__",
  className,
  id,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const selectedOption = options.find((option) => option.value === value);
  const filteredOptions = options.filter((option) =>
    matchesSearch(query, option),
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
    }
    setOpen(nextOpen);
  };

  return (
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
            !selectedOption && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">
            {selectedOption?.label ?? placeholder}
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
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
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
              const isSelected = value === option.value;

              return (
                <button
                  key={option.value || emptyValue}
                  type="button"
                  className={cn(
                    "relative flex w-full cursor-default select-none items-center rounded-md py-2 pl-2 pr-8 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground",
                    isSelected && "bg-accent/60",
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onValueChange(option.value);
                    setOpen(false);
                  }}
                >
                  {/* Ro'yxatda nom TO'LIQ: telefonda «Adyol yuvish (1 kishilik, q…»
                      qalin/yupqani yashirib, noto'g'ri tanlovga olib kelardi. */}
                  <span className="min-w-0 break-words">{option.label}</span>
                  {isSelected && (
                    <span className="absolute right-2 flex size-3.5 items-center justify-center">
                      <Check className="size-4" />
                    </span>
                  )}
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
  );
}
