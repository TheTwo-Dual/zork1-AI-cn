import { MAX_MESSAGES, trimMessages } from '../src/message-limit';

const input = Array.from({ length: MAX_MESSAGES + 50 }, (_, index) => index);
const output = trimMessages(input);

if (output.length !== MAX_MESSAGES) {
  throw new Error(`expected ${MAX_MESSAGES} messages, got ${output.length}`);
}
if (output[0] !== 50) {
  throw new Error(`expected first retained message to be 50, got ${output[0]}`);
}
if (trimMessages([1, 2, 3]).length !== 3) {
  throw new Error('short message lists must be preserved');
}

console.log('MESSAGE_LIMIT_OK');
