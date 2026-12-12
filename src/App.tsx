import { useEffect, useMemo, useRef, useState } from 'react';
import type { OnePasswordFeature, WorkshopEvent, WorkshopView } from '../shared/workshop';
import { MAX_TASK_TITLE, ONE_PASSWORD_FEATURES } from '../shared/workshop';
import { GraphCanvas, type GraphNode } from './GraphCanvas';
import { scores } from './workshopEffects';
import { useWorkshopSound } from './useWorkshopSound';

const KIND_ICON: Record<WorkshopEvent['kind'], string> = {
  posted: '📌', assigned: '📜', step: '🔨', granted: '🔑', refused: '🔒', reprimand: '🎅', handoff: '🔀',
  'borrow-requested': '🙋', 'borrow-approved': '🎁', 'borrow-denied': '🚫', 'borrow-used': '🎟️',
  done: '🎄', failed: '⚠️',
};

// Snowflakes are decoration only: fixed positions so the page never reflows.
const FLAKES = Array.from({ length: 36 }, (_, index) => ({
  left: (index * 37) % 100, delay: (index * 0.71) % 9, duration: 7 + (index % 6), size: 8 + (index % 4) * 4,
}));
const LIGHTS = ['red', 'gold', 'green', 'blue'];

export function App() {
  const [view, setView] = useState<WorkshopView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const { enabled, failed, toggle, play } = useWorkshopSound();
  const latestRequest = useRef(0);

  async function load() {
    const request = ++latestRequest.current;
    try {
      const response = await fetch('/api/v1/workshop');
      if (!response.ok) throw new Error();
      const snapshot = await response.json();
      if (request !== latestRequest.current) return;
      setView(snapshot);
      setError(null);
    } catch {
      if (request === latestRequest.current) setError('Santa is not answering. Start the workshop with npm run dev.');
    }
  }

  useEffect(() => {
    void load();
    const feed = new EventSource('/api/v1/events');
    feed.onmessage = message => {
      play(JSON.parse(message.data));
      void load();
    };
    feed.onerror = () => setError('Lost the live feed. Retrying...');
    feed.onopen = () => { void load(); };
    return () => feed.close();
  }, [play]);

  async function post(path: string, body?: unknown) {
    const response = await fetch(path, body === undefined ? { method: 'POST' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) setError((await response.json().catch(() => ({}))).error ?? 'Santa said no.');
    else void load();
    return response.ok;
  }

  const [letterElf, setLetterElf] = useState('gregg');
  const [letter, setLetter] = useState('');
  async function sendLetter(event: React.FormEvent) {
    event.preventDefault();
    if (!letter.trim()) return;
    if (await post('/api/v1/tasks', { elfId: letterElf, title: letter })) setLetter('');
  }

  const events = view?.events ?? [];
  const latest = events.at(-1);
  // Santa's telling-off stays on screen for the next few moments of the story.
  const scolding = events.slice(-7).find(event => event.kind === 'reprimand');
  const scolded = scolding?.elfId ?? null;

  const nodes: GraphNode[] = useMemo(() => (view?.elves ?? []).map(elf => {
    const team = view!.teams.find(item => item.name === elf.team);
    return {
      id: elf.id, name: elf.name, subtitle: `${team?.emoji ?? ''} ${elf.team} vault`, emoji: scolded === elf.id ? '😳' : elf.emoji,
      color: team?.color ?? 'gray', active: latest?.elfId === elf.id, selected: selected === elf.id,
      onSelect: () => setSelected(current => current === elf.id ? null : elf.id),
    };
  }), [view, latest, selected, scolded]);

  const used = useMemo(() => {
    const counts = new Map<OnePasswordFeature, number>();
    for (const event of events) if (event.feature) counts.set(event.feature, (counts.get(event.feature) ?? 0) + 1);
    return counts;
  }, [events]);

  const pending = view?.borrows.filter(borrow => borrow.status === 'pending') ?? [];
  const shown = events.filter(event => !selected || event.elfId === selected).slice().reverse();
  const elfName = (id: string | null) => view?.elves.find(elf => elf.id === id)?.name;

  return <div className="north-pole">
    <div className="snow" aria-hidden="true">{FLAKES.map((flake, index) => <span key={index} style={{ left: `${flake.left}%`, animationDelay: `${flake.delay}s`, animationDuration: `${flake.duration}s`, fontSize: flake.size }}>❄</span>)}</div>
    <header className="topbar">
      <span className="brand">🎄 santas-elfs</span>
      <span className="workspace-label">Santa's workshop, guarded by 1Password</span>
      <span className={`op-pill brain-pill ${view && view.brain !== 'script' ? 'live' : ''}`}>🧠 Elves {view?.brain === 'script' || !view ? <>follow <strong>a script</strong></> : <>think with <strong>{view.brain}</strong></>}</span>
      <span className={`op-pill ${view?.secretSource === '1Password' ? 'live' : ''}`}>🔐 Secrets from <strong>{view?.secretSource ?? '...'}</strong></span>
    </header>
    <div className="lights" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <span key={index} className={LIGHTS[index % LIGHTS.length]} style={{ animationDelay: `${(index % 7) * 0.3}s` }} />)}</div>
    <main>
      <div className="project-toolbar">
        <div className="breadcrumb"><strong>The North Pole</strong><span>·</span><span className="crumb-note">{view?.tasks.length ?? 0} tasks on the board</span></div>
        <div className="workspace-actions">
          <button className="sound" aria-label="Workshop sound" aria-pressed={enabled} onClick={toggle}>
            {enabled ? '🔊 Sound on' : '🔇 Sound off'}
          </button>
          <button className="primary start" onClick={() => void post('/api/v1/demo')}>🎅 Start the workshop</button>
        </div>
      </div>
      {failed && <p role="status">Sound unavailable. Click the sound button to retry.</p>}
      <form className="letter" onSubmit={event => void sendLetter(event)}>
        <span className="letter-label">📮 Write to an elf</span>
        <select aria-label="Elf" value={letterElf} onChange={event => setLetterElf(event.target.value)}>
          {view?.elves.map(elf => <option key={elf.id} value={elf.id}>{elf.name} · {elf.team}</option>)}
        </select>
        <input aria-label="Task" value={letter} maxLength={MAX_TASK_TITLE} placeholder="Send presents to everyone" onChange={event => setLetter(event.target.value)} />
        <button className="primary" type="submit" disabled={!letter.trim()}>Send to the workshop</button>
      </form>
      {error && <p className="error">{error}</p>}
      <div className="layout">
        <div className="stage">
          <GraphCanvas nodes={nodes} scope="Workshop" onCoordi={() => setSelected(null)} coordiSelected={!selected}
            onConnection={id => setSelected(id)} connectionSelected={selected} />
          {scolding && <div className="santa-bubble" role="status"><span className="bubble-face">🎅</span><p>{scolding.text}</p></div>}
        </div>
        <aside className="inspector log-panel">
          <div className="chat-header"><span className="mini">📜</span><div><strong>Santa's log</strong><small>{selected ? `Only ${elfName(selected)}` : 'Every elf, live'}</small></div></div>
          {view && <table className="naughty-list">
            <caption>Naughty list</caption>
            <thead><tr><th scope="col">Elf</th><th scope="col">Refusals</th><th scope="col">Borrows</th></tr></thead>
            <tbody>{scores(view.elves, events).map(({ elf, refusals, borrows }) =>
              <tr key={elf.id}>
                <th scope="row">{elf.name}</th>
                <td className={refusals ? 'naughty' : ''}>{refusals}</td><td>{borrows}</td>
              </tr>
            )}</tbody>
          </table>}
          <div className="agent-activity">
            {pending.map(borrow => <div key={borrow.id} className="borrow">
              <p className="borrow-title">🙋 {elfName(borrow.elfId)} asks to borrow</p>
              <p><code>{borrow.reference}</code></p>
              <p className="hint">"{borrow.reason}"</p>
              <p className="hint">Yes sends a one-time 1Password share that expires within the hour.</p>
              <button className="primary" onClick={() => void post(`/api/v1/borrows/${borrow.id}/approve`)}>🎁 Yes, once</button>{' '}
              <button onClick={() => void post(`/api/v1/borrows/${borrow.id}/deny`)}>No</button>
            </div>)}
            {!shown.length && <p className="hint">The workshop is quiet. Press "Start the workshop".</p>}
            {shown.map(event => <div key={event.id} className={`log-line ${event.kind}`}>
              <span className="log-icon" aria-hidden="true">{KIND_ICON[event.kind]}</span>
              <div><p>{event.text}</p>{event.feature && <span className="op-chip">1Password · {event.feature}</span>}</div>
            </div>)}
          </div>
        </aside>
      </div>
      <section className="op-features" aria-label="How 1Password runs the workshop">
        <h2>🔐 How 1Password runs the workshop</h2>
        <div className="feature-grid">{ONE_PASSWORD_FEATURES.map(({ feature, role }) => {
          const count = used.get(feature) ?? 0;
          return <div key={feature} className={`feature ${count ? 'lit' : ''}`}>
            <strong>{feature}</strong><p>{role}</p><small>{count ? `used ${count} ${count === 1 ? 'time' : 'times'}` : feature === 'Environments' ? 'next: elf brains (#8)' : 'waiting'}</small>
          </div>;
        })}</div>
      </section>
    </main>
  </div>;
}
