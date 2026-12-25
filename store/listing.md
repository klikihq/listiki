# Chrome Web Store listing

Text and answers to copy into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Keep them in step with [PRIVACY.md](../PRIVACY.md) and what the extension really does.

## Package

Commit first, then run this in the project folder. It packs only committed files that the extension needs.

```sh
git archive --format=zip -o listiki.zip HEAD manifest.json background.js core content dashboard data icons LICENSE
```

For each update, raise `version` in `manifest.json` first.

## Store listing tab

**Name** (from the manifest): Listiki

**Summary** (from the manifest): Fills launch directory forms with your saved product details and tracks each listing. You review and submit. Open source.

**Category:** Workflow & Planning

**Language:** English

**Description:**

```text
Listiki fills in launch directory forms for you, so you don't type the same product details again and again. You check each form and submit it yourself.

HOW IT WORKS
1. Save your product once: name, website, tagline, descriptions, categories, tags, logo, screenshot and contact details.
2. Choose from 143 built-in directories, or add your own.
3. Press Launch. Up to 10 submit pages open, and Listiki fills in the fields it recognises.
4. Check the form, finish what is left, and press the site's submit button yourself.

WHAT YOU GET
- Green outlines on filled fields, and amber ones on fields that need you, with the reason.
- Text that respects length limits and is never cut in the middle of a sentence.
- Up to 4 versions of your text, used in turn.
- Cost and login notes for each directory. Anything we could not confirm says "not verified".
- A tracker for every submission, with listing links and CSV export.
- Separate details and tracking for each of your products.
- A right-click option to fill a form on a site that is not in the list.

YOU STAY IN CONTROL
Listiki never presses Submit. It never fills CAPTCHAs, maths questions, passwords, one-time codes or payment fields. It never ticks terms, consent or newsletter boxes, and never replaces what you typed. If it is not sure about a field, it leaves it empty and points it out.

YOUR DATA
Your details stay in your browser until you fill a form. That website can then read what is in the form. There is no account, server, analytics or advertising, and we never receive your data.

GOOD TO KNOW
Many directories need you to log in first, and some ask for payment or a link on your website. Each site decides what it lists. Forms change, so please check every field. Listiki is not affiliated with the directories.

Free and open source under the MIT licence. From the makers of Kliki.
```

**Images** (in this folder):

| Field | File |
|---|---|
| Store icon | `../icons/icon-128.png` |
| Screenshots, in this order | `screenshot-1-form.png` to `screenshot-5-consent.png` |
| Small promo tile | `promo-small-440x280.png` |
| Marquee promo tile | `promo-marquee-1400x560.png` |

**Homepage URL:** https://github.com/klikihq/listiki

**Support URL:** https://github.com/klikihq/listiki/issues

**Mature content:** No

## Privacy tab

**Single purpose:**

```text
Fill in product submission forms on launch directories with details the user has saved, and track the status of each submission. The user reviews and submits every form.
```

**storage:**

```text
Saves the user's product details, images, chosen directories and submission status in their own browser.
```

**scripting:**

```text
Fills in the form fields and shows a small review panel on a submit page, only in tabs the user opened with Launch or on a page where they chose the right-click option. All scripts are included in the package.
```

**activeTab:**

```text
Gives access to the current page only when the user right-clicks it and chooses "Fill this form with my product".
```

**contextMenus:**

```text
Adds that one right-click option, "Fill this form with my product".
```

**Host permissions:**

```text
Each listed site is a launch directory shown in the extension's dashboard, and there are no others. Access is needed to fill in its submit form after the user selects it and presses Launch. Scripts run only in tabs opened that way, never while the user browses these sites normally. The optional https://*/* access is not granted at install: Chrome asks for one specific site at a time when the user launches a directory they added themselves.
```

**Remote code:** No, I am not using remote code.

**Data usage.** Tick:

- **Personally identifiable information**: the contact name, email, city and social links a user may save.
- **Website content**: form fields and labels are read on the page to find the right field.

Google asks for this even when data stays in the browser. Leave the others unticked, then tick all three certification statements. All three are true for this version.

**Privacy policy URL:** https://github.com/klikihq/listiki/blob/main/PRIVACY.md

## Distribution tab

Free, public, all regions.

## Test instructions tab

```text
No account is needed for Listiki.
1. Click the Listiki icon, read the notice and press "Agree and continue".
2. In the Product tab, enter a name, a website, a tagline and a description. Changes save automatically.
3. In the Directories tab, clear "Select all shown", then select only "Launching Next" (no login needed).
4. Press "Launch next 1". The submit page opens, recognised fields are filled with a green outline, and a panel lists what is left for the user.
Please do not press Submit on the directory's page: it is a live third-party site.
5. Back in the dashboard, change the status and use "Export CSV".
```
