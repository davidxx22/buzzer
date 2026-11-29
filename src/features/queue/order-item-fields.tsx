import { Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPrice, type MenuProduct } from "@/features/menu/model";
import { ProductThumbnail } from "@/features/menu/product-thumbnail";
import { orderItemLabel, orderLimits, type OrderItem } from "./model";

export type OrderItemDraft = { key: number; choice: string; name: string; sizeId: string; quantity: string; saved?: OrderItem };
type OrderItemChange = Partial<Omit<OrderItemDraft, "key" | "saved">>;
const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base";

export function OrderItemFields({ field, index, product, products, image, item, onEdit, onRemove, onDone }: {
  field: OrderItemDraft;
  index: number;
  product?: MenuProduct;
  products: MenuProduct[] | null;
  image?: Blob;
  item?: OrderItem;
  onEdit: (change: OrderItemChange) => void;
  onRemove?: () => void;
  onDone: () => void;
}) {
  const [choosing, setChoosing] = useState(!field.choice);
  const sizeGroupName = useId();
  const controls = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<"catalog" | "selection" | "change" | null>(null);
  const saved = field.saved;
  const hasCatalog = Boolean(products?.length || saved);
  const showCatalog = choosing && hasCatalog;
  const showName = field.choice === "manual" || (!hasCatalog && products !== null);
  const title = product?.name ?? (field.choice === "saved" && saved ? orderItemLabel(saved) : "Custom item");

  useEffect(() => {
    if (!nextFocus.current || !controls.current) return;
    const targets = nextFocus.current === "catalog"
      ? ["[data-product-choice]"]
      : nextFocus.current === "change"
        ? ["[data-change-product]"]
        : ["[data-size-choice]:checked", "[data-size-choice]", "[data-item-name]", "[data-quantity]"];
    for (const selector of targets) {
      const target = controls.current.querySelector<HTMLElement>(selector);
      if (target) {
        target.focus();
        break;
      }
    }
    nextFocus.current = null;
  }, [choosing, field.choice]);

  function pick(choice: string, product?: MenuProduct) {
    nextFocus.current = "selection";
    setChoosing(false);
    if (choice !== field.choice) {
      onEdit({ choice, sizeId: product?.sizes.length === 1 ? product.sizes[0].id : "" });
    }
  }

  return (
    <div ref={controls} data-order-line={field.key} tabIndex={-1} role="group" aria-label={`Item ${index + 1}`} className="space-y-3 rounded-xl border border-border p-3">
      {showCatalog ? (
        <div className="space-y-2">
          <div className="flex min-h-8 items-center justify-between gap-2">
            <p className="text-sm font-semibold">Choose a product</p>
            {onRemove && (
              <Button type="button" variant="ghost" className="size-11 px-0" aria-label={`Remove item ${index + 1}`} onClick={onRemove}>
                <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
              </Button>
            )}
          </div>
          {Boolean(products?.length) && (
            <ul aria-label="Menu products" className="-m-1 grid max-h-72 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3">
              {products?.map((entry) => (
                <li key={entry.id} className="min-w-0">
                  <button
                    type="button"
                    data-product-choice
                    className="grid h-full w-full cursor-pointer content-start gap-2 rounded-lg border border-border p-1 text-start transition-colors hover:bg-muted"
                    onClick={() => pick(entry.id, entry)}
                  >
                    <ProductThumbnail image={entry.image} size="tile" />
                    <span className="px-1 pb-1 text-sm leading-5 font-medium [overflow-wrap:anywhere]">{entry.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-1">
            <Button type="button" variant="ghost" data-product-choice className="px-2" onClick={() => pick("manual")}>Custom item</Button>
            {saved && <Button type="button" variant="ghost" data-product-choice className="h-auto px-2 py-2 text-start [overflow-wrap:anywhere]" onClick={() => pick("saved")}>Use saved item</Button>}
            {field.choice && (
              <Button type="button" variant="ghost" className="ms-auto px-2" onClick={() => {
                nextFocus.current = "change";
                setChoosing(false);
              }}>Cancel</Button>
            )}
          </div>
        </div>
      ) : (
        <>
          {hasCatalog && (
            <div className="flex items-center gap-2">
              {field.choice !== "manual" && <ProductThumbnail image={image} />}
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="text-base font-semibold">{title}</p>
                {field.choice === "saved" && saved?.menuPrice && <p className="text-sm text-muted-foreground tabular-nums">Saved price · {formatPrice(saved.menuPrice.unitPriceMinor)} each</p>}
              </div>
              <Button type="button" variant="ghost" data-change-product aria-label="Change product" className="shrink-0 px-2" onClick={() => {
                nextFocus.current = "catalog";
                setChoosing(true);
              }}>Change</Button>
            </div>
          )}
          {product && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Size</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {product.sizes.map((size) => (
                  <label key={size.id} className="grid min-h-12 min-w-0 cursor-pointer content-center gap-0.5 rounded-lg border border-border px-2 py-2 text-sm transition-colors hover:bg-muted has-checked:border-primary has-checked:bg-primary/5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring">
                    <input
                      type="radio"
                      name={sizeGroupName}
                      data-size-choice
                      className="sr-only"
                      value={size.id}
                      checked={field.sizeId === size.id}
                      onChange={() => onEdit({ sizeId: size.id })}
                    />
                    <span className="font-semibold [overflow-wrap:anywhere]">{size.name}</span>
                    <span className="text-muted-foreground tabular-nums [overflow-wrap:anywhere]">{formatPrice(size.priceMinor)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {products === null && !field.choice && <p role="status" className="text-sm text-muted-foreground">Loading menu…</p>}
          {(field.choice || showName) && (
            <div className="flex flex-wrap items-end gap-2">
              {showName && (
                <label className="grid min-w-28 flex-1 gap-2 text-sm font-medium">
                  Item name
                  <input data-item-name className={fieldClass} required maxLength={orderLimits.name} value={field.name} onChange={(event) => onEdit({ choice: "manual", name: event.target.value })} />
                </label>
              )}
              <label className="grid w-20 gap-2 text-sm font-medium">
                Quantity
                <input data-quantity className={`${fieldClass} tabular-nums`} type="number" inputMode="numeric" required min={1} max={orderLimits.quantity} value={field.quantity} onChange={(event) => onEdit({ quantity: event.target.value })} />
              </label>
              <div className="ms-auto flex items-center gap-1">
                {item?.menuPrice && (
                  <div className="me-1 text-end text-sm">
                    <p className="text-xs text-muted-foreground">Item total</p>
                    <p className="font-semibold tabular-nums">{formatPrice(item.menuPrice.unitPriceMinor * item.quantity)}</p>
                  </div>
                )}
                {onRemove && (
                  <Button type="button" variant="ghost" className="size-11 px-0" aria-label={`Remove item ${index + 1}`} onClick={onRemove}>
                    <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                )}
                {item && <Button type="button" variant="outline" className="px-3" onClick={onDone}>Done</Button>}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
