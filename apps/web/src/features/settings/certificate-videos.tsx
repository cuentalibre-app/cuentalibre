import { useTranslation } from "react-i18next";
import { Play } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@cuentalibre/ui/components/dialog";
import macVideo from "./videos/certificado-mac.mp4";
import macPoster from "./videos/certificado-mac.webp";
import getVideo from "./videos/certificado-obtener.mp4";
import getPoster from "./videos/certificado-obtener.webp";
import windowsVideo from "./videos/certificado-windows.mp4";
import windowsPoster from "./videos/certificado-windows.webp";

/** The help videos, in the order they are listed. A new one needs its files here and its title in the locales. */
const videos = [
  { id: "get", src: getVideo, poster: getPoster, height: 920, duration: "1:14" },
  { id: "mac", src: macVideo, poster: macPoster, height: 924, duration: "0:35" },
  { id: "windows", src: windowsVideo, poster: windowsPoster, height: 920, duration: "0:49" },
] as const;

/** Short videos on how to get the certificate file. Each one downloads only when it is opened. */
export function CertificateVideos() {
  const { t } = useTranslation();
  return (
    <ul aria-label={t("certificate.videos.label")} className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
      {videos.map(({ id, src, poster, height, duration }) => (
        <li key={id} className="min-w-0">
          <Dialog>
            <DialogTrigger asChild>
              <button
                type="button"
                className="group flex w-full cursor-pointer items-center gap-3 rounded-lg border-0 bg-transparent p-0 text-left text-sm text-foreground"
              >
                <span className="relative block w-28 shrink-0 overflow-hidden rounded-lg">
                  <img
                    src={poster}
                    alt=""
                    width={1600}
                    height={height}
                    loading="lazy"
                    className="block h-auto w-full"
                  />
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none">
                      <Play className="size-3.5 translate-x-px fill-current" aria-hidden="true" />
                    </span>
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block font-medium group-hover:underline">{t(`certificate.videos.${id}`)}</span>
                  <span className="block text-muted-foreground tabular-nums">{duration}</span>
                </span>
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl" aria-describedby={undefined}>
              <DialogTitle>{t(`certificate.videos.${id}`)}</DialogTitle>
              <video
                src={src}
                poster={poster}
                width={1600}
                height={height}
                controls
                autoPlay
                playsInline
                aria-label={t(`certificate.videos.${id}`)}
                className="block h-auto w-full rounded-lg"
              />
            </DialogContent>
          </Dialog>
        </li>
      ))}
    </ul>
  );
}
