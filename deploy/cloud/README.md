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

## VERI*FACTU operator certificate

Only the API mounts `/etc/cuentalibre/verifactu` read-only at `/run/verifactu` (`VERIFACTU_OPERATOR_DIR`). Provision the credential directly from restricted operator storage outside the checkout, the build and the deployment settings. Keep the two hosts independent. Never copy a production credential to staging or accept a customer certificate.

1. In the matching GitHub environment set `VERIFACTU_ENV` to `test` for staging or `production` for production. Set `VERIFACTU_QUALIFIED_POLICIES` to the approved comma-separated policy OIDs for the individual operator. Configure the three `VERIFACTU_PRODUCER_*` secrets. The producer's NIF must match the certificate holder and the reviewed proxy exactly.
2. On that host prepare a private directory under `/etc/cuentalibre/verifactu` with three regular files. Use `operator.p12` for the PKCS#12 bundle with one matching private key, `password` for its single-line UTF-8 password and `issuers.pem` for the approved direct issuing CA certificates. Use root ownership and the API container's numeric group (node, GID 1000), mode 0750 for directories and 0640 for files. Keep the parent accessible to the API. Do not put credentials in command arguments, logs or application storage.
3. Publish the directory as `test` or `production` under that mount. For rotation prepare a new sibling directory and atomically replace the relative symlink named after the environment. Keep the mounted parent in place. Remove retired keys from the mount. For emergency withdrawal remove the active link. Requests already in flight may finish.
4. Check activation and a controlled submission in PRE with an authorized issuer. The API checks file metadata on each use and refreshes validation at least once per minute while in use. Missing or invalid credentials suspend delegated operations and preserve pending records. Replacement for the same holder does not change the chain or clear an AEAT denial. A denied grant needs a [new operator review](../../apps/api/README.md#issuer-activation).

Local verification checks the configured issuers, policies and validity dates. It does not retrieve live revocation status. Keep the trust bundle current and withdraw a compromised credential immediately.
