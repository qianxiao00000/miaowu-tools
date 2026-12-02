import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from 'react';
import {
  ambientAudio,
  SoundChannelId
} from '@utils/ambientAudioEngine';

export type FocusModeType = 'focus25' | 'deep45' | 'short5' | 'long15' | 'custom';

interface FocusStats {
  date: string;
  completedSessions: number;
  totalMinutes: number;
}

interface FocusContextValue {
  // 番茄专注状态
  mode: FocusModeType;
  totalSeconds: number;
  remainingSeconds: number;
  timerRunning: boolean;
  goalText: string;
  stats: FocusStats;
  setGoalText: (text: string) => void;
  selectPreset: (mode: FocusModeType, customMinutes?: number) => void;
  toggleTimer: () => void;
  resetTimer: () => void;
  // 白噪音混音状态
  noisePlaying: boolean;
  masterVolume: number;
  channelVolumes: Record<SoundChannelId, number>;
  toggleNoise: () => void;
  setMasterVolume: (vol: number) => void;
  setChannelVolume: (id: SoundChannelId, vol: number) => void;
  applyNoiseScene: (preset: Partial<Record<SoundChannelId, number>>) => void;
}

const STATS_KEY = 'miaowu_focus_stats';

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadTodayStats(): FocusStats {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FocusStats;
      if (parsed.date === today) return parsed;
    }
  } catch {
    // 忽略
  }
  return { date: today, completedSessions: 0, totalMinutes: 0 };
}

const PRESET_SECONDS: Record<Exclude<FocusModeType, 'custom'>, number> = {
  focus25: 25 * 60,
  deep45: 45 * 60,
  short5: 5 * 60,
  long15: 15 * 60
};

const DEFAULT_VOLUMES: Record<SoundChannelId, number> = {
  rain: 0.55,
  fire: 0,
  ocean: 0,
  wind: 0.25,
  cafe: 0,
  pink: 0
};

const FocusContext = createContext<FocusContextValue | null>(null);

export function FocusProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<FocusModeType>('focus25');
  const [totalSeconds, setTotalSeconds] = useState<number>(25 * 60);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [goalText, setGoalText] = useState<string>('');
  const [stats, setStats] = useState<FocusStats>(() => loadTodayStats());

  const [noisePlaying, setNoisePlaying] = useState<boolean>(false);
  const [masterVolume, setMasterVolumeState] = useState<number>(0.75);
  const [channelVolumes, setChannelVolumes] =
    useState<Record<SoundChannelId, number>>(DEFAULT_VOLUMES);

  // 番茄钟主计时器（跨页面后台持续运行）
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (localStorage.getItem('miaowu_bell_muted') !== '1') {
            ambientAudio.playGentleBell();
          }
          if (mode === 'focus25' || mode === 'deep45' || mode === 'custom') {
            const addedMins = Math.max(1, Math.round(totalSeconds / 60));
            setStats((cur) => {
              const today = getTodayKey();
              const base =
                cur.date === today
                  ? cur
                  : { date: today, completedSessions: 0, totalMinutes: 0 };
              const next: FocusStats = {
                date: today,
                completedSessions: base.completedSessions + 1,
                totalMinutes: base.totalMinutes + addedMins
              };
              try {
                localStorage.setItem(STATS_KEY, JSON.stringify(next));
              } catch {}
              return next;
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, mode, totalSeconds]);

  const selectPreset = useCallback(
    (nextMode: FocusModeType, customMinutes?: number) => {
      setTimerRunning(false);
      setMode(nextMode);
      const secs =
        nextMode === 'custom'
          ? Math.max(1, Math.min(180, customMinutes || 30)) * 60
          : PRESET_SECONDS[nextMode];
      setTotalSeconds(secs);
      setRemainingSeconds(secs);
    },
    []
  );

  const toggleTimer = useCallback(() => {
    setRemainingSeconds((cur) => (cur <= 0 ? totalSeconds : cur));
    setTimerRunning((prev) => !prev);
  }, [totalSeconds]);

  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setRemainingSeconds(totalSeconds);
  }, [totalSeconds]);

  const toggleNoise = useCallback(() => {
    setNoisePlaying((prev) => {
      const next = !prev;
      if (next) {
        (Object.keys(channelVolumes) as SoundChannelId[]).forEach((id) => {
          ambientAudio.setChannelVolume(id, channelVolumes[id]);
        });
        ambientAudio.setMasterVolume(masterVolume);
      }
      ambientAudio.setPlaying(next);
      return next;
    });
  }, [channelVolumes, masterVolume]);

  const setMasterVolume = useCallback((vol: number) => {
    setMasterVolumeState(vol);
    ambientAudio.setMasterVolume(vol);
  }, []);

  const setChannelVolume = useCallback(
    (id: SoundChannelId, vol: number) => {
      setChannelVolumes((prev) => ({ ...prev, [id]: vol }));
      ambientAudio.setChannelVolume(id, vol);
      if (vol > 0.01 && !noisePlaying) {
        setNoisePlaying(true);
        ambientAudio.setMasterVolume(masterVolume);
        ambientAudio.setPlaying(true);
      }
    },
    [noisePlaying, masterVolume]
  );

  const applyNoiseScene = useCallback(
    (preset: Partial<Record<SoundChannelId, number>>) => {
      const next: Record<SoundChannelId, number> = {
        rain: 0,
        fire: 0,
        ocean: 0,
        wind: 0,
        cafe: 0,
        pink: 0,
        ...preset
      };
      setChannelVolumes(next);
      (Object.keys(next) as SoundChannelId[]).forEach((id) => {
        ambientAudio.setChannelVolume(id, next[id]);
      });
      const hasAny = Object.values(next).some((v) => v > 0.01);
      setNoisePlaying(hasAny);
      ambientAudio.setMasterVolume(masterVolume);
      ambientAudio.setPlaying(hasAny);
    },
    [masterVolume]
  );

  return (
    <FocusContext.Provider
      value={{
        mode,
        totalSeconds,
        remainingSeconds,
        timerRunning,
        goalText,
        stats,
        setGoalText,
        selectPreset,
        toggleTimer,
        resetTimer,
        noisePlaying,
        masterVolume,
        channelVolumes,
        toggleNoise,
        setMasterVolume,
        setChannelVolume,
        applyNoiseScene
      }}
    >
      {children}
    </FocusContext.Provider>
  );
}

export function useFocus() {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error('useFocus must be used within FocusProvider');
  return ctx;
}
