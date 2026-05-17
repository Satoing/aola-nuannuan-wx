/**
 * AMF3 编解码器 - 从 aola-go/amf3/amf3.go 翻译
 * 用于序列化/反序列化游戏协议中的 AMF3 数据
 */

// AMF3 类型常量
const K_UNDEFINED = 0
const K_NULL = 1
const K_FALSE = 2
const K_TRUE = 3
const K_INTEGER = 4
const K_DOUBLE = 5
const K_STRING = 6
const K_ARRAY = 9
const K_OBJECT = 10
const K_BYTEARRAY = 12

// ====================== AMF3 Reader ======================

class AMF3Reader {
  constructor(buffer) {
    // buffer: ArrayBuffer 或 Uint8Array
    if (buffer instanceof ArrayBuffer) {
      this.data = new Uint8Array(buffer)
    } else {
      this.data = buffer
    }
    this.pos = 0
    this.objectTable = []
    this.stringTable = []
    this.traitsTable = []
  }

  readObject() {
    if (this.pos >= this.data.length) return null
    const t = this.readByte()
    return this.readObjectValue(t)
  }

  readByte() {
    return this.data[this.pos++]
  }

  readObjectValue(t) {
    switch (t) {
      case K_UNDEFINED:
      case K_NULL:
        return null
      case K_FALSE:
        return false
      case K_TRUE:
        return true
      case K_INTEGER: {
        const v = this.readUInt29()
        // 符号扩展：AMF3 integer 是 29 位有符号整数
        return (v << 3) >> 3
      }
      case K_DOUBLE:
        return this.readFloat64()
      case K_STRING:
        return this.readString()
      case K_ARRAY:
        return this.readArray()
      case K_OBJECT:
        return this.readScriptObject()
      case K_BYTEARRAY:
        return this.readByteArray()
      default:
        throw new Error(`未知的 AMF3 类型: ${t}`)
    }
  }

  readUInt29() {
    let b = this.readByte() & 0xFF
    if (b < 128) return b
    let value = (b & 0x7F) << 7
    b = this.readByte() & 0xFF
    if (b < 128) return value | b
    value = (value | (b & 0x7F)) << 7
    b = this.readByte() & 0xFF
    if (b < 128) return value | b
    value = (value | (b & 0x7F)) << 8
    b = this.readByte() & 0xFF
    return value | b
  }

  readFloat64() {
    const view = new DataView(this.data.buffer, this.data.byteOffset + this.pos, 8)
    this.pos += 8
    return view.getFloat64(0, false) // big-endian
  }

  readString() {
    const ref = this.readUInt29()
    if ((ref & 0x1) === 0) {
      const idx = ref >> 1
      return this.stringTable[idx]
    }
    const length = ref >> 1
    if (length === 0) return ''
    // 用 TextDecoder 解码 UTF-8
    const bytes = this.data.slice(this.pos, this.pos + length)
    this.pos += length
    const str = utf8Decode(bytes)
    this.stringTable.push(str)
    return str
  }

  readArray() {
    const ref = this.readUInt29()
    if ((ref & 0x1) === 0) {
      return this.objectTable[ref >> 1]
    }
    const length = ref >> 1
    let key = this.readString()
    if (key === '') {
      // 纯数组
      const arr = []
      this.objectTable.push(arr)
      for (let i = 0; i < length; i++) {
        arr.push(this.readObject())
      }
      return arr
    }
    // 关联数组（map）
    const obj = {}
    this.objectTable.push(obj)
    while (key !== '') {
      obj[key] = this.readObject()
      key = this.readString()
    }
    for (let i = 0; i < length; i++) {
      obj[String(i)] = this.readObject()
    }
    return obj
  }

  readScriptObject() {
    const ref = this.readUInt29()
    if ((ref & 0x1) === 0) {
      return this.objectTable[ref >> 1]
    }
    const ti = this.readTraits(ref)
    const obj = {}
    this.objectTable.push(obj)
    if (ti.externalizable) {
      return this.readObject()
    }
    for (const prop of ti.properties) {
      obj[prop] = this.readObject()
    }
    if (ti.dynamic) {
      let name = this.readString()
      while (name !== '') {
        obj[name] = this.readObject()
        name = this.readString()
      }
    }
    return obj
  }

