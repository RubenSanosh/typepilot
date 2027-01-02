// src/types/index.ts

import type { CharTimings } from '../typing/charTimings.ts'

export type DeliveryMode = 'auto' | 'cdp' | 'iframe';

export type TypingState = 'idle' | 'running' | 'done' | 'stopped' | 'error';

export interface TypingProfile {
  id: string;
  name: string;
  wpmMin: number;
  wpmMax: number;
  errorRate: number;       // 0.0 – 1.0
  pauseFrequency: number;  // 0.0 – 1.0
  correctionRate: number;  // 0.0 – 1.0 (how often mistakes get fixed)
}

export interface TypingSettings {
  profileId: string;
  wpmMin: number;
  wpmMax: number;
  errorRate: number;
  pauseFrequency: number;
  correctionRate: number;
  deliveryMode: DeliveryMode;
  fastMode: boolean;
  charTimings: CharTimings;
}

export interface TypingStats {
  sessionDuration: number;   // ms
  charsTyped: number;
  wordsTyped: number;
  mistakesGenerated: number;
  correctionsPerformed: number;
  effectiveWpm: number;
}

export interface StartTypingPayload {
  text?: string;
  settings?: TypingSettings;
  tabId?: number;
  deliveryMode?: DeliveryMode;
}

export interface StatsPayload {
  stats?: TypingStats;
  totalChars?: number;
}

export interface StatePayload {
  state?: TypingState;
  message?: string;
  totalChars?: number;
  deliveryMode?: DeliveryMode;
  stats?: TypingStats;
}

export interface ExtensionMessage {
  type:
    | 'START_TYPING'
    | 'STOP_TYPING'
    | 'STATS_UPDATE'
    | 'TYPING_STATE'
    | 'GET_STATUS'
    | 'PING';
  payload?: StartTypingPayload & StatsPayload & StatePayload;
}

export interface StartTypingResponse {
  ok: boolean;
  error?: string;
  deliveryMode?: DeliveryMode;
}

export interface StatusResponse {
  state: TypingState;
  message?: string;
  totalChars?: number;
  deliveryMode?: DeliveryMode;
  stats?: TypingStats;
}

export type MistakeType =
  | 'adjacent_key'
  | 'missing_letter'
  | 'extra_letter'
  | 'transposed'
  | 'capitalization';

export interface Mistake {
  type: MistakeType;
  originalChar: string;
  typedChar: string;
  position: number;
}
