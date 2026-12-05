"use client";

import { Fragment } from "react";
import { Check, ChevronDownIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
  count?: number;
  /** Draw a divider above this option. */
  separatorBefore?: boolean;
}

interface MultiSelectFilterProps {
  /** Shown when nothing is picked, and as the first option that clears the picks ("All Status"). */
  allLabel: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  className?: string;
  contentClassName?: string;
}

/**
 * Filter dropdown that picks several values. At most n-1 of n options can be picked:
 * picking every one is the same as "All", so the last unpicked option is disabled.
 */
export function MultiSelectFilter({
  allLabel,
  options,
  selected,
  onChange,
  className,
  contentClassName,
}: MultiSelectFilterProps) {
  const max = Math.max(0, options.length - 1);
  const atMax = selected.length >= max;
  const labelOf = (value: string) => options.find((o) => o.value === value)?.label ?? value;

  const toggle = (value: string) => {
    if (selected.includes(value)) onChange(selected.filter((v) => v !== value));
    else if (!atMax) onChange([...selected, value]);
  };

  const summary = selected.length ? labelOf(selected[0]) : allLabel;
  const title = selected.length ? selected.map(labelOf).join(", ") : undefined;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        title={title}
        className={cn(
          "min-w-0 overflow-hidden border-input focus-visible:border-brand/60 focus-visible:ring-ring dark:bg-input/30 dark:hover:bg-input/50 flex h-9 items-center justify-between gap-2 rounded-lg border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-2",
          className
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{summary}</span>
          {selected.length > 1 && (
            <span className="shrink-0 rounded-full border border-brand/30 bg-brand/10 px-1.5 text-xs font-medium leading-5 text-brand-link">
              +{selected.length - 1}
            </span>
          )}
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground opacity-50" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        className={cn("min-w-(--radix-dropdown-menu-trigger-width) max-h-80", contentClassName)}
      >
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            onChange([]);
          }}
          className="pr-8"
        >
          {allLabel}
          {selected.length === 0 && (
            <Check className="absolute right-2 size-4 text-foreground" />
          )}
        </DropdownMenuItem>

        {options.map((option) => {
          const checked = selected.includes(option.value);
          const disabled = !checked && atMax;
          return (
            <Fragment key={option.value}>
              {option.separatorBefore && <DropdownMenuSeparator />}
              <DropdownMenuItem
                role="menuitemcheckbox"
                aria-checked={checked}
                disabled={disabled}
                title={disabled ? `Up to ${max} can be picked. Choose “${allLabel}” to see every one.` : undefined}
                onSelect={(e) => {
                  // Keep the menu open so several values can be picked in one go.
                  e.preventDefault();
                  toggle(option.value);
                }}
                className="pr-8"
              >
                <span className="truncate">{option.label}</span>
                {option.count !== undefined && (
                  <span className="shrink-0 text-muted-foreground">({option.count})</span>
                )}
                {checked && <Check className="absolute right-2 size-4 text-foreground" />}
              </DropdownMenuItem>
            </Fragment>
          );
        })}

        {atMax && options.length > 1 && (
          <p className="border-t px-2 pt-2 pb-1 mt-1 text-xs text-muted-foreground">
            Up to {max} of {options.length} can be picked
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
