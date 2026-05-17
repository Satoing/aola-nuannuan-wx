/**
 * avatarRenderer.js - 角色渲染器（对应 C++ AvatarRenderer）
 * 使用 Canvas 2D 渲染角色部件
 */
const { BodyHideFlags, ClothClassify } = require('./clothDefine');
const configLoader = require('./configLoader');

// 裁剪模式
const ClipMode = {
  CLIP_NONE: 0,
  CLIP_SHOW_UPPER: 1,
  CLIP_SHOW_LOWER: 2
};

// SkinPosInfo 常量
const POS_DI_SE_SHOU_BI_QIAN = 36;
const POS_DI_SE_SHOU_BI_HOU = 67;
const POS_DI_SE_QU_GAN_HE_TUI = 53;
const POS_DI_SE_QU_GAN = 54;
const POS_DI_SE_TUI = 55;

class AvatarRenderer {
  constructor() {
    this.model = 0;
    this.clothIDs = [];
    this.defaultSkinMap = {};
    this.extraDefaultPositions = [];
    this.extraDefaultClothIDs = [];
    this.renderParts = [];   // 渲染部件列表
    this.dirty = true;
    this.loading = false;
    this.colorOverlays = {};  // clothID -> { color: '#RRGGBB', opacity: 0.0~1.0 }
    this._offscreenCanvas = null; // 离屏 Canvas（由外部注入）
    this._offscreenCtx = null;
  }

  /**
   * 设置离屏 Canvas（用于精确蒙版渲染，避免颜色溢出到其他部件）
   * @param {Canvas} canvas - 离屏 canvas 节点
   */
  setOffscreenCanvas(canvas) {
    this._offscreenCanvas = canvas;
    this._offscreenCtx = canvas ? canvas.getContext('2d') : null;
  }

  /**
   * 设置某件服装的颜色蒙版
   * @param {number} clothID - 服装ID
   * @param {string} color - 蒙版颜色 '#RRGGBB'
   * @param {number} opacity - 不透明度 0.0~1.0
   */
  setColorOverlay(clothID, color, opacity) {
    if (opacity <= 0) {
      delete this.colorOverlays[clothID];
    } else {
      this.colorOverlays[clothID] = { color, opacity: Math.min(1, Math.max(0, opacity)) };
    }
  }

  /**
   * 移除某件服装的颜色蒙版
   */
  removeColorOverlay(clothID) {
    delete this.colorOverlays[clothID];
  }

  /**
   * 清除所有颜色蒙版
   */
  clearAllOverlays() {
    this.colorOverlays = {};
  }

  setModel(model) {
    this.model = model;
  }

  setClothes(clothIDs) {
    this.clothIDs = [...clothIDs];
    this.checkAndRestoreDefaults();
    this.dirty = true;
  }

  setDefaultSkinMap(skinMap) {
    this.defaultSkinMap = { ...skinMap };
  }

  setExtraDefaults(positions, clothIDs) {
    this.extraDefaultPositions = [...positions];
    this.extraDefaultClothIDs = [...clothIDs];
  }

  addCloth(clothID) {
    if (this.clothIDs.includes(clothID)) return;
    const g_clothData = configLoader.getClothData();
    const newCloth = g_clothData[clothID];
    if (!newCloth) return;

    // 收集新服装的非 forHide 挂载点
    const newPositions = new Set();
    for (const part of newCloth.clothParts) {
      if (!part.forHide) newPositions.add(part.clothesPos);
    }

    // 移除冲突服装
    this.clothIDs = this.clothIDs.filter(id => {
      const cloth = g_clothData[id];
      if (!cloth) return true;
      for (const part of cloth.clothParts) {
        if (!part.forHide && newPositions.has(part.clothesPos)) return false;
      }
      return true;
    });

    this.clothIDs.push(clothID);
    this.checkAndRestoreDefaults();
    this.dirty = true;
  }

  removeCloth(clothID) {
    this.clothIDs = this.clothIDs.filter(id => id !== clothID);
    this.checkAndRestoreDefaults();
    this.dirty = true;
  }

  isWearing(clothID) {
    return this.clothIDs.includes(clothID);
  }

