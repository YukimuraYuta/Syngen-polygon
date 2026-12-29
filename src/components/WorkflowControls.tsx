import { useEffect, useRef, useState } from "react";

const DEFAULT_TOTAL_VIEWS = 100;

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface WorkflowControlsProps {
  modelUploaded: boolean;
  isRunning: boolean;
  imageCount: number;
  totalViews?: number;
  onStart: (cameraZoom: number, includeAuxiliaryPasses: boolean) => void | Promise<void>;
  onStop: () => void;
}

export default function WorkflowControls({
  modelUploaded,
  isRunning,
  imageCount,
  totalViews = DEFAULT_TOTAL_VIEWS,
  onStart,
  onStop,
}: WorkflowControlsProps) {
  const [isStarting, setIsStarting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [cameraZoom, setCameraZoom] = useState(1);
  const [includeAuxiliaryPasses, setIncludeAuxiliaryPasses] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const runStartTimeRef = useRef<number | null>(null);
  const runStartCountRef = useRef<number>(0);

  useEffect(() => {
    if (!isRunning) {
      runStartTimeRef.current = null;
      return;
    }

    if (runStartTimeRef.current === null) {
      runStartTimeRef.current = Date.now();
      runStartCountRef.current = imageCount;
    }

    const timer = window.setInterval(() => {
      if (runStartTimeRef.current !== null) {
        setElapsedSeconds(Math.floor((Date.now() - runStartTimeRef.current) / 1000));
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning]); // eslint-disable-line react-hooks/exhaustive-deps

  const completedInRun = isRunning
    ? Math.max(0, imageCount - runStartCountRef.current)
    : 0;
  const progressPct = Math.min(
    100,
    Math.round((completedInRun / Math.max(1, totalViews)) * 100)
  );
  const etaSeconds =
    isRunning && completedInRun >= 1 && elapsedSeconds > 0
      ? Math.max(
          0,
          Math.round((elapsedSeconds / completedInRun) * (totalViews - completedInRun))
        )
      : null;

  const handleStart = async () => {
    if (isRunning) return;
    setElapsedSeconds(0);
    setIsStarting(true);
    try {
      await onStart(cameraZoom, includeAuxiliaryPasses);
    } finally {
      setIsStarting(false);
    }
  };

  const handleStop = async () => {
    if (!isRunning) return;
    setIsStopping(true);
    try {
      await onStop();
    } finally {
      setIsStopping(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium text-zinc-400">
          Render Pipeline
        </h2>
        <span className="text-[11px] font-mono tabular-nums text-zinc-400">
          {imageCount} rendered
        </span>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#161920] p-3.5 space-y-3.5">
        <label className="block">
          <span className="flex items-center justify-between text-xs text-zinc-300 mb-1.5">
            <span>Camera zoom</span>
            <span className="font-mono tabular-nums text-sky-400">
              {cameraZoom.toFixed(1)}x
            </span>
          </span>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={cameraZoom}
            onChange={(event) => setCameraZoom(Number(event.target.value))}
            disabled={isRunning}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-400 disabled:opacity-50"
          />
          <span className="block mt-1 text-[11px] text-zinc-500">
            Higher values frame the model closer.
          </span>
        </label>

        <div className="border-t border-white/[0.06] pt-3">
          <label className="flex items-start gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeAuxiliaryPasses}
              onChange={(event) => setIncludeAuxiliaryPasses(event.target.checked)}
              disabled={isRunning}
              className="mt-0.5 rounded border-zinc-700 bg-zinc-900 accent-sky-400"
            />
            <span className="leading-snug text-zinc-400">
              Also render segmentation masks and depth maps <span className="text-zinc-500">(slower)</span>
            </span>
          </label>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={handleStart}
          disabled={!modelUploaded || isRunning}
          className={`flex-1 h-9 px-3 rounded-lg font-medium text-xs transition-all flex items-center justify-center gap-2 ${
            modelUploaded && !isRunning
              ? "bg-zinc-100 hover:bg-white text-zinc-950 shadow-sm"
              : "bg-white/[0.05] text-zinc-500 border border-white/[0.06] cursor-not-allowed"
          }`}
        >
          {isStarting ? (
            <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            </svg>
          ) : (
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
          Start Workflow
        </button>

        <button
          onClick={handleStop}
          disabled={!isRunning}
          className={`h-9 px-3.5 rounded-lg font-medium text-xs transition-all flex items-center justify-center gap-1.5 ${
            isRunning
              ? "bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30"
              : "bg-white/[0.03] text-zinc-600 border border-white/[0.05] cursor-not-allowed"
          }`}
        >
          {isStopping ? (
            <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            </svg>
          ) : (
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
              <rect x="6" y="6" width="12" height="12" rx="1.5" />
            </svg>
          )}
          Stop
        </button>
      </div>

      {isRunning && (
        <div className="p-3.5 rounded-xl bg-[#161920] border border-sky-500/25 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-sky-400 font-medium">
              <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-pulse" />
              <span className="font-mono tabular-nums">
                Rendering {completedInRun} / {totalViews}
              </span>
            </span>
            <span className="font-mono tabular-nums text-zinc-200 font-semibold">
              {progressPct}%
            </span>
          </div>

          <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
            <span>Elapsed {formatDuration(elapsedSeconds)}</span>
            <span>
              {etaSeconds !== null
                ? `ETA ~${formatDuration(etaSeconds)}`
                : "Calculating ETA..."}
            </span>
          </div>
        </div>
      )}

      {!modelUploaded && (
        <p className="text-[11px] text-zinc-500">
          Upload a 3D model or pick a sample to enable rendering.
        </p>
      )}
    </section>
  );
}
