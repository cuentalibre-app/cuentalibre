import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Play } from "lucide-react";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@cuentalibre/ui/components/dialog";
import { AppleLogo, WindowsLogo } from "@/features/auth/provider-logos";
import { useSettings } from "./settings-store";
import macVideo from "./videos/certificado-mac.mp4";
import macPoster from "./videos/certificado-mac.webp";
import getVideo from "./videos/certificado-obtener.mp4";
import getPoster from "./videos/certificado-obtener.webp";
import windowsVideo from "./videos/certificado-windows.mp4";
import windowsPoster from "./videos/certificado-windows.webp";

const videos = {
  get: { src: getVideo, poster: getPoster, height: 920, duration: "1:14" },
  mac: { src: macVideo, poster: macPoster, height: 924, duration: "0:35" },
  windows: { src: windowsVideo, poster: windowsPoster, height: 920, duration: "0:49" },
} as const;

const exports = [
  { id: "mac", Logo: AppleLogo },
  { id: "windows", Logo: WindowsLogo },
] as const;

/** Where the FNMT, the Spanish mint, issues each kind of certificate. */
const requestUrl = {
  selfEmployed:
    "https://www.sede.fnmt.gob.es/certificados/persona-fisica/obtener-certificado-video-identificacion/configuracion-previa",
  company: "https://www.sede.fnmt.gob.es/certificados/certificado-de-representante",
} as const;

/** How to get the certificate file: request one, or export the one installed in the computer. */
export function CertificateGuide() {
  const { t } = useTranslation();
  const { kind } = useSettings().profile;
  return (
    <div className="grid min-w-0 gap-6 rounded-xl bg-muted p-4 text-sm sm:p-5">
      <section className="grid min-w-0 gap-4">
        <h4 className="m-0 text-base font-semibold">{t("certificate.guide.none")}</h4>
        {kind === "company" ? (
          <p className="m-0">{t("certificate.guide.company")}</p>
        ) : (
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,13rem)] sm:gap-5">
            <ol className="m-0 grid list-none gap-3 p-0">
              {(["request", "identify", "download"] as const).map((step, index) => (
                <li key={step} className="flex gap-2.5">
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">{t(`certificate.guide.${step}`)}</span>
                </li>
              ))}
            </ol>
            <VideoDialog id="get">
              <button
                type="button"
                className="group relative block w-full cursor-pointer overflow-hidden rounded-lg border-0 bg-transparent p-0 text-foreground max-sm:order-first"
              >
                <img src={getPoster} alt="" width={1600} height={920} loading="lazy" className="block h-auto w-full" />
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-11 place-items-center rounded-full bg-primary-fill text-primary-foreground transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none">
                    <Play className="size-4.5 translate-x-px fill-current" aria-hidden="true" />
                  </span>
                </span>
                <span className="flex justify-between gap-2 bg-card px-3 py-2 font-medium">
                  {t("certificate.guide.watch")}
                  <span className="font-normal text-muted-foreground tabular-nums">{videos.get.duration}</span>
                </span>
              </button>
            </VideoDialog>
          </div>
        )}
        <a
          href={requestUrl[kind]}
          target="_blank"
          rel="noreferrer"
          className={`${buttonVariants({ variant: "secondary" })} justify-self-start max-sm:w-full`}
        >
          {t("certificate.guide.site")}
          <ExternalLink aria-hidden="true" />
        </a>
      </section>
      <hr className="m-0 w-full border-0 border-t border-divider" />
      <section className="grid min-w-0 gap-4">
        <div className="grid gap-1">
          <h4 className="m-0 text-base font-semibold">{t("certificate.guide.installed")}</h4>
          <p className="m-0">{t("certificate.guide.export")}</p>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {exports.map(({ id, Logo }) => (
            <VideoDialog key={id} id={id}>
              <button
                type="button"
                className="group flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 text-left text-foreground transition-colors duration-150 hover:border-primary"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-foreground text-background">
                  <Logo className="size-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">{t(`certificate.guide.${id}`)}</span>
                  <span className="block text-muted-foreground tabular-nums">{videos[id].duration}</span>
                </span>
                <Play className="size-5 shrink-0 fill-current text-primary" aria-hidden="true" />
              </button>
            </VideoDialog>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Opens a help video from its trigger. The video downloads only then. */
function VideoDialog({ id, children }: { id: keyof typeof videos; children: ReactNode }) {
  const { t } = useTranslation();
  const { src, poster, height } = videos[id];
  const title = t(`certificate.videos.${id}`);
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-4xl" aria-describedby={undefined}>
        <DialogTitle>{title}</DialogTitle>
        <video
          src={src}
          poster={poster}
          width={1600}
          height={height}
          controls
          autoPlay
          playsInline
          aria-label={title}
          className="block h-auto w-full rounded-lg"
        />
      </DialogContent>
    </Dialog>
  );
}
