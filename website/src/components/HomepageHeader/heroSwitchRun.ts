import type {Timeline} from './heroSwitchTimeline';

export type Mode = 'desktop' | 'mobile';

export type Run = {
  target: 'light' | 'dark';
  flipped: boolean;
  done: boolean;
  flip: () => void;
  timeline: Timeline;
  extra: Animation[];
  timers: number[];
  stops: Array<() => void>;
};

export type BeginRun = (mode: Mode, total: number, flip: () => void, target: Run['target'], watchdog?: number) => Run;
