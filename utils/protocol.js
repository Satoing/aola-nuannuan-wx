/**
 * 游戏协议工具 - 从 aola-go/protocol/protocol.go 和 game/seq.go 翻译
 * 包含：二进制读写、序列号生成、数据加密、消息构建
 */

// ====================== 协议常量 ======================

const UpCmdLogin = 10016
const UpCmdXtReq = 10033

const DownCmdLogKO = 20021
const DownCmdJoinOK = 20019
const DownCmdJoinKO = 20018
const DownCmdKickOut = 20017

// ====================== 二进制写入器 ======================

class BinaryWriter {
  constructor() {
    this.buf = []
  }

  getBytes() {
    return new Uint8Array(this.buf)
  }

  writeByte(b) {
    this.buf.push(b & 0xFF)
  }

  writeInt16(v) {
    this.buf.push((v >> 8) & 0xFF)
    this.buf.push(v & 0xFF)
  }

  writeInt32(v) {
    this.buf.push((v >> 24) & 0xFF)
    this.buf.push((v >> 16) & 0xFF)
    this.buf.push((v >> 8) & 0xFF)
    this.buf.push(v & 0xFF)
  }

  writeUTFString(s) {
    const bytes = utf8Encode(s)
    this.writeInt16(bytes.length)
    for (let i = 0; i < bytes.length; i++) {
      this.buf.push(bytes[i])
    }
  }

  writeRawBytes(data) {
    for (let i = 0; i < data.length; i++) {
      this.buf.push(data[i])
    }
  }
}

// ====================== 二进制读取器 ======================

class BinaryReader {
  constructor(data) {
    this.data = data instanceof Uint8Array ? data : new Uint8Array(data)
    this.pos = 0
  }

  remaining() {
    return this.data.length - this.pos
  }

  readByte() {
    return this.data[this.pos++]
  }

  readInt16() {
    const v = (this.data[this.pos] << 8) | this.data[this.pos + 1]
    this.pos += 2
    // 符号扩展
    return v > 32767 ? v - 65536 : v
  }

  readInt32() {
    const v = (this.data[this.pos] << 24) | (this.data[this.pos + 1] << 16) |
              (this.data[this.pos + 2] << 8) | this.data[this.pos + 3]
    this.pos += 4
    return v
  }

  readUTFString() {
    const length = this.readInt16()
    if (length <= 0) return ''
    const bytes = this.data.slice(this.pos, this.pos + length)
    this.pos += length
    return utf8Decode(bytes)
  }

  readRemainingBytes() {
    const remaining = this.data.slice(this.pos)
    this.pos = this.data.length
    return remaining
  }
}

// ====================== 消息序列号 (MsgSeq) ======================

class MsgSeq {
  constructor(sessionId) {
    this.num1 = 7
    this.num2 = 991
    this.num3 = 569
    this.num4 = 911
    this.isFirstTime = true
    this.hasHashed = false
    this.sessionId = sessionId
    this.hashSessionId = 0
  }

  next(now, userId) {
    if (now === 0 && this.isFirstTime) {
      this.isFirstTime = false
      return 79
    }
    if (!this.hasHashed) {
      this.hasHashed = true
      this.hashSessionId = hashString(this.sessionId)
    }
    // JS 中 number 是 64 位浮点数，不会溢出
    let next64 = now * this.num1 + userId % this.num2 + this.hashSessionId % this.num3
    if (next64 >= 2147483647) {
      return (next64 % 1047483647) + this.num4
    }
    return next64
  }
}

function hashString(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (31 * h + s.charCodeAt(i)) | 0 // |0 模拟 int32 溢出
  }
  return h
}

// ====================== 扩展消息序列号 (ExtSeq) ======================

class ExtSeq {
  constructor() {
    this.seqMap = {}
  }

  getMyNextSeq(now, userId) {
    let result
    if (now === 0) {
      result = 18
    } else {
      const real = (now & 0x1FFFFFFC) >> 2
      const next = real * 2 + userId % 108
      if (next < 123216728) {
        result = next
      } else {
        result = 204
      }
    }
    const tmp0 = Math.floor(Math.random() * 65535)
    const tmp1 = Math.floor(Math.random() * 65535)
    const tmp2 = Math.floor(Math.random() * 65535) % 4
    // JS 位运算自动截断为 32 位有符号整数
    const tmp = (tmp0 << 17) + (tmp1 << 2) + tmp2
    result = (tmp & (~0x1FFFFFFC)) | (result << 2)
    return result | 0 // 确保 int32
  }

  nextSeq(extId, userId) {
    const input = this.seqMap[extId] || 0
    const result = this.getMyNextSeq(input, userId)
    this.seqMap[extId] = result
    return result
  }
}

// ====================== 数据加密 ======================

