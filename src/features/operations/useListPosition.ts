import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType, useNavigate } from 'react-router-dom';
import { useSession } from '../../lib/session';

type Position = { id: string; top: number; left: number; tableTop?: number; offset: number; searchKey?: string; direct?: boolean };
// Free text stays in memory, never in the URL or browser history.
const searches = new Map<string, string>();
useSession.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) searches.clear();
});
export function restoreSearch(saved?: Position) {
  return saved?.searchKey ? searches.get(saved.searchKey) ?? '' : '';
}

export function useListPosition(offset: number, query: string, busy: boolean, ready: boolean) {
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigationType();
  const position = useRef<Position | null>(navigation === 'POP' ? location.state?.listPosition ?? null : null);
  const wasBusy = useRef(false);
  const opened = useRef<Position | null>(null);
  const table = useRef<HTMLDivElement>(null);
  const row = (id: string) => Array.from(table.current?.querySelectorAll('[data-record]') ?? []).find((element) => element.getAttribute('data-record') === id);
  function capture(id: string, direct = false) {
    const target = row(id);
    if (!target) return;
    const top = target.getBoundingClientRect().top;
    const button = target.querySelector(direct ? '.record-card footer button' : '.row-actions-trigger');
    const bounds = button?.getBoundingClientRect();
    const visible = bounds && bounds.bottom <= window.innerHeight && bounds.top >= 0;
    opened.current = {
      id, top: visible ? top : top - (bounds?.top ?? top) + window.innerHeight / 2,
      left: table.current?.scrollLeft ?? 0, tableTop: table.current?.scrollTop ?? 0, offset, direct,
    };
  }
  function remember(id: string) {
    if (opened.current?.id !== id) capture(id);
    if (!opened.current) return;
    const searchKey = query ? crypto.randomUUID() : undefined;
    if (searchKey) {
      if (searches.size >= 20) searches.delete(searches.keys().next().value!);
      searches.set(searchKey, query);
    }
    position.current = { ...opened.current, searchKey };
    opened.current = null;
    wasBusy.current = false;
    navigate(location.pathname + location.search, { replace: true, state: { ...location.state, listPosition: position.current } });
  }
  useLayoutEffect(() => {
    const saved = position.current;
    if (busy) { wasBusy.current = true; return; }
    if (!saved || !ready || (!wasBusy.current && navigation !== 'POP')) return;
    let cancelled = false;
    let frame = requestAnimationFrame(() => {
      const animations = [table.current?.closest('.route-content-enter'), table.current?.closest('.data-content-enter')]
        .flatMap(element => element?.getAnimations?.() ?? []);
      if (animations.length) {
        void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
          if (!cancelled) frame = requestAnimationFrame(restore);
        });
      } else restore();
    });
    function restore() {
      if (!saved || cancelled) return;
      const target = row(saved.id);
      if (!target || !table.current || saved.offset !== offset) {
        document.querySelector<HTMLInputElement>('.list-toolbar input')?.focus();
        position.current = null;
        return;
      }
      table.current.scrollLeft = saved.left;
      // The table can scroll independently of the page. Restore it before measuring the row.
      table.current.scrollTop = saved.tableTop ?? 0;
      let parent = table.current.parentElement;
      while (parent && (!/(auto|scroll)/.test(getComputedStyle(parent).overflowY) || parent.scrollHeight <= parent.clientHeight)) {
        parent = parent.parentElement;
      }
      const container = parent ?? document.scrollingElement;
      if (container) container.scrollTop += target.getBoundingClientRect().top - saved.top;
      const trigger = saved.direct ? target.querySelector<HTMLButtonElement>('.record-card footer button') : null;
      (trigger ?? target.querySelector<HTMLButtonElement>('.row-actions-trigger'))?.focus({ preventScroll: true });
      position.current = null;
    }
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [busy, ready, offset, navigation]);
  return { table, capture, remember };
}
