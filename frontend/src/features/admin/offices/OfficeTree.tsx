import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Office } from '../api';

interface Props {
  offices: Office[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  /** When set, shows matches and their ancestors, all expanded. */
  filter: string;
}

/**
 * W10 keyboard-operable ARIA tree (WAI-ARIA APG tree view): ↑/↓ move, → expands or enters,
 * ← collapses or goes to the parent, Home/End, Enter or Space selects. One roving tab stop.
 */
export function OfficeTree({ offices, selectedId, onSelect, filter }: Props) {
  const children = useMemo(() => {
    const m = new Map<number | null, Office[]>();
    const ids = new Set(offices.map((o) => o.id));
    for (const o of offices) {
      // The admin's top office has a parent outside their scope: treat it as a root.
      const key = o.parentId !== null && ids.has(o.parentId) ? o.parentId : null;
      m.set(key, [...(m.get(key) ?? []), o]);
    }
    return m;
  }, [offices]);

  const q = filter.trim().toLowerCase();
  const visibleIds = useMemo(() => {
    if (!q) return null;
    const keep = new Set<number>();
    for (const o of offices) {
      if (o.name.toLowerCase().includes(q) || o.code.toLowerCase().includes(q)) {
        // Keep every ancestor so the match is shown in place.
        o.path
          .split('/')
          .filter(Boolean)
          .forEach((id) => keep.add(Number(id)));
      }
    }
    return keep;
  }, [offices, q]);

  const roots = children.get(null) ?? [];
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set(roots.map((r) => r.id)));
  const [focusId, setFocusId] = useState<number | null>(selectedId ?? roots[0]?.id ?? null);
  // A newly selected office (e.g. just added) must be visible: expand its ancestors once.
  const [shownSelection, setShownSelection] = useState<number | null>(null);
  if (selectedId !== shownSelection) {
    setShownSelection(selectedId);
    const path = offices
      .find((o) => o.id === selectedId)
      ?.path.split('/')
      .filter(Boolean);
    if (path) setExpanded((s) => new Set([...s, ...path.slice(0, -1).map(Number)]));
  }
  const refs = useRef(new Map<number, HTMLLIElement>());

  const isOpen = (id: number) => (visibleIds ? true : expanded.has(id));
  const kids = (id: number | null) =>
    (children.get(id) ?? []).filter((o) => !visibleIds || visibleIds.has(o.id));

  // Visible items in display order, with their parent, for arrow-key navigation.
  const flat: { o: Office; parent: number | null }[] = [];
  const walk = (parent: number | null) => {
    for (const o of kids(parent)) {
      flat.push({ o, parent });
      if (isOpen(o.id)) walk(o.id);
    }
  };
  walk(null);

  const move = (id: number | undefined | null) => {
    if (id == null) return;
    setFocusId(id);
    refs.current.get(id)?.focus();
  };
  const toggle = (id: number, open: boolean) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (open) n.add(id);
      else n.delete(id);
      return n;
    });

  const onKey = (e: KeyboardEvent, o: Office) => {
    const i = flat.findIndex((f) => f.o.id === o.id);
    const hasKids = kids(o.id).length > 0;
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(flat[i + 1]?.o.id),
      ArrowUp: () => move(flat[i - 1]?.o.id),
      Home: () => move(flat[0]?.o.id),
      End: () => move(flat.at(-1)?.o.id),
      ArrowRight: () => {
        if (!hasKids) return;
        if (isOpen(o.id)) move(kids(o.id)[0]?.id);
        else toggle(o.id, true);
      },
      ArrowLeft: () => {
        if (hasKids && isOpen(o.id) && !visibleIds) toggle(o.id, false);
        else move(flat[i]?.parent);
      },
      Enter: () => onSelect(o.id),
      ' ': () => onSelect(o.id),
    };
    const action = keys[e.key];
    if (action) {
      e.preventDefault();
      e.stopPropagation();
      action();
    }
  };

  const tabStop = flat.some((f) => f.o.id === focusId) ? focusId : flat[0]?.o.id;

  const render = (parent: number | null, level: number) =>
    kids(parent).map((o) => {
      const sub = kids(o.id);
      const open = isOpen(o.id);
      return (
        <li
          key={o.id}
          ref={(el) => {
            if (el) refs.current.set(o.id, el);
            else refs.current.delete(o.id);
          }}
          role="treeitem"
          aria-labelledby={`office-node-${o.id}`}
          aria-level={level}
          aria-selected={o.id === selectedId}
          aria-expanded={sub.length ? open : undefined}
          tabIndex={o.id === tabStop ? 0 : -1}
          onKeyDown={(e) => onKey(e, o)}
          onFocus={(e) => e.target === e.currentTarget && setFocusId(o.id)}
          className="outline-none focus-visible:[&>div]:ring-3 focus-visible:[&>div]:ring-ring/50"
        >
          <div
            className={cn(
              'flex items-center gap-1 rounded-md py-1.5 pr-2 hover:bg-slate-100',
              o.id === selectedId && 'bg-navy-50 font-semibold text-navy-700',
              !o.isActive && 'text-slate-500',
            )}
            style={{ paddingLeft: `${(level - 1) * 1.25 + 0.25}rem` }}
            onClick={() => {
              setFocusId(o.id);
              onSelect(o.id);
            }}
          >
            {sub.length ? (
              <span
                aria-hidden
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(o.id, !open);
                }}
                className="cursor-pointer"
              >
                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </span>
            ) : (
              <span className="w-4" />
            )}
            <span id={`office-node-${o.id}`}>{o.name}</span>
            {!o.isActive && <span className="text-xs">(inactive)</span>}
          </div>
          {sub.length > 0 && open && <ul role="group">{render(o.id, level + 1)}</ul>}
        </li>
      );
    });

  if (!flat.length) return <p className="p-2 text-slate-600">No offices match "{filter}".</p>;
  return (
    <ul role="tree" aria-label="Offices" className="space-y-0.5">
      {render(null, 1)}
    </ul>
  );
}
