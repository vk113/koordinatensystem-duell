export type TeamIdx = 0 | 1;
export type GameMode = 'independent' | 'shared';
export type HalfFrequency = 'rare' | 'never' | 'often';
export type RoundKind = 'coord' | 'line' | 'arithmetic' | 'divisibility';

export interface GameSettings {
	targetScore: number;
	gameMode: GameMode;
	halfFrequency: HalfFrequency;
	penaltySeconds: number;
	deductPointOnMiss: boolean;
}

export interface RoundResult {
	scores: [number, number];
	/** Kurze Statistikzeilen pro Team */
	details: [string[], string[]];
}

/** Rückmeldung auf einen Tipp; x/y in mathematischen Koordinaten */
export interface TapFeedback {
	id: number;
	x: number;
	y: number;
	correct: boolean;
	deducted: boolean;
	text: string;
}

export interface Tap {
	x: number;
	y: number;
	correct: boolean;
	text: string;
}

export const TEAM_THEMES = [
	{
		accent: '#2563eb',
		borderClass: 'border-blue-500/40',
		headerBg: 'bg-blue-600 text-white',
		badgeBg: 'bg-blue-50 border-blue-200',
		textAccent: 'text-blue-700',
		progressBg: 'bg-blue-600'
	},
	{
		accent: '#ea580c',
		borderClass: 'border-orange-500/40',
		headerBg: 'bg-orange-600 text-white',
		badgeBg: 'bg-orange-50 border-orange-200',
		textAccent: 'text-orange-700',
		progressBg: 'bg-orange-600'
	}
] as const;
