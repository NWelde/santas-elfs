import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface GraphNode {
  id: string; name: string; subtitle: string; emoji: string; color: string;
  active?: boolean; suggested?: boolean; selected?: boolean; onSelect: () => void;
}

export function GraphCanvas({ nodes, activityEdges = [], scope, onCoordi, coordiSelected, onConnection, connectionSelected, children }: {
  activityEdges?: { id: string; from: string; to: string }[]; nodes: GraphNode[]; scope: string; onConnection: (id: string) => void; connectionSelected: string | null; onCoordi: () => void; coordiSelected: boolean; children?: ReactNode;
}) {
  const inspectorOpen = Boolean(children);
  const viewport = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const history = useRef<typeof camera[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const wheelAt = useRef(0);
  function remember() {
    history.current = [...history.current.slice(-49), { ...cameraRef.current }];
    setCanUndo(true);
  }
  function undo() {
    const previous = history.current.pop();
    if (previous) setCamera(previous);
    setCanUndo(history.current.length > 0);
  }
  const drag = useRef<{ x: number; y: number } | null>(null);
  const radius = Math.max(220, nodes.length * 34);
  const size = radius * 2 + 240;
  const width = compact ? 360 : size;
  const rows = Math.ceil(nodes.length / 2);
  const height = compact ? nodes.length <= 2 ? 640 : (rows + 1) * 180 + 140 : size;
  const centerX = width / 2;
  const centerY = compact && nodes.length > 2 ? 100 + Math.ceil(rows / 2) * 180 : height / 2;
  const points = nodes.map((_, index) => {
    if (compact) {
      if (nodes.length <= 2) return { x: centerX, y: centerY + (index === 0 ? -180 : 180) };
      const row = Math.floor(index / 2);
      const above = Math.ceil(rows / 2);
      return { x: index % 2 === 0 ? 90 : 270, y: 100 + (row < above ? row : row + 1) * 180 };
    }
    const angle = index * Math.PI * 2 / Math.max(nodes.length, 1) + (nodes.length === 2 ? Math.PI : -Math.PI / 2);
    return { x: centerX + radius * Math.cos(angle), y: centerY + radius * Math.sin(angle) };
  });
  function fit() {
    const element = viewport.current;
    if (!element) return;
    const usableWidth = element.clientWidth - (inspectorOpen && element.clientWidth > 800 ? 378 : 0);
    const zoom = Math.min(1.15, (usableWidth - 32) / width, (element.clientHeight - 100) / height);
    setCamera({ x: (usableWidth - width * zoom) / 2, y: (element.clientHeight - height * zoom) / 2 + 12, zoom });
  }
  function zoomBy(factor: number, at?: { x: number; y: number }, save = true) {
    const element = viewport.current;
    if (!element) return;
    const usableWidth = element.clientWidth - (inspectorOpen && element.clientWidth > 800 ? 378 : 0);
    if (save) remember();
    const point = at ?? { x: usableWidth / 2, y: element.clientHeight / 2 };
    setCamera(previous => {
      const zoom = Math.min(2, Math.max(Math.min(.2, (usableWidth - 32) / width, (element.clientHeight - 100) / height), previous.zoom * factor));
      return { zoom, x: point.x - (point.x - previous.x) * zoom / previous.zoom, y: point.y - (point.y - previous.y) * zoom / previous.zoom };
    });
  }
  useLayoutEffect(() => {
    fit();
    let previousWidth = viewport.current?.clientWidth;
    let previousHeight = viewport.current?.clientHeight;
    const observer = new ResizeObserver(() => {
      const element = viewport.current;
      if (!element) return;
      setCompact(element.clientWidth < 540);
      if (element.clientWidth !== previousWidth || element.clientHeight !== previousHeight) {
        previousWidth = element.clientWidth; previousHeight = element.clientHeight; fit();
      }
    });
    if (viewport.current) observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [scope, width, height, inspectorOpen]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      // Details and controls retain their own native scroll behavior.
      if ((event.target as HTMLElement).closest('.inspector, .graph-controls')) return;
      event.preventDefault();
      if (Date.now() - wheelAt.current > 250) remember();
      wheelAt.current = Date.now();
      if (event.ctrlKey || event.metaKey) {
        const rect = element.getBoundingClientRect();
        zoomBy(Math.exp(-event.deltaY * .008), { x: event.clientX - rect.left, y: event.clientY - rect.top }, false);
      } else setCamera(previous => ({ ...previous, x: previous.x - event.deltaX, y: previous.y - event.deltaY }));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [width, height, inspectorOpen]);
  return <section ref={viewport} className="canvas graph-viewport" aria-label="Santa's workshop" tabIndex={0}
    onKeyDown={event => {
      if (event.target !== event.currentTarget) return;
      const offsets: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undo(); return; }
      if (offsets[event.key]) { event.preventDefault(); remember(); const [x, y] = offsets[event.key]; setCamera(previous => ({ ...previous, x: previous.x + x, y: previous.y + y })); }
      if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(1.2); }
      if (event.key === '-') { event.preventDefault(); zoomBy(1 / 1.2); }
      if (event.key === '0') { event.preventDefault(); remember(); fit(); }
    }}
    onPointerDown={event => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button, a, [role=button], .inspector')) return;
      remember();
      drag.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      if (!drag.current) return;
      const dx = event.clientX - drag.current.x; const dy = event.clientY - drag.current.y;
      drag.current = { x: event.clientX, y: event.clientY };
      setCamera(previous => ({ ...previous, x: previous.x + dx, y: previous.y + dy }));
    }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
    <div className="org-label">{scope}<span>{nodes.length} {nodes.length === 1 ? 'elf' : 'elves'}</span></div>
    <div className={`graph-world ${compact ? 'compact-world' : ''}`} style={{ width, height, transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}>
      <svg className="lines" viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Elves and Santa">{nodes.map((node, index) => {
        const point = points[index];
        const dx = centerX - point.x; const dy = centerY - point.y;
        const start = Math.min(100 / Math.abs(dx), 90 / Math.abs(dy));
        const end = Math.min(60 / Math.abs(dx), 75 / Math.abs(dy));
        const coordinates = { x1: point.x + dx * start, y1: point.y + dy * start, x2: centerX - dx * end, y2: centerY - dy * end };
        return <g key={node.id} role="button" tabIndex={0} aria-label={`Inspect relationship with ${node.name}`} aria-pressed={connectionSelected === node.id} onClick={() => onConnection(node.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onConnection(node.id); } }}>
          <line {...coordinates} className="connection-hit" /><line {...coordinates} className={`${node.suggested ? 'suggestion-line' : 'membership-line'} ${connectionSelected === node.id ? 'selected-line' : ''} ${node.active ? 'active-line' : ''}`} />
        </g>;
      })}{activityEdges.map(edge => {
        const from = nodes.findIndex(node => node.id === edge.from);
        const to = nodes.findIndex(node => node.id === edge.to);
        if (from < 0 || to < 0 || from === to) return null;
        const a = points[from]; const b = points[to];
        const dx = b.x - a.x; const dy = b.y - a.y;
        const trim = Math.min(100 / Math.abs(dx), 90 / Math.abs(dy), .45);
        return <line key={edge.id} x1={a.x + dx * trim} y1={a.y + dy * trim} x2={b.x - dx * trim} y2={b.y - dy * trim} className="communication-line active-line" aria-label={`Active communication from ${nodes[from].name} to ${nodes[to].name}`} />;
      })}</svg>
      {nodes.map((node, index) => <button key={node.id} className={`agent ${node.suggested ? 'suggested' : 'registered'} ${node.selected ? 'selected' : ''} ${node.active ? 'active-agent' : ''} ${scope === 'Organization' ? 'project-node' : ''}`} style={{ left: points[index].x, top: points[index].y }} onClick={node.onSelect} aria-label={`Open ${node.name}`} aria-pressed={node.selected} title={`${node.name}${node.active ? " · Active handoff" : ""}`}>
        <span className={`avatar ${node.color}`} aria-hidden="true">{node.emoji}</span><strong>{node.name}</strong><small>{node.subtitle}</small>
      </button>)}
      <button className={`router ${nodes.some(node => node.active) ? 'active-agent' : ''} ${coordiSelected ? 'selected' : ''}`} style={{ left: centerX, top: centerY }} onClick={onCoordi} aria-label="Open Santa, the coordinator" aria-pressed={coordiSelected}><span className="router-icon"><span className="coordi-symbol" aria-hidden="true">🎅</span></span><strong>Santa</strong><small>Coordinator & gatekeeper</small></button>
    </div>
    {!nodes.length && <p className="graph-empty">No elves in the workshop yet.</p>}
    <div className="graph-controls" aria-label="Graph navigation"><button aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>−</button><output aria-label="Zoom level">{Math.round(camera.zoom * 100)}%</output><button aria-label="Zoom in" onClick={() => zoomBy(1.2)}>+</button><span /><button onClick={() => { remember(); fit(); }} aria-label="Fit graph to viewport">Fit view</button><button disabled={!canUndo} onClick={undo} aria-label="Undo graph navigation">↶ Undo view</button></div>
    <p className="graph-help">Drag or scroll to explore · Ctrl + scroll to zoom</p>
    {children}
  </section>;
}
