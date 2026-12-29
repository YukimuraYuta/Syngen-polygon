import { useState, useEffect, useCallback } from "react";
import type { ImageInfo, ImagesResponse } from "../types";
import { ApiClient } from "../api/client";

const api = new ApiClient();

const LIMIT = 10;

interface ImageGalleryProps {
  onImageCountChange: (count: number) => void;
  modelId?: string;
  workflowRunning: boolean;
}

export default function ImageGallery({
  onImageCountChange,
  modelId,
  workflowRunning,
}: ImageGalleryProps) {
  const [images, setImages] = useState<ImageInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingImageId, setDeletingImageId] = useState<string | null>(null);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [lightboxPass, setLightboxPass] = useState<"rgb" | "mask">("rgb");

  const loadImages = useCallback(
    async (currentOffset: number) => {
      setError(null);
      try {
        const data: ImagesResponse = await api.getImages(
          LIMIT,
          currentOffset,
          modelId
        );
        setImages(data.images);
        setTotal(data.total);
        onImageCountChange(data.total);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load images");
      } finally {
        setIsLoading(false);
      }
    },
    [modelId, onImageCountChange]
  );

  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    setOffset(0);
    setIsLoading(true);
    void loadImages(0);
  }, [loadImages]);

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedIndex(null);
      if (e.key === "ArrowLeft") {
        setSelectedIndex((idx) => (idx !== null && idx > 0 ? idx - 1 : idx));
      }
      if (e.key === "ArrowRight") {
        setSelectedIndex((idx) =>
          idx !== null && idx < images.length - 1 ? idx + 1 : idx
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, images.length]);

  const handlePrev = () => {
    const newOffset = Math.max(0, offset - LIMIT);
    setOffset(newOffset);
    setIsLoading(true);
    void loadImages(newOffset);
  };

  const handleNext = () => {
    const newOffset = offset + LIMIT;
    if (newOffset >= total) return;
    setOffset(newOffset);
    setIsLoading(true);
    void loadImages(newOffset);
  };

  const handleDeleteImage = async (image: ImageInfo) => {
    setDeletingImageId(image.id);
    setError(null);
    try {
      await api.deleteImage(image.id);
      setSelectedIndex(null);
      const nextOffset =
        images.length === 1 && offset >= LIMIT ? offset - LIMIT : offset;
      setOffset(nextOffset);
      setIsLoading(true);
      await loadImages(nextOffset);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to delete image";
      setIsLoading(true);
      await loadImages(offset);
      setError(message);
    } finally {
      setDeletingImageId(null);
    }
  };

  const handleDeleteAll = async () => {
    if (
      !window.confirm(
        "Delete all generated RGB images from every model and run? Masks, depth maps, and annotations will be kept."
      )
    ) {
      return;
    }

    setIsDeletingAll(true);
    setError(null);
    try {
      await api.clearAllImages();
      setImages([]);
      setTotal(0);
      setOffset(0);
      setSelectedIndex(null);
      onImageCountChange(0);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to delete all images";
      setIsLoading(true);
      await loadImages(offset);
      setError(message);
    } finally {
      setIsDeletingAll(false);
    }
  };

  const hasPrev = offset > 0;
  const hasNext = offset + LIMIT < total;
  const maskImages = images.filter(
    (image): image is ImageInfo & { maskUrl: string } => Boolean(image.maskUrl)
  );
  const startIdx = total > 0 ? total - offset : 0;
  const endIdx = Math.max(0, startIdx - images.length + 1);
  const selectedImage =
    selectedIndex !== null ? images[selectedIndex] ?? null : null;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Rendered Dataset
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 font-mono tabular-nums">
            {total} {total === 1 ? "image" : "images"} total
          </p>
        </div>

        <button
          onClick={handleDeleteAll}
          disabled={
            total === 0 ||
            isDeletingAll ||
            deletingImageId !== null ||
            isLoading ||
            workflowRunning
          }
          className="h-8 px-3 rounded-lg text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isDeletingAll ? "Deleting..." : "Delete all"}
        </button>
      </div>

      {error && (
        <div className="px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: LIMIT }).map((_, i) => (
            <div
              key={i}
              className="aspect-square bg-[#161920] border border-white/[0.06] rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : images.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/[0.1] bg-[#111419]/60">
          <div className="w-10 h-10 mb-3 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-500">
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
              />
            </svg>
          </div>
          <p className="text-sm font-medium text-zinc-300">
            No images generated yet
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Start a render workflow to populate your synthetic dataset.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="group relative aspect-square overflow-hidden rounded-xl border border-white/[0.08] bg-[#161920] transition-all hover:border-white/[0.22]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setLightboxPass("rgb");
                    setSelectedIndex(idx);
                  }}
                  className="w-full h-full block focus:outline-none"
                >
                  <img
                    src={api.resolveImageUrl(img.url)}
                    alt={img.filename}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                </button>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <p className="truncate text-[11px] font-mono text-zinc-200">
                    {img.filename}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${img.filename}`}
                  title="Delete image"
                  disabled={
                    deletingImageId !== null || isDeletingAll || isLoading
                  }
                  onClick={() => void handleDeleteImage(img)}
                  className="absolute right-2 top-2 rounded-md bg-black/75 backdrop-blur-sm border border-white/10 px-2 py-1 text-[11px] font-medium text-red-300 opacity-0 transition-opacity hover:bg-red-950/90 group-hover:opacity-100 focus:opacity-100 disabled:cursor-wait"
                >
                  {deletingImageId === img.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            ))}
          </div>

          <section className="pt-2 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-zinc-400">
                Segmentation Masks
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                {maskImages.length} of {images.length} available
              </span>
            </div>
            {maskImages.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {maskImages.map((img) => (
                  <figure key={img.id} className="min-w-0">
                    <div className="aspect-square overflow-hidden rounded-xl border border-white/[0.08] bg-white">
                      <img
                        src={api.resolveImageUrl(img.maskUrl)}
                        alt={`Segmentation mask for ${img.filename}`}
                        className="w-full h-full object-contain"
                        loading="lazy"
                      />
                    </div>
                    <figcaption className="mt-1.5 truncate text-[11px] font-mono text-zinc-500">
                      {img.filename}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-white/[0.06] bg-[#111419] py-5 text-center text-xs text-zinc-500">
                No masks for these images. Enable mask and depth rendering when starting a workflow.
              </p>
            )}
          </section>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
            <span className="text-xs font-mono tabular-nums text-zinc-500">
              {total > 0 ? `${endIdx}–${startIdx} of ${total}` : ""}
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={handlePrev}
                disabled={!hasPrev}
                className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                  hasPrev
                    ? "bg-[#161920] border-white/[0.08] text-zinc-200 hover:bg-[#1e222b]"
                    : "bg-transparent border-white/[0.04] text-zinc-600 cursor-not-allowed"
                }`}
              >
                Prev
              </button>
              <button
                onClick={handleNext}
                disabled={!hasNext}
                className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                  hasNext
                    ? "bg-[#161920] border-white/[0.08] text-zinc-200 hover:bg-[#1e222b]"
                    : "bg-transparent border-white/[0.04] text-zinc-600 cursor-not-allowed"
                }`}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6"
          onClick={() => setSelectedIndex(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-white/10 bg-[#111419] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-3 min-w-0">
                <span className="truncate text-xs font-mono text-zinc-200">
                  {selectedImage.filename}
                </span>
                {selectedImage.maskUrl && (
                  <div className="flex rounded-lg bg-[#0B0D10] p-0.5 border border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setLightboxPass("rgb")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        lightboxPass === "rgb"
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      RGB
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxPass("mask")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        lightboxPass === "mask"
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Mask
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedIndex(null)}
                className="rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              >
                Close (Esc)
              </button>
            </div>
            <div className="aspect-[4/3] bg-[#0B0D10] flex items-center justify-center p-4">
              <img
                src={api.resolveImageUrl(
                  lightboxPass === "mask" && selectedImage.maskUrl
                    ? selectedImage.maskUrl
                    : selectedImage.url
                )}
                alt={selectedImage.filename}
                className="max-h-full max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
