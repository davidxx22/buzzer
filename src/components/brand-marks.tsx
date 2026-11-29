import Image from "next/image";

export function BrandMarks() {
  return (
    <div className="mx-auto flex min-h-16 max-w-6xl items-center px-4 sm:px-8">
      <CoffeeShopLogo />
    </div>
  );
}

export function CoffeeShopLogo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <div className={`relative overflow-hidden ${compact ? "h-9 w-11" : "h-11 w-13"}`}>
      <Image
        src="/coffee-shop-mark.png"
        alt="Coffee shop logo"
        width={736}
        height={1104}
        unoptimized
        className={`absolute top-1/2 left-1/2 h-auto max-w-none -translate-x-1/2 -translate-y-1/2 ${compact ? "w-20" : "w-24"} ${light ? "mix-blend-screen brightness-110 contrast-200 grayscale invert" : "mix-blend-multiply brightness-105"}`}
      />
    </div>
  );
}