  getTotalFashionValue() {
    const g_clothData = configLoader.getClothData();
    let total = 0;
    for (const id of this.clothIDs) {
      if (g_clothData[id]) total += g_clothData[id].clothVal;
    }
    return total;
  }

  /**
   * 检查并补回缺失的默认服装（对应 C++ CheckAndRestoreDefaults）
   */
  checkAndRestoreDefaults() {
    const g_clothData = configLoader.getClothData();
    const defaultIds = { ...this.defaultSkinMap };

    // 遍历当前穿着，移除已覆盖的挂载点
    for (const clothID of this.clothIDs) {
      const cloth = g_clothData[clothID];
      if (!cloth) continue;
      for (const part of cloth.clothParts) {
        if (part.forHide) continue;
        delete defaultIds[part.clothesPos];
      }
    }

    // 补回缺失的默认服装
    const shouldRestore = new Set(Object.values(defaultIds));
    for (const defID of shouldRestore) {
      if (!this.clothIDs.includes(defID)) {
        this.clothIDs.push(defID);
      }
    }

    // 额外默认部件检查
    for (let i = 0; i < this.extraDefaultPositions.length && i < this.extraDefaultClothIDs.length; i++) {
      const extraPos = this.extraDefaultPositions[i];
      const extraClothID = this.extraDefaultClothIDs[i];
      if (extraPos <= 0 || extraClothID <= 0) continue;

      let hasPos = false;
      for (const clothID of this.clothIDs) {
        const cloth = g_clothData[clothID];
        if (!cloth) continue;
        for (const part of cloth.clothParts) {
          if (!part.forHide && part.clothesPos === extraPos) {
            hasPos = true;
            break;
          }
        }
        if (hasPos) break;
      }

      if (!hasPos && !this.clothIDs.includes(extraClothID)) {
        this.clothIDs.push(extraClothID);
      }
    }
  }

  /**
   * 加载所有部件资源（异步）
   * 返回 Promise，完成后 this.renderParts 会更新
   */
  async loadParts() {
    if (!this.dirty) return;
    this.dirty = false;
    this.loading = true;

    const g_clothData = configLoader.getClothData();
    const g_clothAffectBody = configLoader.getClothAffectBody();

    // 计算 hideBodyParts
    let hideBodyParts = 0;
    for (const clothID of this.clothIDs) {
      if (g_clothAffectBody[clothID] !== undefined) {
        hideBodyParts |= g_clothAffectBody[clothID];
      }
    }

    // 收集 forHide 部件占据的挂载点
    const hidePositions = new Set();
    for (const clothID of this.clothIDs) {
      const cloth = g_clothData[clothID];
      if (!cloth) continue;
      for (const part of cloth.clothParts) {
        if (part.forHide) hidePositions.add(part.clothesPos);
      }
    }

    // 收集待加载部件
    const loadInfos = [];
    for (const clothID of this.clothIDs) {
      const cloth = g_clothData[clothID];
      if (!cloth) continue;
      for (const part of cloth.clothParts) {
        if (part.forHide) continue;
        if (hidePositions.has(part.clothesPos)) continue;

        if (part.clothesPos === POS_DI_SE_SHOU_BI_QIAN && (hideBodyParts & BodyHideFlags.HIDE_RIGHT_HAND)) continue;
        if (part.clothesPos === POS_DI_SE_SHOU_BI_HOU && (hideBodyParts & BodyHideFlags.HIDE_LEFT_HAND)) continue;

        let clipMode = ClipMode.CLIP_NONE;
        if (part.clothesPos === POS_DI_SE_QU_GAN_HE_TUI) {
          const hideLeg = (hideBodyParts & BodyHideFlags.HIDE_LEG) !== 0;
          const hideUp = (hideBodyParts & BodyHideFlags.HIDE_UP_BODY) !== 0;
          if (hideLeg && hideUp) continue;
          if (hideLeg) clipMode = ClipMode.CLIP_SHOW_UPPER;
          if (hideUp) clipMode = ClipMode.CLIP_SHOW_LOWER;
        }
        if (part.clothesPos === POS_DI_SE_TUI && (hideBodyParts & BodyHideFlags.HIDE_LEG)) continue;
        if (part.clothesPos === POS_DI_SE_QU_GAN && (hideBodyParts & BodyHideFlags.HIDE_UP_BODY)) continue;

        loadInfos.push({
          clothID: cloth.clothID,
          clothesPos: part.clothesPos,
          classify: cloth.classify,
          pngUrl: configLoader.getPngURL(cloth, part, this.model),
          jsonUrl: configLoader.getJsonURL(cloth, part, this.model),
          clipMode
        });
      }
    }

    if (loadInfos.length === 0) {
      this.renderParts = [];
      this.loading = false;
      return;
    }

    // 并发下载所有部件的坐标JSON
    const results = await Promise.all(
      loadInfos.map(async (info) => {
        let posX = 0, posY = 0;
        try {
          const jsonData = await new Promise((resolve, reject) => {
            wx.request({
              url: info.jsonUrl,
              dataType: 'json',
              timeout: 15000,
              success(res) {
                if (res.statusCode === 200) resolve(res.data);
                else reject(new Error('HTTP ' + res.statusCode));
              },
              fail: reject
            });
          });
          if (jsonData && jsonData.rect) {
            posX = jsonData.rect[0];
            posY = jsonData.rect[1];
          }
        } catch (e) {
          // 坐标获取失败使用默认 0,0
        }

        return {
          clothID: info.clothID,
          clothesPos: info.clothesPos,
          classify: info.classify,
          pngUrl: info.pngUrl,
          posX,
          posY,
          clipMode: info.clipMode
        };
      })
    );

    // 按 clothesPos 从大到小排序（大的在底层先绘制）
    results.sort((a, b) => b.clothesPos - a.clothesPos);

    this.renderParts = results;
    this.loading = false;
    console.log('加载完成:', this.renderParts.length, '个部件');
  }

