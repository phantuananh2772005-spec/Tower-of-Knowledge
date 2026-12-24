// What a visitor may read about an error. Rule messages written for the page pass through; raw database,
// network and programming errors are logged here and replaced, so no SQL or server detail reaches the page.
const FALLBACK = 'Hệ thống chưa xử lý được yêu cầu này. Vui lòng thử lại sau.';

function isInternal(error) {
  return Boolean(error.severity) // PostgreSQL server errors
    || (typeof error.code === 'string' && /^(?:E[A-Z]{3,}|ERR_|[0-9A-Z]{5}$)/.test(error.code))
    || error instanceof TypeError || error instanceof RangeError || error instanceof ReferenceError
    || error instanceof SyntaxError || error instanceof AggregateError
    || /connection terminated|timeout exceeded|client has encountered/i.test(error.message);
}

function publicMessage(error) {
  if (!(error instanceof Error)) return FALLBACK;
  if (!isInternal(error) && error.message) return error.message;
  console.error('[INTERNAL]', error);
  return FALLBACK;
}

module.exports = { publicMessage };
