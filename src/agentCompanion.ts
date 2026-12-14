import { catAudio } from './audio';
import { formatAgentUsageMeta, localizeAgentStatusText, resolveDisplayLabel } from './agentCompanionLabel';
import { t } from './i18n';
import { POINT_DURATION_MS, triggerSweep, type PointingTarget } from './pointingAction';
import './agentCompanion.css';
import codexIcon from './assets/agents/codex.png';
import claudeIcon from './assets/agents/claude.svg';
import deepseekIcon from './assets/agents/deepseek.svg';

export type AgentStatusKind = 'working' | 'thinking' | 'waiting' | 'done' | 'error' | 'idle';
export type AgentActionKind =
  | 'happy'
  | 'wag'
  | 'boop'
  | 'chin'
  | 'dizzy'
  | 'pet'
  | 'angry'
  | 'curious'
  | 'think'
  | 'sleep'
  | 'wake'
  | 'tail_pat';

export interface AgentCompanionEvent {
  kind: 'status' | 'action' | 'bubble';
  status?: AgentStatusKind | string;
  action?: AgentActionKind | string;
  source?: string;
  session?: string;
  sessionId?: string;
  sessionName?: string;
  agentId?: string;
  parentAgentId?: string;
  eventId?: string;
  lifecycle?: string;
  text?: string;
  tool?: string;
  autoType?: boolean;
  sound?: boolean;
  ttlMs?: number;
  cost?: number;
  currency?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  ts?: number;
}

export interface AgentCompanionTarget extends PointingTarget {
  onKeyDown(vk: number, repeat?: boolean, fromDirectClick?: boolean, synthetic?: boolean): void;
  setThinkingMode?(active: boolean): void;
  onKeyUp(vk: number): void;
  triggerCuriousDemo(duration?: number): void;
  triggerCrossDemo(): void;
  triggerSleepDemo(): void;
  triggerHappyDemo?(duration?: number): void;
  triggerBoopDemo?(): void;
  triggerChinScratchDemo?(duration?: number): void;
  triggerDizzyDemo?(duration?: number): void;
  triggerWakeDemo?(): void;
  triggerTailPatDemo?(): void;
}

// Full-keyboard coding key pools split by left/right paw for natural randomized alternation
const LEFT_CODING_VKS: readonly number[] = [
  // Home / core letters (weighted higher)
  0x41, 0x53, 0x44, 0x46, 0x47, 0x45, 0x52, 0x54, 0x43, 0x56,
  0x41, 0x53, 0x44, 0x46, 0x45, 0x52, 0x54,
  // Outer left letters & numbers
  0x51, 0x57, 0x5a, 0x58, 0x42,
  0x31, 0x32, 0x33, 0x34, 0x35,
];

const RIGHT_CODING_VKS: readonly number[] = [
  // Home / core letters (weighted higher)
  0x48, 0x4a, 0x4b, 0x4c, 0x49, 0x4f, 0x50, 0x55, 0x4e, 0x4d, 0x59,
  0x49, 0x4c, 0x4e, 0x4f, 0x50, 0x55,
  // Code punctuation & numbers (- = [ ] ; ' , . / 6-0)
  0xba, 0xbc, 0xbe, 0xbf, 0xdb, 0xdd, 0xde, 0xbd, 0xbb,
  0x36, 0x37, 0x38, 0x39, 0x30,
];

export type AgentBubbleHeadwearTier = 'none' | 'crown' | 'hat' | 'tall';

export interface AgentBubbleAnchorInput {
  stageHeight: number;
  peekEdge: 'none' | 'left' | 'right';
  is3D: boolean;
  keyboardLayout: string;
  headphonesOn: boolean;
  catBreed: string;
  /** Top-of-head accessory clearance tier (Golden Crown, Plaza hats, fishing straw hat, tall wizard/chef/halo hats). */
  headwear?: AgentBubbleHeadwearTier;
}

export interface AgentBubbleAnchorResult {
  /** Desired CSS `bottom` distance from the window bottom edge so the lowest bubble hugs right above the pet/hat. */
  desiredBottomPx: number;
  /** Space already available inside the un-extended pet stage above the bottom-most bubble anchor (can be negative for tall hats). */
  builtInHeadroomPx: number;
}

/**
 * Computes the vertical bottom-anchor for the upward-stacking agent bubble container.
 * - Normal mode: clears ears / Naiwa's tall standing silhouette / headphones / Golden Crown / Plaza hats with comfortable breathing room.
 * - Edge-peek mode (`left` / `right`): hugs just above the peeking head + any active headwear.
 * - When tall headwear reaches near the top of `#pet-stage`, `builtInHeadroomPx` may go negative so the native window
 *   transparently expands upward via `bubble_headroom` while keeping the pet anchored at the same screen bottom (#177).
 */
