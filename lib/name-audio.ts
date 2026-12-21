/**
 * Pre-generated name pronunciation clips (#764).
 *
 * Every name has a Kokoro clip in four voices, served by the website at
 * https://bambinobaby.xyz/audio/names/<voice>/<slug>.m4a (built by
 * .github/workflows/name-audio.yml). A clip is downloaded once into the cache
 * folder, then played from there. When a clip can't be fetched (offline, or a
 * name added since the last render) the phone's own voice reads the name.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import * as Sentry from '@sentry/react-native';
import type { PopularityCountry } from '@/constants/countries';
import { trackEvent, Events } from '@/lib/analytics';
import { nameLabel } from '@/convex/nameSpelling';

export type VoiceAccent = 'us' | 'uk';
export type VoiceGender = 'female' | 'male';
export type NameVoice = `${VoiceAccent}-${VoiceGender}`;
/** Where a name was played from, for analytics. */
export type NameAudioSource = 'swipe_card' | 'settings_preview';

const AUDIO_BASE_URL = 'https://bambinobaby.xyz/audio/names';

/** Accent that suits a popularity country: British English outside North America. */
export function defaultAccentFor(country: PopularityCountry | undefined): VoiceAccent {
  return country === 'gb' || country === 'au' ? 'uk' : 'us';
}

/**
 * File name for a name's clip. Must match slug() in scripts/name-audio/generate.py:
 * accents folded, lower case, anything outside [a-z0-9-] written as _<hex>.
 */
export function nameAudioSlug(name: string): string {
  const folded = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  let out = '';
  for (const ch of folded) {
    out += /[a-z0-9-]/.test(ch) ? ch : `_${ch.codePointAt(0)!.toString(16)}`;
  }
  return out;
}

export function nameAudioUrl(voice: NameVoice, name: string): string {
  return `${AUDIO_BASE_URL}/${voice}/${nameAudioSlug(name)}.m4a`;
}

let player: AudioPlayer | null = null;
let current: { id: number; onDone: () => void } | null = null;
let nextId = 1;

function getPlayer(): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(null);
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish && current) finish(current.id);
    });
  }
  return player;
}

/** Ends playback `id` (if it is still the current one) and tells its caller. */
function finish(id: number) {
  if (!current || current.id !== id) return;
  const { onDone } = current;
  current = null;
  onDone();
}

async function cachedClip(voice: NameVoice, name: string): Promise<File> {
  const dir = new Directory(Paths.cache, 'name-audio', voice);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, `${nameAudioSlug(name)}.m4a`);
  if (file.exists && file.size > 0) return file;
  return File.downloadFileAsync(nameAudioUrl(voice, name), file, { idempotent: true });
}

/** English voice from the phone for the fallback, matching the chosen accent. */
async function fallbackVoice(accent: VoiceAccent): Promise<string | undefined> {
  try {
    const want = accent === 'uk' ? 'en-GB' : 'en-US';
    const voices = await Speech.getAvailableVoicesAsync();
    const local = voices.filter((v) => v.language === want);
    return (local.find((v) => v.quality === 'Enhanced') ?? local[0])?.identifier;
  } catch {
    return undefined;
  }
}

export function isNameSpeaking(): boolean {
  return current !== null;
}

/** Stops whatever name is playing; its onDone runs. */
export async function stopName(): Promise<void> {
  if (current) finish(current.id);
  try {
    player?.pause();
    if (await Speech.isSpeakingAsync()) await Speech.stop();
  } catch (error) {
    Sentry.captureException(error);
  }
}

/** Plays a name in the chosen voice; onDone runs when it finishes, is stopped or fails. */
export async function playName(
  voice: NameVoice,
  name: { name: string; displayName?: string },
  source: NameAudioSource,
  onDone: () => void,
): Promise<void> {
  await stopName();
  const id = nextId++;
  current = { id, onDone };
  const live = () => current?.id === id;
  try {
    const file = await cachedClip(voice, name.name);
    if (!live()) return; // stopped while downloading
    const p = getPlayer();
    p.replace({ uri: file.uri });
    await p.seekTo(0);
    if (!live()) return;
    p.play();
    trackEvent(Events.NAME_AUDIO_PLAYED, { source, voice, playback: 'clip' });
  } catch {
    // Offline or no clip yet: read it with the phone's voice instead.
    if (!live()) return;
    const accent: VoiceAccent = voice.startsWith('uk') ? 'uk' : 'us';
    const fallback = await fallbackVoice(accent);
    if (!live()) return;
    Speech.speak(nameLabel(name), {
      voice: fallback,
      language: accent === 'uk' ? 'en-GB' : 'en-US',
      rate: 0.9,
      onDone: () => finish(id),
      onStopped: () => finish(id),
      onError: () => finish(id),
    });
    trackEvent(Events.NAME_AUDIO_PLAYED, { source, voice, playback: 'phone_voice' });
  }
}
