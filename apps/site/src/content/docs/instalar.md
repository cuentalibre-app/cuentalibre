---
title: "Instalar en tu servidor"
label: "Instalar en tu servidor"
description: "Cómo poner en marcha cuentalibre gratis en un servidor tuyo con Docker: un contenedor con la aplicación y la API, y la base de datos."
section: start
order: 2
---

cuentalibre es software libre (AGPL-3.0): puedes instalarlo en un servidor tuyo y usarlo gratis, sin límites. A cambio, la instalación, las copias de seguridad y las actualizaciones corren de tu cuenta. Si prefieres no ocuparte de nada de eso, usa [cuentalibre Cloud](/docs#dos-formas-de-usar-cuentalibre).

Esta guía es para quien sabe manejar un servidor Linux por SSH. El código y su documentación técnica están en el [repositorio de GitHub](https://github.com/cuentalibre-app/cuentalibre); los enlaces de cada paso llevan al archivo exacto.

## Qué vas a instalar

Dos contenedores, definidos en [`deploy/selfhost/compose.yml`](https://github.com/cuentalibre-app/cuentalibre/blob/main/deploy/selfhost/compose.yml):

| Contenedor    | Qué es                                                                                                                                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cuentalibre` | La aplicación que abres en el navegador y la API que guarda los datos, calcula y emite las facturas. Todo en un puerto, el 3000 por defecto. |
| `postgres`    | La base de datos.                                                                                                                                              |

cuentalibre no se ocupa del HTTPS: lo dejas en manos de lo que ya uses para llegar a tus servicios (Cloudflare Tunnel, Tailscale, un proxy inverso…). Lo explicamos [más abajo](#ponlo-detrás-de-https).

## Lo que necesitas

- **Un servidor Linux** (una Raspberry Pi 4 o 5 también vale) con [Docker y Docker Compose](https://docs.docker.com/engine/install/) y unos 2 GB de memoria libres la primera vez, para construir la imagen.
- **Una dirección para abrirlo**: un dominio o subdominio (`cuentas.tudominio.es`) o, si solo lo vas a usar en casa, la IP del servidor en tu red.

No hace falta abrir puertos en el router ni instalar Node.js.

## 1. Descarga el código

```sh
git clone https://github.com/cuentalibre-app/cuentalibre.git
cd cuentalibre
git checkout "$(git tag -l 'v*' --sort=-v:refname | head -n1)"
cd deploy/selfhost
```

El `git checkout` te deja en la última [versión publicada](https://github.com/cuentalibre-app/cuentalibre/releases), que ya ha funcionado en cuentalibre Cloud. La rama `main` puede llevar cambios que aún no han llegado allí.

## 2. Configúralo

Copia el ejemplo de configuración:

```sh
cp .env.example .env
```

Y rellena el `.env` (genera las dos claves con `openssl rand -base64 32` y guárdalas en un sitio seguro):

```sh
PUBLIC_URL=https://cuentas.tudominio.es
POSTGRES_PASSWORD=una-clave-larga
BETTER_AUTH_SECRET=otra-clave-larga
```

`PUBLIC_URL` es la dirección exacta que verás en la barra del navegador, sin barra al final: con `https://` si lo pones detrás de HTTPS, o `http://192.168.1.20:3000` si lo abres por la IP en tu red. La sesión solo funciona desde esa dirección.

## 3. Arráncalo

```sh
CUENTALIBRE_VERSION="$(git describe --tags)" docker compose up -d --build
```

`CUENTALIBRE_VERSION` le dice a la aplicación qué versión es, para que la muestre en **Configuración**.

La primera vez tarda unos minutos, porque construye la imagen ([`apps/api/Dockerfile`](https://github.com/cuentalibre-app/cuentalibre/blob/main/apps/api/Dockerfile)) con la aplicación dentro. Cada vez que arranca aplica las migraciones de la base de datos.

Cuando acabe, `http://IP-del-servidor:3000/v1/health` debería responder `{"status":"ok"}`. Abre tu `PUBLIC_URL`, crea tu cuenta y tu empresa, y listo.

## Ponlo detrás de HTTPS

cuentalibre escucha en HTTP en el puerto 3000. Para usarlo desde fuera de casa, o con `https://`, pon delante lo que ya uses y apúntalo a `http://localhost:3000` (o a la IP del servidor). Algunos ejemplos:

- **Cloudflare Tunnel**: añade al túnel un nombre público (`cuentas.tudominio.es`) con el servicio `http://localhost:3000`. No abres ningún puerto.
- **Tailscale**: `tailscale serve --bg 3000` lo publica con HTTPS en tu red de Tailscale, en `https://servidor.tu-tailnet.ts.net`.
- **Un proxy inverso** (Nginx Proxy Manager, Traefik, Nginx…): un host para tu dominio que pase las peticiones a `http://IP-del-servidor:3000`.
- **Caddy**, si no tienes nada y el servidor tiene los puertos 80 y 443 abiertos a internet: saca solo los certificados. Con este `Caddyfile`:

  ```text
  cuentas.tudominio.es {
  	reverse_proxy localhost:3000
  }
  ```

Pon en `PUBLIC_URL` la dirección `https://` que hayas elegido y aplica el cambio con `docker compose up -d`.

cuentalibre limita los intentos de inicio de sesión y las peticiones por dirección IP, que toma de la cabecera `X-Forwarded-For` que añaden estos proxies. Si el tuyo la pone en otra, indícala en el `.env` con `CLIENT_IP_HEADER` (por ejemplo, `CLIENT_IP_HEADER=cf-connecting-ip`).

Si el proxy está en el mismo servidor, puedes hacer que cuentalibre solo escuche ahí, sin dejar el puerto 3000 a la vista de tu red: añade `PORT=127.0.0.1:3000` al `.env`.

Sin HTTPS, por la IP en tu red, cuentalibre funciona igual, pero los datos viajan sin cifrar: hazlo solo en una red de confianza. El navegador tampoco deja mostrar notificaciones fuera de HTTPS.

## Opciones

Todo se configura con variables en el `.env`. Están explicadas en [`apps/api/.env.example`](https://github.com/cuentalibre-app/cuentalibre/blob/main/apps/api/.env.example):

- **Correo** (`SMTP_URL`, `EMAIL_FROM`): para enviar las facturas desde cuentalibre, verificar el correo al registrarse y recuperar la contraseña. Sin él, las facturas se envían con tu programa de correo y no hay recuperación de contraseña.
- **Entrar con Google** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`), con `<PUBLIC_URL>/v1/auth/callback/google` como URI de redirección.
- **Archivos en un bucket S3** (`STORAGE_DRIVER=s3` y las variables `S3_*`): por defecto se guardan en el volumen `files`.
- **IA** (`AI_MODEL`, `AI_API_KEY`, `AI_BASE_URL`): un solo modelo lee las facturas recibidas y los tickets que subes y responde en el asistente de ayuda las dudas sobre cómo usar cuentalibre, a partir de esta documentación. Sirve cualquier API compatible con la de OpenAI, también un modelo local con Ollama, o la de Anthropic; para leer fotos y escaneos tiene que admitir imágenes y PDF. Al asistente solo le llegan las preguntas y la documentación, nunca los datos de tu contabilidad. Sin `AI_MODEL`, ni la lectura ni el asistente aparecen.
- **VERI*FACTU** (`VERIFACTU_CERTIFICATE_KEY`): para enviar los registros de facturación a la AEAT. Lo explicamos [más abajo](#verifactu).
- **El puerto** (`PORT`): el del servidor en el que escucha cuentalibre, 3000 si no dices nada.

Después de cambiar el `.env`, aplica los cambios con `docker compose up -d`.

## Copias de seguridad

Tus datos están en dos volúmenes: la base de datos (`postgres`) y los archivos subidos (`files`). Copia los dos, a diario y fuera del servidor:

```sh
cd cuentalibre/deploy/selfhost
docker compose exec -T postgres pg_dump -U cuentalibre --format=custom cuentalibre > cuentalibre.dump
docker run --rm -v selfhost_files:/files -v "$PWD":/backup alpine tar czf /backup/files.tar.gz -C /files .
```

Para restaurar la base de datos:

```sh
docker compose exec -T postgres pg_restore -U cuentalibre -d cuentalibre --clean --if-exists < cuentalibre.dump
```

La copia de la base de datos incluye, cifrados, los certificados de VERI*FACTU. Si retiraste alguno después de hacerla, vuelve a retirarlo al restaurar.

El nombre del volumen lleva delante el de la carpeta (`selfhost_files` si no la has cambiado); compruébalo con `docker volume ls`. Como ejemplo de copia automática a un bucket, mira el script que usa cuentalibre Cloud, [`deploy/cloud/backup.sh`](https://github.com/cuentalibre-app/cuentalibre/blob/main/deploy/cloud/backup.sh).

## Actualizar

Cuando sale una versión nueva, cuentalibre te avisa en la campana de **Inicio** y en **Configuración › Ayuda**, donde también puedes buscarla con **Buscar actualización**. Para saberlo, la app pregunta una vez al día a cuentalibre.es cuál es la última versión, sin enviar nada sobre ti ni tu negocio. Si prefieres que no lo haga, pon `CUENTALIBRE_UPDATE_CHECK=off` en el `.env` y vuelve a construir la imagen; el botón seguirá funcionando.

Las versiones nuevas salen en la [página de versiones](https://github.com/cuentalibre-app/cuentalibre/releases), con lo que cambia en cada una. Lee las notas de todas las que te saltes: si alguna pide hacer algo antes o después de actualizar, lo dice ahí.

Haz una copia de seguridad, pasa a la última versión y vuelve a construir la imagen:

```sh
cd cuentalibre
git fetch --tags
git checkout "$(git tag -l 'v*' --sort=-v:refname | head -n1)"
cd deploy/selfhost
CUENTALIBRE_VERSION="$(git describe --tags)" docker compose up -d --build
```

cuentalibre aplica solo los cambios de la base de datos al arrancar. No vuelvas a una versión anterior sin restaurar antes la copia: los cambios de la base de datos no se deshacen.

### Un solo modelo de IA

Antes, la lectura de documentos y el asistente de ayuda tenían cada uno su modelo. Ahora los dos usan el mismo. Si tenías configurado alguno, cambia los nombres en el `.env` y vuelve a arrancar:

| Antes                                    | Ahora             |
| ---------------------------------------- | ----------------- |
| `AI_SCAN_MODEL` o `AI_CHAT_MODEL`        | `AI_MODEL`        |
| `AI_SCAN_API_KEY` o `AI_CHAT_API_KEY`    | `AI_API_KEY`      |
| `AI_SCAN_BASE_URL` o `AI_CHAT_BASE_URL`  | `AI_BASE_URL`     |
| `AI_SCAN_INPUT_PRICE`                    | `AI_INPUT_PRICE`  |
| `AI_SCAN_OUTPUT_PRICE`                   | `AI_OUTPUT_PRICE` |

Si usabas dos modelos distintos, quédate con el que lee documentos: tiene que admitir imágenes y PDF para leer fotos y escaneos. Los límites no cambian: `AI_SCAN_MONTHLY_DOCUMENTS` y `AI_CHAT_DAILY_QUESTIONS` siguen igual. Mientras sigan los nombres antiguos, cuentalibre funciona con normalidad, pero sin la lectura con IA ni el asistente, y el registro del servidor avisa de qué variables cambiar.

## VERI*FACTU

Tu instalación puede enviar los registros de facturación a la AEAT sin depender de cuentalibre Cloud: cada negocio usa su certificado, que se queda en tu servidor. Es opcional y está apagado hasta que lo configuras.

### Quién es el productor

Si tu negocio compila el código fuente para uso interno y controla la instalación, el mantenimiento y las actualizaciones, actúa como productor, incluso si conserva el código original. Le corresponde verificar el cumplimiento técnico, suscribir y conservar una declaración por versión. Si un tercero proporciona la instalación o gestiona las actualizaciones, revisa quién asume esas obligaciones antes de continuar.

### Configurarlo

1. Pon cuentalibre [detrás de HTTPS](#ponlo-detrás-de-https).
2. Genera una clave con `openssl rand -base64 32`, distinta de las demás, y ponla en el `.env`:

   ```sh
   VERIFACTU_CERTIFICATE_KEY=otra-clave-distinta
   ```

   Cifra los certificados de los negocios. Guarda una copia aparte de las de la base de datos.
3. Aplica el cambio con `docker compose up -d`.

Los envíos van al servicio real de la AEAT. Para probar antes sin efectos fiscales, haz una instalación aparte con `VERIFACTU_ENV=test`, que usa el entorno de pruebas de la AEAT. No cambies esta variable en una instalación con facturas reales.

Las variables `VERIFACTU_PRODUCER_*` son solo para cuentalibre Cloud. En tu instalación, el productor se indica en la aplicación.

### Suscribir la declaración responsable

1. Entra con la primera cuenta que se creó en la instalación: es la que la administra y la única que puede suscribir la declaración. Crea la tuya nada más instalar, antes de dar la dirección a nadie. Administrar un negocio por sí solo no da este permiso.
2. En **Configuración › Datos de la empresa › Declaración responsable**, pulsa **Preparar declaración**. Indica el nombre legal, NIF y dirección postal completa del productor. Puedes confirmar una copia puntual de los datos guardados del negocio. Los datos del productor serán visibles para los usuarios de todos los negocios de esta instalación.
3. Comprueba la fecha, localidad y país, revisa la declaración y el anexo técnico. Suscribe la declaración solo si has comprobado el cumplimiento de la versión instalada. Puedes descargar el PDF y firmarlo electrónicamente si quieres. Guarda también copias de seguridad de PostgreSQL, que contiene el historial.

La declaración por sí sola no inicia envíos. Después, cada negocio [instala su certificado y activa VERI*FACTU](/docs/guia/configuracion#verifactu).

### Al actualizar cuentalibre

Vuelve a suscribir la declaración cada vez que cambies de versión o de datos del productor. Mientras falte, los negocios con VERI*FACTU activo no pueden emitir. Siguen disponibles la contabilidad, los borradores, el histórico y las exportaciones. Al suscribirla, siguen activos. Si cambia el NIF del productor, cada negocio tiene que activar de nuevo.

### Renovar certificados y cambiar la clave

Cada negocio renueva su certificado con **Sustituir**, sin tocar el servidor.

Si cambias o pierdes `VERIFACTU_CERTIFICATE_KEY`, los certificados guardados dejan de poder leerse y los envíos se pausan. Cada negocio tiene que instalar el suyo otra vez. Después, los registros pendientes se envían en orden. Si sospechas que alguien ha accedido a la clave y a la base de datos, revoca también los certificados ante su emisor.