export function computeAgentBubbleAnchor(input: AgentBubbleAnchorInput): AgentBubbleAnchorResult {
  const stageH = Math.max(1, input.stageHeight);
  const topMargin = 6;
  const gapAbovePet = Math.max(7, Math.min(12, Math.round(stageH * 0.024)));
  const isDafeiyu = input.catBreed === 'dafeiyu';
  const isNaiwa = input.catBreed === 'naiwa';
  const layout = input.keyboardLayout;
  const headwear: AgentBubbleHeadwearTier = input.headwear ?? 'none';

  let headTopFrac: number;
  if (input.peekEdge === 'left' || input.peekEdge === 'right') {
    headTopFrac = isDafeiyu ? 0.285 : isNaiwa ? 0.235 : 0.268;
  } else if (isDafeiyu) {
    headTopFrac = layout === '108' ? 0.195 : layout === '98' ? 0.205 : 0.215;
  } else if (isNaiwa) {
    // Standing 3D Naiwa frog reaches noticeably higher than a seated cat
    headTopFrac = layout === '108' ? 0.166 : layout === '98' ? 0.142 : 0.118;
  } else if (input.is3D) {
    if (layout === '108') headTopFrac = input.headphonesOn ? 0.070 : 0.085;
    else if (layout === '98' || layout === '87') headTopFrac = input.headphonesOn ? 0.030 : 0.046;
    else headTopFrac = input.headphonesOn ? 0.025 : 0.040;
  } else {
    if (layout === '108') headTopFrac = input.headphonesOn ? 0.105 : 0.135;
    else if (layout === '98') headTopFrac = input.headphonesOn ? 0.120 : 0.152;
    else headTopFrac = input.headphonesOn ? 0.136 : 0.172;
  }

  // Lift bubble cleanly above Golden Crown / Plaza hats / fishing straw hat so headwear is never obscured
  if (headwear === 'crown') {
    headTopFrac -= isNaiwa ? 0.078 : 0.074;
  } else if (headwear === 'hat') {
    headTopFrac -= isNaiwa ? 0.098 : 0.092;
  } else if (headwear === 'tall') {
    headTopFrac -= isNaiwa ? 0.145 : 0.140;
  }

  const rawAnchorTopPx = Math.round(stageH * headTopFrac) - gapAbovePet;
  return {
    desiredBottomPx: Math.max(0, Math.round(stageH - rawAnchorTopPx)),
    builtInHeadroomPx: rawAnchorTopPx - topMargin,
  };
}

export interface AgentCompanionOptions {
  bubbleEl: HTMLDivElement | null;
  getTarget: () => AgentCompanionTarget | null;
  is3DTarget: () => boolean;
  allowSound: () => boolean;
  isTypingBlocked?: () => boolean;
  onLayoutChange?: () => void;
}

interface AgentState {
  event: AgentCompanionEvent;
  status: AgentStatusKind;
  isChild: boolean;
  expiresAt: number;
  receivedAt: number;
}

interface SessionRow {
  key: string;
  source: string;
  label: string;
  detail: string;
  children: string;
  meta: string;
  tone: AgentStatusKind | 'info';
}

function agentIcon(source: string): string | null {
  // CLI suffixes describe the client, not a separate agent brand.
  const brand = source.replace(/(?:[ _-]*(?:cli|console|terminal))$/i, '').trim();
  if (/\bcodex\b/i.test(brand)) return codexIcon;
  if (/\bclaude\b/i.test(brand)) return claudeIcon;
  if (/\bdeepseek\b/i.test(brand)) return deepseekIcon;
  return null;
}

// A quiet command is still running. This lease is independent of notification TTLs.
const WORK_LEASE_MS = 15 * 60_000;
const HISTORY_MS = 60 * 60_000;

export class AgentCompanionController {
  private readonly bubbleEl: HTMLDivElement | null;
  private readonly getTarget: () => AgentCompanionTarget | null;
  private readonly is3DTarget: () => boolean;
  private readonly allowSound: () => boolean;
  private readonly isTypingBlocked?: () => boolean;

  private readonly onLayoutChange?: () => void;

  public getActiveSessionCount(): number { return this.sessionRows.size; }

  private activeStatus: AgentStatusKind = 'idle';
  private privacyPaused = false;
  private thinkingTarget: AgentCompanionTarget | null = null;
  private thinkingDemoUntil = 0;
  private thinkingDemoTimer: number | null = null;
  private thinkingResumeTimer: number | null = null;
  private virtualKeyTarget: AgentCompanionTarget | null = null;
  private autoTypingEnabled = false;
  private autoTyping = false;
  private realUserInputUntil = 0;
  private typeTimer: number | null = null;
  private releaseTimers = new Set<number>();
  private heldVirtualVks = new Set<number>();
  private ttlTimer: number | null = null;
  private burstRemaining = 0;
  private burstMinDelayMs = 75;
  private burstSpanDelayMs = 90;
  private lastHand: 'L' | 'R' = 'L';
  private lastVirtualVk = 0;
  private lastSoundAt = 0;
  private readonly pendingPointKeys = new Set<string>();
  private readonly exitKeys = new Set<string>();
  private sweep: { key: string; animation: Animation } | null = null;
  private readonly presentedRows = new Map<string, SessionRow>();
  private pointTimer: number | null = null;
  private pointFrame: number | null = null;
  private highlightTimer: number | null = null;
  private highlightedRow: HTMLDivElement | null = null;
  private pointingTarget: AgentCompanionTarget | null = null;
  private lastPointAt = -Infinity;
  private pointingUntil = 0;
  private readonly agents = new Map<string, AgentState>();
  private readonly seenEvents = new Map<string, number>();
  private readonly sessionRows = new Map<string, HTMLDivElement>();
  private notice: { event: AgentCompanionEvent; expiresAt: number } | null = null;

