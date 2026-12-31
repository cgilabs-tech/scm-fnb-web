import { useRef, useState } from 'react';
import type { NavigationItem } from '../lib/contract';
import { Dialog } from '../shared/ui/Dialog';
import { navigationPath } from './navigation-routes';

function normalize(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function MenuSearch({ items, onClose, onSelect }: {
  items: NavigationItem[]; onClose: () => void; onSelect: (path: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const results = useRef<HTMLDivElement>(null);
  const term = normalize(query);
  const words = term.split(' ');
  const entries = items.filter(item => item.placement === 'MAIN' || item.placement === 'FOOTER').flatMap(item => {
    const direct = navigationPath(item.routeKey);
    return (direct ? [item] : item.children).flatMap(child => {
      const path = navigationPath(child.routeKey);
      const group = direct ? '' : item.label;
      const label = normalize(child.label);
      const text = normalize(`${group} ${child.label}`);
      if (!path || !words.every(word => text.includes(word))) return [];
      const rank = label.split(' ').includes(term) ? 0 : label.includes(term) ? 1 : 2;
      return [{ path, group, label: child.label, rank }];
    });
  }).sort((a, b) => a.rank - b.rank);
  const active = Math.min(index, entries.length - 1);
  return <Dialog title="Cari menu" onClose={onClose} className="menu-search-dialog">
    <input type="search" aria-label="Cari nama menu atau kelompok" placeholder="Cari nama menu atau kelompok" autoFocus
      value={query} onChange={event => { setQuery(event.target.value); setIndex(0); if (results.current) results.current.scrollTop = 0; }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || !entries.length) return;
        if (event.key === 'Enter') { event.preventDefault(); onSelect(entries[active].path); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
          setIndex(next);
          results.current?.children[next]?.scrollIntoView?.({ block: 'nearest' });
        }
      }} />
    <p className="menu-search-hint" role="status">{entries.length ? `${entries.length} menu · ↑ ↓ Pilih · Enter Buka` : 'Menu tidak ditemukan. Coba nama lain atau nama kelompok.'}</p>
    <div className="menu-search-results" ref={results}>
      {entries.map((entry, i) => <button key={entry.path} type="button" className={active === i ? 'selected' : ''}
        onFocus={() => setIndex(i)} onClick={() => onSelect(entry.path)}>
        <strong>{entry.label}</strong>{entry.group && <small>{entry.group}</small>}
      </button>)}
    </div>
  </Dialog>;
}
