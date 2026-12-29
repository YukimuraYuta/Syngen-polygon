import { useState, useRef, useEffect } from "react";
import type { WSMessage } from "../types";

export interface LogsPanelProps {
  messages: WSMessage[];
  isConnected: boolean;
}

function formatTimestamp(ts: string): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return ts;
  }
}

function getLevel(msg: WSMessage): "info" | "error" | "success" {
  const data = msg.type === "log" ? msg.data : "";
  if (msg.type === "status" && !msg.running) return "info";
  if (data.toLowerCase().includes("error") || data.toLowerCase().includes("fail")) {
    return "error";
  }
  if (data.toLowerCase().includes("success") || data.toLowerCase().includes("complete")) {
    return "success";
  }
  return "info";
}

function getSummaryText(msg: WSMessage | undefined): string {
  if (!msg) return "No console output yet";
  if (msg.type === "status") {
    return `Workflow ${msg.running ? "started" : "stopped"}${msg.jobId ? ` (${msg.jobId})` : ""}`;
  }
  if (msg.type === "image_generated") {
    return `Image generated (total: ${msg.count})`;
  }
  return msg.data;
}

export default function LogsPanel({ messages, isConnected }: LogsPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [messages, autoScroll, isOpen]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop <= el.clientHeight + 10;
    setAutoScroll(isAtBottom);
  };

  const latest = messages[messages.length - 1];

  return (
    <div className="border-t border-white/[0.08] bg-[#111419] shrink-0">
      <div className="h-9 px-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="flex items-center gap-2.5 min-w-0 text-left hover:text-white transition-colors"
        >
          <svg
            className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
          </svg>
          <span className="text-xs font-medium text-zinc-300">Console</span>
          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
            {messages.length}
          </span>
          {!isOpen && (
            <span className="truncate text-xs font-mono text-zinc-500 max-w-xl">
              {getSummaryText(latest)}
            </span>
          )}
        </button>

        <div className="flex items-center gap-4 shrink-0">
          {isOpen && (
            <>
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="rounded border-zinc-700 bg-zinc-900 accent-sky-400"
                />
                Auto-scroll
              </label>
              <button
                type="button"
                onClick={() => {
                  if (containerRef.current) {
                    containerRef.current.scrollTop = containerRef.current.scrollHeight;
                    setAutoScroll(true);
                  }
                }}
                className="text-[11px] text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Scroll to bottom
              </button>
            </>
          )}
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isConnected ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            <span>{isConnected ? "Connected" : "Disconnected"}</span>
          </div>
        </div>
      </div>

      {isOpen && (
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className="h-44 border-t border-white/[0.06] bg-[#0B0D10] overflow-y-auto font-mono text-[11px] leading-relaxed px-4 py-2.5"
        >
          {messages.length === 0 ? (
            <p className="text-zinc-600 italic">
              No logs yet. Start a workflow to see render output.
            </p>
          ) : (
            messages.map((msg, i) => {
              const level = getLevel(msg);
              const colorClass =
                level === "error"
                  ? "text-red-400"
                  : level === "success"
                    ? "text-emerald-400"
                    : "text-zinc-300";

              if (msg.type === "status") {
                return (
                  <div key={i} className="py-0.5">
                    <span className="text-zinc-600">
                      [{formatTimestamp(new Date().toISOString())}]
                    </span>{" "}
                    <span className={colorClass}>
                      Workflow {msg.running ? "started" : "stopped"}
                      {msg.jobId && ` (job: ${msg.jobId})`}
                    </span>
                  </div>
                );
              }

              if (msg.type === "image_generated") {
                return (
                  <div key={i} className="py-0.5">
                    <span className="text-zinc-600">
                      [{formatTimestamp(new Date().toISOString())}]
                    </span>{" "}
                    <span className="text-sky-400">
                      Image generated (total: {msg.count})
                    </span>
                  </div>
                );
              }

              return (
                <div key={i} className="py-0.5">
                  <span className="text-zinc-600">
                    [{formatTimestamp(msg.timestamp)}]
                  </span>{" "}
                  <span className={colorClass}>{msg.data}</span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