  constructor(opts: AgentCompanionOptions) {
    this.bubbleEl = opts.bubbleEl;
    this.getTarget = opts.getTarget;
    this.is3DTarget = opts.is3DTarget;
    this.allowSound = opts.allowSound;
    this.isTypingBlocked = opts.isTypingBlocked;
    this.onLayoutChange = opts.onLayoutChange;
  }

  /** Keep session rows live while the fishing or feeding activity owns the paws. */
  public syncExternalActivityState(): void {
    if (this.getTarget() !== this.virtualKeyTarget) this.releaseAllVirtualKeys();
    if (this.isTypingBlocked?.()) this.cancelPointing();
    this.renderState();
  }

  public setPrivacyMode(active: boolean): void {
    this.privacyPaused = Boolean(active);
    if (this.privacyPaused) {
      this.stopAutoTyping();
      this.syncThinking(false);
      this.hideBubble();
    } else {
      this.renderState();
    }
  }

  /** User preference is a global gate; individual events can still opt out with autoType. */
  public setAutoTypingEnabled(enabled: boolean): void {
    if (this.autoTypingEnabled === enabled) return;
    this.autoTypingEnabled = enabled;
    this.renderState();
  }

  /** Real input pauses synthetic typing, but AI notices keep priority over input animations. */
  public notifyRealUserInput(): void {
    this.realUserInputUntil = performance.now() + 2400;
    this.releaseAllVirtualKeys();
    if (this.thinkingTarget) this.syncThinking(false);
    if (this.thinkingResumeTimer === null && this.hasThinkingDemand()) this.scheduleThinkingResume();
  }

  private hasThinkingDemand(): boolean {
    const now = performance.now();
    return this.thinkingDemoUntil > now || [...this.agents.values()].some(
      state => state.status === 'thinking' && state.expiresAt > now,
    );
  }

  private scheduleThinkingResume(): void {
    const delay = this.realUserInputUntil - performance.now();
    this.thinkingResumeTimer = window.setTimeout(() => {
      this.thinkingResumeTimer = null;
      if (performance.now() < this.realUserInputUntil) this.scheduleThinkingResume();
      else this.syncThinking(this.hasThinkingDemand());
    }, Math.max(0, delay));
  }

  private syncThinking(wanted: boolean): void {
    const blocked = this.privacyPaused || this.isTypingBlocked?.() || this.autoTyping;
    const paused = performance.now() < this.realUserInputUntil;
    if (wanted && !blocked && paused && this.thinkingResumeTimer === null) this.scheduleThinkingResume();
    const target = wanted && !blocked && !paused ? this.getTarget() : null;
    if (target === this.thinkingTarget) return;
    this.thinkingTarget?.setThinkingMode?.(false);
    this.thinkingTarget = target;
    target?.setThinkingMode?.(true);
  }

  public handleEvent(ev: AgentCompanionEvent): void {
    if (!ev || typeof ev !== 'object') return;
    if (ev.session) ev = { ...ev, sessionId: ev.sessionId || ev.session,
      sessionName: ev.sessionName || resolveDisplayLabel(ev.session, ev.source, ev.session) };
    const now = performance.now();
    const ttl = Math.max(1200, Math.min(300_000, ev.ttlMs ?? 6500));

    if (ev.kind === 'action' || ev.kind === 'bubble') {
      if (!this.privacyPaused && ev.kind === 'action' && ev.action) {
        if (!this.isTypingBlocked?.()) this.dispatchAction(ev.action, this.getTarget(), this.is3DTarget());
        if (ev.sound && this.allowSound()) {
          this.playNoticeThrottled(ev.action === 'angry' ? 'error' : 'done');
        }
      }
      this.notice = ev.text ? { event: ev, expiresAt: now + ttl } : null;
      this.renderState();
      return;
    }

    if (ev.kind !== 'status') return;
    const status = (ev.status || 'idle').toLowerCase() as AgentStatusKind;
    if (!['working', 'thinking', 'waiting', 'done', 'error', 'idle'].includes(status)) return;
    // An unidentified child must never finish or replace its parent's task.
    if (ev.lifecycle?.startsWith('subagent_') && !ev.agentId) return;
    const key = JSON.stringify([ev.source || 'AI', ev.sessionId || '', ev.agentId || '']);
    const previous = this.agents.get(key);
    if (status === 'working' && ev.tool && previous && (previous.status === 'done' || previous.status === 'idle')
      && now - previous.receivedAt < 1500) return;
    const sessionEnd = this.agents.get(JSON.stringify([ev.source || 'AI', ev.sessionId || '', '']));
    if (sessionEnd?.event.lifecycle === 'session_end' && ev.ts && sessionEnd.event.ts
      && ev.ts < sessionEnd.event.ts) return;
    if (previous && ev.ts && previous.event.ts && ev.ts < previous.event.ts) return;
    for (const [id, receivedAt] of this.seenEvents) {
      if (now - receivedAt > HISTORY_MS) this.seenEvents.delete(id);
    }
    if (ev.eventId) {
      const eventKey = JSON.stringify([key, ev.eventId]);
      if (this.seenEvents.has(eventKey)) return;
      this.seenEvents.set(eventKey, now);
    }
    // Keep recent terminal records as ordering/deduplication tombstones.
    for (const [id, state] of this.agents) {
      if (state.expiresAt <= now && now - state.receivedAt > HISTORY_MS) this.agents.delete(id);
    }
    if (ev.lifecycle === 'session_end' && ev.sessionId) {
      for (const state of this.agents.values()) {
        if (state.event.source === ev.source && state.event.sessionId === ev.sessionId
          && (!ev.ts || !state.event.ts || state.event.ts <= ev.ts)) {
          state.expiresAt = now;
          state.event = { ...state.event, ts: ev.ts };
        }
      }
    }
    const duplicateTerminal = previous?.status === status && ['done', 'error', 'idle'].includes(status);
    const expiresAt = status === 'waiting' ? Infinity
      : status === 'working' || status === 'thinking' ? now + WORK_LEASE_MS
      : now + (status === 'idle' && !ev.text ? 0 : Math.max(1200, Math.min(300_000,
        ev.ttlMs ?? (status === 'error' ? 8500 : status === 'idle' ? 3200 : 6500))));
    const state: AgentState = {
      event: { ...ev, sessionName: ev.sessionName?.trim() || previous?.event.sessionName }, status, receivedAt: now,
      isChild: Boolean(ev.parentAgentId || ev.lifecycle?.startsWith('subagent_') || previous?.isChild),
      expiresAt: duplicateTerminal ? previous.expiresAt : expiresAt,
    };
    this.agents.set(key, state);
    this.renderState(previous?.status !== status ? state : undefined, state);
  }