  /**
   * 渲染角色到 Canvas（对应 C++ AvatarRenderer::Render）
   * @param {CanvasRenderingContext2D} ctx - Canvas 2D 上下文
   * @param {number} centerX - 中心X
   * @param {number} bottomY - 脚底Y
   * @param {Object} imageCache - 图片缓存 { url -> Image }
   */
  render(ctx, centerX, bottomY, imageCache, extraScale, canvasSize) {
    const SCALE = 1.67;
    const viewScale = extraScale || 1.0;
    const modelScale = ((this.model === 0) ? 0.55 : 1.0) * viewScale;

    const isBgOrFg = (classify) => {
      return classify === ClothClassify.CLASSIFY_OLD_BG || classify === ClothClassify.CLASSIFY_NEW_BG;
    };

    // 遮罩参数
    const CLIP_UPPER_X = Math.floor(-48.45 * SCALE * modelScale);
    const CLIP_UPPER_Y = Math.floor(-259.05 * SCALE * modelScale);
    const CLIP_UPPER_W = Math.floor(113.0 * SCALE * modelScale);
    const CLIP_UPPER_H = Math.floor(130.0 * SCALE * modelScale);
    const CLIP_LOWER_X = Math.floor(-78.45 * SCALE * modelScale);
    const CLIP_LOWER_Y = Math.floor(-131.0 * SCALE * modelScale);
    const CLIP_LOWER_W = Math.floor(130.0 * SCALE * modelScale);
    const CLIP_LOWER_H = Math.floor(170.0 * SCALE * modelScale);

    // 收集哪些 clothID 需要染色
    const tintedClothIDs = new Set();
    for (const id in this.colorOverlays) {
      if (this.colorOverlays[id].opacity > 0) tintedClothIDs.add(parseInt(id));
    }

    // 按 clothID 将连续需要染色的部件分组绘制
    for (let i = 0; i < this.renderParts.length; i++) {
      const rp = this.renderParts[i];
      const img = imageCache[rp.pngUrl];
      if (!img) continue;

      let dx, dy, dw, dh;
      if (isBgOrFg(rp.classify)) {
        if (canvasSize) {
          const scaleW = canvasSize.w / img.width;
          const scaleH = canvasSize.h / img.height;
          const bgScale = Math.max(scaleW, scaleH);
          dw = Math.floor(img.width * bgScale);
          dh = Math.floor(img.height * bgScale);
          dx = Math.floor((canvasSize.w - dw) / 2);
          dy = Math.floor((canvasSize.h - dh) / 2);
        } else {
          dx = centerX + Math.floor(rp.posX * viewScale);
          dy = bottomY + Math.floor(rp.posY * viewScale);
          dw = Math.floor(img.width * viewScale);
          dh = Math.floor(img.height * viewScale);
        }
      } else {
        dx = centerX + Math.floor(rp.posX * modelScale);
        dy = bottomY + Math.floor(rp.posY * modelScale);
        dw = Math.floor(img.width * modelScale);
        dh = Math.floor(img.height * modelScale);
      }

      const ov = this.colorOverlays[rp.clothID];
      const needTint = ov && ov.opacity > 0 && !isBgOrFg(rp.classify);

      if (needTint && this._offscreenCanvas && this._offscreenCtx) {
        // --- 使用离屏 Canvas 精确染色 ---
        const offCanvas = this._offscreenCanvas;
        const offCtx = this._offscreenCtx;
        const ow = offCanvas.width;
        const oh = offCanvas.height;

        // 清空离屏画布
        offCtx.globalCompositeOperation = 'source-over';
        offCtx.globalAlpha = 1.0;
        offCtx.clearRect(0, 0, ow, oh);

        // 在离屏画布上绘制该部件（使用与主画布相同的逻辑坐标）
        if (rp.clipMode !== ClipMode.CLIP_NONE) {
          offCtx.save();
          let clipRect;
          if (rp.clipMode === ClipMode.CLIP_SHOW_UPPER) {
            clipRect = { x: centerX + CLIP_UPPER_X, y: bottomY + CLIP_UPPER_Y, w: CLIP_UPPER_W, h: CLIP_UPPER_H };
          } else {
            clipRect = { x: centerX + CLIP_LOWER_X, y: bottomY + CLIP_LOWER_Y, w: CLIP_LOWER_W, h: CLIP_LOWER_H };
          }
          offCtx.beginPath();
          offCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
          offCtx.clip();
          offCtx.drawImage(img, dx, dy, dw, dh);
          offCtx.restore();
        } else {
          offCtx.drawImage(img, dx, dy, dw, dh);
        }

        // 在离屏画布上用 source-atop 叠加颜色（只作用于已绘制的非透明像素）
        offCtx.globalCompositeOperation = 'source-atop';
        offCtx.globalAlpha = ov.opacity;
        offCtx.fillStyle = ov.color;
        offCtx.fillRect(0, 0, ow, oh);
        offCtx.globalAlpha = 1.0;
        offCtx.globalCompositeOperation = 'source-over';

        // 将离屏结果合成到主画布（离屏尺寸=逻辑尺寸，主 canvas 已 scale(dpr)）
        const logicW = canvasSize ? canvasSize.w : ow;
        const logicH = canvasSize ? canvasSize.h : oh;
        ctx.drawImage(offCanvas, 0, 0, ow, oh, 0, 0, logicW, logicH);
      } else {
        // --- 无蒙版，直接绘制 ---
        if (rp.clipMode !== ClipMode.CLIP_NONE) {
          ctx.save();
          let clipRect;
          if (rp.clipMode === ClipMode.CLIP_SHOW_UPPER) {
            clipRect = { x: centerX + CLIP_UPPER_X, y: bottomY + CLIP_UPPER_Y, w: CLIP_UPPER_W, h: CLIP_UPPER_H };
          } else {
            clipRect = { x: centerX + CLIP_LOWER_X, y: bottomY + CLIP_LOWER_Y, w: CLIP_LOWER_W, h: CLIP_LOWER_H };
          }
          ctx.beginPath();
          ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
          ctx.clip();
          ctx.drawImage(img, dx, dy, dw, dh);
          ctx.restore();
        } else {
          ctx.drawImage(img, dx, dy, dw, dh);
        }
      }
    }
  }

