"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface IStringListInputProps {
  id: string;
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  helperText?: string;
  maxItems?: number;
  disabled?: boolean;
  displayMode?: "tags" | "rows";
}

export function StringListInput({
  id,
  label,
  items,
  onChange,
  placeholder = "Add an item and press Enter",
  helperText,
  maxItems = 30,
  disabled = false,
  displayMode = "rows",
}: IStringListInputProps) {
  const [draft, setDraft] = useState("");

  function addItem() {
    const trimmed = draft.trim();
    if (!trimmed || items.length >= maxItems) return;
    if (displayMode === "tags" && items.some((existing) => existing === trimmed)) {
      setDraft("");
      return;
    }
    onChange([...items, trimmed]);
    setDraft("");
  }

  function removeItem(index: number) {
    onChange(items.filter((_, idx) => idx !== index));
  }

  function moveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-[11px] font-mono text-muted-foreground">
          {items.length}/{maxItems}
        </span>
      </div>

      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          disabled={disabled || items.length >= maxItems}
        />
        <Button
          type="button"
          variant="outline"
          onClick={addItem}
          disabled={disabled || !draft.trim() || items.length >= maxItems}
          aria-label={`Add to ${label}`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add</span>
        </Button>
      </div>

      {helperText && <p className="text-xs text-muted-foreground">{helperText}</p>}

      {items.length > 0 &&
        (displayMode === "tags" ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {items.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs font-mono text-foreground"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  disabled={disabled}
                  aria-label={`Remove ${item}`}
                  className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <ul className="space-y-1.5 pt-1">
            {items.map((item, idx) => (
              <li
                key={`${idx}-${item.slice(0, 16)}`}
                className="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-sm text-foreground"
              >
                <span className="min-w-0 flex-1 break-words pt-0.5">{item}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={disabled || idx === 0}
                    aria-label={`Move item ${idx + 1} up`}
                    className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={disabled || idx === items.length - 1}
                    aria-label={`Move item ${idx + 1} down`}
                    className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    disabled={disabled}
                    aria-label={`Remove item ${idx + 1}`}
                    className="rounded p-1 text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
