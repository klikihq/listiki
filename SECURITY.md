# Security

## Report a problem

Please [report it privately](https://github.com/klikihq/listiki/security/advisories/new), not in a public issue. Say what you did, what happened, and which version of Listiki and Chrome you use. Use invented product details, not real ones.

We support the latest version only.

## What matters most

Please report anything that makes Listiki:

- press Submit, answer a human check, tick a box, or fill a password, code or payment field
- send saved details anywhere other than the form being filled
- run on a page the user did not launch or choose to fill
- let a web page read saved details, or control the panel or dashboard

## How the code is protected

- The extension uses no outside code. It loads nothing from the internet, and the only packages are for testing.
- Every change runs the tests and a CodeQL security scan.
- A test fails if the extension asks for a new permission, or for access to a site that is not in the directory list.
- GitHub Actions are pinned to exact versions and have read-only access, apart from saving scan results.
