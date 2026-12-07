import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const [source, destination] = process.argv.slice(2);
const { icon } = await import(pathToFileURL(source));
await writeFile(destination, Buffer.from(icon(192), 'base64'));
