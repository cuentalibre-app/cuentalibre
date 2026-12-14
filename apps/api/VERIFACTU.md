# VERI*FACTU implementation plan

Proposal for [#262](https://github.com/cuentalibre-app/cuentalibre/issues/262). No production support is implied.

Build the issuance and reporting path once. The two phases change **who authenticates the submission**. The invoice issuer, the producer identified in the record and the party submitting it are three separate roles.

| Decision                   | Phase 1 · Cloud and self-hosted                              | Phase 2 · Cloud option                                                                   |
| -------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Who authenticates?         | The business with its own certificate                        | cuentalibre as a social collaborator                                                     |
| What does the business do? | Upload a certificate, verify identity and confirm activation | Verify identity and sign a representation agreement                                      |
| What unlocks sending?      | Valid business credentials and successful activation         | Effective Type 017 agreement, producer certificate and valid authority for this business |
| What if authority lapses?  | Pause delivery and request renewal                           | Pause delegated delivery and request renewed authority or an explicit switch             |

## Decisions to make before implementation

1. **Producer and deadlines (#269, #271).** Decide who signs the declaration for each version, confirm eligibility for Type 017 and verify the producer's obligations now. The [AEAT adaptation deadline for taxpayers](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes.html?faqId=e27c77fe52572910VgnVCM100000dc381e0aRCRD) is before 6 October 2028. The [fourth final provision of RD 1007/2023](https://www.boe.es/buscar/act.php?id=BOE-A-2023-24840#dfcuarta) sets a separate producer deadline. Verify applicability to existing distributions independently of the roadmap. The product targets VERI*FACTU exclusively. The taxpayer deadline concerns compliant systems generally.
2. **Correction policy (#263, #266).** Review the blanket exclusion of cancellation records in #262. The [AEAT invoicing FAQ](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/procedimientos-facturacion.html?faqId=bdbd20022fe06910VgnVCM100000dc381e0aRCRD) distinguishes an erroneous registration for a nonexistent transaction from a real transaction requiring a rectifying invoice. Agree on the supported cases and capture an example of each before finalizing the record schema. Keep the original in every case.
3. **Scope (#268).** Use one domestic F1 invoice as the first test. Before release, cover each supported operation and document type, including the F2/R5 cases absent from #263 where applicable. Compare the tax breakdown with forms 303 and 349 where relevant. Block unsupported combinations before assigning a number, including through the public API.

## Phase 1 delivery order

### 1. Prove issuance end to end (#263, #268)

Use an isolated test organization, test producer data and a development-only certificate. Run fixtures and a fake SOAP client in CI. Verify one real submission against prewww outside CI. Keep production credentials and endpoints out of this test.

- Trace every issuance entry point through `applyCommands`. In `sync/sales.ts`, distinguish issuing here from importing an invoice issued elsewhere. Test both. Drafts, historical imports and pre-activation invoices must never enter the queue.
- Use one new migration. Serialize chain advancement per issuer and system installation across series. Verify that the organization maps to one issuer and installation before using its ID as the chain key. Prevent an issuer change from silently reusing another issuer's chain.
- In one transaction freeze invoice data, append the record with its position, previous reference, timestamp and hash, then enqueue delivery. Roll back all three on failure. Replaying a command must return the same issuance. Keep submission attempts separate from immutable fiscal data.
- After commit, render the QR from the frozen values and dispatch independently. The QR does not attest to acceptance. Verify hashes against official examples and XML against the published schemas.

### 2. Make delivery recoverable (#263, #266)

Use the existing PostgreSQL outbox. Let a job wake the sender for a chain. Select the oldest pending positions from the record table under an exclusive sending lease. Respect the AEAT batch limit and next allowed send time. Never hold a database transaction open during HTTPS.

| Result                                   | Next action                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Accepted                                 | Save the per-record result, response and available CSV.                                                                                     |
| Accepted with errors                     | Show the warning. Create a linked correction when required.                                                                                 |
| Rejected                                 | Preserve the reason. Fix the cause and determine the required new submission from the prior status. Avoid resending invalid data in a loop. |
| Mixed batch                              | Apply each result independently. Never resend a confirmed success just because another line failed.                                         |
| Timeout after dispatch or duplicate 3000 | Reconcile the original identity and prior status. Preserve existing evidence. A duplicate alone cannot establish acceptance.                |
| Outage or requested wait                 | Reschedule in order with `RetryLater`. Apply the incident indicator only under the AEAT incident rules.                                     |
| Credentials unavailable                  | Leave records pending, notify the owner and resume on renewal. Keep other businesses moving.                                                |

Exercise concurrent issuance, rollback, a crash after remote acceptance, an outage beyond the worker's 12 ordinary attempts, a whole-envelope fault and two unrelated businesses. Verify that every pending chain still has a way to resume. Monitor oldest pending age and expose actionable failures.

### 3. Complete activation and user recovery (#264–#267)

Model four business states separately. An inactive trial business can still opt in. An exempt business has a reason to be outside the system. An active business generates records from activation. A business with scheduled exit continues to report until the effective date. Environment selects test or production only.

Test the [AEAT exit rules](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/sistemas-verifactu.html) in core. Cover immediate exit during the trial, the first effective submission after the applicable deadline, year-end notice and the move to SII. Define how to handle pending work and a year-end notice when there are no further invoices. Never discard queued records on a settings change.

Validate the certificate, issuer and authority before activation. Encrypt credentials with a separately managed key, restrict access to the sender and authorized checks, redact logs and test replacement, expiry notices and deletion. Keep census verification separate from acceptance of a specific record.

Show the same state and remedy in the list, detail and API. Test QR and legend on PDF, app and public link before an answer arrives. Demonstrate every state in the demo with synthetic data.

### 4. Release a reviewed version (#269, #270)

Verify the declaration against the exact producer, system ID and version in generated records. Publish it with privacy terms, API contracts, agent references, user guide and self-hosting instructions. Test backup restoration without forking the chain. Retain the ability to process pending records across upgrades.

## Phase 2 cutover (#271)

Confirm [Type 017](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/colaboracion-social.html) and the evidence required under [Annex I](https://www.boe.es/buscar/doc.php?id=BOE-A-2024-27600). Verify which services the mandate covers separately, including census queries. Keep evidence of signature, scope, effective dates and revocation per business.

Make delegation opt-in. Before switching, reconcile in-flight attempts and drain the existing queue under valid authority. If authority has already expired, pause and verify how to handle the backlog. Check authority again at dispatch and record which credential was used. Never silently substitute credentials. Test revocation with pending records and an explicit switch back. Preserve numbering, chain, QR and history throughout. Self-hosted installations retain phase 1.
