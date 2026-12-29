"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";

interface ImageUploadPreviewProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
}

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export default function ImageUploadPreview({
  file,
  onFileChange,
}: ImageUploadPreviewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSelectFile = (selected: File | null) => {
    setLocalError(null);
    if (!selected) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      onFileChange(null);
      return;
    }

    if (!ALLOWED_TYPES.includes(selected.type.toLowerCase())) {
      setLocalError("Please choose a JPG, PNG, or WEBP photo.");
      return;
    }

    if (selected.size > MAX_BYTES) {
      setLocalError("Photo must be smaller than 8 MB.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(selected);
    setPreviewUrl(nextUrl);
    onFileChange(selected);
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-stone-800">
        Photo of Dish <span className="text-red-600">*</span>
      </label>
      <p className="text-xs text-stone-500">
        Upload a clear, current photo of the food. Gemini Vision inspects freshness before pickup is dispatched.
      </p>

      {previewUrl && file ? (
        <div className="relative overflow-hidden rounded-xl border border-stone-300 bg-stone-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Selected food preview"
            className="h-56 w-full object-cover"
          />
          <div className="flex items-center justify-between bg-white/95 px-3.5 py-2.5 text-xs text-stone-700">
            <span className="truncate font-medium">{file.name}</span>
            <button
              type="button"
              onClick={() => {
                if (inputRef.current) inputRef.current.value = "";
                handleSelectFile(null);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files?.[0] || null;
            handleSelectFile(dropped);
          }}
          className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 bg-white px-6 py-8 text-center transition hover:border-saffron-500 hover:bg-saffron-50/40"
        >
          <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-full bg-saffron-100 text-saffron-600">
            <Camera className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-stone-800">
            Tap to capture or upload food photo
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-stone-500">
            <ImagePlus className="h-3.5 w-3.5" />
            JPG, PNG, or WEBP up to 8 MB
          </p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
      />

      {localError && (
        <p className="text-xs font-medium text-red-600">{localError}</p>
      )}
    </div>
  );
}
