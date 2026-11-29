import { Coffee } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

export function ProductThumbnail({ image, tile = false }: { image?: Blob; tile?: boolean }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!image) {
      setUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(image);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image]);

  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground ${tile ? "h-24 w-full rounded-sm" : "size-14 rounded-lg"}`}>
      {image && url
        ? <Image src={url} alt="" width={tile ? 144 : 56} height={tile ? 96 : 56} unoptimized className="size-full min-h-0 object-contain" />
        : <Coffee size={18} strokeWidth={1.5} aria-hidden="true" />}
    </span>
  );
}
