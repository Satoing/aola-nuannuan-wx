/**
 * pages/index/index.js - 奥拉暖暖换装主页面逻辑
 */
const configLoader = require('../../utils/configLoader');
const { ClothCategory, CategoryDisplayOrder, getCategoryInfo, mapPosToCat, isClothCompatible } = require('../../utils/clothDefine');
const { AvatarRenderer } = require('../../utils/avatarRenderer');
const { encodeOutfitToken, decodeOutfitToken, encodeShareToken } = require('../../utils/outfitToken');

const { THEME_SCHEMES, STORAGE_KEY_THEME } = require('../../utils/themes');

// 存储键名
const STORAGE_KEY_OUTFITS = 'aola_outfits';
const STORAGE_KEY_LAST_OUTFIT = 'aola_last_outfit';



// 调色板预设颜色
const TINT_PALETTE = [
  '#FF0000', '#FF4500', '#FF8C00', '#FFD700', '#FFFF00',
  '#7CFC00', '#00FA9A', '#00CED1', '#1E90FF', '#4169E1',
  '#8A2BE2', '#FF00FF', '#FF69B4', '#DC143C', '#8B0000',
  '#FF6347', '#FFA07A', '#F0E68C', '#98FB98', '#AFEEEE',
  '#87CEEB', '#DDA0DD', '#FFC0CB', '#D2B48C', '#808080',
  '#FFFFFF', '#000000', '#C0C0C0', '#F5F5DC', '#FFFAF0'
];

// 通过 clothesPos 获取简略分类名
function getPartCatLabel(pos) {
  if ([26, 36, 53, 54, 55, 63, 67, 33, 64].includes(pos)) return '肤';
  if ([19, 28, 73].includes(pos)) return '发';
  if ([24, 25, 21, 74].includes(pos)) return '脸';
  if ([17, 76, 18, 75, 10].includes(pos)) return '饰';
  if ([34, 39, 61, 16, 50, 68, 13, 14].includes(pos)) return '衣';
  if ([41, 42, 43, 45, 48, 49, 52, 57].includes(pos)) return '裤';
  if ([40, 47, 51, 56].includes(pos)) return '鞋';
  if ([22, 30, 20, 29, 23, 31, 71, 32, 72, 35, 38, 44, 58, 46, 70, 69, 15, 60, 62, 66, 27].includes(pos)) return '饰';
  if ([4, 86, 12, 84, 11, 85].includes(pos)) return '翼';
  if ([37, 77, 59, 83, 65].includes(pos)) return '持';
  if ([91, 88, 89].includes(pos)) return '景';
  return '件';
}

