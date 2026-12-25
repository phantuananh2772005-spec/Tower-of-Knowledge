// Loaded only by the demo server: the demo shows the app inside a frame on another port, which the
// app's X-Frame-Options: SAMEORIGIN header would block.
const { ServerResponse } = require('node:http');
const setHeader = ServerResponse.prototype.setHeader;
ServerResponse.prototype.setHeader = function (name, value) {
  return String(name).toLowerCase() === 'x-frame-options' ? this : setHeader.call(this, name, value);
};
