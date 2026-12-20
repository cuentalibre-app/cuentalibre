# cloud

How cuentalibre Cloud (`app.cuentalibre.es`) runs. You don't need any of it to self-host: use [`deploy/selfhost/`](../selfhost/) and the [self-hosting guide](https://cuentalibre.es/docs/instalar).

```
compose.yml            Cloudflare Tunnel, the API and Postgres on one server
cloud-init.yml         Prepares a new server
verifactu-staging.sh   Runs the Cloud operator commands over SSH
server-env.sh          Writes the server's settings from its GitHub environment
.env.example           The settings the API gets
backup.sh              Nightly encrypted backups (an example for your own)
backup-files.py        Archives the files bucket
files-lifecycle.json   Expiry rules for the files bucket
cuentalibre-backup.*   The systemd timer that runs backup.sh
```

See the [VERI*FACTU staging runbook](verifactu-staging.md) for declarations and IZ860 reviews.

CI deploys every push to `main` to staging; the _Promote to production_ workflow sends it to production and publishes it as a new version.

To try a branch on staging, run CI from it by hand (`gh workflow run ci.yml --ref <branch>`): it deploys the API and web app, not the site, and the next push to `main` puts `main` back. Its migrations stay in staging's database, so a branch whose migrations change before merging leaves staging to fix by hand. While staging runs a commit that isn't on `main`, promoting refuses to run.