function encryptByteArray(key, data) {
  const k = (key & 0x1FFFFFFC) >> 2
  const decryptKey = [
    (k >> 22) & 0xFF,
    (k >> 18) & 0xFF,
    (k >> 9) & 0xFF,
    (k >> 2) & 0xFF
  ]
  for (let i = 0; i < data.length; i++) {
    data[i] = data[i] ^ decryptKey[i % 4]
  }
  for (let j = 0; j < Math.floor(data.length / 4); j++) {
    const idx = j * 4 + (j & 1)
    if (idx + 2 < data.length) {
      const tmp = data[idx]
      data[idx] = data[idx + 2]
      data[idx + 2] = tmp
    }
  }
}

// ====================== 构建登录消息 ======================

function buildLoginMessage(zone, name, pass) {
  const w = new BinaryWriter()
  w.writeByte(0) // 消息类型：0=系统消息
  w.writeInt16(UpCmdLogin)
  w.writeInt32(-1) // roomId
  w.writeUTFString(zone)
  w.writeUTFString(name)
  w.writeUTFString(pass)
  return w.getBytes()
}

// ====================== UTF-8 工具 ======================

function utf8Encode(str) {
  const arr = []
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i)
    if (c < 0x80) {
      arr.push(c)
    } else if (c < 0x800) {
      arr.push(0xC0 | (c >> 6))
      arr.push(0x80 | (c & 0x3F))
    } else if (c >= 0xD800 && c <= 0xDBFF) {
      const hi = c
      const lo = str.charCodeAt(++i)
      c = 0x10000 + ((hi - 0xD800) << 10) + (lo - 0xDC00)
      arr.push(0xF0 | (c >> 18))
      arr.push(0x80 | ((c >> 12) & 0x3F))
      arr.push(0x80 | ((c >> 6) & 0x3F))
      arr.push(0x80 | (c & 0x3F))
    } else {
      arr.push(0xE0 | (c >> 12))
      arr.push(0x80 | ((c >> 6) & 0x3F))
      arr.push(0x80 | (c & 0x3F))
    }
  }
  return new Uint8Array(arr)
}

function utf8Decode(bytes) {
  let str = ''
  let i = 0
  while (i < bytes.length) {
    const b = bytes[i]
    if (b < 0x80) {
      str += String.fromCharCode(b)
      i++
    } else if ((b & 0xE0) === 0xC0) {
      str += String.fromCharCode(((b & 0x1F) << 6) | (bytes[i + 1] & 0x3F))
      i += 2
    } else if ((b & 0xF0) === 0xE0) {
      str += String.fromCharCode(((b & 0x0F) << 12) | ((bytes[i + 1] & 0x3F) << 6) | (bytes[i + 2] & 0x3F))
      i += 3
    } else if ((b & 0xF8) === 0xF0) {
      const cp = ((b & 0x07) << 18) | ((bytes[i + 1] & 0x3F) << 12) | ((bytes[i + 2] & 0x3F) << 6) | (bytes[i + 3] & 0x3F)
      str += String.fromCodePoint(cp)
      i += 4
    } else {
      i++
    }
  }
  return str
}

// ====================== MD5 ======================