  /**
   * 渲染角色到 Canvas（跳过背景/前景图层，用于透明背景截图）
   * @param {CanvasRenderingContext2D} ctx - Canvas 2D 上下文
   * @param {number} centerX - 中心X
   * @param {number} bottomY - 脚底Y
   * @param {Object} imageCache - 图片缓存 { url -> Image }
   * @param {number} extraScale - 额外缩放
   */
  renderTransparent(ctx, centerX, bottomY, imageCache, extraScale) {
    const SCALE = 1.67;
    const viewScale = extraScale || 1.0;
    const modelScale = ((this.model === 0) ? 0.55 : 1.0) * viewScale;

    const isBgOrFg = (classify) => {
      return classify === ClothClassify.CLASSIFY_OLD_BG || classify === ClothClassify.CLASSIFY_NEW_BG;
    };

    // 遮罩参数
    const CLIP_UPPER_X = Math.floor(-48.45 * SCALE * modelScale);
    const CLIP_UPPER_Y = Math.floor(-259.05 * SCALE * modelScale);
    const CLIP_UPPER_W = Math.floor(113.0 * SCALE * modelScale);
    const CLIP_UPPER_H = Math.floor(130.0 * SCALE * modelScale);
    const CLIP_LOWER_X = Math.floor(-78.45 * SCALE * modelScale);
    const CLIP_LOWER_Y = Math.floor(-131.0 * SCALE * modelScale);
    const CLIP_LOWER_W = Math.floor(130.0 * SCALE * modelScale);
    const CLIP_LOWER_H = Math.floor(170.0 * SCALE * modelScale);

    for (const rp of this.renderParts) {
      const img = imageCache[rp.pngUrl];
      if (!img) continue;

      // 跳过背景/前景图层
      if (isBgOrFg(rp.classify)) continue;

      const dx = centerX + Math.floor(rp.posX * modelScale);
      const dy = bottomY + Math.floor(rp.posY * modelScale);
      const dw = Math.floor(img.width * modelScale);
      const dh = Math.floor(img.height * modelScale);

      const ov = this.colorOverlays[rp.clothID];
      const needTint = ov && ov.opacity > 0;

      if (needTint && this._offscreenCanvas && this._offscreenCtx) {
        const offCanvas = this._offscreenCanvas;
        const offCtx = this._offscreenCtx;
        const ow = offCanvas.width;
        const oh = offCanvas.height;

        offCtx.globalCompositeOperation = 'source-over';
        offCtx.globalAlpha = 1.0;
        offCtx.clearRect(0, 0, ow, oh);

        if (rp.clipMode !== ClipMode.CLIP_NONE) {
          offCtx.save();
          let clipRect;
          if (rp.clipMode === ClipMode.CLIP_SHOW_UPPER) {
            clipRect = { x: centerX + CLIP_UPPER_X, y: bottomY + CLIP_UPPER_Y, w: CLIP_UPPER_W, h: CLIP_UPPER_H };
          } else {
            clipRect = { x: centerX + CLIP_LOWER_X, y: bottomY + CLIP_LOWER_Y, w: CLIP_LOWER_W, h: CLIP_LOWER_H };
          }
          offCtx.beginPath();
          offCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
          offCtx.clip();
          offCtx.drawImage(img, dx, dy, dw, dh);
          offCtx.restore();
        } else {
          offCtx.drawImage(img, dx, dy, dw, dh);
        }

        offCtx.globalCompositeOperation = 'source-atop';
        offCtx.globalAlpha = ov.opacity;
        offCtx.fillStyle = ov.color;
        offCtx.fillRect(0, 0, ow, oh);
        offCtx.globalAlpha = 1.0;
        offCtx.globalCompositeOperation = 'source-over';

        // 离屏画布尺寸=逻辑尺寸，主 canvas 已 scale(dpr)
        ctx.drawImage(offCanvas, 0, 0, ow, oh, 0, 0, ow, oh);
      } else {
        if (rp.clipMode !== ClipMode.CLIP_NONE) {
          ctx.save();
          let clipRect;
          if (rp.clipMode === ClipMode.CLIP_SHOW_UPPER) {
            clipRect = { x: centerX + CLIP_UPPER_X, y: bottomY + CLIP_UPPER_Y, w: CLIP_UPPER_W, h: CLIP_UPPER_H };
          } else {
            clipRect = { x: centerX + CLIP_LOWER_X, y: bottomY + CLIP_LOWER_Y, w: CLIP_LOWER_W, h: CLIP_LOWER_H };
          }
          ctx.beginPath();
          ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
          ctx.clip();
          ctx.drawImage(img, dx, dy, dw, dh);
          ctx.restore();
        } else {
          ctx.drawImage(img, dx, dy, dw, dh);
        }
      }
    }
  }
}

module.exports = {
  AvatarRenderer,
  ClipMode
};
