# Publishing to npm

How to publish `@expertum/cap-email-plugin` to the npm registry.

## Prerequisites

- An npm account with publish access to the `@expertum` scope.
- The version in `package.json` is bumped and merged to `main`.

## Steps

```sh
npm pack
npm login
npm publish --access public
```

1. `npm pack` builds the package (via `prepack`) and creates `expertum-cap-email-plugin-<version>.tgz`. Inspect the
   output to check the contents before publishing. Do not commit the `.tgz` file.
2. `npm login` authenticates you against the registry.
3. `npm publish --access public` publishes the package. `--access public` is required because the package is scoped
   (`@expertum/...`).
