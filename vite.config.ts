import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { target: ['chrome105', 'safari15.4'] },
})
