import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { makeMenuId, menuImageTypes, menuLimits, parsePrice, validateMenuProduct, type MenuProduct } from "./model";
import { ProductThumbnail } from "./product-thumbnail";

const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base";
const newSize = () => ({ id: makeMenuId(), name: "", price: "" });

export function ProductForm({ product, busy, onSave, onCancel }: {
  product: MenuProduct | null;
  busy: boolean;
  onSave: (product: MenuProduct, previousRevision?: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [sizes, setSizes] = useState(() => product?.sizes.map((size) => ({
    id: size.id,
    name: size.name,
    price: (size.priceMinor / 100).toFixed(2),
  })) ?? [newSize()]);
  const [image, setImage] = useState(product?.image);
  const [checkingImage, setCheckingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [error, setError] = useState("");

  async function pickImage(file: File) {
    setImageError("");
    if (!menuImageTypes.includes(file.type) || file.size > menuLimits.imageBytes || file.size === 0) {
      setImageError("Choose a JPEG, PNG, or WebP image up to 2 MB.");
      return;
    }
    setCheckingImage(true);
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      setImage(file);
    } catch {
      setImageError("This image couldn’t be opened. Choose another file.");
    } finally {
      setCheckingImage(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checkingImage) return;
    const nextSizes = sizes.map((size) => ({ id: size.id, name: size.name.trim(), priceMinor: parsePrice(size.price) ?? -1 }));
    const validationError = validateMenuProduct(name.trim(), nextSizes);
    setError(validationError);
    if (validationError) return;
    await onSave({
      id: product?.id ?? makeMenuId(),
      revision: (product?.revision ?? 0) + 1,
      name: name.trim(),
      sizes: nextSizes,
      image,
    }, product?.revision);
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <fieldset disabled={busy} className="space-y-5">
        <label className="grid gap-2 text-sm font-medium">
          Product name
          <input data-initial-focus required maxLength={menuLimits.name} className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">Sizes and prices</legend>
          {sizes.map((size, index) => (
            <div key={size.id} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-2" role="group" aria-label={`Size ${index + 1}`}>
              <label className="grid min-w-0 gap-2 text-sm">
                Size name
                <input required maxLength={menuLimits.sizeName} placeholder="Regular" className={fieldClass} value={size.name} onChange={(event) => setSizes(sizes.map((entry) => entry.id === size.id ? { ...entry, name: event.target.value } : entry))} />
              </label>
              <label className="grid min-w-0 gap-2 text-sm">
                Price (₱)
                <input required inputMode="decimal" placeholder="0.00" className={fieldClass} value={size.price} onChange={(event) => setSizes(sizes.map((entry) => entry.id === size.id ? { ...entry, price: event.target.value } : entry))} />
              </label>
              {sizes.length > 1 && <Button type="button" variant="ghost" className="px-2" aria-label={`Remove size ${index + 1}`} onClick={() => setSizes(sizes.filter((entry) => entry.id !== size.id))}>Remove</Button>}
            </div>
          ))}
          <Button type="button" variant="outline" disabled={sizes.length >= menuLimits.sizes} onClick={() => setSizes([...sizes, newSize()])}>Add size</Button>
        </fieldset>
        <div className="flex items-center gap-3 rounded-xl border border-border px-3 py-3">
          <ProductThumbnail image={image} />
          <div className="min-w-0 space-y-1">
            <label className="block text-sm font-medium">
              Product image <span className="font-normal text-muted-foreground">(optional)</span>
              <input
                type="file"
                accept={menuImageTypes.join(",")}
                disabled={checkingImage}
                className="mt-1 block w-full min-w-0 text-sm text-muted-foreground file:me-2 file:min-h-9 file:cursor-pointer file:rounded-lg file:border file:border-border file:bg-card file:px-2 file:text-foreground"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void pickImage(file);
                }}
              />
            </label>
            <p className="text-xs text-muted-foreground">{checkingImage ? "Checking image…" : "JPEG, PNG, or WebP up to 2 MB"}</p>
            {image && <Button type="button" variant="ghost" className="px-0" disabled={checkingImage} onClick={() => { setImage(undefined); setImageError(""); }}>Remove image</Button>}
          </div>
        </div>
      </fieldset>
      {imageError && <p role="alert" className="text-sm text-danger">{imageError}</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy || checkingImage}>{busy ? "Saving…" : "Save product"}</Button>
      </div>
    </form>
  );
}
