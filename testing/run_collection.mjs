import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const directory = path.dirname(fileURLToPath(import.meta.url));
const collection = JSON.parse(
  await readFile(path.join(directory, 'postman/Commerce.postman_collection.json'), 'utf8'),
);
// This bounded replay helper supports only the APIs used by this repository's trusted collection.
// It is not a general Postman/Newman replacement, and node:vm is not an untrusted-code sandbox.
// Secret values remain in process memory. No environment exports or response dumps are written.
const variables = {
  base_url: process.env.COLLECTION_BASE_URL || 'http://127.0.0.1:8000/api/v1',
  allow_mutations: process.env.COLLECTION_ALLOW_MUTATIONS || 'false',
  admin_email: process.env.COLLECTION_ADMIN_EMAIL || '',
  admin_password: process.env.COLLECTION_ADMIN_PASSWORD || '',
  csv_file: path.join(directory, 'postman/sample-questions.csv'),
  include_csv_commit: process.env.COLLECTION_INCLUDE_CSV_COMMIT || 'false',
  include_recovery: 'false',
};
const local = new Map();
const get = (key) => (local.has(key) ? local.get(key) : variables[key]);
function replace(value) {
  return String(value).replace(/\{\{([^{}]+)\}\}/g, (_match, key) =>
    key === '$guid' ? randomUUID() : String(get(key) ?? ''),
  );
}
let assertions = 0,
  requests = 0,
  skipped = 0;
const failures = [];
class SkipRequest extends Error {}
function expect(value, negated = false) {
  const chain = {};
  const check = (condition) => assert.ok(negated ? !condition : condition);
  for (const key of ['to', 'be', 'have', 'that', 'is'])
    Object.defineProperty(chain, key, { get: () => chain });
  Object.defineProperty(chain, 'not', { get: () => expect(value, !negated) });
  Object.defineProperty(chain, 'exist', {
    get: () => {
      check(value !== undefined && value !== null && value !== '');
      return chain;
    },
  });
  Object.defineProperty(chain, 'empty', {
    get: () => {
      check(value?.length === 0);
      return chain;
    },
  });
  chain.eql = (expected) => {
    let equal = true;
    try {
      assert.deepEqual(JSON.parse(JSON.stringify(value)), JSON.parse(JSON.stringify(expected)));
    } catch {
      equal = false;
    }
    check(equal);
    return chain;
  };
  chain.a = chain.an = (type) => {
    check(type === 'array' ? Array.isArray(value) : typeof value === type);
    return chain;
  };
  chain.match = (pattern) => {
    check(pattern.test(value));
    return chain;
  };
  chain.include = (part) => {
    check(value.includes(part));
    return chain;
  };
  return chain;
}
function scripts(events, kind, context) {
  for (const event of events || [])
    if (event.listen === kind)
      vm.runInContext(event.script.exec.join('\n'), context, { timeout: 1000 });
}
for (const folder of collection.item) {
  for (const item of folder.item) {
    const request = item.request;
    let response;
    const pm = {
      variables: { get, set: (key, value) => local.set(key, value), replaceIn: replace },
      request: { method: request.method },
      execution: {
        skipRequest: () => {
          throw new SkipRequest();
        },
      },
      test: (name, operation) => {
        assertions++;
        try {
          operation();
        } catch {
          failures.push(`${item.name}: ${name}`);
        }
      },
      expect,
      response: {
        get code() {
          return response?.status;
        },
        headers: { get: (key) => response.headers.get(key) },
        json: () => JSON.parse(response.text),
        text: () => response.text,
        to: { have: { status: (code) => assert.equal(response.status, code) } },
      },
    };
    const context = vm.createContext({ pm, Date, String, Object, JSON });
    try {
      scripts(collection.event, 'prerequest', context);
      scripts(item.event, 'prerequest', context);
      const headers = Object.fromEntries(
        request.header.map(({ key, value }) => [key, replace(value)]),
      );
      if (request.auth?.type === 'bearer')
        headers.Authorization = `Bearer ${replace(request.auth.bearer[0].value)}`;
      let body;
      if (request.body?.mode === 'raw') {
        body = replace(request.body.raw);
        JSON.parse(body);
      } else if (request.body?.mode === 'formdata') {
        body = new FormData();
        for (const field of request.body.formdata) {
          if (field.type === 'file') {
            const filename = replace(field.src);
            body.append(
              field.key,
              new Blob([await readFile(filename)], { type: 'text/csv' }),
              path.basename(filename),
            );
          } else body.append(field.key, replace(field.value));
        }
      }
      requests++;
      const result = await fetch(replace(request.url), {
        method: request.method,
        headers,
        body,
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
      response = { status: result.status, headers: result.headers, text: await result.text() };
      scripts(collection.event, 'test', context);
      scripts(item.event, 'test', context);
    } catch (error) {
      if (error instanceof SkipRequest) skipped++;
      else failures.push(`${item.name}: ${error.name || 'Error'}`);
    }
  }
}
console.log(
  `Postman collection replay: ${requests} requests, ${assertions} assertions, ${skipped} skipped, ${failures.length} failures.`,
);
for (const failure of failures) console.error(`FAIL: ${failure}`);
if (failures.length || (process.env.COLLECTION_REQUIRE_MUTATIONS === 'true' && requests < 40))
  process.exitCode = 1;
