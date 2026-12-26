import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const notices = ['three', '@fontsource/alegreya', '@fontsource/nunito-sans']
  .map(name => readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
  .join('\n\n')

export default defineConfig({
  plugins: [
    viteSingleFile(),
    {
      name: 'bundled-licenses',
      apply: 'build',
      transformIndexHtml: html => html + '\n<!--\n' + notices + '\n-->'
    }
  ]
})
