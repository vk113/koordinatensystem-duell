type Tone = 'hit' | 'miss' | 'tick' | 'go' | 'win';

let audioCtx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean) {
	enabled = value;
}

export function playTone(type: Tone) {
	if (!enabled) return;
	try {
		audioCtx ??= new AudioContext();
		if (audioCtx.state === 'suspended') audioCtx.resume();
		if (type === 'hit') note('triangle', 523.25, 0.16, 0.22, 0, 783.99, 0.11);
		else if (type === 'miss') note('sawtooth', 210, 0.11, 0.2, 0, 140, 0.16);
		else if (type === 'tick') note('sine', 440, 0.1, 0.12);
		else if (type === 'go') note('triangle', 880, 0.16, 0.28);
		else [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note('triangle', f, 0.15, 0.35, i * 0.1));
	} catch {
		// Audio optional
	}
}

function note(
	wave: OscillatorType,
	freq: number,
	volume: number,
	duration: number,
	delay = 0,
	glideTo?: number,
	glideTime = 0
) {
	if (!audioCtx) return;
	const t = audioCtx.currentTime + delay;
	const osc = audioCtx.createOscillator();
	const gain = audioCtx.createGain();
	osc.type = wave;
	osc.frequency.setValueAtTime(freq, t);
	if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + glideTime);
	gain.gain.setValueAtTime(volume, t);
	gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
	osc.connect(gain);
	gain.connect(audioCtx.destination);
	osc.start(t);
	osc.stop(t + duration + 0.01);
}
