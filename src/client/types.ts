import type { Card } from '../logic/cards/card';
import type { Ask, Sent, Spot } from '../logic/jobs';

export type VoiceNote = { uri: string; ms: number };

/** A file the person attached. It is read when it is sent. */
/** `path` is where the app's own copy is, so that it can be read again after a restart. */
export type FileToSend = { name: string; size: number; path?: string; bytes(): Promise<Uint8Array<ArrayBuffer>> };
export type KeptFile = { name: string; size: number; path: string };

/** A file in the chat. With `job` it is a finished one that can be fetched. */
/** `path` is the phone's own copy of one the person sent. It stays on the phone, and goes after a while. */
export type ChatFile = Sent & { job?: string; path?: string };

export type Outside = 1 | 2;

export type Message = {
  id: string;
  from: 'you' | 'bot';
  text: string;
  at: number;
  streaming?: boolean;
  failed?: boolean;
  voice?: VoiceNote;
  files?: ChatFile[];
  /** What it found or did in apps and on the map, to look at. Stays on the phone. */
  cards?: Card[];
  /** What the bot did on the way to its reply. */
  steps?: { text: string; failed: boolean }[];
  /** The job behind a reply, and where it is while it runs. */
  job?: string;
  doing?: string;
  /** The machine that does the job, by name. */
  on?: string;
  /** The computer asks where the work belongs, or says it is work on a project after all. */
  spots?: Spot[];
  coding?: string;
  /** It never started: it waited for a yes on the computer. */
  held?: boolean;
  /** What the computer was given, over its result. */
  title?: string;
  /** What was in the files, as the model got it. Stays on the phone. */
  read?: string;
  /** The language a reply was written in, when it was spoken to or a language is chosen. */
  aloud?: string;
  /** Words of someone else's went into it: 1, from the person's files or a computer; 2, from an app. */
  outside?: Outside;
  /**
   * It went to a conversation on a computer, which adds it there itself: how often the same words had been said in it
   * before. Once they are there once more, this one goes.
   */
  there?: number;
  /** It is in the person's account. */
  kept?: boolean;
};

/** Hears how a reply changes while it is made. */
export type Tell = (now: Partial<Message>) => void;

/** A question from a job that runs now. `for` is what the person had asked. */
export type JobApproval = { kind: 'job'; id: string; ask: Ask; for: string; where: string };

/** A call the bot wants to make, as `crates/bots` `needs_you::Needs` holds it, plus the bot's own words. */
export type CallApproval = {
  kind: 'call';
  id: string;
  tool: string;
  args: Record<string, unknown>;
  why: string;
  askedAt: number;
};

export type Approval = JobApproval | CallApproval;

export type Account = { user: string; name: string | null; bio: string; /** Addresses of their pictures. */ picture: string | null; banner: string | null; /** `null`: could not be read. */ requests: number | null };
