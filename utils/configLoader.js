/**
 * configLoader.js - 配置加载器（对应 C++ ConfigLoader.cpp）
 */
const { ClothClassify } = require('./clothDefine');

const BASE_URL = 'https://aola.100bt.com/h5/';

// 全局数据
let g_clothData = {};        // clothID -> Cloth
let g_clothAffectBody = {};  // clothID -> hideFlags
let g_suitData = {};         // suitId -> ClothesSuit
let g_petNameMap = {};       // raceId -> 亚比名称
let g_petNameReverseMap = {}; // 亚比名称 -> raceId（反向映射）

/**
 * 从网络下载JSON文本
 */
function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: 'GET',
      dataType: 'text',
      responseType: 'text',
      timeout: 30000,
      success(res) {
        if (res.statusCode === 200) {
          try {
            const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
            resolve(data);
          } catch (e) {
            reject(new Error('JSON解析失败: ' + e.message));
          }
        } else {
          reject(new Error('HTTP ' + res.statusCode));
        }
      },
      fail(err) {
        reject(err);
      }
    });
  });
}

/**
 * 解析配置数据
 */
function parseClothConfig(clothJson, partJson) {
  const clothData = clothJson.data;
  const partData = partJson.data;

  for (const key in clothData) {
    try {
      const val = clothData[key];
      if (!Array.isArray(val) || val.length < 12) continue;

      const cloth = {
        clothID: val[0],
        clothName: val[1],
        clothType: val[8],
        classify: val[10],
        clothVal: val[11],
        fileName: '',
        clothParts: []
      };

      if (partData[key]) {
        const pd = partData[key];
        cloth.fileName = pd[1];

        for (const part of pd[0]) {
          const rawFileName = part[0];
          let forHide = false;
          let clothPartFileName = rawFileName;
          if (rawFileName && rawFileName.endsWith('_')) {
            forHide = true;
            clothPartFileName = rawFileName.slice(0, -1);
          }
          cloth.clothParts.push({
            clothPartFileName,
            clothesPos: part[1],
            forHide
          });
        }
        g_clothData[cloth.clothID] = cloth;
      }
    } catch (e) {
      continue;
    }
  }

  console.log('已加载', Object.keys(g_clothData).length, '件服装配置');

  // 加载 CLOTHES_AFFECT_BODY
  if (clothJson.CLOTHES_AFFECT_BODY) {
    for (const key in clothJson.CLOTHES_AFFECT_BODY) {
      try {
        const val = clothJson.CLOTHES_AFFECT_BODY[key];
        if (!Array.isArray(val) || val.length < 2) continue;
        g_clothAffectBody[val[0]] = val[1];
      } catch (e) { continue; }
    }
    console.log('已加载', Object.keys(g_clothAffectBody).length, '条身体影响配置');
  }

  // 加载套装数据
  if (clothJson.suit) {
    for (const key in clothJson.suit) {
      try {
        const val = clothJson.suit[key];
        if (!Array.isArray(val) || val.length < 3) continue;
        g_suitData[val[0]] = {
          suitId: val[0],
          suitName: val[1],
          clothesList: Array.isArray(val[2]) ? val[2] : []
        };
      } catch (e) { continue; }
    }
    console.log('已加载', Object.keys(g_suitData).length, '个套装配置');
  }

  return true;
}

/**
 * 从网络加载配置
 */
async function loadConfigFromNetwork() {
  const changeJsonUrl = BASE_URL + 'data/change.json';
  const partUrl = BASE_URL + 'data/clothespartdata.json';

  console.log('[网络] 正在下载配置...');

  try {
    const [changeJson, partJson] = await Promise.all([
      httpGetJson(changeJsonUrl),
      httpGetJson(partUrl)
    ]);

    const clothJson = changeJson['clothesdata.json'];
    if (!clothJson) {
      throw new Error('change.json 中未找到 clothesdata.json');
    }

    // 解析亚比名称映射
    const petDictJson = changeJson['petdictionarydata.json'];
    if (petDictJson && petDictJson.data) {
      parsePetNameMap(petDictJson.data);
    }

    return parseClothConfig(clothJson, partJson);
  } catch (e) {
    console.error('[网络] 加载配置失败:', e);
    return false;
  }
}

/**
 * 获取 model 后缀（对应 C++ GetModelSuffix）
 */
