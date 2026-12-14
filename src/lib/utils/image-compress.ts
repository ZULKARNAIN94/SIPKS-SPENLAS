"use client";

/**
 * Kompres foto bukti di browser sebelum diunggah ke Supabase Storage privat.
 * Target: sisi terpanjang <= 1280px, WebP (fallback JPEG), ukuran <= ~1 MB.
 */
export async function compressImageForEvidence(file: File): Promise<File> {
  const validTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!validTypes.includes(file.type)) {
    throw new Error("Format gambar harus JPG, PNG, atau WebP.");
  }

  if (file.size <= 350 * 1024) {
    return file;
  }

  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/webp", 0.8);
    });

    if (!blob) {
      return file;
    }

    if (blob.size > 2 * 1024 * 1024) {
      throw new Error("Ukuran gambar setelah kompresi masih melebihi 2 MB.");
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } finally {
    bitmap.close();
  }
}
