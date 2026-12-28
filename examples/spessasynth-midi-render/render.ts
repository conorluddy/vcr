/** The recipe under test: MIDI bytes + bank bytes in, float channels or WAV bytes out. */
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { AudioFiles, BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } from "spessasynth_core";
import { buildBank } from "./bank.js";
import { midi, type MidiName } from "./score.js";

export interface RenderOptions {
  rate?: number;
  effects?: boolean;
  tail?: number;
  block?: number;
  skipToFirstNote?: boolean;
  bank?: boolean;
  awaitReady?: boolean;
}

/** Copies the bytes: a small Buffer's `.buffer` can be a shared pool, not the file. */
export function exactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

export async function render(midiBytes: Uint8Array, options: RenderOptions = {}): Promise<{
  audio: [Float32Array, Float32Array]; rate: number; midiDuration: number;
}> {
  const { rate = 48_000, effects = true, tail = 2.5, block = 128, skipToFirstNote = false, bank = true, awaitReady = true } = options;
  const song = BasicMIDI.fromArrayBuffer(exactArrayBuffer(midiBytes));
  const synth = new SpessaSynthProcessor(rate, { eventsEnabled: false, effectsEnabled: effects, maxBufferSize: block });
  if (bank) synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(exactArrayBuffer(buildBank())), "main");
  if (awaitReady) await synth.ready;

  const sequencer = new SpessaSynthSequencer(synth);
  sequencer.skipToFirstNoteOn = skipToFirstNote; // defaults to true, which drops leading silence
  sequencer.loadNewSongList([song]);
  sequencer.play();

  const total = Math.ceil(rate * (song.duration + tail));
  const audio: [Float32Array, Float32Array] = [new Float32Array(total), new Float32Array(total)];
  for (let at = 0; at < total; at += block) {
    sequencer.processTick();
    synth.process(audio[0], audio[1], at, Math.min(block, total - at));
  }
  return { audio, rate, midiDuration: song.duration };
}

export function wav(audio: Float32Array[], rate: number, normalizeAudio = false): Buffer {
  return Buffer.from(AudioFiles.writeWAV(audio, rate, { format: "s16le", normalizeAudio }));
}

// tsx render.ts <midi name> <dry|wet> <out.wav>
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, mode, out] = process.argv.slice(2) as [MidiName, string, string];
  const { audio, rate } = await render(midi[name](), { effects: mode === "wet" });
  writeFileSync(out, wav(audio, rate));
}
