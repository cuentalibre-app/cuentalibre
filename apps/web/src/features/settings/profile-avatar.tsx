import { useState } from "react";
import { UserRound } from "lucide-react";
import { initials } from "./settings-model";

export function ProfileAvatar({
  name,
  url,
  alt = "",
  iconClassName = "size-4.5",
}: {
  name: string;
  url: string | null;
  alt?: string;
  iconClassName?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (url && url !== failedUrl) {
    return <img src={url} alt={alt} className="size-full object-cover" onError={() => setFailedUrl(url)} />;
  }
  if (name) return <span aria-hidden="true">{initials(name)}</span>;
  return <UserRound className={iconClassName} strokeWidth={1.8} aria-hidden="true" />;
}
