import {PROXY_TARGET} from "./proxy.const.mjs";
import {customizationConfigOverride} from "./customization_config_override.mjs";
import {deepMerge} from "./proxy-utils.mjs";
import {readFileSync} from "node:fs";

// Add-on name must match ADDON_NAME in build-settings.env (the exposed module key).
const addonName = (readFileSync(new URL('../build-settings.env', import.meta.url), 'utf8')
  .match(/^ADDON_NAME=(.*)$/m) || [, 'TalisAspireIntegration'])[1].trim();
// Add-on properties (MODULE_PARAMETERS) come from the local config file; the
// bootstrap also overrides them on port 4201, this just mirrors production shape.
let addonProperties = {};
try {
  const local = JSON.parse(readFileSync(new URL('../src/assets/talis-aspire-local-config.json', import.meta.url), 'utf8'));
  addonProperties = local.talisAspire || {};
} catch {}
const LOCAL_ADDON = { name: addonName, properties: addonProperties };






const proxyRules = [
  {
    context: [
      '/custom/*/assets',
      '/custom/*/assets/**',
      '/nde/custom/*/assets',
      '/nde/custom/*/assets/**'
    ],
    target: 'not-needed',
    router: (req) => `${req.protocol}://${req.get('host')}`,
    changeOrigin: false,
    logLevel: 'debug',
    pathRewrite: (path) =>
      path.replace(/^\/(?:nde\/)?custom\/[^/]+\/assets\/?/, '/assets/'),
  },
  {
    context: ['/primaws/rest/pub/configuration/vid/'],
    target: PROXY_TARGET,
    secure: true,
    changeOrigin: true,
    logLevel: 'debug',
    selfHandleResponse: true,
    onProxyRes(proxyRes, req, res) {
      const chunks = [];
      proxyRes.on('data', chunk => chunks.push(chunk));
      proxyRes.on('end', () => {
        try {
          const bodyStr = Buffer.concat(chunks).toString('utf8');
          const json = JSON.parse(bodyStr);
          // MERGE instead of replace to retain unspecified fields
          json.customization = deepMerge(json.customization || {}, customizationConfigOverride);
          // Register this add-on against the view so the shell loads the
          // locally served build, even when the target institution has not
          // (yet) configured the add-on on this view. The exposed module name
          // is the add-on name, so the URL must serve our remoteEntry.js.
          json.ndeAddons = {
            ...(json.ndeAddons || {}),
            [LOCAL_ADDON.name]: {
              url: `${req.protocol}://${req.get('host')}/nde/custom/local-addon/`,
              properties: LOCAL_ADDON.properties,
            },
          };
          const out = JSON.stringify(json);
          res.setHeader('content-type', 'application/json');
          res.end(out);
        } catch (e) {
          res.end(Buffer.concat(chunks));
        }
      });
    }
  },
  {
    context: [
      '/nde/custom/**'
    ],
    target: 'not-needed',
    router: (req) => {
      const url = `${req.protocol}://${req.get('host')}`
      console.log(url);
      return url;

    },
    secure: true,
    logLevel: 'debug',
    pathRewrite: { '^/nde/custom/.*/': '' },

  },
  {
    context: [
      '**', '!/nde/custom/**'
    ],
    target: PROXY_TARGET,
    secure: true,
    changeOrigin: true,
    logLevel: 'debug',

  }
];



export default proxyRules;