function getModelSuffix(classify, model) {
  const needModelSuffix = new Set([
    ClothClassify.CLASSIFY_ALL, ClothClassify.CLASSIFY_OLD_AND_BOY,
    ClothClassify.CLASSIFY_OLD_AND_GIRL, ClothClassify.CLASSIFY_NEW_ALL_SPECIAL
  ]);
  const forceModel0 = new Set([
    ClothClassify.CLASSIFY_OLD_BG, ClothClassify.CLASSIFY_NEW_BG,
    ClothClassify.CLASSIFY_NEW_ALL
  ]);

  if (classify === ClothClassify.CLASSIFY_NEW_BOY) return '1';
  if (classify === ClothClassify.CLASSIFY_NEW_GIRL) return '2';
  if (forceModel0.has(classify)) return '0';
  if (needModelSuffix.has(classify)) return String(model);
  return '0';
}

/**
 * 获取部件 PNG URL
 */
function getPngURL(cloth, part, model) {
  const suffix = getModelSuffix(cloth.classify, model);
  const dirName = cloth.fileName + '_' + suffix;
  return BASE_URL + 'clothes/clothespart/' + dirName + '/' + part.clothPartFileName + '_1.png';
}

/**
 * 获取部件坐标 JSON URL
 */
function getJsonURL(cloth, part, model) {
  const suffix = getModelSuffix(cloth.classify, model);
  const dirName = cloth.fileName + '_' + suffix;
  return BASE_URL + 'clothes/clothespart/' + dirName + '/' + part.clothPartFileName + '_config.json';
}

/**
 * 获取缩略图 URL
 */
function getThumbURL(clothID) {
  const idStr = String(clothID).padStart(5, '0');
  return BASE_URL + 'clothes/icon/a0' + idStr + '.png';
}

/**
 * 解析亚比名称映射
 * petdictionarydata.json 中 data 格式: raceId -> [raceId, 名称, ...]
 */
function parsePetNameMap(data) {
  for (const key in data) {
    try {
      const val = data[key];
      if (!Array.isArray(val) || val.length < 2) continue;
      const raceId = parseInt(val[0]) || parseInt(key);
      const name = val[1];
      if (raceId && name) {
        g_petNameMap[raceId] = name;
        g_petNameReverseMap[name] = raceId;
      }
    } catch (e) { continue; }
  }
  console.log('已加载', Object.keys(g_petNameMap).length, '条亚比名称映射');
}

/**
 * 根据 raceId 获取亚比名称
 */
function getPetName(raceId) {
  return g_petNameMap[raceId] || '';
}

/**
 * 根据亚比名称反查 raceId
 * 支持精确匹配和模糊匹配（名称可能带皮肤前缀/后缀）
 */
function getRaceIdByName(name) {
  if (!name) return 0;
  // 精确匹配
  if (g_petNameReverseMap[name]) return g_petNameReverseMap[name];
  // 模糊匹配：遍历所有名称，查找包含关系
  for (const [petName, raceId] of Object.entries(g_petNameReverseMap)) {
    if (name.includes(petName) || petName.includes(name)) {
      return raceId;
    }
  }
  return 0;
}

/**
 * 根据 raceId 获取亚比头像 URL
 * 参考 aola-h5 的 PetIconConfig / PetIconLoaderFactory 逻辑：
 * - viewId = raceId % 10000
 * - 无背景(bgType=1)时，raceId >= 3923 用新版大图
 * - 其他用旧版半身像
 */
function getPetIconURL(raceId) {
  if (!raceId) return '';
  const viewId = raceId % 10000;
  // 新版亚比（无背景，bgType=1）：raceId >= 3923
  if (viewId >= 3923) {
    // 新版小图（250px 规格，sizeId=0）
    return BASE_URL + 'peticon/newlarge/type1/peticon' + viewId + '/peticon' + viewId + '_0.png';
  }
  // 旧版亚比：半身像（160x192）
  return BASE_URL + 'peticon/fight/peticon' + viewId + '.png';
}

function getClothData() { return g_clothData; }
function getClothAffectBody() { return g_clothAffectBody; }
function getSuitData() { return g_suitData; }
function getPetNameMap() { return g_petNameMap; }

module.exports = {
  BASE_URL,
  loadConfigFromNetwork,
  getModelSuffix,
  getPngURL,
  getJsonURL,
  getThumbURL,
  getClothData,
  getClothAffectBody,
  getSuitData,
  getPetName,
  getPetNameMap,
  getRaceIdByName,
  getPetIconURL
};
