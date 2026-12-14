import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/services/auth/auth-provider";
import { catalogApi } from "../catalog/api";
import { optimizeImage } from "./image-optimizer";

type Props = {
  shopId: string;
  resourceType: "shop_logo" | "shop_banner";
  currentUrl?: string | null;
  disabled?: boolean;
  onSave: (mediaId: string | null) => Promise<unknown>;
};

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () =>
      reject(new Error("Could not read image"));

    reader.onload = () => {
      const result =
        typeof reader.result === "string"
          ? reader.result
          : "";

      resolve(result.split(",")[1] ?? "");
    };

    reader.readAsDataURL(file);
  });
}

export function BrandingImageUpload({
  shopId,
  resourceType,
  currentUrl,
  disabled = false,
  onSave,
}: Props) {
  const { authorizedRequest } = useAuth();

  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [uploadedId, setUploadedId] =
    useState<string | null>(null);

  const isLogo = resourceType === "shop_logo";
  const label = isLogo ? "Store logo" : "Store banner";

  useEffect(() => {
  return () => {
    if (preview) {
      URL.revokeObjectURL(preview);
    }
  };
}, [preview]);

  function choose(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const selected = event.target.files?.[0];

    event.target.value = "";

    if (!selected || busyRef.current || uploadedId) {
      return;
    }

    setError("");
    setMessage("");

    if (!allowedTypes.has(selected.type)) {
      setError("Please select a JPEG, PNG, GIF or WebP image.");
      return;
    }

    if (
      selected.size === 0 ||
      selected.size > 10 * 1024 * 1024
    ) {
      setError("Image must be between 1 byte and 10 MB.");
      return;
    }

    setFile(selected);
setPreview(URL.createObjectURL(selected));
  }

  async function upload() {
    if ((!file && !uploadedId) || busyRef.current) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      let mediaId = uploadedId;

      if (!mediaId && file) {
        const optimizedFile = await optimizeImage(
  file,
  resourceType
);

const contentBase64 = await toBase64(
  optimizedFile
);

        const auth = await catalogApi.authorizeMedia(
          authorizedRequest,
          {
            resourceType,
            resourceId: shopId,
            position: 0,
            primary: true,
          }
        );

        await catalogApi.completeMedia(
          authorizedRequest,
          auth.mediaId,
          {
            uploadToken: auth.uploadToken,
            contentBase64,
           mimeType: optimizedFile.type,
          }
        );

        mediaId = auth.mediaId;
        setUploadedId(mediaId);
      }

      if (!mediaId) {
        throw new Error("Image upload was not completed.");
      }

      await onSave(mediaId);

      setUploadedId(null);
      setFile(null);
setPreview("");
      setMessage(`${label} saved successfully.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Image upload failed"
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function cancelSelection() {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setError("");

    try {
      if (uploadedId) {
        await catalogApi.removeMedia(
          authorizedRequest,
          uploadedId
        );
      }

      setUploadedId(null);
      setFile(null);
setPreview("");
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not discard image"
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (busyRef.current) return;

    if (
      !window.confirm(
        `Remove the current ${label.toLowerCase()}?`
      )
    ) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await onSave(null);

      setMessage(`${label} removed successfully.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Image removal failed"
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const imageUrl = preview || currentUrl;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-900">
        {label}
      </h3>

      <p className="mt-1 text-xs text-slate-500">
        {isLogo
          ? "Recommended: square image, 512 × 512 px"
          : "Recommended: wide image, 1600 × 600 px"}
      </p>

      <div
        className={`mt-4 flex items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 ${
          isLogo
            ? "mx-auto size-36"
            : "aspect-[8/3] w-full"
        }`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`${label} preview`}
            className={`h-full w-full ${
              isLogo ? "object-contain" : "object-cover"
            }`}
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-slate-400">
            <ImagePlus className="size-8" />
            <span className="text-xs">
              No image selected
            </span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="sr-only"
        aria-label={`Select ${label.toLowerCase()}`}
        onChange={choose}
        disabled={busy || disabled || !!uploadedId}
      />

      <p className="mt-3 text-xs text-slate-500">
        JPEG, PNG, GIF or WebP · Maximum 10 MB
      </p>

      {file && (
        <p className="mt-2 truncate text-xs font-medium text-slate-700">
          {file.name}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {message && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          {message}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!file && !uploadedId && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy || disabled}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="mr-2 size-4" />
            {currentUrl ? "Replace image" : "Select image"}
          </Button>
        )}

        {(file || uploadedId) && (
          <>
            <Button
              type="button"
              loading={busy}
              disabled={busy || disabled}
              onClick={() => void upload()}
            >
              <Upload className="mr-2 size-4" />
              {uploadedId ? "Retry save" : "Upload & save"}
            </Button>

            <Button
              type="button"
              variant="ghost"
              disabled={busy || disabled}
              onClick={() => void cancelSelection()}
            >
              Cancel
            </Button>
          </>
        )}

        {currentUrl && !file && !uploadedId && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || disabled}
            onClick={() => void remove()}
          >
            <Trash2 className="mr-2 size-4 text-red-600" />
            Remove
          </Button>
        )}
      </div>
    </section>
  );
}