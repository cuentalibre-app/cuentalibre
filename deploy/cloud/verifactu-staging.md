# VERI*FACTU operator commands in staging

Run the helper from a trusted checkout on the operator workstation. It uses SSH as `deploy` and runs the CLI bundled with the running API under `/opt/cuentalibre`. Only the Cloud image contains the tools. PostgreSQL stays on the server. No database URL, certificate or producer secret is needed on the workstation.

## Check the deployment

Deploy the integrated branch first. Verify the staging host key independently and use its known SSH hostname or address. Ensure the API and web app are running the intended revision. A subsequent deployment from main can replace them.

```bash
export STAGING_HOST='<staging SSH hostname>'
cli=deploy/cloud/verifactu-staging.sh
"$cli" declare --check
"$cli" review --check
```

Both commands must report `Cloud test` and the expected system version. They check the staging web origin, PRE configuration, Cloud billing configuration, producer identity and access to the relevant tables. They do not contact the AEAT, inspect a certificate, subscribe a declaration or verify a grant.

## Prepare private inputs

Use a private working directory **outside the checkout**. Keep the JSON files out of logs, issue trackers and CI. Set `organizationId` in a private `workspace.json` file to the exact workspace UUID. Use the operator workspace for the installation declaration. For the review use a separate `business.json` with the requesting business UUID. Each file contains one object of the form `{"organizationId":"<uuid>"}`.

```bash
umask 077
private=$(mktemp -d)
# Place the two input files in "$private" before continuing.
"$cli" declare --prepare < "$private/workspace.json" > "$private/declaration.json"
```

Review the producer, version, full text and annex. Fill in `date` (YYYY-MM-DD), `town` and `country`. Set `confirm` to true only after reviewing the declaration. Applying it affects the entire staging installation.

```bash
"$cli" declare --dry-run < "$private/declaration.json"
```

After the administrator requests verification in the app, prepare the review for that business.

```bash
"$cli" review --prepare < "$private/business.json" > "$private/review.json"
```

Independently verify control of the requesting account and match the issuer and proxy against the received IZ860 grant. Confirm the PRE replica with AEAT support. Enter separate opaque `accountRef` and `grantRef` references and the UTC instants `validFrom` (inclusive) and `validUntil` (exclusive). Keep the evidence itself private.

```bash
"$cli" review --dry-run < "$private/review.json"
```

## Apply a reviewed change

A dry run exercises the write in a transaction and rolls it back. To commit an authorized operation, repeat **only its command** with `--apply` in place of `--dry-run`. Check the resulting declaration or review status in the app before continuing. On a stale revision or uncertain SSH result, inspect the current state and prepare fresh input before retrying. Verification still requires the administrator to confirm activation separately. Remove private working copies after use.

See [issuer activation](../../apps/api/README.md#issuer-activation) for revocation and SII decisions.