Page({
  data: {
    configLoading: true,
    partsLoading: false,
    model: 0,
    currentCategory: ClothCategory.CAT_SUIT,
    searchText: '',
    fashionValue: 0,
    categoryList: [],
    filteredItems: [],
    filteredSuits: [],
    currentWornItems: [],
    scrollTop: 0,
    canvasWidth: 300,
    canvasHeight: 400,
    screenshotWidth: 1,
    screenshotHeight: 1,
    // 弹窗
    dialogVisible: false,
    dialogMode: '', // 'save' | 'saveResult' | 'load'
    dialogTitle: '',
    savedToken: '',
    loadInput: '',
    saveNameInput: '',
    savedOutfits: [],
    outfitSelectedIdx: -1,
    outfitMenuIdx: -1,
    // Toast
    toastText: '',
    toastVisible: false,
    rightPanelVisible: true,
    fullscreen: false,
    // 配色方案
    themeSchemes: THEME_SCHEMES,
    currentThemeId: 'default',
    themeColors: THEME_SCHEMES[0].colors,
    // 全屏部件调色
    tintDrawerOpen: false,       // 折叠栏是否展开
    tintParts: [],               // 当前可染色的服装列表 [{clothID, clothName, thumbUrl, hasOverlay, ...}]
    tintSelectedClothID: -1,     // 当前选中的服装 clothID
    tintPickerVisible: false,    // 调色板是否显示
    tintCurrentColor: '#FF0000', // 当前选中颜色
    tintCurrentOpacity: 50,      // 当前透明度百分比 0~100
    tintSelectedLabel: '',       // 当前选中服装的名称
    tintPalette: TINT_PALETTE,
    toggleBtnTop: 0,
    viewScale: 1.0,
    viewOffsetX: 0,
    viewOffsetY: 0,
    // 手势状态
    _touchStartX: 0,
    _touchStartY: 0,
    _swiping: false,
    _pinching: false,
    _pinchStartDist: 0,
    _pinchStartScale: 1.0,
    _longPressing: false,
    _longPressTimer: null,
    _dragStartX: 0,
    _dragStartY: 0,
    _dragStartOffsetX: 0,
    _dragStartOffsetY: 0
  },

  // 非响应式状态
  avatar: null,
  defaultClothes: [],
  _lastTapIdx: -1,
  _lastTapTime: 0,
  categoryItems: {},  // catId -> [ClothItem]
  suitItems: [],      // [SuitItem]
  canvas: null,
  ctx: null,
  imageCache: {},     // url -> Image
  imageLoading: {},   // url -> boolean
  renderTimer: null,
  toastTimer: null,
  _shareImagePath: '',  // 缓存的分享图片临时路径

  async onLoad(options) {
    // 保存分享参数，等初始化完成后再应用
    let rawToken = options && options.token ? options.token : null;
    // 兼容微信某些版本不自动解码的情况
    if (rawToken && rawToken.indexOf('%') !== -1) {
      try { rawToken = decodeURIComponent(rawToken); } catch (e) { /* 忽略解码失败 */ }
    }
    this._shareToken = rawToken;
    console.log('[分享] onLoad options:', JSON.stringify(options));
    console.log('[分享] 解析到 token:', rawToken ? rawToken.substring(0, 30) + '...' : 'null');

    // TODO: 开通流量主后取消注释，启用激励视频广告
    // this._initRewardedAd()

    // 计算 canvas 尺寸（横屏模式：windowWidth 是长边，windowHeight 是短边）
    const sysInfo = wx.getSystemInfoSync();
    const screenW = sysInfo.windowWidth;
    const screenH = sysInfo.windowHeight;
    const rpxRatio = screenW / 750;
    // canvas 占满全屏，背景和人模铺满整个屏幕
    const canvasW = Math.floor(screenW);
    const canvasH = Math.floor(screenH);

    this.setData({
      canvasWidth: canvasW,
      canvasHeight: canvasH,
      toggleBtnTop: Math.floor((screenH - 40 * rpxRatio) / 2)
    });

    // 加载已保存的配色方案
    const savedThemeId = wx.getStorageSync(STORAGE_KEY_THEME) || 'default';
    const savedTheme = THEME_SCHEMES.find(t => t.id === savedThemeId) || THEME_SCHEMES[0];
    this.setData({ currentThemeId: savedTheme.id, themeColors: savedTheme.colors });

    // 加载配置
    const success = await configLoader.loadConfigFromNetwork();
    if (!success) {
      this.showToast('配置加载失败，请检查网络');
      this.setData({ configLoading: false });
      return;
    }

    // 初始化渲染器
    this.avatar = new AvatarRenderer();
    this.avatar.setModel(this.data.model);

    // 设置默认服装
    this.applyModelDefaults(this.data.model);

    // 优先从分享链接加载装扮，否则恢复上次退出时的装扮
    if (this._shareToken) {
      console.log('[分享] 尝试解码 token:', this._shareToken.substring(0, 30) + '...');
      const shareResult = decodeOutfitToken(this._shareToken);
      console.log('[分享] 解码结果:', shareResult ? `model=${shareResult.model}, clothes=${shareResult.clothes.length}件` : 'null');
      if (shareResult) {
        if (shareResult.model !== this.data.model) {
          this.setData({ model: shareResult.model });
          this.avatar.setModel(shareResult.model);
          this.applyModelDefaults(shareResult.model);
        }
        this.avatar.setClothes(shareResult.clothes);
        this.avatar.clearAllOverlays();
        if (shareResult.tints && typeof shareResult.tints === 'object') {
          for (const id in shareResult.tints) {
            const t = shareResult.tints[id];
            if (t && t.color && t.opacity > 0) {
              this.avatar.setColorOverlay(parseInt(id), t.color, t.opacity);
            }
          }
        }
        this._shareToken = null;
        // 跳过本地恢复，直接进入后续流程
      } else {
        this._shareToken = null;
        this.avatar.setClothes(this.defaultClothes);
      }
    } else {
    // 尝试恢复上次退出时的装扮
    const lastOutfit = wx.getStorageSync(STORAGE_KEY_LAST_OUTFIT);
    if (lastOutfit && lastOutfit.token) {
      const result = decodeOutfitToken(lastOutfit.token);
      if (result) {
        // 恢复人模
        if (result.model !== this.data.model) {
          this.setData({ model: result.model });
          this.avatar.setModel(result.model);
          this.applyModelDefaults(result.model);
        }
        this.avatar.setClothes(result.clothes);
        // 恢复染色数据
        this.avatar.clearAllOverlays();
        if (result.tints && typeof result.tints === 'object') {
          for (const id in result.tints) {
            const t = result.tints[id];
            if (t && t.color && t.opacity > 0) {
              this.avatar.setColorOverlay(parseInt(id), t.color, t.opacity);
            }
          }
        }
      } else {
        this.avatar.setClothes(this.defaultClothes);
      }
    } else {
      this.avatar.setClothes(this.defaultClothes);
    }
    } // 结束分享参数判断的 else 块

    // 分享进入时显示提示
    if (options && options.token) {
      setTimeout(() => this.showToast('已加载好友分享的装扮'), 500);
    }

    // 先只构建内部数据结构（不触发 setData / DOM 创建）
    this._buildCategoryDataOnly();

    // 隐藏加载遮罩（此时 hidden 容器变为可见，但列表数据还是空的，不会创建大量节点）
    this.setData({ configLoading: false });

    // 延迟推送列表数据，等 DOM 树稳定后再填充列表
    setTimeout(() => {
      this._pushCategoryDataToView();
      // 初始化 Canvas
      this.initCanvas();
    }, 150);
  },

  /**
   * 初始化 Canvas 2D
   */
  initCanvas() {
    const query = wx.createSelectorQuery();
    query.select('#avatarCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0]) {
          console.error('Canvas 未找到');
          return;
        }
        const canvasNode = res[0].node;
        this.canvas = canvasNode;
        this.ctx = canvasNode.getContext('2d');

        // 设置 Canvas 物理像素大小（高清适配）
        const dpr = wx.getSystemInfoSync().pixelRatio;
        canvasNode.width = this.data.canvasWidth * dpr;
        canvasNode.height = this.data.canvasHeight * dpr;
        this.ctx.scale(dpr, dpr);

        // 创建离屏 Canvas 用于精确蒙版渲染（与主 canvas 尺寸一致）
        this.initOffscreenCanvas(canvasNode, dpr);

        // 首次加载部件并渲染
        this.loadAndRender();
      });
  },

  /**
   * 初始化离屏 Canvas（用于部件染色的精确蒙版）
   */
  initOffscreenCanvas(mainCanvas, dpr) {
    if (!this.avatar) return;
    try {
      // 离屏 Canvas 使用逻辑尺寸（不做 DPR 缩放），简化坐标映射
      const offCanvas = wx.createOffscreenCanvas({
        type: '2d',
        width: this.data.canvasWidth,
        height: this.data.canvasHeight
      });
      this.avatar.setOffscreenCanvas(offCanvas);
      console.log('离屏 Canvas 已创建:', offCanvas.width, 'x', offCanvas.height);
    } catch (e) {
      console.warn('离屏 Canvas 创建失败，将降级为无蒙版模式:', e);
    }
  },

  /**
   * 加载角色部件并渲染
   */
  async loadAndRender() {
    if (!this.avatar || !this.ctx) return;

    // 装扮变化，清除分享图片缓存
    this._shareImagePath = '';

    this.setData({ partsLoading: true });
    await this.avatar.loadParts();
    this.setData({
      partsLoading: false,
      fashionValue: this.avatar.getTotalFashionValue()
    });

    // 自动保存当前装扮到本地存储，下次进入时恢复
    this._saveCurrentOutfit();

    // 预加载图片后渲染
    this.preloadAndRender();
  },

  /**
   * 预加载部件图片，然后渲染
   */
  preloadAndRender() {
    if (!this.avatar || !this.canvas) return;

    const parts = this.avatar.renderParts;
    if (parts.length === 0) {
      this.renderAvatar();
      return;
    }

    let loadedCount = 0;
    const totalCount = parts.length;

    for (const part of parts) {
      if (this.imageCache[part.pngUrl]) {
        loadedCount++;
        if (loadedCount >= totalCount) {
          this.renderAvatar();
        }
        continue;
      }
      if (this.imageLoading[part.pngUrl]) {
        loadedCount++;
        if (loadedCount >= totalCount) {
          this.renderAvatar();
        }
        continue;
      }

      this.imageLoading[part.pngUrl] = true;
      const img = this.canvas.createImage();
      img.src = part.pngUrl;
      img.onload = () => {
        this.imageCache[part.pngUrl] = img;
        this.imageLoading[part.pngUrl] = false;
        loadedCount++;
        if (loadedCount >= totalCount) {
          this.renderAvatar();
        }
      };
      img.onerror = () => {
        this.imageLoading[part.pngUrl] = false;
        loadedCount++;
        if (loadedCount >= totalCount) {
          this.renderAvatar();
        }
      };
    }
  },

  /**
   * 渲染角色到 Canvas
   */
  renderAvatar() {
    if (!this.ctx || !this.avatar) return;

    const w = this.data.canvasWidth;
    const h = this.data.canvasHeight;

    // 清空画布
    this.ctx.clearRect(0, 0, w, h);

    // 角色原始大小估算（SCALE=1.67 下，旧模0.65倍，新橡1.0倍）
    // 新橡约 550px 高，旧橡约 360px 高（在默认 SCALE 下）
    // 让角色高度占画布的 95%，铺满上下，再缩小到 75%
    const isOldModel = (this.data.model === 0);
    const baseCharHeight = isOldModel ? 360 : 550;
    const targetHeight = h * 0.95;
    const extraScale = (targetHeight / baseCharHeight) * 0.70 * (this.data.viewScale || 1.0);

    // 根据面板展开状态，计算可见展示区域的中心
    const sysInfo = wx.getSystemInfoSync();
    const rpxRatio = sysInfo.windowWidth / 750;
    const isFullscreen = this.data.fullscreen;
    const leftW = isFullscreen ? 0 : (75 * rpxRatio);   // 全屏时不扣除左侧栏
    const rightW = (isFullscreen || !this.data.rightPanelVisible) ? 0 : (340 * rpxRatio); // 全屏时不扣除右侧面板
    // 人模居中于可见区域（左面板右边缘 ~ 右面板左边缘）+ 用户拖动偏移
    const centerX = Math.floor(leftW + (w - leftW - rightW) / 2) + (this.data.viewOffsetX || 0);
    const bottomY = Math.floor(h * 0.85) + (this.data.viewOffsetY || 0);
    // 调用渲染器（传入额外缩放参数 + 画布尺寸用于背景铺满）
    this.avatar.render(this.ctx, centerX, bottomY, this.imageCache, extraScale, { w, h });
  },

  /**
   * 只构建内部数据结构，不推送到视图（避免初始化时大量 DOM 同时创建）
   */
  _buildCategoryDataOnly() {
    const g_clothData = configLoader.getClothData();
    const g_suitData = configLoader.getSuitData();

    this.categoryItems = {};
    for (const id in g_clothData) {
      const cloth = g_clothData[id];
      let cat = ClothCategory.CAT_ACCESSORY;
      if (cloth.clothParts.length > 0) {
        cat = mapPosToCat(cloth.clothParts[0].clothesPos);
      }
      if (!this.categoryItems[cat]) this.categoryItems[cat] = [];
      this.categoryItems[cat].push({
        clothID: cloth.clothID,
        name: cloth.clothName,
        clothType: cloth.clothType,
        clothVal: cloth.clothVal,
        classify: cloth.classify,  // 保存 classify 用于兼容性过滤
        thumbUrl: configLoader.getThumbURL(cloth.clothID)
      });
    }
    // 按 ID 降序排序
    for (const cat in this.categoryItems) {
      this.categoryItems[cat].sort((a, b) => b.clothID - a.clothID);
    }

    // 构建套装列表
    const thumbPriority = [
      ClothCategory.CAT_TOP, ClothCategory.CAT_BOTTOM, ClothCategory.CAT_HAIR,
      ClothCategory.CAT_WINGS, ClothCategory.CAT_HEAD_DECO, ClothCategory.CAT_ACCESSORY,
      ClothCategory.CAT_HANDHELD, ClothCategory.CAT_FACE, ClothCategory.CAT_SHOES,
      ClothCategory.CAT_SKIN, ClothCategory.CAT_BACKGROUND
    ];
    this.suitItems = [];
    for (const id in g_suitData) {
      const suit = g_suitData[id];
      let totalVal = 0;
      let thumbClothID = 0;
      let bestPriority = 999;
      for (const cid of suit.clothesList) {
        const cloth = g_clothData[cid];
        if (cloth) {
          totalVal += cloth.clothVal;
          let cat = ClothCategory.CAT_ACCESSORY;
          if (cloth.clothParts.length > 0) {
            cat = mapPosToCat(cloth.clothParts[0].clothesPos);
          }
          const priority = thumbPriority.indexOf(cat);
          const p = priority >= 0 ? priority : 999;
          if (p < bestPriority) {
            bestPriority = p;
            thumbClothID = cid;
          }
        }
      }
      if (thumbClothID > 0) {
        this.suitItems.push({
          suitId: suit.suitId,
          name: suit.suitName,
          clothesList: suit.clothesList,
          totalVal,
          thumbClothID,
          thumbUrl: configLoader.getThumbURL(thumbClothID)
        });
      }
    }
    this.suitItems.sort((a, b) => b.suitId - a.suitId);
  },

  /**
   * 将已构建的分类数据推送到视图层
   */
  _pushCategoryDataToView() {
    const wornCount = this.avatar ? this.getWornItemCount() : 0;
    const categoryList = CategoryDisplayOrder.map(catId => {
      const info = getCategoryInfo(catId);
      let count = 0;
      if (catId === ClothCategory.CAT_SUIT) {
        count = this.getCompatibleSuitCount();
      } else if (catId === ClothCategory.CAT_CURRENT) {
        count = wornCount;
      } else if (catId === ClothCategory.CAT_THEME) {
        count = THEME_SCHEMES.length;
      } else {
        count = this.getCompatibleItemCount(catId);
      }
      return { catId, name: info.name, pinyin: info.pinyin, count };
    });

    this.setData({ categoryList });
    this.updateFilteredList();
  },

  /**
   * 构建分类数据（对应 C++ BuildCategoryData）—— 完整版，供后续切换人模等场景调用
   */
  buildCategoryData() {
    this._buildCategoryDataOnly();
    this._pushCategoryDataToView();
  },

  /**
   * 获取指定品类中兼容当前人模的服装数量
   */
  getCompatibleItemCount(catId) {
    const items = this.categoryItems[catId] || [];
    const model = this.data.model;
    return items.filter(item => isClothCompatible(item.classify, model)).length;
  },

  /**
   * 获取兼容当前人模的套装数量
   */
  getCompatibleSuitCount() {
    const g_clothData = configLoader.getClothData();
    const model = this.data.model;
    return this.suitItems.filter(suit => {
      return suit.clothesList.every(cid => {
        const cloth = g_clothData[cid];
        return cloth ? isClothCompatible(cloth.classify, model) : false;
      });
    }).length;
  },

  /**
   * 获取当前穿戴的非默认服装数量
   */
  getWornItemCount() {
    if (!this.avatar) return 0;
    const g_clothData = configLoader.getClothData();
    const defaultSet = new Set(this.defaultClothes);
    let count = 0;
    for (const clothID of this.avatar.clothIDs) {
      if (defaultSet.has(clothID)) continue;
      if (g_clothData[clothID]) count++;
    }
    return count;
  },

  /**
   * 更新分类列表中的数量（尤其是当前穿戴分类）
   */
  updateCategoryCounts() {
    const categoryList = this.data.categoryList.map(item => {
      if (item.catId === ClothCategory.CAT_CURRENT) {
        return { ...item, count: this.getWornItemCount() };
      } else if (item.catId === ClothCategory.CAT_SUIT) {
        return { ...item, count: this.getCompatibleSuitCount() };
      } else if (item.catId === ClothCategory.CAT_THEME) {
        return { ...item, count: THEME_SCHEMES.length };
      } else {
        return { ...item, count: this.getCompatibleItemCount(item.catId) };
      }
    });
    this.setData({ categoryList });
  },

  /**
   * 更新过滤后的列表
   */
  updateFilteredList(resetScroll = true) {
    // 同步更新分类数量
    this.updateCategoryCounts();
    const { currentCategory, searchText, model } = this.data;

    if (currentCategory === ClothCategory.CAT_SUIT) {
      const g_clothData = configLoader.getClothData();
      let suits = this.suitItems;
      // 按兼容性过滤：套装内所有服装都必须兼容当前人模
      suits = suits.filter(suit => {
        return suit.clothesList.every(cid => {
          const cloth = g_clothData[cid];
          return cloth ? isClothCompatible(cloth.classify, model) : false;
        });
      });
      if (searchText) {
        suits = suits.filter(s => s.name.indexOf(searchText) >= 0);
      }
      // 标记是否已穿戴
      suits = suits.map(s => ({
        ...s,
        worn: this.avatar ? s.clothesList.every(id => this.avatar.isWearing(id)) : false
      }));
      this.setData(Object.assign({ filteredSuits: suits }, resetScroll ? { scrollTop: 0 } : {}));
    } else if (currentCategory === ClothCategory.CAT_CURRENT) {
      this.updateCurrentWornItems();
    } else {
      let items = this.categoryItems[currentCategory] || [];
      // 按兼容性过滤：只显示兼容当前人模的服装
      items = items.filter(item => isClothCompatible(item.classify, model));
      if (searchText) {
        items = items.filter(item => item.name.indexOf(searchText) >= 0);
      }
      // 标记是否已穿戴
      items = items.map(item => ({
        ...item,
        worn: this.avatar ? this.avatar.isWearing(item.clothID) : false
      }));
      this.setData(Object.assign({ filteredItems: items }, resetScroll ? { scrollTop: 0 } : {}));
    }
  },

  /**
   * 更新当前穿戴列表
   */
  updateCurrentWornItems() {
    if (!this.avatar) return;
    const g_clothData = configLoader.getClothData();
    const defaultSet = new Set(this.defaultClothes);
    const items = [];
    for (const clothID of this.avatar.clothIDs) {
      if (defaultSet.has(clothID)) continue;
      const cloth = g_clothData[clothID];
      if (cloth) {
        items.push({
          clothID: cloth.clothID,
          name: cloth.clothName,
          clothVal: cloth.clothVal,
          thumbUrl: configLoader.getThumbURL(cloth.clothID)
        });
      }
    }
    this.setData({ currentWornItems: items });
  },

  /**
   * 设置默认服装（对应 C++ ApplyModelDefaults）
   */
  applyModelDefaults(model) {
    const POS_TOU_FA_QIAN = 19;
    const POS_TOU_FA_HOU = 73;
    const POS_YAN_JING_ZUI_BA = 24;

    if (model === 1) {
      this.defaultClothes = [6541, 6542, 6543, 6544, 6545, 6546, 6547, 6563, 6534, 6536];
      this.avatar.setDefaultSkinMap({
        26: 6541, 36: 6542, 67: 6543, 54: 6544, 55: 6545,
        16: 6546, 34: 6546, 39: 6546, 50: 6546, 61: 6546, 68: 6546,
        42: 6547, 48: 6547,
        22: 6563, 30: 6563
      });
      this.avatar.setExtraDefaults(
        [POS_TOU_FA_QIAN, POS_TOU_FA_HOU, POS_YAN_JING_ZUI_BA],
        [6534, 6534, 6536]
      );
    } else if (model === 2) {
      this.defaultClothes = [6556, 6557, 6558, 6559, 6560, 6561, 6562, 6564, 6548, 6550];
      this.avatar.setDefaultSkinMap({
        26: 6556, 36: 6557, 67: 6558, 54: 6559, 55: 6560,
        16: 6561, 34: 6561, 39: 6561, 50: 6561, 61: 6561, 68: 6561,
        52: 6562,
        22: 6564, 30: 6564
      });
      this.avatar.setExtraDefaults(
        [POS_TOU_FA_QIAN, POS_TOU_FA_HOU, POS_YAN_JING_ZUI_BA],
        [6548, 6548, 6550]
      );
    } else {
      this.defaultClothes = [6, 7, 741, 742, 72, 73];
      this.avatar.setDefaultSkinMap({
        26: 6, 36: 7, 67: 7, 53: 7,
        39: 741, 34: 741, 61: 741,
        49: 742
      });
      this.avatar.setExtraDefaults(
        [POS_TOU_FA_QIAN, POS_TOU_FA_HOU, POS_YAN_JING_ZUI_BA],
        [72, 72, 73]
      );
    }
  },

  // ==================== 事件处理 ====================

  /**
   * 分类点击
   */
  onCategoryTap(e) {
    const cat = e.currentTarget.dataset.cat;
    this.setData({ currentCategory: cat, searchText: '' });
    this.updateFilteredList();
  },

  /**
   * 初始化激励视频广告（预埋，开通流量主后启用）
   * TODO: 开通流量主后，替换 adUnitId 为正式广告单元ID，并在 onLoad 中调用
   */
  // _initRewardedAd() {
  //   if (!wx.createRewardedVideoAd) return
  //   this._rewardedAd = wx.createRewardedVideoAd({
  //     adUnitId: 'adunit-xxxxxxxxxxxxxxxx'  // 替换为正式广告单元ID
  //   })
  //   this._rewardedAd.onError((err) => {
  //     console.warn('激励视频广告加载失败:', err)
  //     this._adReady = false
  //   })
  //   this._rewardedAd.onLoad(() => {
  //     this._adReady = true
  //   })
  //   this._rewardedAd.onClose((res) => {
  //     if (res && res.isEnded) {
  //       wx.navigateTo({ url: '/pages/helper/helper' })
  //     } else {
  //       this.showToast('请看完广告后才能进入小助手')
  //     }
  //   })
  // },

  /**
   * 点击小助手入口
   * TODO: 开通流量主后，恢复广告逻辑：先播放激励视频再跳转
   */
  onHelperTap() {
    wx.navigateTo({ url: '/pages/helper/helper' })
    // --- 以下为广告预埋逻辑，开通流量主后替换上面的直接跳转 ---
    // if (this._rewardedAd) {
    //   this._rewardedAd.show().catch(() => {
    //     this._rewardedAd.load().then(() => {
    //       this._rewardedAd.show().catch(() => {
    //         this.showToast('广告加载失败，直接进入')
    //         wx.navigateTo({ url: '/pages/helper/helper' })
    //       })
    //     }).catch(() => {
    //       this.showToast('广告加载失败，直接进入')
    //       wx.navigateTo({ url: '/pages/helper/helper' })
    //     })
    //   })
    // } else {
    //   wx.navigateTo({ url: '/pages/helper/helper' })
    // }
  },

  /**
   * 人模切换
   */
  onModelSwitch(e) {
    const model = parseInt(e.currentTarget.dataset.model);
    if (model === this.data.model) return;
    this.setData({ model });
    this.avatar.setModel(model);
    this.applyModelDefaults(model);
    this.avatar.setClothes(this.defaultClothes);
    this.loadAndRender();
    this.updateFilteredList();
  },

  /**
   * 服装点击（穿/脱）
   */
  onClothTap(e) {
    const clothID = e.currentTarget.dataset.clothId;
    if (!this.avatar) return;

    if (this.avatar.isWearing(clothID)) {
      this.avatar.removeCloth(clothID);
    } else {
      this.avatar.addCloth(clothID);
    }
    this.loadAndRender();
    this.updateFilteredList(false);
  },

  /**
   * 套装点击
   */
  onSuitTap(e) {
    const suitId = e.currentTarget.dataset.suitId;
    const suit = this.suitItems.find(s => s.suitId === suitId);
    if (!suit || !this.avatar) return;

    const g_clothData = configLoader.getClothData();
    // Toggle：如果已穿戴则卸下
    const allWorn = suit.clothesList.every(id => this.avatar.isWearing(id));
    if (allWorn) {
      this.avatar.setClothes(this.defaultClothes);
    } else {
      this.avatar.setClothes(this.defaultClothes);
      for (const cid of suit.clothesList) {
        if (g_clothData[cid]) this.avatar.addCloth(cid);
      }
    }
    this.loadAndRender();
    this.updateFilteredList(false);
  },

  /**
   * 搜索
   */
  onSearchInput(e) {
    this.setData({ searchText: e.detail.value });
    this.updateFilteredList();
  },
  onSearchClear() {
    this.setData({ searchText: '' });
    this.updateFilteredList();
  },

  /**
   * 搜索确认
   */
  onSearchConfirm() {
    this.updateFilteredList();
  },

  /**
   * 展开/收起右侧面板（内部调用）
   */
  toggleRightPanel(visible) {
    this.setData({ rightPanelVisible: visible });
    // 面板切换后重新渲染，使人模居中于新的可见区域
    this.renderAvatar();
  },

  /**
   * 进入全屏模式
   */
  onToggleFullscreen() {
    this.setData({ fullscreen: true, rightPanelVisible: false });
    this.renderAvatar();
  },

  /**
   * 退出全屏模式
   */
  onExitFullscreen() {
    this.setData({ fullscreen: false, rightPanelVisible: true, tintDrawerOpen: false, tintPickerVisible: false, tintSelectedClothID: -1 });
    this.renderAvatar();
  },

  /**
   * 计算双指间距
   */
  _getPinchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  },

  /**
   * 手势开始
   */
  onSwipeStart(e) {
    // 双指触摸：进入缩放模式
    if (e.touches.length >= 2) {
      this._clearLongPressTimer();
      this.data._pinching = true;
      this.data._swiping = false;
      this.data._longPressing = false;
      this.data._pinchStartDist = this._getPinchDistance(e.touches);
      this.data._pinchStartScale = this.data.viewScale;
      return;
    }
    const touch = e.touches[0];
    this.data._touchStartX = touch.clientX;
    this.data._touchStartY = touch.clientY;
    this.data._swiping = true;
    this.data._pinching = false;
    this.data._longPressing = false;

    // 启动长按定时器（300ms）
    this._clearLongPressTimer();
    this.data._longPressTimer = setTimeout(() => {
      // 进入长按拖动模式
      this.data._longPressing = true;
      this.data._swiping = false;
      this.data._dragStartX = touch.clientX;
      this.data._dragStartY = touch.clientY;
      this.data._dragStartOffsetX = this.data.viewOffsetX;
      this.data._dragStartOffsetY = this.data.viewOffsetY;
      // 轻微震动反馈提示进入拖动模式
      wx.vibrateShort({ type: 'light' });
    }, 300);
  },

  /**
   * 手势移动：处理双指缩放和长按拖动
   */
  onSwipeMove(e) {
    // 双指缩放处理
    if (e.touches.length >= 2) {
      this._clearLongPressTimer();
      if (!this.data._pinching) {
        // 中途变为双指
        this.data._pinching = true;
        this.data._swiping = false;
        this.data._longPressing = false;
        this.data._pinchStartDist = this._getPinchDistance(e.touches);
        this.data._pinchStartScale = this.data.viewScale;
        return;
      }
      const currentDist = this._getPinchDistance(e.touches);
      const ratio = currentDist / this.data._pinchStartDist;
      // 限制缩放范围 0.3 ~ 3.0
      let newScale = this.data._pinchStartScale * ratio;
      newScale = Math.max(0.3, Math.min(3.0, newScale));
      this.setData({ viewScale: newScale });
      this.renderAvatar();
      return;
    }

    // 长按拖动处理
    if (this.data._longPressing && e.touches.length === 1) {
      const touch = e.touches[0];
      const dx = touch.clientX - this.data._dragStartX;
      const dy = touch.clientY - this.data._dragStartY;
      this.setData({
        viewOffsetX: this.data._dragStartOffsetX + dx,
        viewOffsetY: this.data._dragStartOffsetY + dy
      });
      this.renderAvatar();
      return;
    }

    // 如果手指移动距离超过阈值，取消长按定时器（视为滑动而非长按）
    if (this.data._swiping && e.touches.length === 1) {
      const touch = e.touches[0];
      const moveX = Math.abs(touch.clientX - this.data._touchStartX);
      const moveY = Math.abs(touch.clientY - this.data._touchStartY);
      if (moveX > 10 || moveY > 10) {
        this._clearLongPressTimer();
      }
    }
  },

  /**
   * 清除长按定时器
   */
  _clearLongPressTimer() {
    if (this.data._longPressTimer) {
      clearTimeout(this.data._longPressTimer);
      this.data._longPressTimer = null;
    }
  },

  /**
   * 手势结束，判断左右滑动或结束缩放
   */
  onSwipeEnd(e) {
    this._clearLongPressTimer();

    // 如果是缩放手势结束
    if (this.data._pinching) {
      this.data._pinching = false;
      return;
    }

    // 如果是长按拖动结束
    if (this.data._longPressing) {
      this.data._longPressing = false;
      return;
    }

    if (!this.data._swiping) return;
    this.data._swiping = false;

    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - this.data._touchStartX;
    const deltaY = touch.clientY - this.data._touchStartY;

    // 滑动距离超过30px且水平方向为主（角度<45°）才触发
    const minDistance = 30;
    if (Math.abs(deltaX) < minDistance) return;
    if (Math.abs(deltaY) > Math.abs(deltaX)) return;

    if (deltaX < 0) {
      // 向左滑动 → 退出全屏 / 展开右侧面板
      if (this.data.fullscreen) {
        this.onExitFullscreen();
      } else if (!this.data.rightPanelVisible) {
        this.toggleRightPanel(true);
      }
    } else {
      // 向右滑动 → 直接进入全屏
      if (!this.data.fullscreen) {
        this.onToggleFullscreen();
      }
    }
  },

  /**
   * 重新计算 canvas 尺寸（右侧面板展开/收起时）
   * canvas 始终全屏，尺寸不变，仅重新渲染
   */
  recalcCanvasSize(rightVisible) {
    // canvas 始终占满全屏，无需重新计算尺寸，只需重新渲染
    this.preloadAndRender();
  },

  /**
   * 重置
   */
  onReset() {
    if (!this.avatar) return;
    this.avatar.setClothes(this.defaultClothes);
    // 重置缩放和位置偏移
    this.setData({ viewScale: 1.0, viewOffsetX: 0, viewOffsetY: 0 });
    this.loadAndRender();
    this.updateFilteredList();
    this.showToast('已重置');
  },

  /**
   * 保存
   */
  onSave() {
    this.setData({
      dialogVisible: true,
      dialogMode: 'save',
      dialogTitle: '保存装扮方案',
      saveNameInput: ''
    });
  },
  onSaveNameInput(e) {
    this.setData({ saveNameInput: e.detail.value });
  },
  onSaveConfirm() {
    if (!this.avatar) return;

    const token = encodeOutfitToken(this.data.model, this.avatar.clothIDs, this.avatar.colorOverlays);
    const fashionValue = this.avatar.getTotalFashionValue();
    const name = this.data.saveNameInput || '';
    const code = String(Date.now()).slice(-6);

    // 保存到本地存储
    let outfits = wx.getStorageSync(STORAGE_KEY_OUTFITS) || [];
    outfits.unshift({
      code,
      name,
      model: this.data.model,
      fashionValue,
      clothes: [...this.avatar.clothIDs],
      token,
      createdAt: new Date().toISOString()
    });
    wx.setStorageSync(STORAGE_KEY_OUTFITS, outfits);

    this.setData({
      dialogMode: 'saveResult',
      dialogTitle: '保存成功',
      savedToken: token
    });
  },

  /**
   * 加载
   */
  onShowLoad() {
    const outfits = wx.getStorageSync(STORAGE_KEY_OUTFITS) || [];
    const modelNames = ['旧模', '男模', '女模'];
    this.setData({
      dialogVisible: true,
      dialogMode: 'load',
      dialogTitle: '加载装扮方案',
      loadInput: '',
      savedOutfits: outfits.map(o => ({
        ...o,
        modelName: modelNames[o.model] || '未知'
      })),
      outfitSelectedIdx: -1
    });
  },
  onLoadInput(e) {
    this.setData({ loadInput: e.detail.value });
  },
  onPasteToken() {
    wx.getClipboardData({
      success: (res) => {
        const token = (res.data || '').trim();
        if (!token) {
          this.showToast('剪贴板为空');
          return;
        }
        this.setData({ loadInput: token });
        // 粘贴后自动应用
        const result = decodeOutfitToken(token);
        if (!result) {
          this.showToast('口令无效');
          return;
        }
        this.applyOutfit(result.model, result.clothes, result.tints);
        this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
        this.showToast('加载成功');
      }
    });
  },
  onLoadConfirm() {
    const input = this.data.loadInput.trim();
    if (!input) {
      this.showToast('请输入口令');
      return;
    }

    const result = decodeOutfitToken(input);
    if (!result) {
      this.showToast('口令无效');
      return;
    }

    this.applyOutfit(result.model, result.clothes, result.tints);
    this.setData({ dialogVisible: false });
    this.showToast('加载成功');
  },
  onOutfitDoubleTap(e) {
    const idx = e.currentTarget.dataset.index;
    const now = Date.now();
    // 双击检测：同一项300ms内连续点击
    if (this._lastTapIdx === idx && now - this._lastTapTime < 300) {
      // 双击，直接加载该方案
      this._lastTapIdx = -1;
      this._lastTapTime = 0;
      const outfit = this.data.savedOutfits[idx];
      if (!outfit) return;
      if (outfit.token) {
        const result = decodeOutfitToken(outfit.token);
        if (result) {
          this.applyOutfit(result.model, result.clothes, result.tints);
          this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
          this.showToast('加载成功');
          return;
        }
      }
      if (outfit.clothes && outfit.clothes.length > 0) {
        this.applyOutfit(outfit.model, outfit.clothes);
        this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
        this.showToast('加载成功');
      }
    } else {
      // 单击，选中高亮
      this._lastTapIdx = idx;
      this._lastTapTime = now;
      this.setData({ outfitSelectedIdx: idx, outfitMenuIdx: -1 });
    }
  },
  onOutfitLoad(e) {
    const idx = e.currentTarget.dataset.index;
    const outfit = this.data.savedOutfits[idx];
    if (!outfit) return;

    // 优先使用 token 解码
    if (outfit.token) {
      const result = decodeOutfitToken(outfit.token);
      if (result) {
        this.applyOutfit(result.model, result.clothes, result.tints);
        this.setData({ dialogVisible: false });
        this.showToast('加载成功');
        return;
      }
    }

    // 直接使用保存的数据
    if (outfit.clothes && outfit.clothes.length > 0) {
      this.applyOutfit(outfit.model, outfit.clothes);
      this.setData({ dialogVisible: false });
      this.showToast('加载成功');
    }
  },
  onOutfitDelete(e) {
    const idx = e.currentTarget.dataset.index;
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这个方案吗？',
      success: (res) => {
        if (res.confirm) {
          let outfits = wx.getStorageSync(STORAGE_KEY_OUTFITS) || [];
          outfits.splice(idx, 1);
          wx.setStorageSync(STORAGE_KEY_OUTFITS, outfits);
          const modelNames = ['旧模', '男模', '女模'];
          this.setData({
            savedOutfits: outfits.map(o => ({
              ...o,
              modelName: modelNames[o.model] || '未知'
            }))
          });
          this.showToast('已删除');
        }
      }
    });
  },

  /**
   * 应用装扮
   */
  /**
   * 保存当前装扮到本地存储（用于退出后恢复）
   */
  _saveCurrentOutfit() {
    if (!this.avatar) return;
    try {
      const token = encodeOutfitToken(this.data.model, this.avatar.clothIDs, this.avatar.colorOverlays);
      wx.setStorageSync(STORAGE_KEY_LAST_OUTFIT, { token });
    } catch (e) {
      // 保存失败不影响正常使用
    }
  },

  applyOutfit(model, clothes, tints) {
    if (!this.avatar) return;
    if (model !== this.data.model) {
      this.setData({ model });
      this.avatar.setModel(model);
      this.applyModelDefaults(model);
    }
    this.avatar.setClothes(clothes);
    // 恢复染色数据
    this.avatar.clearAllOverlays();
    if (tints && typeof tints === 'object') {
      for (const id in tints) {
        const t = tints[id];
        if (t && t.color && t.opacity > 0) {
          this.avatar.setColorOverlay(parseInt(id), t.color, t.opacity);
        }
      }
    }
    this.loadAndRender();
    this.updateFilteredList();
  },

  /**
   * 复制口令
   */
  onCopyToken() {
    wx.setClipboardData({
      data: this.data.savedToken,
      success: () => {
        this.showToast('口令已复制');
      }
    });
  },

  /**
   * 弹窗关闭
   */
  onDialogClose() {
    this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
  },
  onDialogBoxTap() {
    // 点击弹窗内部时关闭菜单
    this.setData({ outfitMenuIdx: -1 });
  },
  noop() {},

  /**
   * 方案操作菜单
   */
  onOutfitMenuTap(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({
      outfitMenuIdx: this.data.outfitMenuIdx === idx ? -1 : idx
    });
  },
  onOutfitRename(e) {
    const idx = e.currentTarget.dataset.index;
    const outfit = this.data.savedOutfits[idx];
    if (!outfit) return;
    this.setData({ outfitMenuIdx: -1 });
    wx.showModal({
      title: '命名',
      editable: true,
      placeholderText: '输入方案名称',
      content: outfit.name || '',
      success: (res) => {
        if (res.confirm) {
          let outfits = wx.getStorageSync(STORAGE_KEY_OUTFITS) || [];
          if (outfits[idx]) {
            outfits[idx].name = res.content || '';
            wx.setStorageSync(STORAGE_KEY_OUTFITS, outfits);
            const modelNames = ['旧模', '男模', '女模'];
            this.setData({
              savedOutfits: outfits.map(o => ({
                ...o,
                modelName: modelNames[o.model] || '未知'
              }))
            });
            this.showToast('已命名');
          }
        }
      }
    });
  },
  onOutfitCopyToken(e) {
    const idx = e.currentTarget.dataset.index;
    const outfit = this.data.savedOutfits[idx];
    if (!outfit || !outfit.token) {
      this.showToast('无口令');
      return;
    }
    this.setData({ outfitMenuIdx: -1 });
    wx.setClipboardData({
      data: outfit.token,
      success: () => {
        this.showToast('口令已复制');
      }
    });
  },
  onLoadSelectedConfirm() {
    const input = this.data.loadInput.trim();
    const idx = this.data.outfitSelectedIdx;

    // 优先通过口令加载
    if (input) {
      const result = decodeOutfitToken(input);
      if (result) {
        this.applyOutfit(result.model, result.clothes, result.tints);
        this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
        this.showToast('加载成功');
        return;
      } else {
        this.showToast('口令无效');
        return;
      }
    }

    // 否则通过选中的方案加载
    if (idx >= 0 && idx < this.data.savedOutfits.length) {
      const outfit = this.data.savedOutfits[idx];
      if (outfit.token) {
        const result = decodeOutfitToken(outfit.token);
        if (result) {
          this.applyOutfit(result.model, result.clothes, result.tints);
          this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
          this.showToast('加载成功');
          return;
        }
      }
      if (outfit.clothes && outfit.clothes.length > 0) {
        this.applyOutfit(outfit.model, outfit.clothes);
        this.setData({ dialogVisible: false, outfitMenuIdx: -1 });
        this.showToast('加载成功');
        return;
      }
    }

    this.showToast('请输入口令或选择方案');
  },

  /**
   * 截图功能：透明背景，仅渲染角色部件，保存到相册
   */
  onScreenshot() {
    if (!this.avatar || !this.canvas) {
      this.showToast('请等待加载完成');
      return;
    }

    // 计算角色的边界框（基于当前渲染参数，不含背景）
    const { ClothClassify } = require('../../utils/clothDefine');
    const parts = this.avatar.renderParts;
    if (parts.length === 0) {
      this.showToast('没有可截图的内容');
      return;
    }

    this.showToast('正在截图...');

    // 使用固定的截图尺寸（与显示 canvas 相同）
    const ssW = this.data.canvasWidth;
    const ssH = this.data.canvasHeight;

    this.setData({ screenshotWidth: ssW, screenshotHeight: ssH });

    // 等待 canvas 节点更新尺寸后再操作
    setTimeout(() => {
      const query = wx.createSelectorQuery();
      query.select('#screenshotCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          if (!res || !res[0]) {
            this.showToast('截图失败');
            return;
          }

          const ssCanvas = res[0].node;
          const ssCtx = ssCanvas.getContext('2d');
          const dpr = wx.getSystemInfoSync().pixelRatio;

          // 设置物理像素大小
          ssCanvas.width = ssW * dpr;
          ssCanvas.height = ssH * dpr;
          ssCtx.scale(dpr, dpr);

          // 清空画布（透明）
          ssCtx.clearRect(0, 0, ssW, ssH);

          // 计算人模居中位置（与 renderAvatar 保持一致）
          const isOldModel = (this.data.model === 0);
          const baseCharHeight = isOldModel ? 360 : 550;
          const targetHeight = ssH * 0.95;
          const extraScale = (targetHeight / baseCharHeight) * 0.70 * (this.data.viewScale || 1.0);
          const centerX = Math.floor(ssW / 2) + (this.data.viewOffsetX || 0);
          const bottomY = Math.floor(ssH * 0.85) + (this.data.viewOffsetY || 0);

          // 检测是否有背景部件
          const hasBg = parts.some(rp => {
            return (rp.classify === ClothClassify.CLASSIFY_OLD_BG || rp.classify === ClothClassify.CLASSIFY_NEW_BG) && this.imageCache[rp.pngUrl];
          });

          // 预加载图片到截图 canvas 后绘制（有背景时包含背景）
          const imagesToLoad = parts.filter(rp => {
            if (!this.imageCache[rp.pngUrl]) return false;
            if (!hasBg) {
              const isBg = rp.classify === ClothClassify.CLASSIFY_OLD_BG || rp.classify === ClothClassify.CLASSIFY_NEW_BG;
              return !isBg;
            }
            return true;
          });

          let loadedCount = 0;
          const totalCount = imagesToLoad.length;

          if (totalCount === 0) {
            this.showToast('没有可截图的内容');
            return;
          }

          const ssImageCache = {};
          for (const rp of imagesToLoad) {
            const srcImg = this.imageCache[rp.pngUrl];
            const newImg = ssCanvas.createImage();
            newImg.src = srcImg.src;
            newImg.onload = () => {
              ssImageCache[rp.pngUrl] = newImg;
              loadedCount++;
              if (loadedCount >= totalCount) {
                this._doScreenshotRender(ssCanvas, ssCtx, ssImageCache, centerX, bottomY, extraScale, ssW, ssH, hasBg);
              }
            };
            newImg.onerror = () => {
              loadedCount++;
              if (loadedCount >= totalCount) {
                this._doScreenshotRender(ssCanvas, ssCtx, ssImageCache, centerX, bottomY, extraScale, ssW, ssH, hasBg);
              }
            };
          }
        });
    }, 100);
  },

  /**
   * 截图渲染并保存到相册
   */
  _doScreenshotRender(ssCanvas, ssCtx, ssImageCache, centerX, bottomY, extraScale, ssW, ssH, hasBg) {
    // 清空画布
    ssCtx.clearRect(0, 0, ssW, ssH);

    if (hasBg) {
      // 有背景时：使用完整渲染（包含背景）
      this.avatar.render(ssCtx, centerX, bottomY, ssImageCache, extraScale, { w: ssW, h: ssH });
    } else {
      // 无背景时：使用透明渲染（跳过背景）
      this.avatar.renderTransparent(ssCtx, centerX, bottomY, ssImageCache, extraScale);
    }

    // 导出为临时文件
    setTimeout(() => {
      wx.canvasToTempFilePath({
        canvas: ssCanvas,
        fileType: 'png',
        quality: 1,
        success: (res) => {
          // 保存到相册
          wx.saveImageToPhotosAlbum({
            filePath: res.tempFilePath,
            success: () => {
              this.showToast('已保存到相册');
              // 重置截图 canvas 尺寸以释放内存
              this.setData({ screenshotWidth: 1, screenshotHeight: 1 });
            },
            fail: (err) => {
              if (err.errMsg && err.errMsg.includes('auth deny')) {
                wx.showModal({
                  title: '提示',
                  content: '需要授权保存图片到相册，请在设置中开启',
                  confirmText: '去设置',
                  success: (modalRes) => {
                    if (modalRes.confirm) {
                      wx.openSetting();
                    }
                  }
                });
              } else {
                this.showToast('保存失败');
              }
              this.setData({ screenshotWidth: 1, screenshotHeight: 1 });
            }
          });
        },
        fail: () => {
          this.showToast('截图失败');
          this.setData({ screenshotWidth: 1, screenshotHeight: 1 });
        }
      });
    }, 50);
  },

  /**
   * 全屏部件调色 - 切换折叠栏
   */
  onTintDrawerToggle() {
    const opening = !this.data.tintDrawerOpen;
    if (opening) {
      this.buildTintParts();
    }
    this.setData({
      tintDrawerOpen: opening,
      tintPickerVisible: false,
      tintSelectedClothID: -1
    });
  },

  /**
   * 构建可调色的服装列表（以服装单件为单位，跳过默认皮肤和背景）
   */
  buildTintParts() {
    if (!this.avatar) return;
    const { ClothClassify } = require('../../utils/clothDefine');
    const g_clothData = configLoader.getClothData();
    const defaultSet = new Set(this.defaultClothes);
    const parts = this.avatar.renderParts;
    const seenClothIDs = new Set();
    const tintParts = [];

    for (const rp of parts) {
      // 跳过背景
      if (rp.classify === ClothClassify.CLASSIFY_OLD_BG || rp.classify === ClothClassify.CLASSIFY_NEW_BG) continue;
      // 每件服装只出现一次
      if (seenClothIDs.has(rp.clothID)) continue;
      seenClothIDs.add(rp.clothID);
      // 跳过默认皮肤件（底色等）
      if (defaultSet.has(rp.clothID)) continue;

      const clothInfo = g_clothData[rp.clothID];
      const clothName = clothInfo ? clothInfo.clothName : ('部件' + rp.clothID);
      const thumbUrl = configLoader.getThumbURL(rp.clothID);
      const ov = this.avatar.colorOverlays[rp.clothID];

      tintParts.push({
        clothID: rp.clothID,
        clothName: clothName,
        catName: getPartCatLabel(rp.clothesPos),
        thumbUrl: thumbUrl,
        hasOverlay: !!ov,
        overlayColor: ov ? ov.color : '#FF0000',
        overlayOpacity: ov ? Math.round(ov.opacity * 100) : 50
      });
    }
    this.setData({ tintParts });
  },

  /**
   * 点击服装图标 - 打开调色板
   */
  onTintPartTap(e) {
    const clothID = parseInt(e.currentTarget.dataset.clothid);
    if (clothID === this.data.tintSelectedClothID && this.data.tintPickerVisible) {
      // 再次点击同一个，关闭调色板
      this.setData({ tintPickerVisible: false, tintSelectedClothID: -1, tintSelectedLabel: '' });
      return;
    }
    // 读取已有蒙版或默认值
    const ov = this.avatar ? this.avatar.colorOverlays[clothID] : null;
    const part = this.data.tintParts.find(p => p.clothID === clothID);
    this.setData({
      tintSelectedClothID: clothID,
      tintPickerVisible: true,
      tintSelectedLabel: part ? part.clothName : '',
      tintCurrentColor: ov ? ov.color : '#FF0000',
      tintCurrentOpacity: ov ? Math.round(ov.opacity * 100) : 50
    });
  },

  /**
   * 调色板选色
   */
  onTintColorPick(e) {
    const color = e.currentTarget.dataset.color;
    this.setData({ tintCurrentColor: color });
    this.applyCurrentTint();
  },

  /**
   * 透明度滑块拖动中
   */
  onTintOpacityChanging(e) {
    const val = parseInt(e.detail.value);
    this._pendingOpacity = val;
    // 帧合并：同一个事件循环内多次触发只渲染一次
    if (this._tintRenderPending) return;
    this._tintRenderPending = true;
    setTimeout(() => {
      this._tintRenderPending = false;
      if (!this.avatar) return;
      const clothID = this.data.tintSelectedClothID;
      const color = this.data.tintCurrentColor;
      this.avatar.setColorOverlay(clothID, color, this._pendingOpacity / 100);
      this.renderAvatar();
    }, 0);
  },

  /**
   * 透明度滑块松手（最终渲染 + 更新列表状态 + 同步数据）
   */
  onTintOpacityChange(e) {
    const val = parseInt(e.detail.value);
    this._tintRenderPending = false;
    this.setData({ tintCurrentOpacity: val });
    this.applyCurrentTint();
  },

  /**
   * 应用当前调色设置到渲染器
   */
  applyCurrentTint() {
    if (!this.avatar) return;
    const clothID = this.data.tintSelectedClothID;
    const color = this.data.tintCurrentColor;
    const opacity = this.data.tintCurrentOpacity / 100;
    this.avatar.setColorOverlay(clothID, color, opacity);
    this.renderAvatar();
    // 更新列表中的状态
    const tintParts = this.data.tintParts.map(p => {
      if (p.clothID === clothID) {
        return { ...p, hasOverlay: opacity > 0, overlayColor: color, overlayOpacity: Math.round(opacity * 100) };
      }
      return p;
    });
    this.setData({ tintParts });
  },

  /**
   * 移除当前服装的蒙版
   */
  onTintRemove() {
    if (!this.avatar) return;
    const clothID = this.data.tintSelectedClothID;
    this.avatar.removeColorOverlay(clothID);
    this.renderAvatar();
    const tintParts = this.data.tintParts.map(p => {
      if (p.clothID === clothID) {
        return { ...p, hasOverlay: false };
      }
      return p;
    });
    this.setData({ tintParts, tintPickerVisible: false, tintSelectedClothID: -1 });
  },

  /**
   * 清除所有蒙版
   */
  onTintClearAll() {
    if (!this.avatar) return;
    this.avatar.clearAllOverlays();
    this.renderAvatar();
    this.buildTintParts();
    this.setData({ tintPickerVisible: false, tintSelectedClothID: -1 });
    this.showToast('已清除所有调色');
  },

  /**
   * 配色方案切换
   */
  onThemeTap(e) {
    const themeId = e.currentTarget.dataset.themeId;
    const theme = THEME_SCHEMES.find(t => t.id === themeId);
    if (!theme || themeId === this.data.currentThemeId) return;

    this.setData({
      currentThemeId: themeId,
      themeColors: theme.colors
    });
    wx.setStorageSync(STORAGE_KEY_THEME, themeId);
    this.showToast('已切换至「' + theme.name + '」配色');
  },

  /**
   * 分享给好友（转发）
   * 携带当前装扮口令，好友打开即可看到同款装扮
   * 使用 Promise 异步返回，先生成 canvas 截图作为分享卡片图片
   */
  onShareAppMessage() {
    const modelNames = ['旧人模', '新男模', '新女模'];
    const modelName = modelNames[this.data.model] || '旧人模';
    let title = '来看看我在奥拉暖暖搭配的装扮吧~';
    let path = '/pages/index/index';

    // 如果有当前装扮，生成口令附带到分享链接（使用 URL 安全的 token）
    if (this.avatar && this.avatar.clothIDs && this.avatar.clothIDs.length > 0) {
      const token = encodeShareToken(this.data.model, this.avatar.clothIDs, this.avatar.colorOverlays);
      if (token) {
        path = `/pages/index/index?token=${encodeURIComponent(token)}`;
        const fashionVal = this.avatar.getTotalFashionValue();
        title = fashionVal > 0
          ? `${modelName}时尚值${fashionVal}！来奥拉暖暖看看我的搭配~`
          : `来奥拉暖暖看看我的${modelName}搭配~`;
      }
    }

    // 如果有缓存的分享图片，直接使用
    if (this._shareImagePath) {
      return {
        title,
        path,
        imageUrl: this._shareImagePath
      };
    }

    // 否则异步生成截图作为分享图片
    const that = this;
    return {
      title,
      path,
      promise: new Promise((resolve) => {
        that._generateShareImage().then((imgPath) => {
          resolve({
            title,
            path,
            imageUrl: imgPath || ''
          });
        }).catch(() => {
          resolve({ title, path, imageUrl: '' });
        });
      })
    };
  },

  /**
   * 生成分享图片（利用当前 canvas 截图）
   */
  _generateShareImage() {
    return new Promise((resolve) => {
      if (!this.canvas || !this.ctx) {
        resolve('');
        return;
      }
      const w = this.data.canvasWidth;
      const h = this.data.canvasHeight;

      // 保存当前 dialogVisible 状态，临时显示 canvas（hidden 状态下截图可能为空）
      const wasDialogVisible = this.data.dialogVisible;
      if (wasDialogVisible) {
        this.setData({ dialogVisible: false });
      }

      // 重新渲染一帧确保 canvas 内容完整
      this.renderAvatar();

      // 在下一帧画浅粉色背景并截图
      setTimeout(() => {
        // 画浅粉色背景（JPG 不支持透明，默认会变黑）
        this.ctx.save();
        this.ctx.globalCompositeOperation = 'destination-over';
        this.ctx.fillStyle = '#FFE4E8';
        this.ctx.fillRect(0, 0, w, h);
        this.ctx.restore();

        wx.canvasToTempFilePath({
          canvas: this.canvas,
          fileType: 'jpg',
          quality: 0.8,
          success: (res) => {
            this._shareImagePath = res.tempFilePath;
            // 恢复原始画面和弹窗状态
            this.renderAvatar();
            if (wasDialogVisible) {
              this.setData({ dialogVisible: true });
            }
            resolve(res.tempFilePath);
          },
          fail: () => {
            this.renderAvatar();
            if (wasDialogVisible) {
              this.setData({ dialogVisible: true });
            }
            resolve('');
          }
        });
      }, 50);
    });
  },

  /**
   * 分享到朋友圈
   */
  onShareTimeline() {
    const modelNames = ['旧人模', '新男模', '新女模'];
    const modelName = modelNames[this.data.model] || '旧人模';
    let title = '奥拉暖暖 - 奥拉星换装搭配工具';
    let query = '';

    if (this.avatar && this.avatar.clothIDs && this.avatar.clothIDs.length > 0) {
      const token = encodeShareToken(this.data.model, this.avatar.clothIDs, this.avatar.colorOverlays);
      if (token) {
        query = `token=${encodeURIComponent(token)}`;
        const fashionVal = this.avatar.getTotalFashionValue();
        title = fashionVal > 0
          ? `${modelName}时尚值${fashionVal}！奥拉暖暖换装搭配`
          : `来看看我的${modelName}搭配！奥拉暖暖换装搭配`;
      }
    }

    return {
      title,
      query
    };
  },

  /**
   * Toast 提示
   */
  showToast(text) {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.setData({ toastText: text, toastVisible: true });
    this.toastTimer = setTimeout(() => {
      this.setData({ toastVisible: false });
      setTimeout(() => this.setData({ toastText: '' }), 300);
    }, 2000);
  }
});