function md5(string) {
  function md5cycle(x, k) {
    let a = x[0], b = x[1], c = x[2], d = x[3]
    a = ff(a, b, c, d, k[0], 7, -680876936)
    d = ff(d, a, b, c, k[1], 12, -389564586)
    c = ff(c, d, a, b, k[2], 17, 606105819)
    b = ff(b, c, d, a, k[3], 22, -1044525330)
    a = ff(a, b, c, d, k[4], 7, -176418897)
    d = ff(d, a, b, c, k[5], 12, 1200080426)
    c = ff(c, d, a, b, k[6], 17, -1473231341)
    b = ff(b, c, d, a, k[7], 22, -45705983)
    a = ff(a, b, c, d, k[8], 7, 1770035416)
    d = ff(d, a, b, c, k[9], 12, -1958414417)
    c = ff(c, d, a, b, k[10], 17, -42063)
    b = ff(b, c, d, a, k[11], 22, -1990404162)
    a = ff(a, b, c, d, k[12], 7, 1804603682)
    d = ff(d, a, b, c, k[13], 12, -40341101)
    c = ff(c, d, a, b, k[14], 17, -1502002290)
    b = ff(b, c, d, a, k[15], 22, 1236535329)
    a = gg(a, b, c, d, k[1], 5, -165796510)
    d = gg(d, a, b, c, k[6], 9, -1069501632)
    c = gg(c, d, a, b, k[11], 14, 643717713)
    b = gg(b, c, d, a, k[0], 20, -373897302)
    a = gg(a, b, c, d, k[5], 5, -701558691)
    d = gg(d, a, b, c, k[10], 9, 38016083)
    c = gg(c, d, a, b, k[15], 14, -660478335)
    b = gg(b, c, d, a, k[4], 20, -405537848)
    a = gg(a, b, c, d, k[9], 5, 568446438)
    d = gg(d, a, b, c, k[14], 9, -1019803690)
    c = gg(c, d, a, b, k[3], 14, -187363961)
    b = gg(b, c, d, a, k[8], 20, 1163531501)
    a = gg(a, b, c, d, k[13], 5, -1444681467)
    d = gg(d, a, b, c, k[2], 9, -51403784)
    c = gg(c, d, a, b, k[7], 14, 1735328473)
    b = gg(b, c, d, a, k[12], 20, -1926607734)
    a = hh(a, b, c, d, k[5], 4, -378558)
    d = hh(d, a, b, c, k[8], 11, -2022574463)
    c = hh(c, d, a, b, k[11], 16, 1839030562)
    b = hh(b, c, d, a, k[14], 23, -35309556)
    a = hh(a, b, c, d, k[1], 4, -1530992060)
    d = hh(d, a, b, c, k[4], 11, 1272893353)
    c = hh(c, d, a, b, k[7], 16, -155497632)
    b = hh(b, c, d, a, k[10], 23, -1094730640)
    a = hh(a, b, c, d, k[13], 4, 681279174)
    d = hh(d, a, b, c, k[0], 11, -358537222)
    c = hh(c, d, a, b, k[3], 16, -722521979)
    b = hh(b, c, d, a, k[6], 23, 76029189)
    a = hh(a, b, c, d, k[9], 4, -640364487)
    d = hh(d, a, b, c, k[12], 11, -421815835)
    c = hh(c, d, a, b, k[15], 16, 530742520)
    b = hh(b, c, d, a, k[2], 23, -995338651)
    a = ii(a, b, c, d, k[0], 6, -198630844)
    d = ii(d, a, b, c, k[7], 10, 1126891415)
    c = ii(c, d, a, b, k[14], 15, -1416354905)
    b = ii(b, c, d, a, k[5], 21, -57434055)
    a = ii(a, b, c, d, k[12], 6, 1700485571)
    d = ii(d, a, b, c, k[3], 10, -1894986606)
    c = ii(c, d, a, b, k[10], 15, -1051523)
    b = ii(b, c, d, a, k[1], 21, -2054922799)
    a = ii(a, b, c, d, k[8], 6, 1873313359)
    d = ii(d, a, b, c, k[15], 10, -30611744)
    c = ii(c, d, a, b, k[6], 15, -1560198380)
    b = ii(b, c, d, a, k[13], 21, 1309151649)
    a = ii(a, b, c, d, k[4], 6, -145523070)
    d = ii(d, a, b, c, k[11], 10, -1120210379)
    c = ii(c, d, a, b, k[2], 15, 718787259)
    b = ii(b, c, d, a, k[9], 21, -343485551)
    x[0] = add32(a, x[0])
    x[1] = add32(b, x[1])
    x[2] = add32(c, x[2])
    x[3] = add32(d, x[3])
  }
  function cmn(q, a, b, x, s, t) {
    a = add32(add32(a, q), add32(x, t))
    return add32((a << s) | (a >>> (32 - s)), b)
  }
  function ff(a, b, c, d, x, s, t) { return cmn((b & c) | ((~b) & d), a, b, x, s, t) }
  function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & (~d)), a, b, x, s, t) }
  function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t) }
  function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | (~d)), a, b, x, s, t) }
  function md51(s) {
    let n = s.length, state = [1732584193, -271733879, -1732584194, 271733878], i
    for (i = 64; i <= n; i += 64) {
      md5cycle(state, md5blk(s.substring(i - 64, i)))
    }
    s = s.substring(i - 64)
    const tail = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    for (i = 0; i < s.length; i++) {
      tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3)
    }
    tail[i >> 2] |= 0x80 << ((i % 4) << 3)
    if (i > 55) {
      md5cycle(state, tail)
      for (i = 0; i < 16; i++) tail[i] = 0
    }
    tail[14] = n * 8
    md5cycle(state, tail)
    return state
  }
  function md5blk(s) {
    const md5blks = []
    for (let i = 0; i < 64; i += 4) {
      md5blks[i >> 2] = s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) + (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24)
    }
    return md5blks
  }
  const hex_chr = '0123456789abcdef'.split('')
  function rhex(n) {
    let s = ''
    for (let j = 0; j < 4; j++) {
      s += hex_chr[(n >> (j * 8 + 4)) & 0x0F] + hex_chr[(n >> (j * 8)) & 0x0F]
    }
    return s
  }
  function add32(a, b) { return (a + b) & 0xFFFFFFFF }
  function hex(x) { return x.map(rhex).join('') }
  return hex(md51(string))
}

module.exports = {
  BinaryWriter,
  BinaryReader,
  MsgSeq,
  ExtSeq,
  encryptByteArray,
  buildLoginMessage,
  md5,
  UpCmdLogin,
  UpCmdXtReq,
  DownCmdLogKO,
  DownCmdJoinOK,
  DownCmdJoinKO,
  DownCmdKickOut
}
