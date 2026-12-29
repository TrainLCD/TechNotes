import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'trainlcd-technical-notes',
    domains: ['tech.trainlcd.app'],
    compatibilityDate: '2026-12-29',
    assets: {
      htmlHandling: 'auto-trailing-slash',
      notFoundHandling: '404-page',
    },
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
  },
})
