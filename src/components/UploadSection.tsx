import { lazy, Suspense, useState, useCallback } from "react";
import type { UploadResponse } from "../types";
import { ApiClient } from "../api/client";

const ModelPreview = lazy(() => import("./ModelPreview"));

const SUPPORTED_EXTENSIONS = [".glb", ".gltf", ".obj", ".fbx", ".stl", ".ply"];

const SAMPLE_MODELS = [
  { label: "Screw", filename: "test_model.glb", url: "/samples/test_model.glb" },
  { label: "Pen", filename: "test_pen.glb", url: "/samples/test_pen.glb" },
  { label: "Gear", filename: "test_gear.glb", url: "/samples/test_gear.glb" },
  { label: "Hex Nut", filename: "test_nut.glb", url: "/samples/test_nut.glb" },
  { label: "Mug", filename: "test_mug.glb", url: "/samples/test_mug.glb" },
  { label: "Bottle", filename: "test_bottle.glb", url: "/samples/test_bottle.glb" },
] as const;

const api = new ApiClient();

export interface UploadSectionProps {
  onUploadComplete: (info: UploadResponse, localUrl: string) => void;
  onUploadRemove: () => void;
}

export default function UploadSection({
  onUploadComplete,
  onUploadRemove,
}: UploadSectionProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = useCallback(
    async (file: File) => {
      const ext = "." + file.name.split(".").pop()?.toLowerCase();
      if (!SUPPORTED_EXTENSIONS.includes(ext)) {
        setError(`Unsupported file type. Supported: ${SUPPORTED_EXTENSIONS.join(", ")}`);
        return;
      }

      onUploadRemove();
      setSelectedFile(file);
      setUploadedFilename(null);
      setIsUploading(true);
      setError(null);

      try {
        const response = await api.uploadFile(file);
        const localUrl = URL.createObjectURL(file);
        setUploadedFilename(response.filename);
        onUploadComplete(response, localUrl);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setIsUploading(false);
      }
    },
    [onUploadComplete, onUploadRemove]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setIsDragging(false);

      const file = e.dataTransfer.files[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFileSelect(file);
      }
      e.target.value = "";
    },
    [handleFileSelect]
  );

  const handleRemove = () => {
    setSelectedFile(null);
    setUploadedFilename(null);
    setError(null);
    onUploadRemove();
  };

  const handleSampleLoad = useCallback(
    async (sample: (typeof SAMPLE_MODELS)[number]) => {
      if (isUploading) return;
      setIsUploading(true);
      setError(null);
      try {
        const res = await fetch(sample.url);
        if (!res.ok) {
          throw new Error(`Failed to load sample ${sample.label}`);
        }
        const blob = await res.blob();
        const file = new File([blob], sample.filename, {
          type: "model/gltf-binary",
        });
        await handleFileSelect(file);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load sample");
        setIsUploading(false);
      }
    },
    [handleFileSelect, isUploading]
  );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium text-zinc-400">
          Model Asset
        </h2>
        <span className="text-[11px] font-mono text-zinc-500">
          GLB · OBJ · FBX · STL · PLY
        </span>
      </div>

      {selectedFile ? (
        <div
          className={`overflow-hidden rounded-xl border bg-[#161920] transition-colors ${
            isDragging ? "border-sky-400/60" : "border-white/[0.08]"
          } ${isUploading ? "opacity-70" : ""}`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <div className="h-36 bg-[#0E1015]">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                  Loading preview...
                </div>
              }
            >
              <ModelPreview file={selectedFile} />
            </Suspense>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-100">
                {uploadedFilename || selectedFile.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isUploading
                      ? "bg-sky-400 animate-pulse"
                      : uploadedFilename
                        ? "bg-emerald-400"
                        : "bg-zinc-500"
                  }`}
                />
                {isUploading
                  ? "Uploading..."
                  : uploadedFilename
                    ? "Ready on server"
                    : "Preview loaded"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <label className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors">
                Replace
                <input
                  type="file"
                  accept={SUPPORTED_EXTENSIONS.join(",")}
                  onChange={handleInputChange}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>
              <button
                onClick={handleRemove}
                disabled={isUploading}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200 transition-colors disabled:opacity-50"
                title="Remove model"
              >
                Remove
              </button>
            </div>
          </div>
          {error && <p className="px-3 pb-2.5 text-xs text-red-400">{error}</p>}
        </div>
      ) : (
        <>
          <div
            className={`group relative rounded-xl border border-dashed p-5 text-center transition-all ${
              isDragging
                ? "border-sky-400/70 bg-sky-500/[0.06]"
                : "border-white/[0.12] hover:border-white/[0.22] bg-[#161920]/70"
            } ${isUploading ? "pointer-events-none opacity-50" : ""}`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <input
              type="file"
              accept={SUPPORTED_EXTENSIONS.map((e) => e + ",*").join(",")}
              onChange={handleInputChange}
              disabled={isUploading}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            <div className="w-9 h-9 mx-auto mb-2.5 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-400 group-hover:text-zinc-200 transition-colors">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                />
              </svg>
            </div>

            <p className="text-xs font-medium text-zinc-200">
              Drop 3D model or browse
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Max 50 MB
            </p>
          </div>

          <div className="space-y-1.5 pt-0.5">
            <span className="block text-[11px] text-zinc-500">Sample models</span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_MODELS.map((sample) => (
                <button
                  key={sample.filename}
                  type="button"
                  onClick={() => handleSampleLoad(sample)}
                  disabled={isUploading}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#181C24] hover:bg-[#222733] text-zinc-200 border border-white/[0.08] transition-colors disabled:opacity-50"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}
        </>
      )}
    </section>
  );
}