  private renderState(changed?: AgentState, updated?: AgentState): void {
    this.clearTtlTimer();
    const now = performance.now();
    const states = [...this.agents.values()].filter(s => s.expiresAt > now);
    if (this.notice && this.notice.expiresAt <= now) this.notice = null;
    const running = states.filter(s => s.status === 'working' || s.status === 'thinking');
    const waiting = states.filter(s => s.status === 'waiting');
    const errors = states.filter(s => s.status === 'error');
    const done = states.filter(s => s.status === 'done');
    // Stable insertion order avoids switching focus on every parallel tool call.
    const selected = waiting[0] || errors[0] || running.find(s => s.status === 'working')
      || running[0] || done[0] || states[0];
    this.activeStatus = selected?.status ?? 'idle';
    const deadlines = states.map(s => s.expiresAt).filter(Number.isFinite);
    if (this.notice) deadlines.push(this.notice.expiresAt);
    if (deadlines.length) {
      this.ttlTimer = window.setTimeout(() => this.renderState(), Math.max(1, Math.min(...deadlines) - now));
    }
    if (this.privacyPaused) {
      this.stopAutoTyping();
      this.syncThinking(false);
      this.hideBubble();
      return;
    }
    if (this.autoTypingEnabled && !this.isTypingBlocked?.()
      && running.some(s => s.status === 'working' ? s.event.autoType !== false : s.event.autoType)) {
      this.startAutoTyping();
    } else {
      this.stopAutoTyping();
    }
    this.syncThinking(this.thinkingDemoUntil > now || running.some(state => state.status === 'thinking'));
    this.renderSessionRows(now, updated);
    if (!changed) return;
    const target = this.isTypingBlocked?.() ? null : this.getTarget();
    const is3d = this.is3DTarget();
    const status = changed.status;
    const parentFinished = [...this.agents.values()].some(s => !s.isChild && s.status === 'done'
      && s.event.source === changed.event.source && s.event.sessionId === changed.event.sessionId);
    const celebrate = status === 'done' && (!changed.isChild || parentFinished)
      && !running.length && !waiting.length && !errors.length;
    if (celebrate) {
      if (target?.triggerHappyDemo) target.triggerHappyDemo(is3d ? 2.8 : 2800);
      else target?.triggerCuriousDemo(is3d ? 2.2 : 2200);
    } else if (status === 'error') {
      target?.triggerCrossDemo();
    } else if (status === 'waiting' || (status === 'thinking' && !this.autoTyping && !target?.setThinkingMode)) {
      target?.triggerCuriousDemo(is3d ? 4.2 : 4200);
    }
    if ((celebrate || status === 'waiting' || status === 'error')
      && changed.event.sound !== false && this.allowSound()) {
      this.playNoticeThrottled(celebrate ? 'done' : status as 'waiting' | 'error');
    }
  }

  private dispatchAction(
    action: string,
    target: AgentCompanionTarget | null,
    is3d: boolean,
  ): void {
    if (!target) return;
    switch (action.toLowerCase()) {
      case 'think':
      case 'thinking':
        if (!target.setThinkingMode) {
          target.triggerCuriousDemo(is3d ? 3.5 : 3500);
          return;
        }
        if (this.thinkingDemoTimer !== null) window.clearTimeout(this.thinkingDemoTimer);
        this.thinkingDemoUntil = performance.now() + 3500;
        this.thinkingDemoTimer = window.setTimeout(() => {
          this.thinkingDemoTimer = null;
          this.syncThinking(this.hasThinkingDemand());
        }, 3500);
        this.syncThinking(true);
        return;
      case 'happy':
      case 'pet':
        if (target.triggerHappyDemo) {
          target.triggerHappyDemo(is3d ? 2.8 : 2800);
        } else {
          target.triggerCuriousDemo(is3d ? 2.4 : 2400);
        }
        break;
      case 'angry':
        target.triggerCrossDemo();
        break;
      case 'boop':
        target.triggerBoopDemo?.();
        break;
      case 'chin':
        if (target.triggerChinScratchDemo) {
          target.triggerChinScratchDemo(is3d ? 2.8 : 2800);
        } else if (target.triggerHappyDemo) {
          target.triggerHappyDemo(is3d ? 2.8 : 2800);
        }
        break;
      case 'dizzy':
        target.triggerDizzyDemo?.(is3d ? 3.8 : 3800);
        break;
      case 'curious':
        target.triggerCuriousDemo(is3d ? 3.5 : 3500);
        break;
      case 'sleep':
        target.triggerSleepDemo();
        break;
      case 'wake':
        if (target.triggerWakeDemo) {
          target.triggerWakeDemo();
        } else {
          target.triggerCuriousDemo(is3d ? 1.5 : 1500);
        }
        break;
      case 'tail_pat':
        if (target.triggerTailPatDemo) {
          target.triggerTailPatDemo();
        } else {
          target.onKeyDown(0x0d, false, false, true);
          window.setTimeout(() => target.onKeyUp(0x0d), 140);
        }
        break;
    }
  }

