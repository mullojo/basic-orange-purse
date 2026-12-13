# Contributing

Follow the local build and check instructions in the [README](README.md).
Keep changes scoped and describe the wallet behavior, test evidence, and
remaining limits in your pull request.

For changes to recovery, signing, transaction construction, or exposure
tracking, use disposable Testnet4 purses and follow the
[Phase 1 demonstration](docs/phase-1.md). Add targeted automated coverage for
new failure modes. Keep backup files, seeds, recovery passphrases, and
credential identifiers private. See the [security policy](SECURITY.md).

## Publish the Testnet4 wallet to GitHub Pages

In the GitHub repository, open **Settings → Pages** and choose
**GitHub Actions** under **Build and deployment → Source**. Then push to
`main`. If the commit is already on GitHub, run **Check → Run workflow**
on `main` from the Actions tab.

The workflow installs the lockfile's dependencies, runs the wallet tests,
and builds the interface before deploying. The Pages artifact contains
only the public app files. Staging gives the compiled JavaScript and CSS
content-based filenames so browsers fetch the bundles that match the page. Pull requests
run tests and build checks. Only `main` can deploy.

Once the deployment reports success, open the
[published wallet](https://mullojo.github.io/basic-orange-purse/) and check
that the setup screen appears over HTTPS. To test passkey enrollment or
recovery, create a disposable Testnet4 purse and follow the
[live demo](docs/phase-1.md#live-testnet4-demonstration).

GitHub Pages project paths on `mullojo.github.io` share one browser origin.
The hosted build is for Testnet4. For an isolated origin, run the wallet on
a dedicated localhost port or a dedicated host.
