let audioContext: AudioContext | undefined;

export function getDesktopAudioContext() {
  return (audioContext ??= new AudioContext());
}
