// npm run password: makes a new password for the dashboard and the ADMIN_HASH that goes on the server
import { randomInt } from 'node:crypto'
import { hash } from './auth.js'

const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
const password = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('')).join('-')
console.log(`Senha: ${password}\nADMIN_HASH=${await hash(password)}`)
