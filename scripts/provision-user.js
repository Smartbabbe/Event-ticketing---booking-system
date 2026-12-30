import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { createAuthService } from '../src/services/authService.js';
import { readConfig } from '../src/config.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

function promptHidden(question) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Run this command from an interactive terminal to enter a password safely.');
  }

  return new Promise((resolve, reject) => {
    let password = '';
    const finish = (error) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(password);
    };
    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') {
          finish(new Error('Password entry was cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') {
          if (password.length > 0) {
            password = password.slice(0, -1);
            stdout.write('\b \b');
          }
          continue;
        }
        if (character >= ' ') {
          password += character;
          stdout.write('*');
        }
      }
    };

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function main() {
  const { databasePath, tokenSecret } = readConfig();
  const prompts = createInterface({ input: stdin, output: stdout });
  let email;
  let role;
  try {
    email = (await prompts.question('Email: ')).trim();
    role = (await prompts.question('Role (organizer/staff): ')).trim().toLowerCase();
  } finally {
    prompts.close();
  }

  if (role !== 'organizer' && role !== 'staff') {
    throw new Error('Role must be organizer or staff.');
  }

  const password = await promptHidden('Password (at least 8 characters): ');
  const repository = createSqliteRepository(databasePath);
  try {
    const auth = createAuthService(repository, tokenSecret);
    const { user } = await auth.signup({ email, password, role });
    console.log(`Created ${user.role} account for ${user.email}.`);
  } finally {
    repository.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
