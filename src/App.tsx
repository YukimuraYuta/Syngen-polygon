import { useState, useEffect, useCallback, useRef } from "react";
import UploadSection from "./components/UploadSection";
import WorkflowControls from "./components/WorkflowControls";
import LogsPanel from "./components/LogsPanel";
import ImageGallery from "./components/ImageGallery";
import SceneViewer, { type ModelStats } from "./components/SceneViewer";
import { ApiClient, createWebSocket } from "./api/client";
import type { WSMessage, UploadResponse } from "./types";

type RightTab = "preview" | "gallery";

export default function App() {
  const [uploadedFile, setUploadedFile] = useState<UploadResponse | null>(null);
  const [modelPreviewUrl, setModelPreviewUrl] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RightTab>("preview");
  const [randomizeTick, setRandomizeTick] = useState(0);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [autoCenter, setAutoCenter] = useState(true);
  const [backgroundMode, setBackgroundMode] = useState<"dark" | "studio">("dark");
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [imageCount, setImageCount] = useState(0);
  const [logs, setLogs] = useState<WSMessage[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [galleryRefresh, setGalleryRefresh] = useState(0);

  const apiRef = useRef(new ApiClient());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const addLog = useCallback((msg: WSMessage) => {
    setLogs((prev) => {
      const updated = [...prev, msg];
      if (updated.length > 500) {
        updated.shift();
      }
      return updated;
    });

    if (msg.type === "status") {
      setIsRunning(msg.running);
    }
    if (msg.type === "image_generated") {
      setImageCount(msg.count);
      setGalleryRefresh((prev) => prev + 1);
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    const initialConnectTimeout = window.setTimeout(() => connect(), 0);

    const connect = () => {
      if (disposed) return;
      const ws = createWebSocket(
        addLog,
        () => {
          if (!disposed) setWsConnected(false);
        },
        () => {
          if (disposed) return;
          setWsConnected(false);
          if (reconnectTimeoutRef.current === null) {
            reconnectTimeoutRef.current = window.setTimeout(() => {
              reconnectTimeoutRef.current = null;
              connect();
            }, 3000);
          }
        }
      );

      ws.onopen = () => {
        if (disposed) return;
        setWsConnected(true);
      };

      wsRef.current = ws;
    };

    return () => {
      disposed = true;
      window.clearTimeout(initialConnectTimeout);
      if (reconnectTimeoutRef.current !== null) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [addLog]);

  const fetchInitialCount = useCallback(async () => {
    try {
      const count = await apiRef.current.getImageCount();
      setImageCount(count);
    } catch {
      // Backend not running yet - count stays 0
    }
  }, []);

  const fetchWorkflowStatus = useCallback(async () => {
    try {
      const status = await apiRef.current.getWorkflowStatus();
      setIsRunning(status.running);
    } catch {
      // Backend not running yet - leave state as-is
    }
  }, []);

  useEffect(() => {
    fetchInitialCount();
    fetchWorkflowStatus();
  }, [fetchInitialCount, fetchWorkflowStatus]);

  useEffect(() => {
    return () => {
      if (modelPreviewUrl) {
        URL.revokeObjectURL(modelPreviewUrl);
      }
    };
  }, [modelPreviewUrl]);

  const handleUploadComplete = (info: UploadResponse, localUrl: string) => {
    setUploadedFile(info);
    setModelPreviewUrl(localUrl);
    setRandomizeTick(0);
    setModelStats(null);
    setPreviewError(null);
    setWorkflowError(null);
    setActiveTab("preview");
  };

  const handleModelRemove = () => {
    setUploadedFile(null);
    setModelPreviewUrl(null);
    setModelStats(null);
    setPreviewError(null);
    setWorkflowError(null);
    setRandomizeTick(0);
  };

  const handleStart = async (cameraZoom: number, includeAuxiliaryPasses: boolean) => {
    setWorkflowError(null);
    try {
      await apiRef.current.startWorkflow(cameraZoom, includeAuxiliaryPasses);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : "Failed to start workflow");
    }
  };

  const handleStop = async () => {
    setWorkflowError(null);
    try {
      await apiRef.current.stopWorkflow();
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : "Failed to stop workflow");
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0B0D10] text-zinc-100 overflow-hidden select-none">
      {/* Top Studio Bar */}
      <header className="h-13 shrink-0 border-b border-white/[0.08] bg-[#111419] px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 2l8.5 5v10L12 22l-8.5-5V7L12 2z" />
            </svg>
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100 truncate">
              SynGen Polygon
            </h1>
            <span className="hidden sm:inline text-[11px] text-zinc-500">
              Synthetic Data Studio
            </span>
          </div>
        </div>

        {/* Segmented Viewport Switcher */}
        <nav className="flex items-center rounded-lg bg-[#0B0D10] p-0.5 border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              activeTab === "preview"
                ? "bg-[#1C2029] text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            3D Viewport
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("gallery")}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-2 ${
              activeTab === "gallery"
                ? "bg-[#1C2029] text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <span>Render Gallery</span>
            <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded bg-white/[0.08] text-zinc-300">
              {imageCount}
            </span>
          </button>
        </nav>

        {/* Live Telemetry */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B0D10] border border-white/[0.07] text-[11px]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isRunning
                  ? "bg-sky-400 animate-pulse"
                  : wsConnected
                    ? "bg-emerald-400"
                    : "bg-red-400"
              }`}
            />
            <span className="text-zinc-300 font-medium">
              {isRunning ? "Rendering" : wsConnected ? "Engine Ready" : "Offline"}
            </span>
          </div>
        </div>
      </header>

      {/* Main Workstation Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Inspector Rail */}
        <aside className="w-[340px] shrink-0 border-r border-white/[0.08] bg-[#111419] p-4 overflow-y-auto space-y-6">
          <UploadSection
            onUploadComplete={handleUploadComplete}
            onUploadRemove={handleModelRemove}
          />

          <div className="border-t border-white/[0.06]" />

          <WorkflowControls
            modelUploaded={uploadedFile !== null}
            isRunning={isRunning}
            imageCount={imageCount}
            onStart={handleStart}
            onStop={handleStop}
          />

          {workflowError && (
            <div className="p-3 rounded-lg bg-red-950/50 border border-red-500/30 text-xs text-red-300 flex items-start justify-between gap-2">
              <span>{workflowError}</span>
              <button
                type="button"
                onClick={() => setWorkflowError(null)}
                className="text-red-400 hover:text-red-200 shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </aside>

        {/* Center Canvas / Gallery */}
        <main className="flex-1 relative min-w-0 bg-[#0B0D10] overflow-hidden">
          {activeTab === "preview" ? (
            <div className="relative w-full h-full">
              {/* Floating Viewport HUD */}
              <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
                <div className="pointer-events-auto flex items-center gap-2">
                  {modelStats && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#111419]/85 backdrop-blur-md border border-white/10 text-[11px] font-mono tabular-nums text-zinc-300">
                      {modelStats.dimensions.map((d) => d.toFixed(2)).join(" × ")} units
                      <span className="text-zinc-600 mx-1.5">·</span>
                      {modelStats.triangles.toLocaleString()} tris
                    </div>
                  )}
                  {previewError && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-red-950/85 backdrop-blur-md border border-red-500/30 text-[11px] text-red-300">
                      {previewError}
                    </div>
                  )}
                </div>

                <div className="pointer-events-auto flex items-center gap-1.5 p-1 rounded-xl bg-[#111419]/85 backdrop-blur-md border border-white/10 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setAutoCenter((v) => !v)}
                    disabled={!modelPreviewUrl}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      autoCenter
                        ? "bg-sky-500/15 text-sky-300 border border-sky-400/30"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    } disabled:opacity-35 disabled:cursor-not-allowed`}
                  >
                    Auto-Center
                  </button>

                  <button
                    type="button"
                    onClick={() => setWireframe((v) => !v)}
                    disabled={!modelPreviewUrl}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      wireframe
                        ? "bg-sky-500/15 text-sky-300 border border-sky-400/30"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    } disabled:opacity-35 disabled:cursor-not-allowed`}
                  >
                    Wireframe
                  </button>

                  <button
                    type="button"
                    onClick={() => setFitTrigger((n) => n + 1)}
                    disabled={!modelPreviewUrl}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-300 hover:bg-white/[0.06] transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    Fit View
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setBackgroundMode((m) => (m === "dark" ? "studio" : "dark"))
                    }
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-300 hover:bg-white/[0.06] transition-colors"
                  >
                    {backgroundMode === "dark" ? "Studio White" : "Dark Grid"}
                  </button>

                  <div className="w-px h-4 bg-white/10 mx-0.5" />

                  <button
                    type="button"
                    onClick={() => setRandomizeTick((n) => n + 1)}
                    disabled={!modelPreviewUrl}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-zinc-100 hover:bg-white text-zinc-950 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    Randomize Pose
                  </button>

                  <button
                    type="button"
                    onClick={() => setRandomizeTick(0)}
                    disabled={!modelPreviewUrl || randomizeTick === 0}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-300 hover:bg-white/[0.06] transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <SceneViewer
                modelUrl={modelPreviewUrl}
                fileName={uploadedFile?.filename ?? null}
                randomize={randomizeTick}
                wireframe={wireframe}
                autoCenter={autoCenter}
                backgroundMode={backgroundMode}
                fitTrigger={fitTrigger}
                onModelStats={setModelStats}
                onModelError={setPreviewError}
              />
            </div>
          ) : (
            <div className="h-full overflow-y-auto">
              <ImageGallery
                key={galleryRefresh}
                onImageCountChange={setImageCount}
                modelId={uploadedFile?.modelId}
                workflowRunning={isRunning}
              />
            </div>
          )}
        </main>
      </div>

      {/* Collapsible Bottom Console Drawer */}
      <LogsPanel messages={logs} isConnected={wsConnected} />
    </div>
  );
}
