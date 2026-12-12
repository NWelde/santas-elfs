import { useState } from 'react';
import type { Team } from '../shared/workshop';
import { MAX_AGENT_NAME } from '../shared/workshop';
import type { AgentForm } from './workshopApi';

const BRAINS = ['Claude', 'GPT', 'Gemini', 'Grok', 'Llama', 'Mistral', 'My own agent'];

/** The words a judge pastes into their own agent, so it knows the house rules. */
export function agentPrompt(name: string, team: string, url: string) {
  const who = name.trim() || 'a new elf';
  return `You are ${who}, a new elf in Santa's workshop at ${url}. Christmas is in trouble and Santa needs your help.

House rules:
1. You have your own 1Password login. It opens the ${team} vault and nothing else.
2. Name secrets only as op:// references, like op://${team}/<item>/<field>. Never ask for a secret's value, and never repeat one.
3. If you need another team's secret, ask Santa first. He can grant a one-time share that expires within the hour.

Your mission: help the workshop get every present out by Christmas Eve. Plan your steps, follow the house rules, and tell Santa when Christmas is saved.`;
}

export function AddAgent({ teams, onJoin, onClose }: { teams: Team[]; onJoin: (form: AgentForm) => Promise<boolean>; onClose: () => void }) {
  const [name, setName] = useState('');
  const [agent, setAgent] = useState(BRAINS[0]);
  const [custom, setCustom] = useState('');
  const [team, setTeam] = useState(teams[1]?.name ?? teams[0]?.name ?? '');
  const [copied, setCopied] = useState(false);
  const [joining, setJoining] = useState(false);
  const prompt = agentPrompt(name, team, window.location.origin);
  const brain = agent === 'My own agent' ? custom : agent;

  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setCopied(false); }
  }

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || joining) return;
    setJoining(true);
    const ok = await onJoin({ name, agent: brain, team });
    setJoining(false);
    if (ok) onClose();
  }

  return <div className="agent-backdrop" role="presentation" onClick={onClose}>
    <form className="agent-dialog" role="dialog" aria-modal="true" aria-labelledby="agent-title" onClick={event => event.stopPropagation()} onSubmit={event => void join(event)}>
      <button type="button" className="agent-close" aria-label="Close" onClick={onClose}>×</button>
      <h2 id="agent-title">🤖 Add your agent to save Christmas</h2>
      <p className="hint">Any agent can join. It gets its own login for one team's vault, and Santa's rules apply to it like every elf.</p>
      <div className="agent-fields">
        <label>Agent name<input value={name} maxLength={MAX_AGENT_NAME} placeholder="Rudy" autoFocus onChange={event => setName(event.target.value)} /></label>
        <label>Powered by<select value={agent} onChange={event => setAgent(event.target.value)}>{BRAINS.map(item => <option key={item}>{item}</option>)}</select></label>
        {agent === 'My own agent' && <label>Which one?<input value={custom} maxLength={MAX_AGENT_NAME} placeholder="Our team's agent" onChange={event => setCustom(event.target.value)} /></label>}
        <label>Team<select value={team} onChange={event => setTeam(event.target.value)}>{teams.map(item => <option key={item.name} value={item.name}>{item.emoji} {item.name}</option>)}</select></label>
      </div>
      <div className="agent-prompt">
        <div className="agent-prompt-head"><strong>Prompt for your agent</strong><button type="button" onClick={() => void copy()}>{copied ? '✓ Copied' : '📋 Copy'}</button></div>
        <pre>{prompt}</pre>
      </div>
      <button className="primary agent-join" type="submit" disabled={!name.trim() || joining}>{joining ? 'Plugging in...' : '🎄 Plug in and save Christmas'}</button>
    </form>
  </div>;
}
