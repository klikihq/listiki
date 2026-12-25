<img src="icons/icon.svg" alt="" width="64" height="64">

# Listiki

[![Test](https://github.com/klikihq/listiki/actions/workflows/test.yml/badge.svg)](https://github.com/klikihq/listiki/actions/workflows/test.yml)

**Open source directory launcher.** Save your product once, choose launch directories, and press Launch. Listiki opens their submit pages and fills in the forms. You check each one and submit it yourself.

It is a Chrome extension with no account, no server and no tracking.

![The Listiki dashboard, with a list of directories, their cost and login, and a status for each](store/screenshot-2-dashboard.png)

## What it does

- **143 directories built in**, each with its cost, whether it needs a login, and a note. Anything we could not confirm says "not verified".
- **Up to 10 tabs at a time.** Finish some, then launch the next ones.
- **Fills what it recognises**: name, website, tagline, descriptions, categories, tags, pricing, social links, logo and screenshot. It respects length limits and never cuts a sentence in half.
- **Up to 4 versions of your text**, used in turn, so listings are not all identical.
- **Tracks every submission**: to do, opened, submitted, live, rejected or skipped, with a link to the listing and CSV export.
- **Several products**, each with its own tracker.

Filled fields get a green outline. Fields that need you get an amber one, and the panel says why.

![A test form with filled fields in green, and the maths question and terms box left for the user in amber](store/screenshot-1-form.png)

*Screenshots use an invented product. The form is one of our local test pages.*

## What it never does

- Press Submit.
- Fill in a CAPTCHA, a "what is 2 + 3" question, or a password, one-time code or payment field.
- Tick a terms, consent or newsletter box.
- Replace something you typed.
- Guess. If it is not sure about a field, it leaves it empty and highlights it.

## Install

You need Chrome 116 or newer.

1. Download this repository (**Code → Download ZIP**) and unzip it, or clone it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Click the Listiki icon to open the dashboard, and read and accept how your details are used. Add your product, then go to **Directories** and press **Launch**.

Keep the folder: Chrome runs the extension from it. To update, replace the files and press the reload button on `chrome://extensions`. When new directories were added, Chrome may ask you to accept access to those sites.

On a site that is not in the list, right-click the page and choose **Fill this form with my product**.

## Add a directory

**Just for you:** press **Add directory** in the dashboard, or **Import** a CSV or JSON file. Only `name` and `submitUrl` are required:

```csv
name,submitUrl,cost,login,category,note
Example Directory,https://directory.example/submit,free,no,Startup directory,Reviewed weekly
```

`cost` is `free`, `freemium` or `paid`, and `login` is `yes` or `no`. Leave them out if you do not know. Chrome asks for access to the new site when you launch it.

**For everyone:** open a pull request that

1. adds an entry to [data/directories.json](data/directories.json):

   ```json
   {"id": "example-directory", "name": "Example Directory", "submitUrl": "https://directory.example/submit", "cost": "free", "login": "no", "category": "Startup directory", "note": "Reviewed weekly.", "lastChecked": "2026-12-26"}
   ```

2. adds its site to `host_permissions` in [manifest.json](manifest.json), for example `"https://directory.example/*"`.

Please open the submit page yourself first. Use `"unknown"` for a cost or login you could not confirm, and the date you checked for `lastChecked`. Add `"selectedByDefault": false` if the site only takes some products, such as AI tools, or needs a badge or link back. We do not add dead, spammy or paid-only sites.

## Privacy

The short version is below. The full text is in the [privacy policy](PRIVACY.md).

- Your product details, images and tracker are stored in your browser (`chrome.storage.local`). Listiki does not send them to us or to anyone else, and has no analytics.
- When a form is filled, that website can read what is in it, just as if you had typed it. Some sites save drafts before you press Submit.
- Removing the extension deletes its data. Export your tracker first if you want to keep it.

| Permission | Why |
|---|---|
| `storage` | Keeps your products and tracker in your browser |
| `scripting` | Fills in the forms |
| `activeTab`, `contextMenus` | The right-click action, only on the page where you use it |
| The listed directory sites | Fills in the tabs that Listiki opens there |
| Other sites (optional) | Asked for only when you launch a directory you added |

## Contribute

There is no build step: it is plain JavaScript, HTML and CSS. Bug reports, wrong or outdated directories and fixes are welcome. If a field was filled wrongly, tell us the site and the field's label.

| Folder | What is in it |
|---|---|
| `core/` | Products, directories and tracker. Does not depend on the browser |
| `content/` | Runs on submit pages. The "never" rules are in `safety.js` |
| `dashboard/` | The dashboard |
| `data/` | The directory list |
| `tests/` | Unit and browser tests |
| `store/` | Chrome Web Store text and images |

To run the tests you need Node.js 22 or newer and `openssl`:

```sh
cd tests
npm install
npx playwright install chromium
npm test
```

The browser tests use local pages that stand in for the real sites. **They never open or submit to a real directory**, so please don't add tests that do. Real sites change, so a passing test does not prove that a particular site still fills correctly.

Found a security problem? Please [report it privately](SECURITY.md).

## Licence

[MIT](LICENSE). Directory names belong to their owners. Listiki is not affiliated with them, and each site decides what it lists.

---

From the makers of [Kliki](https://kliki.in)
