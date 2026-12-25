/**
 * What a bot may do with nobody watching. Deny by default: only tools of the person's own connectors, only the ones the
 * bot was given, and a call never waits for an answer or goes ahead without one. Ported from `vivianne_core::unattended`.
 */
import type { Json } from './rust';

/**
 * `NeedsYou`: goes to the person's list and ends the run. `Refused`: not one of this bot's tools; the run goes on.
 * `Paused`: this bot or every bot; ends the run. `OutOfSteps`: today's are used up; ends the run.
 */
export type Verdict = 'Run' | 'NeedsYou' | 'Refused' | 'Paused' | 'OutOfSteps';
/** Why a run ended early, and the call that ended it (`tool` is empty when no call did). */
export type Halt = { verdict: Verdict; tool: string; args: Json };

export class Unattended {
  private halt_: Halt | null = null;
  /** The pause switch, asked before every model request and tool call. */
  pause: () => boolean = () => false;
  /** Whether pictures may reach the model. */
  vision = false;

  constructor(
    /** Tools that run, because the person marked them as only reading. */
    readonly read: ReadonlySet<string>,
    /** Tools the bot may propose. Each proposal waits for the person. */
    readonly act: ReadonlySet<string>,
    /** Model requests left today: what a bot spends. */
    public stepsLeft: number,
  ) {}

  /** Whether `tool` may be given to a bot at all. */
  static canUse(tool: string): boolean {
    return tool.startsWith('mcp__') && !tool.startsWith('mcp__browser__') && !tool.startsWith('mcp__computer__');
  }

  /** Whether the bot is offered the tool at all. */
  offers(tool: string): boolean {
    return Unattended.canUse(tool) && (this.read.has(tool) || this.act.has(tool));
  }

  /** Why the run must end, once it must. */
  halted(): Halt | null {
    return this.halt_;
  }

  /** Ends the run. The first reason stands. */
  halt(verdict: Verdict, tool: string, args: Json) {
    this.halt_ ??= { verdict, tool, args };
  }

  /** Whether the run is over, noticing a pause. */
  stopped(): boolean {
    if (this.pause()) this.halt('Paused', '', null);
    return this.halt_ !== null;
  }

  /** Takes a step for one model request. `false` if it must not be made. */
  takeStep(): boolean {
    if (this.stopped()) return false;
    if (this.stepsLeft === 0) {
      this.halt('OutOfSteps', '', null);
      return false;
    }
    this.stepsLeft -= 1;
    return true;
  }

  private look(tool: string): Verdict {
    if (!this.offers(tool)) return 'Refused';
    return this.act.has(tool) || !this.read.has(tool) ? 'NeedsYou' : 'Run';
  }

  /** Judges a whole batch before any of it runs: if one call ends the run, none of the others run either. */
  admit(calls: { tool: string; args: Json }[]): Verdict[] {
    const held = calls.find((c) => this.look(c.tool) === 'NeedsYou');
    if (!this.stopped() && held) this.halt('NeedsYou', held.tool, held.args);
    const halt = this.halt_;
    return calls.map((c) => halt?.verdict ?? this.look(c.tool));
  }
}
