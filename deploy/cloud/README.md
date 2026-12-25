# cloud

How cuentalibre Cloud (`app.cuentalibre.es`) runs. You don't need any of it to self-host: use [`deploy/selfhost/`](../selfhost/) and the [self-hosting guide](https://cuentalibre.es/docs/instalar).

```
compose.yml            Cloudflare Tunnel, the API and Postgres on one server
cloud-init.yml         Prepares a new server
verifactu-staging.sh   Runs the producer declaration command over SSH
server-env.sh          Writes the server's settings from its GitHub environment
.env.example           The settings the API gets
backup.sh              Nightly encrypted backups (an example for your own)
backup-files.py        Archives the files bucket
files-lifecycle.json   Expiry rules for the files bucket
cuentalibre-backup.*   The systemd timer that runs backup.sh
```

See the [VERI*FACTU staging runbook](verifactu-staging.md) for the producer declaration.

CI deploys every push to `main` to staging; the _Promote to production_ workflow sends it to production and publishes it as a new version.

The version comes from `system.version` in `apps/api/src/verifactu/record.ts`. Before promoting, merge a pull request that raises it and review the VERI*FACTU declaration it produces (`template` in `declarations.ts`): promoting subscribes that declaration in the producer's name. It stops before changing production if the version is already out.

After restarting the API, both workflows subscribe the running version's declaration, dated that day, with the configured producer and the place of the last one. Issuing under VERI*FACTU stops for the seconds in between. If the step fails, issuing stays stopped: fix the cause and run the workflow again. An operator still subscribes by hand the first declaration of each server and any with another producer NIF. Rolling back declares the older version again.

To try a branch on staging, run CI from it by hand (`gh workflow run ci.yml --ref <branch>`): it deploys the API and web app, not the site, and the next push to `main` puts `main` back. Its migrations stay in staging's database, so a branch whose migrations change before merging leaves staging to fix by hand. While staging runs a commit that isn't on `main`, promoting refuses to run.

## VERI*FACTU certificates

Each business submits and queries with its own certificate, which it uploads in the app. The API keeps it encrypted in PostgreSQL ([how](../../apps/api/README.md#verifactu-certificates)). There is no operator certificate. Set up each server separately and never share its key with the other.

1. In the matching GitHub environment set the variable `VERIFACTU_ENV` (`test` for staging, `production` for production), the three `VERIFACTU_PRODUCER_*` secrets and the `VERIFACTU_CERTIFICATE_KEY` secret. Without all of them Cloud shows no VERI*FACTU settings.
2. Changing the key makes every stored certificate unreadable: each business has to upload its own again.

The backups leave the certificates out, so one that was removed can't come back. After restoring a backup:

- Submissions stay paused until each business uploads its certificate again. Then the pending records go out in order, and the ones the AEAT already had are matched instead of sent twice.
- Invoices issued after the backup are missing, but the AEAT may hold their records. Tell the businesses to start a new series before issuing again, so they don't reuse those numbers.

Before setting the key in production, finish the custody and privacy review in [#265](https://github.com/cuentalibre-app/cuentalibre/issues/265).
