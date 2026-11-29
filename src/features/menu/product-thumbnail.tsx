import { Coffee } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

const thumbnails = {
  compact: { className: "size-9 rounded-md", width: 36, height: 36 },
  standard: { className: "size-14 rounded-lg", width: 56, height: 56 },
  tile: { className: "h-24 w-full rounded-sm", width: 144, height: 96 },
};

export function ProductThumbnail({ image, size = "standard" }: { image?: Blob; size?: keyof typeof thumbnails }) {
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

  const { className, width, height } = thumbnails[size];
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground ${className}`}>
      {image && url
        ? <Image src={url} alt="" width={width} height={height} unoptimized className="size-full min-h-0 object-contain" />
        : <Coffee size={18} strokeWidth={1.5} aria-hidden="true" />}
    </span>
  );
}
