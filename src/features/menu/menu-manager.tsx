import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { deleteMenuProduct, readMenu, saveMenuProduct } from "./menu-store";
import { formatPrice, type MenuProduct } from "./model";
import { ProductForm } from "./product-form";
import { ProductThumbnail } from "./product-thumbnail";

type Screen = { kind: "list" } | { kind: "form"; product: MenuProduct | null } | { kind: "delete"; product: MenuProduct };

export function MenuManager({ onClose }: { onClose: () => void }) {
  const [products, setProducts] = useState<MenuProduct[] | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "list" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    readMenu().then((entries) => {
      if (active) setProducts(entries);
    }).catch(() => {
      if (active) setError("The menu couldn’t be loaded. Check whether this browser allows site storage.");
    });
    return () => { active = false; };
  }, [attempt]);

  function show(next: Screen) {
    setScreen(next);
    setError("");
  }

  async function change(write: () => Promise<void>, update: (current: MenuProduct[]) => MenuProduct[]) {
    setBusy(true);
    setError("");
    try {
      await write();
      setProducts((current) => update(current ?? []));
      show({ kind: "list" });
    } catch (issue) {
      setError(issue instanceof Error && !(issue instanceof DOMException)
        ? issue.message
        : "The menu couldn’t be saved. Check available browser storage and try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = screen.kind === "list" ? "Manage menu" : screen.kind === "delete" ? "Delete product" : screen.product ? "Edit product" : "Add product";
  return (
    <Dialog title={title} busy={busy} onDismiss={onClose}>
      {error && <p role="alert" className="mb-4 rounded-lg bg-danger-surface p-3 text-sm text-danger">{error}</p>}
      {screen.kind === "list" && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">Products and photos are saved in this browser</p>
          {products === null ? (
            error
              ? <Button type="button" variant="outline" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Try again</Button>
              : <p role="status" className="text-sm text-muted-foreground">Loading menu…</p>
          ) : (
            <>
              {products.length ? (
                <ul aria-label="Menu products" className="divide-y divide-border border-y border-border">
                  {products.map((product) => (
                    <li key={product.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                      <ProductThumbnail image={product.image} />
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <p className="text-base font-semibold">{product.name}</p>
                        <ul aria-label={`${product.name} sizes`} className="mt-1 max-w-56 space-y-1 text-sm">
                          {product.sizes.map((size) => (
                            <li key={size.id} className="flex justify-between gap-2">
                              <span className="min-w-0 text-muted-foreground">{size.name}</span>
                              <span className="shrink-0 tabular-nums">{formatPrice(size.priceMinor)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="col-start-2 flex flex-wrap gap-1 sm:col-start-3">
                        <Button type="button" variant="ghost" className="px-3" aria-label={`Edit ${product.name}`} onClick={() => show({ kind: "form", product })}>Edit</Button>
                        <Button type="button" variant="ghost" className="px-3 text-danger" aria-label={`Delete ${product.name}`} onClick={() => show({ kind: "delete", product })}>Delete</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-xl border border-border px-4 py-6 text-center text-sm text-muted-foreground">No products yet. Add a product and its sizes to start taking menu orders.</p>}
              <Button type="button" onClick={() => show({ kind: "form", product: null })}>Add product</Button>
            </>
          )}
        </div>
      )}
      {screen.kind === "form" && (
        <ProductForm product={screen.product} busy={busy} onCancel={() => show({ kind: "list" })} onSave={(product, revision) =>
          change(() => saveMenuProduct(product, revision), (current) =>
            [...current.filter((entry) => entry.id !== product.id), product].sort((a, b) => a.name.localeCompare(b.name)))
        } />
      )}
      {screen.kind === "delete" && (
        <div className="space-y-4">
          <p className="text-sm [overflow-wrap:anywhere]">Remove <strong>{screen.product.name}</strong> from this browser’s menu? Existing orders keep the saved item.</p>
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button data-initial-focus type="button" variant="outline" disabled={busy} onClick={() => show({ kind: "list" })}>Cancel</Button>
            <Button type="button" className="bg-danger hover:bg-danger/90" disabled={busy} onClick={() => void change(
              () => deleteMenuProduct(screen.product),
              (current) => current.filter((product) => product.id !== screen.product.id),
            )}>{busy ? "Deleting…" : "Delete product"}</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
