import { Coffee } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

export function ProductThumbnail({ image }: { image?: Blob }) {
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
    <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
      {image && url
        ? <Image src={url} alt="" width={56} height={56} unoptimized className="size-full object-cover" />
        : <Coffee size={22} strokeWidth={1.5} aria-hidden="true" />}
    </span>
  );
}
