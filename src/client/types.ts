import type { Conversation, Said } from '../logic/conversation';
import type { Ask, Choice, Machine, Say, Sent } from '../logic/jobs';

/** Where a piece of the app gets its data: listed in `live` when it is the real service, else sample data. */
export type Area = 'account' | 'chat' | 'activity' | 'approvals' | 'call';

export type VoiceNote = { uri: string; ms: number };

/** A file the person attached. It is read when it is sent. */
/** `forget` is told once it has been sent, for a copy that is not needed after that. */
export type FileToSend = { name: string; size: number; bytes(): Promise<Uint8Array<ArrayBuffer>>; forget?(): void };

/** A file in the chat. With `job` it is a finished one that can be fetched. */
export type ChatFile = Sent & { job?: string };

export type Message = {
  id: string;
  from: 'you' | 'bot';
  text: string;
  at: number;
  streaming?: boolean;
  failed?: boolean;
  voice?: VoiceNote;
  files?: ChatFile[];
  /** What the bot did on the way to its reply. */
  steps?: { text: string; failed: boolean }[];
  /** The job behind a reply, and where it is while it runs. */
  job?: string;
  doing?: string;
};

/** Hears how a reply changes while it is made. */
export type Tell = (now: Partial<Message>) => void;
export type ToSend = { voice: VoiceNote } | { text: string; files?: FileToSend[]; choice?: Choice };

export type ActivityItem = {
  id: string;
  at: number;
  title: string;
  detail: string;
  state: 'running' | 'done' | 'waiting' | 'failed';
};

export type BotStatus = { name: string; paused: boolean; /** Of today. */ steps?: { used: number; cap: number } };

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

export type Account = { user: string; name: string | null; /** `null`: could not be read. */ requests: number | null };

export interface Client {
  readonly live: ReadonlySet<Area>;
  /** `null` when nobody is signed in. */
  account(): Promise<Account | null>;
  signOut(): Promise<void>;
  /** What the computer synced, newest first, without what was said. */
  conversations(): Promise<Conversation[]>;
  /** One of them as it is now. Fetched again only when it changed. */
  conversation(id: string): Promise<Conversation & { said: Said[] }>;
  /** Whether the service answers. `null` when no service address is set. */
  health(): Promise<boolean | null>;
  /** What the chat starts with. */
  history(): Promise<Message[]>;
  /** Sends, and tells the reply as it is made. Done when the reply is. */
  send(what: ToSend, tell: Tell): Promise<void>;
  /** Goes on telling a reply that was not finished when the app was closed. */
  follow(job: string, tell: Tell): Promise<void>;
  stop(job: string): Promise<void>;
  newChat(): void;
  fetchFile(job: string, file: Sent): Promise<Uint8Array<ArrayBuffer>>;
  /** The computers and cloud machines that can do jobs. */
  machines(): Promise<Machine[]>;
  forgetMachine(id: string): Promise<void>;
  /** Whether this phone holds the code of the person's computers. */
  paired(): Promise<boolean>;
  pair(code: string): Promise<void>;
  unpair(): Promise<void>;
  activity(): Promise<{ status: BotStatus; items: ActivityItem[] }>;
  approvals(): Promise<Approval[]>;
  /** Throws when the question is no longer open: an answer counts once. */
  decide(id: string, say: Say): Promise<void>;
}
