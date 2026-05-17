/**
 * clothDefine.js - 服装数据结构定义（对应 C++ ClothDefine.h）
 */

// 身体隐藏标志位（对应 BodyHideFlags）
const BodyHideFlags = {
  HIDE_NULL: 0,
  HIDE_LEFT_HAND: 1 << 0,
  HIDE_RIGHT_HAND: 1 << 1,
  HIDE_UP_BODY: 1 << 2,
  HIDE_LEG: 1 << 3,
  HIDE_ALL_BODY: (1 << 0) | (1 << 1) | (1 << 3) | (1 << 2)
};

// 服装分类常量（对应 ClothClassify）
const ClothClassify = {
  CLASSIFY_OLD: 0,
  CLASSIFY_NEW_BOY: 1,
  CLASSIFY_NEW_GIRL: 2,
  CLASSIFY_NEW_ALL: 3,
  CLASSIFY_OLD_BG: 4,
  CLASSIFY_NEW_BG: 5,
  CLASSIFY_ALL: 6,
  CLASSIFY_OLD_AND_BOY: 7,
  CLASSIFY_OLD_AND_GIRL: 8,
  CLASSIFY_NEW_ALL_SPECIAL: 9
};

// 服装品类（对应 ClothCategory）
const ClothCategory = {
  CAT_SUIT: 0,
  CAT_SKIN: 1,
  CAT_HAIR: 2,
  CAT_FACE: 3,
  CAT_HEAD_DECO: 4,
  CAT_TOP: 5,
  CAT_BOTTOM: 6,
  CAT_SHOES: 7,
  CAT_ACCESSORY: 8,
  CAT_WINGS: 9,
  CAT_HANDHELD: 10,
  CAT_BACKGROUND: 11,
  CAT_CURRENT: 12,
  CAT_THEME: 13,    // 配色方案
  CAT_COUNT: 14
};

// 分类显示信息
const CategoryInfos = [
  { name: '套装', pinyin: 'TAO ZHUANG' },
  { name: '底色', pinyin: 'DI SE' },
  { name: '头发', pinyin: 'TOU FA' },
  { name: '面部', pinyin: 'MIAN BU' },
  { name: '头饰', pinyin: 'TOU SHI' },
  { name: '上衣', pinyin: 'SHANG YI' },
  { name: '下装', pinyin: 'XIA ZHUANG' },
  { name: '鞋子', pinyin: 'XIE ZI' },
  { name: '配饰', pinyin: 'PEI SHI' },
  { name: '翅膀', pinyin: 'CHI BANG' },
  { name: '手持', pinyin: 'SHOU CHI' },
  { name: '背景', pinyin: 'BEI JING' },
  { name: '当前', pinyin: 'DANG QIAN' },
  { name: '配色', pinyin: 'PEI SE' }
];

// 分类显示顺序（底色放到背景之前）
const CategoryDisplayOrder = [
  ClothCategory.CAT_CURRENT, ClothCategory.CAT_SUIT, ClothCategory.CAT_HAIR,
  ClothCategory.CAT_FACE, ClothCategory.CAT_HEAD_DECO,
  ClothCategory.CAT_TOP, ClothCategory.CAT_BOTTOM, ClothCategory.CAT_SHOES,
  ClothCategory.CAT_ACCESSORY, ClothCategory.CAT_WINGS, ClothCategory.CAT_HANDHELD,
  ClothCategory.CAT_SKIN, ClothCategory.CAT_BACKGROUND,
  ClothCategory.CAT_THEME
];

// 根据 clothesPos 判断品类（对应 C++ MapPosToCat）
function mapPosToCat(pos) {
  if ([26, 36, 53, 54, 55, 63, 67, 33, 64].includes(pos)) return ClothCategory.CAT_SKIN;
  if ([19, 28, 73].includes(pos)) return ClothCategory.CAT_HAIR;
  if ([24, 25, 21, 74].includes(pos)) return ClothCategory.CAT_FACE;
  if ([17, 76, 18, 75, 10].includes(pos)) return ClothCategory.CAT_HEAD_DECO;
  if ([34, 39, 61, 16, 50, 68, 13, 14].includes(pos)) return ClothCategory.CAT_TOP;
  if ([41, 42, 43, 45, 48, 49, 52, 57].includes(pos)) return ClothCategory.CAT_BOTTOM;
  if ([40, 47, 51, 56].includes(pos)) return ClothCategory.CAT_SHOES;
  if ([22, 30, 20, 29, 23, 31, 71, 32, 72, 35, 38, 44, 58, 46, 70, 69, 15, 60, 62, 66, 27].includes(pos))
    return ClothCategory.CAT_ACCESSORY;
  if ([4, 86, 12, 84, 11, 85].includes(pos)) return ClothCategory.CAT_WINGS;
  if ([37, 77, 59, 83, 65].includes(pos)) return ClothCategory.CAT_HANDHELD;
  if ([91, 88, 89].includes(pos)) return ClothCategory.CAT_BACKGROUND;
  if (pos <= 9 || [78, 81, 82, 87].includes(pos)) return ClothCategory.CAT_WINGS;
  return ClothCategory.CAT_ACCESSORY;
}

function getCategoryInfo(cat) {
  if (cat >= 0 && cat < CategoryInfos.length) return CategoryInfos[cat];
  return { name: '其他', pinyin: 'QI TA' };
}

/**
 * 判断服装是否兼容指定人模
 * @param {number} classify - 服装的 ClothClassify 值
 * @param {number} model - 当前人模（0=旧人模, 1=新男模, 2=新女模）
 * @returns {boolean} 是否兼容
 */
function isClothCompatible(classify, model) {
  switch (classify) {
    case ClothClassify.CLASSIFY_OLD:
      return model === 0;
    case ClothClassify.CLASSIFY_NEW_BOY:
      return model === 1;
    case ClothClassify.CLASSIFY_NEW_GIRL:
      return model === 2;
    case ClothClassify.CLASSIFY_NEW_ALL:
      return model === 1 || model === 2;
    case ClothClassify.CLASSIFY_OLD_BG:
      return model === 0;
    case ClothClassify.CLASSIFY_NEW_BG:
      return model === 1 || model === 2;
    case ClothClassify.CLASSIFY_ALL:
      return true;
    case ClothClassify.CLASSIFY_OLD_AND_BOY:
      return model === 0 || model === 1;
    case ClothClassify.CLASSIFY_OLD_AND_GIRL:
      return model === 0 || model === 2;
    case ClothClassify.CLASSIFY_NEW_ALL_SPECIAL:
      return model === 1 || model === 2;
    default:
      return true; // 未知分类默认兼容
  }
}

module.exports = {
  BodyHideFlags,
  ClothClassify,
  ClothCategory,
  CategoryInfos,
  CategoryDisplayOrder,
  mapPosToCat,
  getCategoryInfo,
  isClothCompatible
};
