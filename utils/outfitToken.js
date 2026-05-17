/**
 * outfitToken.js - 装扮口令编解码（对应 C++ EncodeOutfitToken / DecodeOutfitToken）
 */

// XOR 密钥（与 C++ 版本一致）
const XOR_KEY = [0xA3, 0x5B, 0x7E, 0x19, 0xC4, 0x62, 0xD8, 0x3F];

// Base64 编码表
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function xorCrypt(data) {
  for (let i = 0; i < data.length; i++) {
    data[i] ^= XOR_KEY[i % XOR_KEY.length];
  }
}

function base64Encode(data) {
  let result = '';
  let val = 0, valb = -6;
  for (const c of data) {
    val = (val << 8) + c;
    valb += 8;
    while (valb >= 0) {
      result += B64_CHARS[(val >> valb) & 0x3F];
      valb -= 6;
    }
  }
  if (valb > -6) {
    result += B64_CHARS[((val << 8) >> (valb + 8)) & 0x3F];
  }
  while (result.length % 4) result += '=';
  return result;
}

function base64Decode(encoded) {
  const T = new Array(256).fill(-1);
  for (let i = 0; i < 64; i++) T[B64_CHARS.charCodeAt(i)] = i;
  const result = [];
  let val = 0, valb = -8;
  for (const ch of encoded) {
    const c = ch.charCodeAt(0);
    if (T[c] === -1) break;
    val = (val << 6) + T[c];
    valb += 6;
    if (valb >= 0) {
      result.push((val >> valb) & 0xFF);
      valb -= 8;
    }
  }
  return result;
}

/**
 * 编码装扮口令（与 C++ 版本兼容，v2 支持染色数据）
 * @param {number} model - 模型ID
 * @param {number[]} clothes - 服装ID列表
 * @param {Object} [tints] - 染色数据 { clothID: { color: '#RRGGBB', opacity: 0.0~1.0 } }
 */
/**
 * 将标准 Base64 转为 URL 安全格式（+ → -，/ → _，去掉 =）
 */
function toUrlSafeBase64(b64) {
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * 将 URL 安全 Base64 还原为标准格式
 */
function fromUrlSafeBase64(urlSafe) {
  let b64 = urlSafe.replace(/-/g, '+').replace(/_/g, '/');
  // 补齐 = 填充
  while (b64.length % 4) b64 += '=';
  return b64;
}

function encodeOutfitToken(model, clothes, tints) {
  let payload = model + '|';
  payload += clothes.join(',');
  // v2: 附加染色数据段（clothID:RRGGBB:opacity,...）
  if (tints && typeof tints === 'object') {
    const parts = [];
    for (const id in tints) {
      const t = tints[id];
      if (t && t.color && t.opacity > 0) {
        const hex = t.color.replace('#', '');
        const op = Math.round(t.opacity * 100);
        parts.push(id + ':' + hex + ':' + op);
      }
    }
    if (parts.length > 0) {
      payload += '|' + parts.join(',');
    }
  }
  const data = [];
  for (let i = 0; i < payload.length; i++) {
    data.push(payload.charCodeAt(i));
  }
  xorCrypt(data);
  return '#AO' + base64Encode(data);
}

/**
 * 解码装扮口令（兼容 v1 和 v2 格式）
 * v1: model|clothID1,clothID2,...
 * v2: model|clothID1,clothID2,...|clothID:RRGGBB:opacity,...
 * @returns {{ model: number, clothes: number[], tints: Object }|null}
 */
function decodeOutfitToken(token) {
  if (!token || token.length < 4) return null;
  // 兼容两种前缀：#AO（标准口令）和 AO（URL 安全分享口令）
  let b64Raw;
  if (token.substring(0, 3) === '#AO') {
    b64Raw = token.substring(3);
  } else if (token.substring(0, 2) === 'AO') {
    b64Raw = token.substring(2);
  } else {
    return null;
  }
  // 兼容 URL 安全 Base64（- → +，_ → /）
  const b64Part = fromUrlSafeBase64(b64Raw);
  const data = base64Decode(b64Part);
  if (data.length === 0) return null;

  xorCrypt(data);
  const payload = String.fromCharCode(...data);
  const sep = payload.indexOf('|');
  if (sep === -1) return null;

  const model = parseInt(payload.substring(0, sep));
  if (isNaN(model)) return null;

  // 查找第二个 | （染色数据段）
  const rest = payload.substring(sep + 1);
  const sep2 = rest.indexOf('|');

  const clothesPart = sep2 === -1 ? rest : rest.substring(0, sep2);
  const clothes = clothesPart.split(',')
    .filter(s => s.length > 0)
    .map(s => parseInt(s))
    .filter(n => !isNaN(n));

  if (clothes.length === 0) return null;

  // 解析染色数据（v2）
  const tints = {};
  if (sep2 !== -1) {
    const tintPart = rest.substring(sep2 + 1);
    const tintEntries = tintPart.split(',').filter(s => s.length > 0);
    for (const entry of tintEntries) {
      const segs = entry.split(':');
      if (segs.length >= 3) {
        const clothID = parseInt(segs[0]);
        const color = '#' + segs[1];
        const opacity = parseInt(segs[2]) / 100;
        if (!isNaN(clothID) && !isNaN(opacity) && /^#[0-9A-Fa-f]{6}$/.test(color)) {
          tints[clothID] = { color, opacity: Math.min(1, Math.max(0, opacity)) };
        }
      }
    }
  }

  return { model, clothes, tints };
}

/**
 * 生成 URL 安全的分享口令（用于分享链接参数）
 * 将 Base64 中的 +/= 替换为 URL 安全字符
 */
function encodeShareToken(model, clothes, tints) {
  const token = encodeOutfitToken(model, clothes, tints);
  if (!token || token.length < 4) return token;
  // 分享用 token 使用 AO 前缀（不含 #），避免 # 在 URL 中被截断
  // Base64 部分转为 URL 安全格式（+ → -，/ → _，去掉 =）
  return 'AO' + toUrlSafeBase64(token.substring(3));
}

module.exports = {
  encodeOutfitToken,
  decodeOutfitToken,
  encodeShareToken
};
