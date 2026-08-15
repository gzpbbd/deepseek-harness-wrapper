/**
 * User management CLI: `npm run user add <name>` (interactive password),
 * `npm run user list`, `npm run user remove <name>`.
 * The store file lives under the configured data directory.
 */

import { join } from 'node:path'
import readline from 'node:readline'
import { UserStore } from '../auth/users.js'
import { loadConfig } from '../config.js'

const [command, nameArg] = process.argv.slice(2)

/** Hidden password prompt via the readline muted-output trick. */
function promptHidden(query: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    const write = (rl as unknown as { _writeToOutput: (chunk: string) => void })._writeToOutput.bind(rl)
    ;(rl as unknown as { _writeToOutput: (chunk: string) => void })._writeToOutput = (chunk: string) => {
      write(chunk.includes(query) ? chunk : '*'.repeat(chunk.length))
    }
    rl.question(query, (answer) => {
      process.stdout.write('\n')
      rl.close()
      resolve(answer)
    })
  })
}

async function main(): Promise<void> {
  const config = loadConfig()
  const store = new UserStore(join(config.dataDir, 'users.json'))

  switch (command) {
    case 'add': {
      if (nameArg === undefined) {
        console.error('usage: npm run user add <name>')
        process.exitCode = 1
        return
      }
      const password = await promptHidden('Password: ')
      const confirm = await promptHidden('Confirm password: ')
      if (password !== confirm) {
        console.error('passwords do not match')
        process.exitCode = 1
        return
      }
      try {
        await store.create(nameArg, password)
      } catch (error) {
        console.error(String(error))
        process.exitCode = 1
        return
      }
      console.log(`user ${JSON.stringify(nameArg)} created`)
      return
    }
    case 'list': {
      for (const username of store.list()) console.log(username)
      return
    }
    case 'remove': {
      if (nameArg === undefined) {
        console.error('usage: npm run user remove <name>')
        process.exitCode = 1
        return
      }
      if (!store.remove(nameArg)) {
        console.error(`user ${JSON.stringify(nameArg)} not found`)
        process.exitCode = 1
        return
      }
      console.log(`user ${JSON.stringify(nameArg)} removed`)
      return
    }
    default: {
      console.error('usage: npm run user <add|list|remove>')
      process.exitCode = 1
    }
  }
}

void main()