  readTraits(ref) {
    if ((ref & 0x3) === 1) {
      return this.traitsTable[ref >> 2]
    }
    const externalizable = (ref & 0x4) === 4
    const dynamic = (ref & 0x8) === 8
    const count = ref >> 4
    const className = this.readString()
    const ti = { className, dynamic, externalizable, properties: [] }
    this.traitsTable.push(ti)
    for (let i = 0; i < count; i++) {
      ti.properties.push(this.readString())
    }
    return ti
  }

  readByteArray() {
    const ref = this.readUInt29()
    if ((ref & 0x1) === 0) {
      return this.objectTable[ref >> 1]
    }
    const length = ref >> 1
    const ba = this.data.slice(this.pos, this.pos + length)
    this.pos += length
    this.objectTable.push(ba)
    return ba
  }
}

// ====================== AMF3 Writer ======================

class AMF3Writer {
  constructor() {
    this.buf = []
    this.traitsCount = 0
  }

  getBytes() {
    return new Uint8Array(this.buf)
  }

  writeObject(o) {
    if (o === null || o === undefined) {
      this.writeByte(K_NULL)
      return
    }
    if (typeof o === 'string') {
      this.writeByte(K_STRING)
      this.writeStringWithoutType(o)
    } else if (typeof o === 'number') {
      if (Number.isInteger(o) && o >= -268435456 && o <= 268435455) {
        const v = o & 0x1FFFFFFF
        this.writeByte(K_INTEGER)
        this.writeUInt29(v >>> 0)
      } else {
        this.writeByte(K_DOUBLE)
        this.writeFloat64(o)
      }
    } else if (typeof o === 'boolean') {
      this.writeByte(o ? K_TRUE : K_FALSE)
    } else if (Array.isArray(o)) {
      this.writeAMFArray(o)
    } else if (o instanceof Uint8Array || o instanceof ArrayBuffer) {
      const bytes = o instanceof ArrayBuffer ? new Uint8Array(o) : o
      this.writeAMFByteArray(bytes)
    } else if (typeof o === 'object') {
      this.writeMap(o)
    } else {
      this.writeByte(K_NULL)
    }
  }

  writeAMFArray(arr) {
    this.writeByte(K_ARRAY)
    this.writeUInt29((arr.length << 1) | 1)
    this.writeUInt29(1) // 空字符串结束关联部分
    for (const item of arr) {
      this.writeObject(item)
    }
  }

  writeAMFByteArray(ba) {
    this.writeByte(K_BYTEARRAY)
    this.writeUInt29((ba.length << 1) | 0x1)
    for (let i = 0; i < ba.length; i++) {
      this.buf.push(ba[i])
    }
  }

  writeMap(o) {
    this.writeByte(K_OBJECT)
    this.writeUInt29(11) // dynamic, 0 sealed props
    this.traitsCount++
    this.writeStringWithoutType('') // 类名为空
    for (const key of Object.keys(o)) {
      this.writeStringWithoutType(key)
      this.writeObject(o[key])
    }
    this.writeStringWithoutType('') // 结束标记
  }

  writeStringWithoutType(s) {
    if (s.length === 0) {
      this.writeUInt29(1)
      return
    }
    const bytes = utf8Encode(s)
    this.writeUInt29((bytes.length << 1) | 0x1)
    for (let i = 0; i < bytes.length; i++) {
      this.buf.push(bytes[i])
    }
  }

  writeUInt29(ref) {
    ref = ref >>> 0 // 确保无符号
    if (ref < 128) {
      this.writeByte(ref)
    } else if (ref < 16384) {
      this.writeByte((ref >> 7 & 0x7F) | 0x80)
      this.writeByte(ref & 0x7F)
    } else if (ref < 2097152) {
      this.writeByte((ref >> 14 & 0x7F) | 0x80)
      this.writeByte((ref >> 7 & 0x7F) | 0x80)
      this.writeByte(ref & 0x7F)
    } else if (ref < 1073741824) {
      this.writeByte((ref >> 22 & 0x7F) | 0x80)
      this.writeByte((ref >> 15 & 0x7F) | 0x80)
      this.writeByte((ref >> 8 & 0x7F) | 0x80)
      this.writeByte(ref & 0xFF)
    }
  }

  writeByte(b) {
    this.buf.push(b & 0xFF)
  }

  writeFloat64(f) {
    const ab = new ArrayBuffer(8)
    new DataView(ab).setFloat64(0, f, false) // big-endian
    const bytes = new Uint8Array(ab)
    for (let i = 0; i < 8; i++) {
      this.buf.push(bytes[i])
    }
  }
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
      // 代理对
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

module.exports = { AMF3Reader, AMF3Writer }
