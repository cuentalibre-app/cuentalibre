# Changelog

What changes in each version of cuentalibre, newest first. If you run it on your own server, to upgrade see [Install on your server › Update](https://cuentalibre.es/docs/instalar#actualizar).

<!-- Generated on release from the PRs merged since the previous version; don't edit by hand. -->

## 1.8.0 (2027-01-01)

![Screens with what's new in 1.8.0](apps/site/src/assets/changelog/1.8.0.webp)

### Changes

* Send invoice records to the AEAT with VERI*FACTU ([#367](https://github.com/cuentalibre-app/cuentalibre/pull/367))
* Open the built app in a browser before and after publishing it ([#376](https://github.com/cuentalibre-app/cuentalibre/pull/376))
* Update dependencies with known vulnerabilities ([#378](https://github.com/cuentalibre-app/cuentalibre/pull/378))
* Let the certificate file be dropped in ([#379](https://github.com/cuentalibre-app/cuentalibre/pull/379))
* Add certificate help videos and shorten the VERI*FACTU texts ([#380](https://github.com/cuentalibre-app/cuentalibre/pull/380))
* Announce VERI*FACTU in 1.8.0 ([#385](https://github.com/cuentalibre-app/cuentalibre/pull/385))

[Compare v1.7.2...v1.8.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.7.2...v1.8.0)

## 1.7.2 (2026-12-30)

### Changes

* Stop the app from reloading over and over ([#374](https://github.com/cuentalibre-app/cuentalibre/pull/374))

[Compare v1.7.1...v1.7.2](https://github.com/cuentalibre-app/cuentalibre/compare/v1.7.1...v1.7.2)

## 1.7.1 (2026-12-30)

### Changes

* Ask about form 130 only what the books can't tell ([#370](https://github.com/cuentalibre-app/cuentalibre/pull/370))
* Announce versions inside the app ([#369](https://github.com/cuentalibre-app/cuentalibre/pull/369))
* Recover when the app's script fails to load ([#371](https://github.com/cuentalibre-app/cuentalibre/pull/371))
* Show the announcement window in the changelog ([#372](https://github.com/cuentalibre-app/cuentalibre/pull/372))
* Keep each version in view while reading the changelog ([#373](https://github.com/cuentalibre-app/cuentalibre/pull/373))

[Compare v1.7.0...v1.7.1](https://github.com/cuentalibre-app/cuentalibre/compare/v1.7.0...v1.7.1)

## 1.7.0 (2026-12-28)

![Screens with what's new in 1.7.0](apps/site/src/assets/changelog/1.7.0.webp)

### Changes

* Update pnpm and domutils to patched versions ([#348](https://github.com/cuentalibre-app/cuentalibre/pull/348))
* Reboot servers at night when an update needs it ([#347](https://github.com/cuentalibre-app/cuentalibre/pull/347))
* Update Docker automatically, at night, on new servers ([#351](https://github.com/cuentalibre-app/cuentalibre/pull/351))
* Bump the production group across 1 directory with 18 updates ([#350](https://github.com/cuentalibre-app/cuentalibre/pull/350))
* Bump the development group across 1 directory with 6 updates ([#349](https://github.com/cuentalibre-app/cuentalibre/pull/349))
* Check for dependency updates monthly instead of weekly ([#358](https://github.com/cuentalibre-app/cuentalibre/pull/358))
* Apply the 2026 rise of the hard-to-justify expenses ([#354](https://github.com/cuentalibre-app/cuentalibre/pull/354))
* Leave invoices out of the API schemas that create sales documents ([#363](https://github.com/cuentalibre-app/cuentalibre/pull/363))
* Apply the 2027 rules of form 130 ([#362](https://github.com/cuentalibre-app/cuentalibre/pull/362))
* Export form 303 with the 2027 record design ([#364](https://github.com/cuentalibre-app/cuentalibre/pull/364))

### New Contributors
* @leofdezzz made their first contribution in [#363](https://github.com/cuentalibre-app/cuentalibre/pull/363)
* @cuentalibre-normativa[bot] made their first contribution in [#362](https://github.com/cuentalibre-app/cuentalibre/pull/362)

[Compare v1.6.0...v1.7.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.6.0...v1.7.0)

## 1.6.0 (2026-12-21)

### Changes

* Scope demo session mock to its test ([#295](https://github.com/cuentalibre-app/cuentalibre/pull/295))
* Check CI before promoting the API to production ([#297](https://github.com/cuentalibre-app/cuentalibre/pull/297))
* Let CI deploy any branch to staging when run by hand ([#300](https://github.com/cuentalibre-app/cuentalibre/pull/300))
* Drop the superseded drizzle-kit snapshots ([#307](https://github.com/cuentalibre-app/cuentalibre/pull/307))
* Classify clients and preserve the transaction type on issued invoices ([#312](https://github.com/cuentalibre-app/cuentalibre/pull/312))
* Estimate late payment interest on overdue invoices ([#313](https://github.com/cuentalibre-app/cuentalibre/pull/313))
* Explain what to do when an invoice has no due date ([#314](https://github.com/cuentalibre-app/cuentalibre/pull/314))
* Combine editable note blocks on sales documents and set client defaults ([#317](https://github.com/cuentalibre-app/cuentalibre/pull/317))
* Open the payment from the status of received invoices and expenses ([#318](https://github.com/cuentalibre-app/cuentalibre/pull/318))
* Show the invoice from the row instead of downloading its PDF ([#319](https://github.com/cuentalibre-app/cuentalibre/pull/319))
* Never mark a negative rectifying invoice as overdue ([#321](https://github.com/cuentalibre-app/cuentalibre/pull/321))
* Print each document note under its title ([#322](https://github.com/cuentalibre-app/cuentalibre/pull/322))
* Mark rows in the document lists to act on several at once ([#320](https://github.com/cuentalibre-app/cuentalibre/pull/320))
* Show each template as its real PDF and preview unsaved settings ([#323](https://github.com/cuentalibre-app/cuentalibre/pull/323))
* Run CI checks in parallel jobs and keep turbo's cache ([#327](https://github.com/cuentalibre-app/cuentalibre/pull/327))
* Collect late charges and calculate IRPF automatically ([#326](https://github.com/cuentalibre-app/cuentalibre/pull/326))

[Compare v1.5.0...v1.6.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.5.0...v1.6.0)

## 1.5.0 (2026-12-17)

### Changes

* Serve cuentalibre.es from jesuspb.dev's IPs ([#253](https://github.com/cuentalibre-app/cuentalibre/pull/253))
* Shorter API and deploy READMEs for self-hosters ([#258](https://github.com/cuentalibre-app/cuentalibre/pull/258))
* Bump the production group across 1 directory with 17 updates ([#250](https://github.com/cuentalibre-app/cuentalibre/pull/250))
* Bump the development group across 1 directory with 5 updates ([#260](https://github.com/cuentalibre-app/cuentalibre/pull/260))
* Bump pnpm/action-setup from 6.1.0 to 6.1.1 in the actions group ([#180](https://github.com/cuentalibre-app/cuentalibre/pull/180))
* Give report chart bars a minimum height ([#275](https://github.com/cuentalibre-app/cuentalibre/pull/275))
* Add Galician translation (gl.json) ([#277](https://github.com/cuentalibre-app/cuentalibre/pull/277))
* Make app screens translatable and move the language picker to settings ([#280](https://github.com/cuentalibre-app/cuentalibre/pull/280))
* Close the API key plugin routes that bypass the key limit ([#276](https://github.com/cuentalibre-app/cuentalibre/pull/276))
* Draft community news for each released version ([#281](https://github.com/cuentalibre-app/cuentalibre/pull/281))
* Keep exported CSV text from running as formulas ([#259](https://github.com/cuentalibre-app/cuentalibre/pull/259))
* Bump the actions group across 1 directory with 2 updates ([#283](https://github.com/cuentalibre-app/cuentalibre/pull/283))
* Bump the production group with 11 updates ([#274](https://github.com/cuentalibre-app/cuentalibre/pull/274))
* Bump semver from 7.8.5 to 7.8.6 ([#282](https://github.com/cuentalibre-app/cuentalibre/pull/282))
* Keep the screens script off the network and skip TypeScript 7 updates ([#284](https://github.com/cuentalibre-app/cuentalibre/pull/284))

### New Contributors
* @choquelloi made their first contribution in [#277](https://github.com/cuentalibre-app/cuentalibre/pull/277)
* @kaileyventures made their first contribution in [#259](https://github.com/cuentalibre-app/cuentalibre/pull/259)

[Compare v1.4.3...v1.5.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.4.3...v1.5.0)

## 1.4.3 (2026-12-11)

### Changes

* Link the community Discord and stop announcing the launch offer ([#247](https://github.com/cuentalibre-app/cuentalibre/pull/247))
* Validate the post-sign-in destination after URL normalization ([#251](https://github.com/cuentalibre-app/cuentalibre/pull/251))
* Check intra-EU clients' VAT numbers against VIES ([#252](https://github.com/cuentalibre-app/cuentalibre/pull/252))

### New Contributors
* @jay23606 made their first contribution in [#251](https://github.com/cuentalibre-app/cuentalibre/pull/251)

[Compare v1.4.2...v1.4.3](https://github.com/cuentalibre-app/cuentalibre/compare/v1.4.2...v1.4.3)

## 1.4.2 (2026-12-07)

### Changes

* Add a GitHub Sponsors button and how to support the project ([#226](https://github.com/cuentalibre-app/cuentalibre/pull/226))
* Move the export pages into settings ([#223](https://github.com/cuentalibre-app/cuentalibre/pull/223))
* Give the app the brand blue and clearer form text ([#229](https://github.com/cuentalibre-app/cuentalibre/pull/229))
* Move import and export out of the sidebar into settings ([#228](https://github.com/cuentalibre-app/cuentalibre/pull/228))
* Ignore Python bytecode caches ([#231](https://github.com/cuentalibre-app/cuentalibre/pull/231))
* Remove the "create and generate receipt" option from the invoice form ([#232](https://github.com/cuentalibre-app/cuentalibre/pull/232))
* Show a summary of what's left to fix when a form can't be saved ([#233](https://github.com/cuentalibre-app/cuentalibre/pull/233))
* Use one AI model for document reading and the help chat ([#236](https://github.com/cuentalibre-app/cuentalibre/pull/236))
* Import many received invoices and receipts at once with AI ([#237](https://github.com/cuentalibre-app/cuentalibre/pull/237))
* Make hovered fields show a thicker, darker border ([#238](https://github.com/cuentalibre-app/cuentalibre/pull/238))
* Fix promoting from a tag ([#242](https://github.com/cuentalibre-app/cuentalibre/pull/242))
* Add quotes and suppliers to the phone shortcuts menu ([#239](https://github.com/cuentalibre-app/cuentalibre/pull/239))
* Say what the attach button does once a file is attached ([#245](https://github.com/cuentalibre-app/cuentalibre/pull/245))

[Compare v1.4.1...v1.4.2](https://github.com/cuentalibre-app/cuentalibre/compare/v1.4.1...v1.4.2)

## 1.4.1 (2026-12-03)

### Changes

* Block newsletter contacts on opt-out instead of deleting them ([#218](https://github.com/cuentalibre-app/cuentalibre/pull/218))
* Keep newsletter contacts on the list when they opt out ([#220](https://github.com/cuentalibre-app/cuentalibre/pull/220))
* Give template thumbnail elements unique keys ([#221](https://github.com/cuentalibre-app/cuentalibre/pull/221))
* Pass the app URL and owner details to the promoted site build ([#222](https://github.com/cuentalibre-app/cuentalibre/pull/222))

[Compare v1.4.0...v1.4.1](https://github.com/cuentalibre-app/cuentalibre/compare/v1.4.0...v1.4.1)

## 1.4.0 (2026-12-02)

### Changes

* Link the changelog from the site footer ([#210](https://github.com/cuentalibre-app/cuentalibre/pull/210))
* Show what the app does on self-hosted sign-in and sign-up ([#211](https://github.com/cuentalibre-app/cuentalibre/pull/211))
* Store the profile picture on the account ([#213](https://github.com/cuentalibre-app/cuentalibre/pull/213))
* Open the assistant from a floating button and shrink header buttons on desktop ([#212](https://github.com/cuentalibre-app/cuentalibre/pull/212))
* Keep the settings menu beside each settings page on wide screens ([#214](https://github.com/cuentalibre-app/cuentalibre/pull/214))
* Open the desktop assistant as a floating window ([#216](https://github.com/cuentalibre-app/cuentalibre/pull/216))
* Restyle the plan panel and the settings menu headings ([#217](https://github.com/cuentalibre-app/cuentalibre/pull/217))

[Compare v1.3.10...v1.4.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.10...v1.4.0)

## 1.3.10 (2026-12-02)

### Changes

* Tell self-hosters when a newer version is out ([#209](https://github.com/cuentalibre-app/cuentalibre/pull/209))
* Add a Help page to Settings with contact, release notes, and the version ([#207](https://github.com/cuentalibre-app/cuentalibre/pull/207))

[Compare v1.3.9...v1.3.10](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.9...v1.3.10)

## 1.3.9 (2026-12-01)

### Changes

* Allow CartoCiudad in the app's content security policy ([#192](https://github.com/cuentalibre-app/cuentalibre/pull/192))
* Head emails like an invoice on a white sheet ([#193](https://github.com/cuentalibre-app/cuentalibre/pull/193))
* Upgrade react-router to 8.5.1 to clear two high advisories ([#196](https://github.com/cuentalibre-app/cuentalibre/pull/196))
* Drop the /cloud page and sharpen the site's search titles ([#195](https://github.com/cuentalibre-app/cuentalibre/pull/195))
* Show only the logo in the account emails' letterhead ([#200](https://github.com/cuentalibre-app/cuentalibre/pull/200))
* Refuse a second subscription before Stripe's webhook arrives ([#199](https://github.com/cuentalibre-app/cuentalibre/pull/199))
* Upgrade astro and Sentry, lift drizzle-kit's esbuild ([#201](https://github.com/cuentalibre-app/cuentalibre/pull/201))
* Stop two import regexes from backtracking quadratically ([#202](https://github.com/cuentalibre-app/cuentalibre/pull/202))
* Limit secrets passed to server settings steps ([#204](https://github.com/cuentalibre-app/cuentalibre/pull/204))

[Compare v1.3.8...v1.3.9](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.8...v1.3.9)

## 1.3.8 (2026-11-30)

### Changes

* Email owners a week and a day before the free trial ends ([#176](https://github.com/cuentalibre-app/cuentalibre/pull/176))
* Let people opt in to news by email, and redesign and complete the account emails ([#185](https://github.com/cuentalibre-app/cuentalibre/pull/185))
* Give the logo's dot the cobalt of income ([#186](https://github.com/cuentalibre-app/cuentalibre/pull/186))
* Make the site easier to find for search engines and AI assistants ([#187](https://github.com/cuentalibre-app/cuentalibre/pull/187))
* Bump the development group with 8 updates ([#182](https://github.com/cuentalibre-app/cuentalibre/pull/182))
* Bump postgres from 3.4.9 to 4.1.1 ([#183](https://github.com/cuentalibre-app/cuentalibre/pull/183))
* Bump glob from 13.0.6 to 13.0.7 ([#189](https://github.com/cuentalibre-app/cuentalibre/pull/189))
* Bump fast-uri from 3.1.8 to 3.1.9 ([#190](https://github.com/cuentalibre-app/cuentalibre/pull/190))

### New Contributors
* @dependabot[bot] made their first contribution in [#182](https://github.com/cuentalibre-app/cuentalibre/pull/182)

[Compare v1.3.7...v1.3.8](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.7...v1.3.8)

## 1.3.7 (2026-11-30)

### Changes

* Keep the demo in 2026 and open it on the whole year ([#178](https://github.com/cuentalibre-app/cuentalibre/pull/178))
* Show server features in the demo, and make each new one a decision ([#179](https://github.com/cuentalibre-app/cuentalibre/pull/179))

[Compare v1.3.6...v1.3.7](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.6...v1.3.7)

## 1.3.6 (2026-11-29)

### Changes

* Translate the app with i18next, starting with the user menu ([#162](https://github.com/cuentalibre-app/cuentalibre/pull/162))
* Extract demo Home copy for community translations ([#163](https://github.com/cuentalibre-app/cuentalibre/pull/163))
* Translate month and quarter names on the demo Home ([#171](https://github.com/cuentalibre-app/cuentalibre/pull/171))
* Add code of conduct, security policy and Discussions links ([#168](https://github.com/cuentalibre-app/cuentalibre/pull/168))
* Let phones open the dev servers by .local name ([#174](https://github.com/cuentalibre-app/cuentalibre/pull/174))
* Pin the trial-ended and verify-email banners on scroll ([#173](https://github.com/cuentalibre-app/cuentalibre/pull/173))
* Add the git and GitHub workflow to AGENTS.md ([#160](https://github.com/cuentalibre-app/cuentalibre/pull/160))
* Keep an anonymous record of each deleted account ([#175](https://github.com/cuentalibre-app/cuentalibre/pull/175))

[Compare v1.3.5...v1.3.6](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.5...v1.3.6)

## 1.3.5 (2026-11-25)

### Changes

* Ask contributors to accept a CLA in the pull request template ([#1](https://github.com/cuentalibre-app/cuentalibre/pull/1))
* Publish versions with a deploy key ([#161](https://github.com/cuentalibre-app/cuentalibre/pull/161))

[Compare v1.3.4...v1.3.5](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.4...v1.3.5)

## 1.3.4 (2026-11-24)

### Changes

* Back up uploaded file versions nightly ([#156](https://github.com/cuentalibre-app/cuentalibre/pull/156))
* Encrypt Google OAuth tokens at rest ([#157](https://github.com/cuentalibre-app/cuentalibre/pull/157))
* State how long backups keep a deleted account's data ([#158](https://github.com/cuentalibre-app/cuentalibre/pull/158))
* Harden document reading, attachment caching and error logging ([#159](https://github.com/cuentalibre-app/cuentalibre/pull/159))

[Compare v1.3.3...v1.3.4](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.3...v1.3.4)

## 1.3.3 (2026-11-20)

### Changes

* Make the tax ID optional at checkout ([#141](https://github.com/cuentalibre-app/cuentalibre/pull/141))

[Compare v1.3.2...v1.3.3](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.2...v1.3.3)

## 1.3.2 (2026-11-20)

### Changes

* Prepare billing for live Stripe ([#137](https://github.com/cuentalibre-app/cuentalibre/pull/137))

[Compare v1.3.1...v1.3.2](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.1...v1.3.2)

## 1.3.1 (2026-11-20)

### Changes

* Group self-hosting and Cloud under deploy/selfhost and deploy/cloud ([#138](https://github.com/cuentalibre-app/cuentalibre/pull/138))

[Compare v1.3.0...v1.3.1](https://github.com/cuentalibre-app/cuentalibre/compare/v1.3.0...v1.3.1)

## 1.3.0 (2026-11-20)

### Changes

* Explain read-only deletion and period switches in the terms ([#131](https://github.com/cuentalibre-app/cuentalibre/pull/131))
* Delete organizations left read-only for 12 months, after reminder emails ([#132](https://github.com/cuentalibre-app/cuentalibre/pull/132))
* Rate-limit every API request, cap bodies and time out slow clients ([#133](https://github.com/cuentalibre-app/cuentalibre/pull/133))
* Charge VAT through Stripe Tax instead of a fixed 21 % rate ([#134](https://github.com/cuentalibre-app/cuentalibre/pull/134))
* Serve the Cloud API through a Cloudflare Tunnel instead of Caddy ([#136](https://github.com/cuentalibre-app/cuentalibre/pull/136))

[Compare v1.2.1...v1.3.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.2.1...v1.3.0)

## 1.2.1 (2026-11-18)

### Changes

* Rework the panel beside the sign-in and sign-up forms ([#130](https://github.com/cuentalibre-app/cuentalibre/pull/130))

[Compare v1.2.0...v1.2.1](https://github.com/cuentalibre-app/cuentalibre/compare/v1.2.0...v1.2.1)

## 1.2.0 (2026-11-17)

### Changes

* Announce the Three Kings launch offer on the site ([#125](https://github.com/cuentalibre-app/cuentalibre/pull/125))
* Update hono, @hono/node-server and nodemailer ([#126](https://github.com/cuentalibre-app/cuentalibre/pull/126))
* Trim fixed deadlines and guarantees from the legal pages ([#127](https://github.com/cuentalibre-app/cuentalibre/pull/127))
* Draw the site in the app's ink and cobalt ([#128](https://github.com/cuentalibre-app/cuentalibre/pull/128))

[Compare v1.1.0...v1.2.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.1.0...v1.2.0)

## 1.1.0 (2026-11-17)

### Changes

* Answer the help chat from the docs, streamed from the API ([#105](https://github.com/cuentalibre-app/cuentalibre/pull/105))
* List OpenAI as a processor: document reading and help chat ([#106](https://github.com/cuentalibre-app/cuentalibre/pull/106))
* Let companies download the AEAT file of their tax forms ([#109](https://github.com/cuentalibre-app/cuentalibre/pull/109))
* Leave the income tax forms out for companies ([#111](https://github.com/cuentalibre-app/cuentalibre/pull/111))
* User guide, and the help chat answers from it ([#107](https://github.com/cuentalibre-app/cuentalibre/pull/107))
* Tell the help chat where everything is and what each screen has ([#112](https://github.com/cuentalibre-app/cuentalibre/pull/112))
* Show bank logos for payment methods, read from the IBAN ([#114](https://github.com/cuentalibre-app/cuentalibre/pull/114))
* Trim the help chat's prompt ([#115](https://github.com/cuentalibre-app/cuentalibre/pull/115))
* Refresh the app screenshots and install the skill with npx skills ([#117](https://github.com/cuentalibre-app/cuentalibre/pull/117))
* Trim AGENTS.md and stop turbo from injecting its agent block ([#116](https://github.com/cuentalibre-app/cuentalibre/pull/116))
* List the other sales lists in the phone's "Más" sheet ([#118](https://github.com/cuentalibre-app/cuentalibre/pull/118))
* Polish phone headers, save buttons and field help ([#119](https://github.com/cuentalibre-app/cuentalibre/pull/119))
* Give income, statuses and table headers more color ([#122](https://github.com/cuentalibre-app/cuentalibre/pull/122))
* Add the phone layout conventions to AGENTS.md ([#121](https://github.com/cuentalibre-app/cuentalibre/pull/121))
* Refresh the screenshots, fold the plan features on phones and explain the assistant in the demo ([#123](https://github.com/cuentalibre-app/cuentalibre/pull/123))
* Celebrate the welcome with an animated logo and confetti ([#124](https://github.com/cuentalibre-app/cuentalibre/pull/124))

[Compare v1.0.0...v1.1.0](https://github.com/cuentalibre-app/cuentalibre/compare/v1.0.0...v1.1.0)

## 1.0.0 (2026-11-15)

### Changes

* Generate the changelog in English from merged PRs ([#87](https://github.com/cuentalibre-app/cuentalibre/pull/87))
* Read a VAT line from invoices without VAT ([#88](https://github.com/cuentalibre-app/cuentalibre/pull/88))
* Stop the app from zooming on a phone ([#89](https://github.com/cuentalibre-app/cuentalibre/pull/89))
* Validate contact tax IDs in the API like the web form ([#93](https://github.com/cuentalibre-app/cuentalibre/pull/93))
* Group informative returns by tax ID, not by contact ([#95](https://github.com/cuentalibre-app/cuentalibre/pull/95))
* Offer period years from the business's data ([#96](https://github.com/cuentalibre-app/cuentalibre/pull/96))
* Allow the trackpad back swipe; provider logos in linked accounts ([#97](https://github.com/cuentalibre-app/cuentalibre/pull/97))
* Make UI copy more direct ([#98](https://github.com/cuentalibre-app/cuentalibre/pull/98))
* Drop catalog settings that did nothing or repeated others ([#99](https://github.com/cuentalibre-app/cuentalibre/pull/99))
* Keep settings from promising what they don't do ([#100](https://github.com/cuentalibre-app/cuentalibre/pull/100))
* Give the app a denser, flatter dashboard look ([#102](https://github.com/cuentalibre-app/cuentalibre/pull/102))
* Help chat panel, and AI settings split into scan and chat ([#104](https://github.com/cuentalibre-app/cuentalibre/pull/104))

[Compare v0.1.4...v1.0.0](https://github.com/cuentalibre-app/cuentalibre/compare/v0.1.4...v1.0.0)

## 0.1.4 (2026-11-14)

### Changes

* Open the demo in the same tab on phones ([#79](https://github.com/cuentalibre-app/cuentalibre/pull/79))
* Read received invoices and receipts with AI (API) ([#81](https://github.com/cuentalibre-app/cuentalibre/pull/81))
* Count and cache documents read with AI ([#83](https://github.com/cuentalibre-app/cuentalibre/pull/83))
* Fill in received invoices and expenses with AI ([#82](https://github.com/cuentalibre-app/cuentalibre/pull/82))
* Keep the keyboard down and the page unzoomed when a sheet opens on a phone ([#85](https://github.com/cuentalibre-app/cuentalibre/pull/85))
* Propose the expense type of a document read with AI ([#84](https://github.com/cuentalibre-app/cuentalibre/pull/84))
* Skip autoFocus on touch screens in every field ([#86](https://github.com/cuentalibre-app/cuentalibre/pull/86))

[Compare v0.1.3...v0.1.4](https://github.com/cuentalibre-app/cuentalibre/compare/v0.1.3...v0.1.4)

## 0.1.3 (2026-11-12)

### Changes

* Keep the demo banner visible in Chrome on iPhone ([#78](https://github.com/cuentalibre-app/cuentalibre/pull/78))

[Compare v0.1.2...v0.1.3](https://github.com/cuentalibre-app/cuentalibre/compare/v0.1.2...v0.1.3)

## 0.1.2 (2026-11-12)

### Changes

* Lead the landing with the free self-hosted edition ([#77](https://github.com/cuentalibre-app/cuentalibre/pull/77))
* Lead the landing with the free edition and add the /online page ([#76](https://github.com/cuentalibre-app/cuentalibre/pull/76))

[Compare v0.1.1...v0.1.2](https://github.com/cuentalibre-app/cuentalibre/compare/v0.1.1...v0.1.2)

## 0.1.1 (2026-11-11)

### Changes

* Mobile redesign and UI harmony on shared primitives ([#53](https://github.com/cuentalibre-app/cuentalibre/pull/53))
* Restore the mobile redesign commits left out of #53 ([#54](https://github.com/cuentalibre-app/cuentalibre/pull/54))
* Mobile polish: draggable tab bar, compact lists, folded records ([#55](https://github.com/cuentalibre-app/cuentalibre/pull/55))
* Fit payment dialogs on phones and centre iOS date values ([#56](https://github.com/cuentalibre-app/cuentalibre/pull/56))
* Apply the Web Interface Guidelines audit fixes ([#57](https://github.com/cuentalibre-app/cuentalibre/pull/57))
* Fit settings tables and headers on phones ([#58](https://github.com/cuentalibre-app/cuentalibre/pull/58))
* Rework the phone home chart and summary; let charts drop their selection ([#59](https://github.com/cuentalibre-app/cuentalibre/pull/59))
* Phone sign-in in the app's look; no year bar labels ([#62](https://github.com/cuentalibre-app/cuentalibre/pull/62))
* Add link previews and home screen icons ([#63](https://github.com/cuentalibre-app/cuentalibre/pull/63))
* Lower the quarterly and yearly Cloud prices ([#64](https://github.com/cuentalibre-app/cuentalibre/pull/64))
* Fit the reports summary on phones ([#65](https://github.com/cuentalibre-app/cuentalibre/pull/65))
* Bring the site and the app closer together ([#67](https://github.com/cuentalibre-app/cuentalibre/pull/67))
* Give the payment method select an empty state ([#61](https://github.com/cuentalibre-app/cuentalibre/pull/61))
* Refresh the README screenshots ([#69](https://github.com/cuentalibre-app/cuentalibre/pull/69))
* Remove the company reports page and its made-up registry data ([#70](https://github.com/cuentalibre-app/cuentalibre/pull/70))
* Suggest Spanish streets and numbers as the address is typed ([#71](https://github.com/cuentalibre-app/cuentalibre/pull/71))
* Keep the top banners clear of the phone's status bar ([#72](https://github.com/cuentalibre-app/cuentalibre/pull/72))
* Point self-hosters at versioned releases instead of main ([#73](https://github.com/cuentalibre-app/cuentalibre/pull/73))

[Compare v0.1.0...v0.1.1](https://github.com/cuentalibre-app/cuentalibre/compare/v0.1.0...v0.1.1)

## 0.1.0 (2026-11-11)

First published version of cuentalibre to install on your own server. It's the same code that has run cuentalibre Cloud since 9 November 2026.

To install it, follow the guide [Install on your server](https://cuentalibre.es/docs/instalar).
