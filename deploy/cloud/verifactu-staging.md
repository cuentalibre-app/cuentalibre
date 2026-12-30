# VERI*FACTU producer declaration in staging

Only the first declaration, or one with another producer NIF, needs these steps. Deploys [renew it](README.md) for each new version.

Run the helper from a trusted checkout on the operator workstation. It uses SSH as `deploy` and runs the CLI bundled with the running API under `/opt/cuentalibre`. Only the Cloud image contains it. PostgreSQL stays on the server. No database URL, certificate or producer secret is needed on the workstation.

## Check the deployment

Deploy the integrated branch first. Verify the staging host key independently and use its known SSH hostname or address. Ensure the API and web app are running the intended revision. A subsequent deployment from main can replace them.

```bash
export STAGING_HOST='<staging SSH hostname>'
cli=deploy/cloud/verifactu-staging.sh
"$cli" --check
```

It must report `Cloud test` and the expected system version. It checks the staging web origin, PRE configuration, Cloud billing configuration, producer identity and access to the relevant tables. It does not contact the AEAT, inspect a certificate or subscribe a declaration.

## Prepare private inputs

Use a private working directory **outside the checkout**. Keep the JSON files out of logs, issue trackers and CI. Write `{"organizationId":"<uuid>"}` in a private `workspace.json` file, with the UUID of the operator workspace.

```bash
umask 077
private=$(mktemp -d)
# Place workspace.json in "$private" before continuing.
"$cli" --prepare < "$private/workspace.json" > "$private/declaration.json"
```

Review the producer, version, full text and annex. Fill in `date` (YYYY-MM-DD), `town` and `country`. Set `confirm` to true only after reviewing the declaration. Applying it affects the entire staging installation.

```bash
"$cli" --dry-run < "$private/declaration.json"
```

## Apply a reviewed change

A dry run exercises the write in a transaction and rolls it back. To commit an authorized operation, repeat **only its command** with `--apply` in place of `--dry-run`. Check the resulting declaration in the app before continuing. On a stale revision or uncertain SSH result, inspect the current state and prepare fresh input before retrying. Each business still has to install its certificate and confirm its own activation. Businesses already active stay active when the same producer (same NIF) subscribes a new declaration. Remove private working copies after use.

See [issuer activation](../../apps/api/README.md#issuer-activation) for the next step.
