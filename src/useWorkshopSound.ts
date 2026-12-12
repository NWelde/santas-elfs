import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkshopEvent } from '../shared/workshop';
import { soundFor } from './workshopEffects';

async function loadSounds(context: AudioContext) {
  async function load(name: string) {
    const response = await fetch(`/sounds/${name}.wav`);
    if (!response.ok) throw new Error('Missing workshop sound');
    return context.decodeAudioData(await response.arrayBuffer());
  }
  const [sleigh, santa, parcel] = await Promise.all([
    load('sleigh'), load('santa'), load('parcel'), context.resume(),
  ]);
  return { sleigh, santa, parcel };
}

export function useWorkshopSound() {
  const player = useRef<{ context: AudioContext; sounds: ReturnType<typeof loadSounds> } | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);

  function close() {
    const old = player.current;
    player.current = null;
    if (old) void old.context.close();
  }

  useEffect(() => close, []);

  function toggle() {
    setFailed(false);
    if (player.current) {
      close();
      setEnabled(false);
      return;
    }
    try {
      const context = new AudioContext();
      const sounds = loadSounds(context);
      player.current = { context, sounds };
      setEnabled(true);
      void sounds.catch(() => {
        if (player.current?.context !== context) return;
        close();
        setEnabled(false);
        setFailed(true);
      });
    } catch {
      setFailed(true);
    }
  }

  // Only live events play, never an initial snapshot or a filtered log.
  const play = useCallback((event: WorkshopEvent) => {
    const current = player.current;
    if (!current) return;
    const name = soundFor(event);
    if (!name) return;
    void current.sounds.then(buffers => {
      if (player.current !== current) return;
      const source = current.context.createBufferSource();
      source.buffer = buffers[name];
      source.connect(current.context.destination);
      source.start();
    }, () => { /* The toggle reports loading failures. */ });
  }, []);

  return { enabled, failed, toggle, play };
}
