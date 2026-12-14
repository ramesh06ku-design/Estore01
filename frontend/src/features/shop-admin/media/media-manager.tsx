import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert } from "@/components/feedback/alert";
import { Button } from "@/components/ui/button";
import { queryKeys } from "@/services/api/query-keys";
import { catalogApi } from "../catalog/api";
import type { MediaAsset, MerchantRequest } from "../catalog/types";
import { useUnsavedChanges } from "../shared/use-unsaved-changes";
import { optimizeImage } from "./image-optimizer";

const allowed = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
type Selected = {
  file: File;
  url: string;
  state: "local" | "uploading" | "failed";
  error?: string;
};
const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () =>
      resolve(
        (typeof reader.result === "string" ? reader.result : "").split(
          ",",
        )[1] ?? "",
      );
    reader.readAsDataURL(file);
  });

export function MediaManager({
  resourceType,
  resourceId,
  assets,
  limit,
  request,
}: {
  resourceType: "product" | "category";
  resourceId: string;
  assets: MediaAsset[];
  limit: number;
  request: MerchantRequest;
}) {
  const [selected, setSelected] = useState<Selected[]>([]);
  const selectedRef = useRef(selected);
  const [message, setMessage] = useState("");
  const queryClient = useQueryClient();
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  useEffect(
    () => () =>
      selectedRef.current.forEach((item) => URL.revokeObjectURL(item.url)),
    [],
  );
  const remaining = Math.max(0, limit - assets.length);
  useUnsavedChanges(selected.length > 0);
  const ordered = useMemo(
    () => [...assets].sort((a, b) => a.position - b.position),
    [assets],
  );
  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    const errors: string[] = [];
    const accepted: Selected[] = [];
    for (const file of files) {
      if (!allowed.has(file.type))
        errors.push(`${file.name}: unsupported image type`);
      else if (file.size > 10 * 1024 * 1024)
        errors.push(`${file.name}: exceeds 10 MB`);
      else if (accepted.length + selected.length >= remaining)
        errors.push(`${file.name}: image allowance reached`);
      else
        accepted.push({ file, url: URL.createObjectURL(file), state: "local" });
    }
    setSelected((current) => [...current, ...accepted]);
    setMessage(errors.join(" · "));
    event.target.value = "";
  }
  function removeSelected(index: number) {
    setSelected((current) =>
      current.filter((item, i) => {
        if (i === index) URL.revokeObjectURL(item.url);
        return i !== index;
      }),
    );
  }
  async function upload(index: number) {
  const item = selected[index];

  if (!item || item.state === "uploading") return;

  setSelected((current) =>
    current.map((x, i) =>
      i === index
        ? { ...x, state: "uploading" }
        : x
    ),
  );

  try {
    const optimizedFile = await optimizeImage(
      item.file,
      resourceType
    );

    const auth = await catalogApi.authorizeMedia(
      request,
      {
        resourceType,
        resourceId,
        position: assets.length + index,
        primary: assets.length === 0 && index === 0,
      }
    );

    await catalogApi.completeMedia(
      request,
      auth.mediaId,
      {
        uploadToken: auth.uploadToken,
        contentBase64: await toBase64(optimizedFile),
        mimeType: optimizedFile.type,
      }
    );

    URL.revokeObjectURL(item.url);

    setSelected((current) =>
      current.filter((_, i) => i !== index)
    );

    await queryClient.invalidateQueries({
      queryKey: queryKeys.shopAdminCatalog.all,
    });

    setMessage("Image optimized and uploaded successfully.");
  } catch (error) {
    setSelected((current) =>
      current.map((x, i) =>
        i === index
          ? {
              ...x,
              state: "failed",
              error:
                error instanceof Error
                  ? error.message
                  : "Upload failed",
            }
          : x,
      ),
    );
  }
}
  async function update(
    id: string,
    body: { position?: number; primary?: boolean },
  ) {
    try {
      await catalogApi.updateMedia(request, id, body);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.shopAdminCatalog.all,
      });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Media update failed",
      );
    }
  }
  async function remove(id: string) {
    if (!confirm("Remove this registered image?")) return;
    try {
      await catalogApi.removeMedia(request, id);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.shopAdminCatalog.all,
      });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Media removal failed",
      );
    }
  }
  return (
    <div className="space-y-4">
      <div>
        <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50">
          Select images
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            multiple={remaining > 1}
            onChange={choose}
          />
        </label>
        <p className="mt-1 text-xs text-slate-500">
          JPEG, PNG, GIF or WebP · maximum 10 MB · {remaining} slots remaining
        </p>
      </div>
      {message && (
        <Alert tone={message.includes("uploaded") ? "success" : "error"}>
          {message}
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {selected.map((item, index) => (
          <div key={item.url} className="rounded-xl border border-dashed p-3">
            <img
              src={item.url}
              alt={`Local preview of ${item.file.name}`}
              className="h-32 w-full rounded-lg object-cover"
            />
            <p className="mt-2 truncate text-xs font-medium">
              Local preview · {item.file.name}
            </p>
            {item.error && (
              <p className="text-xs text-rose-700">{item.error}</p>
            )}
            <div className="mt-2 flex gap-2">
              <Button
                type="button"
                loading={item.state === "uploading"}
                onClick={() => void upload(index)}
              >
                {item.state === "failed" ? "Retry" : "Upload"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => removeSelected(index)}
              >
                Remove
              </Button>
            </div>
          </div>
        ))}
        {ordered.map((asset, index) => (
          <div key={asset._id} className="rounded-xl border p-3">
            {asset.deliveryUrl?.startsWith("http") ? (
              <img
                src={asset.deliveryUrl}
                alt="Registered catalog image"
                className="h-32 w-full rounded-lg object-cover"
              />
            ) : (
              <div className="grid h-32 place-items-center rounded-lg bg-slate-100 text-center text-xs text-slate-500">
                Registered {asset.mimeType ?? "image"}
                <br />
                {asset.status}
              </div>
            )}
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs font-semibold">
                {asset.primary ? "Primary image" : `Position ${asset.position}`}
              </span>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void remove(asset._id)}
              >
                Remove
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Button
                type="button"
                variant="secondary"
                disabled={asset.primary}
                onClick={() => void update(asset._id, { primary: true })}
              >
                Make primary
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={index === 0}
                aria-label="Move image earlier"
                onClick={() =>
                  void update(asset._id, {
                  position: index - 1,
                  })
                }
              >
                ↑
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={index === ordered.length - 1}
                aria-label="Move image later"
                onClick={() =>
                  void update(asset._id, {
                  position: index + 1,
                  })
                }
              >
                ↓
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
