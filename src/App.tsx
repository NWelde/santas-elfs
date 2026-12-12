import { useEffect, useMemo, useState } from 'react';
import type { WorkshopEvent, WorkshopView } from '../shared/workshop';
import { GraphCanvas, type GraphNode } from './GraphCanvas';

// A first workshop screen. Issue #9 turns it into the demo screen.
const KIND_ICON: Record<WorkshopEvent['kind'], string> = {
  assigned: '📋', step: '🔨', granted: '🔑', refused: '🔒', reprimand: '🎅',
  'borrow-requested': '🙋', 'borrow-approved': '✅', 'borrow-denied': '🚫', 'borrow-used': '🎟️',
  done: '🎄', failed: '⚠️',
};

export function App() {
  const [view, setView] = useState<WorkshopView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  async function load() {
    try {
      const response = await fetch('/api/v1/workshop');
      if (!response.ok) throw new Error();
      setView(await response.json());
      setError(null);
    } catch { setError('Santa is not answering. Start the coordinator with npm run dev.'); }
  }

  useEffect(() => {
    void load();
    const feed = new EventSource('/api/v1/events');
    feed.onmessage = () => { void load(); };
    feed.onerror = () => setError('Lost the live feed. Retrying...');
    feed.onopen = () => setError(null);
    return () => feed.close();
  }, []);

  async function post(path: string) {
    const response = await fetch(path, { method: 'POST' });
    if (!response.ok) setError((await response.json().catch(() => ({}))).error ?? 'Santa said no.');
    else void load();
  }

  const latest = view?.events.at(-1);
  const nodes: GraphNode[] = useMemo(() => (view?.elves ?? []).map(elf => {
    const team = view!.teams.find(item => item.name === elf.team);
    return {
      id: elf.id, name: elf.name, subtitle: elf.team, emoji: elf.emoji, color: team?.color ?? 'gray',
      active: latest?.elfId === elf.id, selected: selected === elf.id,
      onSelect: () => setSelected(current => current === elf.id ? null : elf.id),
    };
  }), [view, latest, selected]);

  const pending = view?.borrows.filter(borrow => borrow.status === 'pending') ?? [];
  const events = (view?.events ?? []).filter(event => !selected || event.elfId === selected).slice().reverse();

  return <>
    <header className="topbar">
      <span className="brand">santas-elfs<span className="brand-mark">.</span></span>
      <span className="workspace-label">Santa's workshop</span>
      <span className={`connection ${error ? 'offline' : 'connected'}`}><span className="status-dot" />Secrets: {view?.secretSource ?? 'unknown'}</span>
    </header>
    <main>
      <div className="project-toolbar">
        <div className="breadcrumb"><strong>The North Pole</strong></div>
        <div className="workspace-actions"><button className="primary" onClick={() => void post('/api/v1/demo')}>Run the workshop</button></div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="layout">
        <GraphCanvas nodes={nodes} scope="Workshop" onCoordi={() => setSelected(null)} coordiSelected={!selected}
          onConnection={id => setSelected(id)} connectionSelected={selected} />
        <aside className="inspector">
          <div className="chat-header"><span className="mini">🎅</span><div><strong>Santa's log</strong><small>{selected ? `Only ${view?.elves.find(elf => elf.id === selected)?.name}` : 'Every elf'}</small></div></div>
          <div className="agent-activity">
            {pending.map(borrow => <div key={borrow.id} className="borrow">
              <p><strong>{view?.elves.find(elf => elf.id === borrow.elfId)?.name}</strong> asks to use <code>{borrow.reference}</code> once.</p>
              <p className="hint">{borrow.reason}</p>
              <button className="primary" onClick={() => void post(`/api/v1/borrows/${borrow.id}/approve`)}>Yes, once</button>{' '}
              <button onClick={() => void post(`/api/v1/borrows/${borrow.id}/deny`)}>No</button>
            </div>)}
            {!events.length && <p className="hint">Nothing yet. Press "Run the workshop".</p>}
            {events.map(event => <p key={event.id} className={`log-line ${event.kind}`}><span aria-hidden="true">{KIND_ICON[event.kind]}</span> {event.text}</p>)}
          </div>
        </aside>
      </div>
    </main>
  </>;
}
