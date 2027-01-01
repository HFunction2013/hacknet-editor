/* Hacknet Editor - core/dec.js
 * Hacknet ".dec" file encryption (FileEncrypter.cs in the game).
 *
 * Format:
 *   #DEC_ENC::<enc(header)>::<enc(ip)>::<enc("ENCODED", hash(pass))>[::<enc(ext)>]
 *   <enc(content, hash(pass))>
 *
 * Every character becomes: charCode * 1822 + 32767 + passcode (ushort).
 * The passcode is the low 16 bits of .NET Framework's String.GetHashCode.
 * Because only 16 bits of the hash matter, the passcode can be recovered
 * directly from the encoded "ENCODED" marker - no password needed to decrypt.
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});

  var MARKER = '#DEC_ENC::';
  var BASE = 1822;
  var OFFSET = 32767;

  function i32(x) { return x | 0; }

  /* .NET Framework (x86/x64, non-randomised) String.GetHashCode. */
  function dotnetHash(str) {
    var h1 = i32((5381 << 16) + 5381);
    var h2 = h1;
    var len = str.length;
    var i = 0;
    var n = len;
    var M = Math.imul;
    while (n > 2) {
      var c0 = (str.charCodeAt(i) | ((i + 1 < len ? str.charCodeAt(i + 1) : 0) << 16)) | 0;
      var c1 = ((i + 2 < len ? str.charCodeAt(i + 2) : 0) | ((i + 3 < len ? str.charCodeAt(i + 3) : 0) << 16)) | 0;
      h1 = i32(i32(i32((h1 << 5) + h1) + (h1 >> 27)) ^ c0);
      h2 = i32(i32(i32((h2 << 5) + h2) + (h2 >> 27)) ^ c1);
      i += 4; n -= 4;
    }
    if (n > 0) {
      var c = (str.charCodeAt(i) | ((i + 1 < len ? str.charCodeAt(i + 1) : 0) << 16)) | 0;
      h1 = i32(i32(i32((h1 << 5) + h1) + (h1 >> 27)) ^ c);
    }
    return i32(h1 + M(h2, 1566083941));
  }

  /* C# (ushort)int cast: keep the low 16 bits. */
  function passcodeOf(pass) { return dotnetHash(String(pass == null ? '' : pass)) & 0xFFFF; }

  function encodeField(text, passcode) {
    var parts = [];
    for (var i = 0; i < text.length; i++) parts.push(text.charCodeAt(i) * BASE + OFFSET + passcode);
    return parts.join(' ');
  }

  function decodeField(field, passcode) {
    var nums = String(field || '').split(/\s+/).filter(Boolean);
    var out = '';
    for (var i = 0; i < nums.length; i++) {
      var code = (parseInt(nums[i], 10) - OFFSET - passcode) / BASE;
      out += String.fromCharCode(((code % 65536) + 65536) % 65536);
    }
    return out;
  }

  function splitBlob(text) {
    var clean = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
    var idx = clean.search(/\r?\n/);
    var head = idx < 0 ? clean : clean.slice(0, idx);
    var body = idx < 0 ? '' : clean.slice(idx).replace(/^[\r\n]+/, '');
    return { head: head, body: body };
  }

  function isDec(text) { return String(text || '').trim().startsWith(MARKER); }

  /* Pull the 16-bit passcode straight out of the "ENCODED" marker field. */
  function extractPasscode(text) {
    var parts = splitBlob(text);
    if (parts.head.indexOf(MARKER) !== 0) return null;
    var fields = parts.head.slice(MARKER.length).split('::');
    if (fields.length < 3) return null;
    var first = parseInt(String(fields[2]).trim().split(/\s+/)[0], 10);
    if (isNaN(first)) return null;
    var p = first - OFFSET - BASE * 69; // 'E' = 69
    return ((p % 65536) + 65536) % 65536;
  }

  /* Decrypt with a passcode directly (always works if the blob is valid). */
  function decryptWithPasscode(text, passcode) {
    var parts = splitBlob(text);
    if (parts.head.indexOf(MARKER) !== 0) throw new Error('Not a Hacknet DEC file (#DEC_ENC:: prefix missing)');
    var fields = parts.head.slice(MARKER.length).split('::');
    if (fields.length < 3) throw new Error('Malformed DEC header');
    var empty = passcodeOf('');
    var marker = decodeField(fields[2], passcode);
    var res = {
      header: decodeField(fields[0], empty),
      ip: decodeField(fields[1], empty),
      extension: fields.length > 3 ? decodeField(fields[3], empty) : null,
      encoded: marker === 'ENCODED',
      marker: marker,
      content: '',
      passcode: passcode,
      pass: null
    };
    res.content = res.encoded ? decodeField(parts.body, passcode) : '';
    return res;
  }

  /* Decrypt with a password; returns {ok:false, reason} when the password is wrong. */
  function decrypt(text, pass) {
    var passcode = passcodeOf(pass);
    var res = decryptWithPasscode(text, passcode);
    if (res.marker !== 'ENCODED') {
      return { ok: false, reason: 'Wrong password (marker decoded to "' + res.marker + '")', passcode: passcode };
    }
    res.ok = true;
    res.pass = pass;
    return res;
  }

  /* Decrypt without knowing the password. */
  function decryptAuto(text) {
    var p = extractPasscode(text);
    if (p === null) throw new Error('Malformed DEC header: cannot locate the passcode');
    var res = decryptWithPasscode(text, p);
    if (res.marker !== 'ENCODED') throw new Error('Corrupt DEC file: marker is "' + res.marker + '"');
    res.ok = true;
    return res;
  }

  /* Build a DEC blob exactly like FileEncrypter.EncryptString. */
  function encrypt(content, opts) {
    opts = opts || {};
    var pass = opts.pass || '';
    var hp = passcodeOf(pass);
    var empty = passcodeOf('');
    var head = MARKER + encodeField(opts.header || '', empty) + '::' + encodeField(opts.ip || '', empty) +
      '::' + encodeField('ENCODED', hp);
    if (opts.extension) head += '::' + encodeField(opts.extension, empty);
    return head + '\r\n' + encodeField(content || '', hp);
  }

  /* Given a recovered passcode, find which candidate passwords produce it. */
  function recoverPasswords(passcode, candidates) {
    var hits = [];
    (candidates || []).forEach(function (p) {
      if (passcodeOf(p) === passcode && hits.indexOf(p) < 0) hits.push(p);
    });
    return hits;
  }

  /* Recover the password of a DEC blob from a candidate list (e.g. save accounts). */
  function recoverPassword(text, candidates) {
    var p = extractPasscode(text);
    if (p === null) return [];
    return recoverPasswords(p, candidates);
  }

  /* Heuristic used by tests / UI: printable text ratio of a decrypted body. */
  function printableRatio(s) {
    if (!s) return 0;
    var good = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if ((c >= 32 && c < 127) || c === 10 || c === 13 || c === 9 || c > 160) good++;
    }
    return good / s.length;
  }

  NS.dec = {
    MARKER: MARKER,
    dotnetHash: dotnetHash,
    passcodeOf: passcodeOf,
    encodeField: encodeField,
    decodeField: decodeField,
    isDec: isDec,
    extractPasscode: extractPasscode,
    decryptWithPasscode: decryptWithPasscode,
    decrypt: decrypt,
    decryptAuto: decryptAuto,
    encrypt: encrypt,
    recoverPasswords: recoverPasswords,
    recoverPassword: recoverPassword,
    printableRatio: printableRatio
  };
})();