  private playNoticeThrottled(kind: 'done' | 'waiting' | 'error'): void {
    const now = performance.now();
    if (now - this.lastSoundAt < 1200) return;
    this.lastSoundAt = now;
    catAudio.playAgentNotice(kind);
  }

  private resetTypingBurst(): void {
    this.burstRemaining = 3 + Math.floor(Math.random() * 11);
    const speedRoll = Math.random();
    if (speedRoll < 0.35) {
      // Fast inspired coding flurry
      this.burstMinDelayMs = 52;
      this.burstSpanDelayMs = 56;
    } else if (speedRoll < 0.8) {
      // Steady natural typing cadence
      this.burstMinDelayMs = 80;
      this.burstSpanDelayMs = 82;
    } else {
      // Deliberate / careful editing cadence
      this.burstMinDelayMs = 135;
      this.burstSpanDelayMs = 95;
    }
  }

  private pickNextCodingVk(endOfBurst: boolean): number {
    if (endOfBurst && Math.random() < 0.32 && !this.heldVirtualVks.has(0x0d)) {
      this.lastVirtualVk = 0x0d;
      return 0x0d;
    }
    const actionRoll = Math.random();
    if (actionRoll < 0.08 && this.lastVirtualVk !== 0x20 && !this.heldVirtualVks.has(0x20)) {
      this.lastVirtualVk = 0x20;
      return 0x20;
    }
    if (actionRoll >= 0.08 && actionRoll < 0.115 && !this.heldVirtualVks.has(0x08)) {
      this.lastVirtualVk = 0x08;
      return 0x08;
    }
    const nextHand: 'L' | 'R' =
      Math.random() < 0.68 ? (this.lastHand === 'L' ? 'R' : 'L') : this.lastHand;
    const pool = nextHand === 'L' ? LEFT_CODING_VKS : RIGHT_CODING_VKS;
    const allowRepeat = Math.random() < 0.04;
    let chosen = pool[Math.floor(Math.random() * pool.length)];
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = pool[Math.floor(Math.random() * pool.length)];
      if (!this.heldVirtualVks.has(candidate) && (allowRepeat || candidate !== this.lastVirtualVk)) {
        chosen = candidate;
        break;
      }
    }
    this.lastHand = nextHand;
    this.lastVirtualVk = chosen;
    return chosen;
  }

  private startAutoTyping(): void {
    if (this.autoTyping) return;
    this.autoTyping = true;
    this.lastHand = Math.random() < 0.5 ? 'L' : 'R';
    this.resetTypingBurst();
    this.scheduleNextVirtualKey(40 + Math.floor(Math.random() * 80));
  }

  private stopAutoTyping(): void {
    this.autoTyping = false;
    if (this.typeTimer !== null) {
      window.clearTimeout(this.typeTimer);
      this.typeTimer = null;
    }
    this.releaseAllVirtualKeys();
  }

  private releaseAllVirtualKeys(): void {
    for (const id of this.releaseTimers) {
      window.clearTimeout(id);
    }
    this.releaseTimers.clear();
    const target = this.virtualKeyTarget;
    this.virtualKeyTarget = null;
    for (const vk of this.heldVirtualVks) {
      target?.onKeyUp(vk);
    }
    this.heldVirtualVks.clear();
  }

  private scheduleNextVirtualKey(delayMs: number): void {
    if (!this.autoTyping) return;
    if (this.typeTimer !== null) {
      window.clearTimeout(this.typeTimer);
    }
    this.typeTimer = window.setTimeout(() => {
      this.typeTimer = null;
      if (!this.autoTyping) return;

      const now = performance.now();
      if (this.privacyPaused || this.isTypingBlocked?.() || now < this.realUserInputUntil || now < this.pointingUntil) {
        this.scheduleNextVirtualKey(260);
        return;
      }

      const endOfBurst = this.burstRemaining <= 1;
      const target = this.getTarget();
      if (target) {
        if (target !== this.virtualKeyTarget) this.releaseAllVirtualKeys();
        this.virtualKeyTarget = target;
        const vk = this.pickNextCodingVk(endOfBurst);
        target.onKeyDown(vk, false, false, true);
        this.heldVirtualVks.add(vk);
        const holdMs = 42 + Math.floor(Math.random() * 73);
        const rid = window.setTimeout(() => {
          this.releaseTimers.delete(rid);
          if (this.heldVirtualVks.delete(vk)) {
            target.onKeyUp(vk);
          }
        }, holdMs);
        this.releaseTimers.add(rid);
      }

      this.burstRemaining -= 1;
      if (this.burstRemaining <= 0) {
        this.resetTypingBurst();
        const pauseMs =
          Math.random() < 0.16
            ? 950 + Math.floor(Math.random() * 800)
            : 200 + Math.floor(Math.random() * 580);
        this.scheduleNextVirtualKey(pauseMs);
      } else {
        this.scheduleNextVirtualKey(
          this.burstMinDelayMs + Math.floor(Math.random() * this.burstSpanDelayMs),
        );
      }
    }, delayMs);
  }

  private renderSessionRows(now: number, updated?: AgentState, presentKey?: string): void {
    const el = this.bubbleEl;
    if (!el) return;
    const groups = new Map<string, AgentState[]>();
    // Include tombstones in ordering so a parent's expiry cannot move its active children.
    for (const state of this.agents.values()) {
      const ev = state.event;
      const key = JSON.stringify([ev.source || 'AI', ev.sessionId || '', ev.sessionId ? '' : ev.agentId || '']);
      if (!groups.has(key)) groups.set(key, []);
      if (state.expiresAt > now) groups.get(key)!.push(state);
    }
    const defaults: Record<AgentStatusKind, string> = {
      working: '写代码中…', thinking: '思考中…', waiting: '等你确认操作',
      done: '任务完成！', error: '任务出错了', idle: '待命中',
    };
    const rows: SessionRow[] = [];
    const updatedEvent = updated?.event;
    const updatedKey = updatedEvent ? JSON.stringify([
      updatedEvent.source || 'AI', updatedEvent.sessionId || '',
      updatedEvent.sessionId ? '' : updatedEvent.agentId || '',
    ]) : null;
    for (const [key, states] of groups) {
      if (!states.length) continue;
      const ordered = [...states.filter(s => !s.isChild), ...states.filter(s => s.isChild)];
      const selected = ordered.find(s => s.status === 'waiting')
        || ordered.find(s => s.status === 'error')
        || ordered.find(s => s.status === 'working')
        || ordered.find(s => s.status === 'thinking') || ordered[0];
      const ev = selected.event;
      const identity = ev.sessionId || ev.agentId;
      const children = states.filter(s => s.isChild);
      const counts = [
        [children.filter(s => s.status === 'working' || s.status === 'thinking').length, '处理中'],
        [children.filter(s => s.status === 'waiting').length, '待确认'],
        [children.filter(s => s.status === 'error').length, '出错'],
        [children.filter(s => s.status === 'done').length, '完成'],
      ].filter(([count]) => count).map(([count, label]) => `${count} 个${label}`);
      rows.push({
        key,
        source: ev.source || 'AI',
        label: ordered.find(s => !s.isChild && s.event.sessionName)?.event.sessionName
          || ev.sessionName || (identity ? `会话 · ${identity.slice(-6)}` : '未命名会话'),
        detail: `${selected.isChild ? '子任务：' : ''}${localizeAgentStatusText(ev.text || defaults[selected.status], t)}`,
        meta: formatAgentUsageMeta(ev, t('agent.cache_hit')),
        children: counts.length ? `子任务 · ${counts.join(' · ')}` : '',
        tone: selected.status === 'idle' ? 'info' : selected.status,
      });
    }
    // Hold each changed row at its last presented content until its gesture can start.
    const desiredKeys = new Set(rows.map(row => row.key));
    const gesturesBlocked = Boolean(this.isTypingBlocked?.());
    for (const key of this.pendingPointKeys) {
      if (!desiredKeys.has(key) && !this.presentedRows.has(key)) this.pendingPointKeys.delete(key);
    }
    for (const [key, previous] of this.presentedRows) {
      if (desiredKeys.has(key)) {
        if (this.exitKeys.delete(key)) {
          if (this.sweep?.key === key) this.stopSweep();
          this.pendingPointKeys.add(key);
        }
        continue;
      }
      if (gesturesBlocked) {
        this.presentedRows.delete(key);
        continue;
      }
      if (!this.exitKeys.has(key)) {
        this.exitKeys.add(key);
        this.pendingPointKeys.add(key);
      }
      // Keep the departing row in its existing slot until the wipe finishes.
      const slot = Array.from(el.children).indexOf(this.sessionRows.get(key)!);
      rows.splice(Math.max(0, slot), 0, previous);
    }
    for (let index = rows.length - 1; index >= 0; index--) {
      const item = rows[index];
      const previous = this.presentedRows.get(item.key);
      const changed = !previous || previous.tone !== item.tone || previous.label !== item.label || previous.source !== item.source
        || previous.detail !== item.detail || previous.children !== item.children || previous.meta !== item.meta;
      if (!gesturesBlocked && item.key !== presentKey && changed && item.key === updatedKey) {
        this.pendingPointKeys.add(item.key);
      }
      if (item.key !== presentKey && this.pendingPointKeys.has(item.key)) {
        if (previous) rows[index] = previous;
        else rows.splice(index, 1);
      } else {
        this.presentedRows.set(item.key, item);
      }
    }
    this.queueNextPoint();
    // A returning session gets a new slot after its previous row has disappeared.
    const visibleOrder = new Map(Array.from(this.sessionRows.keys(), (key, index) => [key, index]));
    rows.sort((a, b) => Number(b.tone === 'done') - Number(a.tone === 'done')
      || (visibleOrder.get(a.key) ?? visibleOrder.size) - (visibleOrder.get(b.key) ?? visibleOrder.size));
    if (this.notice) {
      rows.push({ key: 'notice', source: this.notice.event.source || 'AI',
        label: this.notice.event.sessionName || '通知',
        detail: localizeAgentStatusText(this.notice.event.text!, t),
        meta: formatAgentUsageMeta(this.notice.event, t('agent.cache_hit')), children: '', tone: 'info' });
    }
    // FLIP from the current visual position, including any in-flight reorder animation.
    const previousRects = new Map<HTMLDivElement, DOMRect>();
    if (!el.classList.contains('hidden')) {
      for (const row of this.sessionRows.values()) previousRects.set(row, row.getBoundingClientRect());
    }
    this.cancelRowMoves();
    const keys = new Set(rows.map(row => row.key));
    for (const [key, row] of this.sessionRows) {
      if (!keys.has(key)) {
        row.remove();
        this.sessionRows.delete(key);
      }
    }
    const animateRows = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rows.forEach((item, index) => {
      let row = this.sessionRows.get(item.key);
      const isNew = !row;
      if (!row) {
        row = document.createElement('div');
        row.className = 'agent-session';
        row.dataset.session = item.key;
        const main = document.createElement('div');
        main.className = 'agent-session-main';
        const icon = document.createElement('span');
        icon.className = 'agent-source-icon';
        icon.setAttribute('role', 'img');
        const name = document.createElement('span');
        name.className = 'agent-session-name';
        const separator = document.createElement('span');
        separator.textContent = ' · ';
        separator.setAttribute('aria-hidden', 'true');
        const detail = document.createElement('span');
        detail.className = 'agent-session-detail';
        main.append(icon, name, separator, detail);
        const children = document.createElement('div');
        children.className = 'agent-session-children';
        const meta = document.createElement('div');
        meta.className = 'agent-bubble-meta hidden';
        row.append(main, children, meta);
        this.sessionRows.set(item.key, row);
      }
      const main = row.firstElementChild!;
      const icon = main.children[0] as HTMLSpanElement;
      const iconUrl = agentIcon(item.source);
      row.dataset.tone = item.tone;
      icon.classList.toggle('agent-source-logo', Boolean(iconUrl) && iconUrl !== codexIcon);
      icon.classList.toggle('agent-source-app-icon', iconUrl === codexIcon);
      icon.style.setProperty('--agent-icon', iconUrl ? `url("${iconUrl}")` : 'none');
      icon.textContent = iconUrl ? '' : '💻';
      icon.setAttribute('aria-label', item.source);
      if (main.children[1].textContent !== item.label) main.children[1].textContent = item.label;
      if (main.children[3].textContent !== item.detail) main.children[3].textContent = item.detail;
      const children = row.children[1];
      if (children.textContent !== item.children) children.textContent = item.children;
      const meta = row.lastElementChild!;
      meta.textContent = item.meta;
      meta.classList.toggle('hidden', !item.meta);
      row.dataset.hasMeta = item.meta ? '1' : '0';
      row.title = [item.source, `${item.label}：${item.detail}`, item.children].filter(Boolean).join('\n');
      if (el.children[index] !== row) el.insertBefore(row, el.children[index] || null);
      // Explicit creation-only animation cannot restart when a highlight ends or a row moves.
      if (isNew && animateRows && (item.key === 'notice' || item.key !== presentKey)) {
        const animation = row.animate([
          { opacity: 0, transform: 'translateY(-4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 180, easing: 'ease-out' });
        animation.id = 'agent-row-enter';
      }
    });
    if (!rows.length) {
      // A new row may be waiting for the previous gesture; keep its presentation queued.
      if (this.pendingPointKeys.size) el.classList.add('hidden');
      else this.hideBubble();
      return;
    }
    el.classList.remove('hidden');
    this.onLayoutChange?.();
    if (animateRows) {
      const moves = [...previousRects].filter(([row]) => row.isConnected).map(([row, before]) => {
        const after = row.getBoundingClientRect();
        return { row, dx: before.left - after.left, dy: before.top - after.top };
      });
      for (const { row, dx, dy } of moves) {
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
        // Individual translate composes with the entry transform and pointing highlight.
        const animation = row.animate([
          { translate: `${dx}px ${dy}px` }, { translate: '0px 0px' },
        ], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        animation.id = 'agent-row-move';
      }
    }
  }

  private cancelRowMoves(): void {
    for (const row of this.sessionRows.values()) {
      for (const animation of row.getAnimations()) {
        if (animation.id === 'agent-row-move') animation.cancel();
      }
    }
  }

  /** Publish text, start the paw, and highlight together before the next browser paint. */
  private queueNextPoint(minDelayMs = 0): void {
    if (!this.pendingPointKeys.size || this.pointTimer !== null || this.pointFrame !== null) return;
    const delay = Math.max(minDelayMs, this.lastPointAt + 1600 - performance.now());
    this.pointTimer = window.setTimeout(() => {
      this.pointTimer = null;
      this.pointFrame = requestAnimationFrame(() => {
        this.pointFrame = null;
        if (this.privacyPaused) return;
        // Refresh expiry and coalesced content before selecting the next pending session.
        this.renderSessionRows(performance.now());
        if (this.pointTimer !== null) window.clearTimeout(this.pointTimer);
        this.pointTimer = null;
        const key = this.pendingPointKeys.values().next().value;
        if (!key) return;
        const target = this.getTarget();
        if (!target) {
          this.queueNextPoint(200);
          return;
        }
        this.releaseAllVirtualKeys();
        this.pointingTarget?.cancelPointing();
        const gesture = this.exitKeys.has(key) ? 'dismiss' : this.sessionRows.has(key) ? 'point' : 'reveal';
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const rowRect = () => {
          const row = this.sessionRows.get(key);
          if (!row?.isConnected || this.privacyPaused || this.bubbleEl?.classList.contains('hidden')) return null;
          const rect = row.getBoundingClientRect();
          return rect.width && rect.height ? rect : null;
        };
        const started = gesture === 'point' ? target.triggerPointAt(() => {
          const rect = rowRect();
          return rect && { x: rect.left + rect.width * 0.7, y: rect.bottom };
        }, POINT_DURATION_MS, 'notification') : triggerSweep(target, () => {
          const rect = rowRect();
          if (!rect) return null;
          const left = { x: rect.left, y: rect.bottom };
          const right = { x: rect.right, y: rect.bottom };
          return gesture === 'reveal' ? { from: left, to: right } : { from: right, to: left };
        }, {
          durationMs: POINT_DURATION_MS, priority: 'notification',
          onProgress: progress => {
            const row = this.sessionRows.get(key);
            const hidden = gesture === 'reveal' ? 1 - progress : progress;
            if (row && !reduced) row.style.clipPath = `inset(0 ${hidden * 100}% 0 0 round 12px)`;
          },
        });
        if (started === false) {
          // Retry as one presentation if the renderer is temporarily unavailable.
          this.queueNextPoint(200);
          return;
        }
        this.pointingTarget = target;
        this.lastPointAt = performance.now();
        this.pointingUntil = this.lastPointAt + POINT_DURATION_MS;
        this.pendingPointKeys.delete(key);
        this.renderSessionRows(this.lastPointAt, undefined, key);
        const targetRow = this.sessionRows.get(key);
        if (!targetRow) return;
        if (gesture !== 'point') {
          const hidden = 'inset(0 100% 0 0 round 12px)';
          const visible = 'inset(0 0% 0 0 round 12px)';
          if (!reduced) targetRow.style.clipPath = gesture === 'reveal' ? hidden : visible;
          const animation = targetRow.animate([], { duration: POINT_DURATION_MS });
          this.sweep = { key, animation };
          animation.onfinish = () => {
            this.stopSweep();
            if (gesture === 'dismiss' && this.exitKeys.delete(key)) {
              this.presentedRows.delete(key);
              this.renderSessionRows(performance.now());
            }
          };
        }
        this.highlightedRow?.classList.remove('agent-session-pointing');
        if (this.highlightTimer !== null) window.clearTimeout(this.highlightTimer);
        // Restart even when this row's previous gesture was interrupted.
        void targetRow.offsetWidth;
        this.highlightedRow = targetRow;
        targetRow.classList.add('agent-session-pointing');
        this.highlightTimer = window.setTimeout(() => {
          targetRow.classList.remove('agent-session-pointing');
          this.highlightedRow = null;
          this.highlightTimer = null;
        }, POINT_DURATION_MS);
      });
    }, delay);
  }

  private stopSweep(): void {
    if (!this.sweep) return;
    const row = this.sessionRows.get(this.sweep.key);
    if (row) row.style.clipPath = '';
    this.sweep.animation.onfinish = null;
    this.sweep.animation.cancel();
    this.sweep = null;
  }

  private cancelPointing(): void {
    this.stopSweep();
    for (const key of this.exitKeys) this.presentedRows.delete(key);
    this.exitKeys.clear();
    if (this.pointTimer !== null) window.clearTimeout(this.pointTimer);
    if (this.pointFrame !== null) cancelAnimationFrame(this.pointFrame);
    if (this.highlightTimer !== null) window.clearTimeout(this.highlightTimer);
    this.pointTimer = this.pointFrame = this.highlightTimer = null;
    this.pendingPointKeys.clear();
    this.highlightedRow?.classList.remove('agent-session-pointing');
    this.highlightedRow = null;
    this.pointingTarget?.cancelPointing();
    this.pointingTarget = null;
    this.pointingUntil = 0;
  }

  private hideBubble(): void {
    this.cancelPointing();
    this.cancelRowMoves();
    if (!this.bubbleEl) return;
    this.bubbleEl.classList.add('hidden');
    this.onLayoutChange?.();
  }

  private clearTtlTimer(): void {
    if (this.ttlTimer !== null) {
      window.clearTimeout(this.ttlTimer);
      this.ttlTimer = null;
    }
  }

  public getStatus(): AgentStatusKind {
    return this.activeStatus;
  }

  public dispose(): void {
    if (this.thinkingDemoTimer !== null) window.clearTimeout(this.thinkingDemoTimer);
    if (this.thinkingResumeTimer !== null) window.clearTimeout(this.thinkingResumeTimer);
    this.syncThinking(false);
    this.clearTtlTimer();
    this.stopAutoTyping();
    this.hideBubble();
    this.agents.clear();
    this.seenEvents.clear();
    for (const row of this.sessionRows.values()) row.remove();
    this.sessionRows.clear();
    this.presentedRows.clear();
    this.notice = null;
    this.activeStatus = 'idle';
  }
}
