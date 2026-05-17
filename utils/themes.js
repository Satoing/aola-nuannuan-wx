/**
 * utils/themes.js - 公共颜色主题定义
 */

const STORAGE_KEY_THEME = 'aola_theme';

const THEME_SCHEMES = [
  {
    id: 'default',
    name: '暖粉',
    desc: '默认甜美少女',
    colors: {
      primary: '#D26482', primaryDark: '#8C2D46', secondary: '#B94669',
      accent: '#D25578', bg: '#F8EBF0', panel: '#FCF3F7', panelActive: '#FFF5F8',
      card: '#FFFAFC', cardSelected: '#F5D7E4', border: '#EBD7DE',
      inputBorder: '#E6C8D4', text: '#50373F', textLight: '#B4919E',
      btnPrimary: '#B94669', btnGroup: ['#C8849A','#BC6884','#A94D6E','#8C2D50'],
      tag: 'rgba(210,90,125,0.85)', spinner: '#D26482', spinnerBg: '#EED4DC',
      toast: 'rgba(140,45,70,0.85)', leftPanel: 'rgba(238,218,225,0.85)',
      rightPanel: 'rgba(252,243,247,0.92)', catActive: '#FFF5F8',
      catAccent: '#D26482', modelActive: '#B94669', modelText: '#8C5A6A',
      modelBg: 'rgba(255,245,248,0.92)', shadow: 'rgba(210,100,130,0.08)',
      thumbBg: '#F8EDF2', clothName: '#553746', loadBg: '#F0DDE4'
    }
  },
  {
    id: 'blue',
    name: '静谧蓝',
    desc: '清爽理性风',
    colors: {
      primary: '#4A90D9', primaryDark: '#2B5EA7', secondary: '#6BAED6',
      accent: '#E85D75', bg: '#EDF4FB', panel: '#F5F9FD', panelActive: '#EAF2FA',
      card: '#FAFCFF', cardSelected: '#D4E6F7', border: '#D0E1F0',
      inputBorder: '#B8D0E8', text: '#2C3E50', textLight: '#8BA4BD',
      btnPrimary: '#4A90D9', btnGroup: ['#6BAED6','#5A9ECE','#4A90D9','#2B5EA7'],
      tag: 'rgba(74,144,217,0.85)', spinner: '#4A90D9', spinnerBg: '#D0E1F0',
      toast: 'rgba(43,94,167,0.85)', leftPanel: 'rgba(208,225,240,0.85)',
      rightPanel: 'rgba(245,249,253,0.92)', catActive: '#EAF2FA',
      catAccent: '#4A90D9', modelActive: '#4A90D9', modelText: '#5A7A99',
      modelBg: 'rgba(234,242,250,0.92)', shadow: 'rgba(74,144,217,0.08)',
      thumbBg: '#E8F0F8', clothName: '#2C3E50', loadBg: '#D0E1F0'
    }
  },
  {
    id: 'green',
    name: '森系绿',
    desc: '自然清新风',
    colors: {
      primary: '#5DAE8B', primaryDark: '#2E7D5B', secondary: '#8CC5A8',
      accent: '#E8845A', bg: '#F0F7F3', panel: '#F6FBF8', panelActive: '#E8F5EE',
      card: '#FAFDFB', cardSelected: '#D2E8DC', border: '#D2E8DC',
      inputBorder: '#B3D6C2', text: '#2D4A3E', textLight: '#91B3A0',
      btnPrimary: '#5DAE8B', btnGroup: ['#8CC5A8','#72B898','#5DAE8B','#2E7D5B'],
      tag: 'rgba(93,174,139,0.85)', spinner: '#5DAE8B', spinnerBg: '#D2E8DC',
      toast: 'rgba(46,125,91,0.85)', leftPanel: 'rgba(210,232,220,0.85)',
      rightPanel: 'rgba(246,251,248,0.92)', catActive: '#E8F5EE',
      catAccent: '#5DAE8B', modelActive: '#5DAE8B', modelText: '#5A8A72',
      modelBg: 'rgba(232,245,238,0.92)', shadow: 'rgba(93,174,139,0.08)',
      thumbBg: '#E8F2EC', clothName: '#2D4A3E', loadBg: '#D2E8DC'
    }
  },
  {
    id: 'purple',
    name: '梦幻紫',
    desc: '优雅神秘风',
    colors: {
      primary: '#9B6BCD', primaryDark: '#6B3FA0', secondary: '#B794D6',
      accent: '#E06B9F', bg: '#F5F0FA', panel: '#FAF7FD', panelActive: '#F0E8F7',
      card: '#FDFAFF', cardSelected: '#E4D4F0', border: '#E0D4EC',
      inputBorder: '#CBBDDB', text: '#3D2A53', textLight: '#A794B8',
      btnPrimary: '#9B6BCD', btnGroup: ['#B794D6','#A980D0','#9B6BCD','#6B3FA0'],
      tag: 'rgba(155,107,205,0.85)', spinner: '#9B6BCD', spinnerBg: '#E0D4EC',
      toast: 'rgba(107,63,160,0.85)', leftPanel: 'rgba(224,212,236,0.85)',
      rightPanel: 'rgba(250,247,253,0.92)', catActive: '#F0E8F7',
      catAccent: '#9B6BCD', modelActive: '#9B6BCD', modelText: '#7A5A99',
      modelBg: 'rgba(240,232,247,0.92)', shadow: 'rgba(155,107,205,0.08)',
      thumbBg: '#F0E8F5', clothName: '#3D2A53', loadBg: '#E0D4EC'
    }
  },
  {
    id: 'orange',
    name: '暮光橙',
    desc: '活力温暖风',
    colors: {
      primary: '#E08A5A', primaryDark: '#B35C2F', secondary: '#EAA87C',
      accent: '#D4577A', bg: '#FBF3EE', panel: '#FDF8F5', panelActive: '#F7ECE3',
      card: '#FFFCFA', cardSelected: '#F0DDD0', border: '#EDDDD2',
      inputBorder: '#DCC8B8', text: '#4A3228', textLight: '#BDA394',
      btnPrimary: '#E08A5A', btnGroup: ['#EAA87C','#E59668','#E08A5A','#B35C2F'],
      tag: 'rgba(224,138,90,0.85)', spinner: '#E08A5A', spinnerBg: '#EDDDD2',
      toast: 'rgba(179,92,47,0.85)', leftPanel: 'rgba(237,221,210,0.85)',
      rightPanel: 'rgba(253,248,245,0.92)', catActive: '#F7ECE3',
      catAccent: '#E08A5A', modelActive: '#E08A5A', modelText: '#99705A',
      modelBg: 'rgba(247,236,227,0.92)', shadow: 'rgba(224,138,90,0.08)',
      thumbBg: '#F5ECE6', clothName: '#4A3228', loadBg: '#EDDDD2'
    }
  },
  {
    id: 'dark',
    name: '暗夜',
    desc: '深色高级风',
    colors: {
      primary: '#E87DA0', primaryDark: '#C95479', secondary: '#F0A8BF',
      accent: '#FFD166', bg: '#1A1520', panel: '#241E2B', panelActive: '#2E2735',
      card: '#2E2735', cardSelected: '#3D3445', border: '#3D3445',
      inputBorder: '#4A4155', text: '#F0E6EF', textLight: '#8A7B91',
      btnPrimary: '#E87DA0', btnGroup: ['#F0A8BF','#EC92B0','#E87DA0','#C95479'],
      tag: 'rgba(232,125,160,0.85)', spinner: '#E87DA0', spinnerBg: '#3D3445',
      toast: 'rgba(201,84,121,0.85)', leftPanel: 'rgba(36,30,43,0.95)',
      rightPanel: 'rgba(36,30,43,0.95)', catActive: '#2E2735',
      catAccent: '#E87DA0', modelActive: '#E87DA0', modelText: '#B8A6C0',
      modelBg: 'rgba(46,39,53,0.92)', shadow: 'rgba(0,0,0,0.2)',
      thumbBg: '#2E2735', clothName: '#F0E6EF', loadBg: '#3D3445'
    }
  },
  {
    id: 'sakura',
    name: '樱花',
    desc: '春日烂漫风',
    colors: {
      primary: '#F48FB1', primaryDark: '#C2185B', secondary: '#F8BBD0',
      accent: '#FF6F91', bg: '#FFF0F5', panel: '#FFF5F9', panelActive: '#FFE8F0',
      card: '#FFFAFC', cardSelected: '#FFDFEA', border: '#F5D5E0',
      inputBorder: '#F0C0D0', text: '#5D2040', textLight: '#C48BA0',
      btnPrimary: '#F48FB1', btnGroup: ['#F8BBD0','#F6A5C0','#F48FB1','#C2185B'],
      tag: 'rgba(244,143,177,0.85)', spinner: '#F48FB1', spinnerBg: '#F5D5E0',
      toast: 'rgba(194,24,91,0.85)', leftPanel: 'rgba(255,223,234,0.85)',
      rightPanel: 'rgba(255,245,249,0.92)', catActive: '#FFE8F0',
      catAccent: '#F48FB1', modelActive: '#F48FB1', modelText: '#A0607A',
      modelBg: 'rgba(255,232,240,0.92)', shadow: 'rgba(244,143,177,0.08)',
      thumbBg: '#FFF0F5', clothName: '#5D2040', loadBg: '#FFDFEA'
    }
  },
  {
    id: 'mint',
    name: '薄荷',
    desc: '清凉薄荷风',
    colors: {
      primary: '#26A69A', primaryDark: '#00796B', secondary: '#80CBC4',
      accent: '#FF8A65', bg: '#E8F5F2', panel: '#F0FAF8', panelActive: '#DFF2EE',
      card: '#F8FDFB', cardSelected: '#B2DFDB', border: '#C8E6E0',
      inputBorder: '#A8D8CE', text: '#1A3A34', textLight: '#80A99E',
      btnPrimary: '#26A69A', btnGroup: ['#80CBC4','#52B8AD','#26A69A','#00796B'],
      tag: 'rgba(38,166,154,0.85)', spinner: '#26A69A', spinnerBg: '#C8E6E0',
      toast: 'rgba(0,121,107,0.85)', leftPanel: 'rgba(200,230,224,0.85)',
      rightPanel: 'rgba(240,250,248,0.92)', catActive: '#DFF2EE',
      catAccent: '#26A69A', modelActive: '#26A69A', modelText: '#5A8A82',
      modelBg: 'rgba(223,242,238,0.92)', shadow: 'rgba(38,166,154,0.08)',
      thumbBg: '#E8F2EF', clothName: '#1A3A34', loadBg: '#C8E6E0'
    }
  },
  {
    id: 'lavender',
    name: '薰衣草',
    desc: '浪漫薰衣草',
    colors: {
      primary: '#B39DDB', primaryDark: '#7E57C2', secondary: '#D1C4E9',
      accent: '#F06292', bg: '#F3EFF8', panel: '#F9F7FC', panelActive: '#EDE7F6',
      card: '#FCFAFF', cardSelected: '#D8CEF0', border: '#E0D6EC',
      inputBorder: '#CBBEE0', text: '#311B5C', textLight: '#9B8BB5',
      btnPrimary: '#B39DDB', btnGroup: ['#D1C4E9','#C2B0E2','#B39DDB','#7E57C2'],
      tag: 'rgba(179,157,219,0.85)', spinner: '#B39DDB', spinnerBg: '#E0D6EC',
      toast: 'rgba(126,87,194,0.85)', leftPanel: 'rgba(224,214,236,0.85)',
      rightPanel: 'rgba(249,247,252,0.92)', catActive: '#EDE7F6',
      catAccent: '#B39DDB', modelActive: '#B39DDB', modelText: '#8070A0',
      modelBg: 'rgba(237,231,246,0.92)', shadow: 'rgba(179,157,219,0.08)',
      thumbBg: '#F0EBF5', clothName: '#311B5C', loadBg: '#E0D6EC'
    }
  },
  {
    id: 'caramel',
    name: '焦糖',
    desc: '温柔奶茶色',
    colors: {
      primary: '#C49A6C', primaryDark: '#8B6914', secondary: '#D4B896',
      accent: '#E07050', bg: '#FAF5EF', panel: '#FDF9F4', panelActive: '#F2EAE0',
      card: '#FFFCF8', cardSelected: '#E8D8C4', border: '#E6D9CA',
      inputBorder: '#D5C4B0', text: '#4A3520', textLight: '#A89280',
      btnPrimary: '#C49A6C', btnGroup: ['#D4B896','#CCa880','#C49A6C','#8B6914'],
      tag: 'rgba(196,154,108,0.85)', spinner: '#C49A6C', spinnerBg: '#E6D9CA',
      toast: 'rgba(139,105,20,0.85)', leftPanel: 'rgba(230,217,202,0.85)',
      rightPanel: 'rgba(253,249,244,0.92)', catActive: '#F2EAE0',
      catAccent: '#C49A6C', modelActive: '#C49A6C', modelText: '#8A7560',
      modelBg: 'rgba(242,234,224,0.92)', shadow: 'rgba(196,154,108,0.08)',
      thumbBg: '#F5EEE5', clothName: '#4A3520', loadBg: '#E6D9CA'
    }
  },
  {
    id: 'ocean',
    name: '深海',
    desc: '深邃海洋风',
    colors: {
      primary: '#0288D1', primaryDark: '#01579B', secondary: '#4FC3F7',
      accent: '#FFB74D', bg: '#E3F2FD', panel: '#EDF7FE', panelActive: '#DCEEF9',
      card: '#F5FBFF', cardSelected: '#BBDEFB', border: '#C5DCF0',
      inputBorder: '#A8CCE6', text: '#0D2B3E', textLight: '#6D96B0',
      btnPrimary: '#0288D1', btnGroup: ['#4FC3F7','#29B6F6','#0288D1','#01579B'],
      tag: 'rgba(2,136,209,0.85)', spinner: '#0288D1', spinnerBg: '#C5DCF0',
      toast: 'rgba(1,87,155,0.85)', leftPanel: 'rgba(197,220,240,0.85)',
      rightPanel: 'rgba(237,247,254,0.92)', catActive: '#DCEEF9',
      catAccent: '#0288D1', modelActive: '#0288D1', modelText: '#4A7A96',
      modelBg: 'rgba(220,238,249,0.92)', shadow: 'rgba(2,136,209,0.08)',
      thumbBg: '#E5EFF7', clothName: '#0D2B3E', loadBg: '#BBDEFB'
    }
  },
  {
    id: 'rose',
    name: '玫瑰金',
    desc: '轻奢典雅风',
    colors: {
      primary: '#C07A8E', primaryDark: '#8E4C5C', secondary: '#D4A0AE',
      accent: '#D4956A', bg: '#FAF2F4', panel: '#FDF7F8', panelActive: '#F5EAED',
      card: '#FFFAFB', cardSelected: '#F0D8DE', border: '#EDDCE0',
      inputBorder: '#DFCBD0', text: '#4D2830', textLight: '#B08A92',
      btnPrimary: '#C07A8E', btnGroup: ['#D4A0AE','#CA8D9E','#C07A8E','#8E4C5C'],
      tag: 'rgba(192,122,142,0.85)', spinner: '#C07A8E', spinnerBg: '#EDDCE0',
      toast: 'rgba(142,76,92,0.85)', leftPanel: 'rgba(237,220,224,0.85)',
      rightPanel: 'rgba(253,247,248,0.92)', catActive: '#F5EAED',
      catAccent: '#C07A8E', modelActive: '#C07A8E', modelText: '#99686E',
      modelBg: 'rgba(245,234,237,0.92)', shadow: 'rgba(192,122,142,0.08)',
      thumbBg: '#F5ECF0', clothName: '#4D2830', loadBg: '#F0D8DE'
    }
  },
  {
    id: 'midnight',
    name: '午夜蓝',
    desc: '深蓝静谧风',
    colors: {
      primary: '#5C6BC0', primaryDark: '#303F9F', secondary: '#9FA8DA',
      accent: '#FFD54F', bg: '#151B30', panel: '#1C2240', panelActive: '#242B4A',
      card: '#232A48', cardSelected: '#2E3660', border: '#2E3660',
      inputBorder: '#3A4270', text: '#E8ECF4', textLight: '#7A82A8',
      btnPrimary: '#5C6BC0', btnGroup: ['#9FA8DA','#7E8ACC','#5C6BC0','#303F9F'],
      tag: 'rgba(92,107,192,0.85)', spinner: '#5C6BC0', spinnerBg: '#2E3660',
      toast: 'rgba(48,63,159,0.85)', leftPanel: 'rgba(28,34,64,0.95)',
      rightPanel: 'rgba(28,34,64,0.95)', catActive: '#242B4A',
      catAccent: '#5C6BC0', modelActive: '#5C6BC0', modelText: '#8890B5',
      modelBg: 'rgba(36,43,74,0.92)', shadow: 'rgba(0,0,0,0.2)',
      thumbBg: '#232A48', clothName: '#E8ECF4', loadBg: '#2E3660'
    }
  },
  {
    id: 'peach',
    name: '蜜桃',
    desc: '甜蜜蜜桃风',
    colors: {
      primary: '#FF8A80', primaryDark: '#D32F2F', secondary: '#FFAB91',
      accent: '#FF6E40', bg: '#FFF5F0', panel: '#FFF9F5', panelActive: '#FFEEE6',
      card: '#FFFCFA', cardSelected: '#FFD6CC', border: '#FFE0D6',
      inputBorder: '#FFCABF', text: '#4E2018', textLight: '#C08878',
      btnPrimary: '#FF8A80', btnGroup: ['#FFAB91','#FF9A8A','#FF8A80','#D32F2F'],
      tag: 'rgba(255,138,128,0.85)', spinner: '#FF8A80', spinnerBg: '#FFE0D6',
      toast: 'rgba(211,47,47,0.85)', leftPanel: 'rgba(255,224,214,0.85)',
      rightPanel: 'rgba(255,249,245,0.92)', catActive: '#FFEEE6',
      catAccent: '#FF8A80', modelActive: '#FF8A80', modelText: '#A06858',
      modelBg: 'rgba(255,238,230,0.92)', shadow: 'rgba(255,138,128,0.08)',
      thumbBg: '#FFF0EA', clothName: '#4E2018', loadBg: '#FFD6CC'
    }
  },
  {
    id: 'morandi',
    name: '莫兰迪',
    desc: '高级灰调风',
    colors: {
      primary: '#A0998C', primaryDark: '#6D675C', secondary: '#BEB8AD',
      accent: '#C8907A', bg: '#F0EDEA', panel: '#F6F4F2', panelActive: '#EAE6E2',
      card: '#FAF9F8', cardSelected: '#DDD8D2', border: '#DDD8D2',
      inputBorder: '#CCC6BE', text: '#3E3A36', textLight: '#9E978E',
      btnPrimary: '#A0998C', btnGroup: ['#BEB8AD','#B0A99C','#A0998C','#6D675C'],
      tag: 'rgba(160,153,140,0.85)', spinner: '#A0998C', spinnerBg: '#DDD8D2',
      toast: 'rgba(109,103,92,0.85)', leftPanel: 'rgba(221,216,210,0.85)',
      rightPanel: 'rgba(246,244,242,0.92)', catActive: '#EAE6E2',
      catAccent: '#A0998C', modelActive: '#A0998C', modelText: '#807A72',
      modelBg: 'rgba(234,230,226,0.92)', shadow: 'rgba(160,153,140,0.08)',
      thumbBg: '#EDEAE7', clothName: '#3E3A36', loadBg: '#DDD8D2'
    }
  },
  {
    id: 'cyan',
    name: '天青',
    desc: '雨后天青色',
    colors: {
      primary: '#0097A7', primaryDark: '#006064', secondary: '#4DD0E1',
      accent: '#FF7043', bg: '#E0F7FA', panel: '#ECF9FB', panelActive: '#D4F1F5',
      card: '#F5FDFE', cardSelected: '#B2EBF2', border: '#C2E8EE',
      inputBorder: '#A0D8E0', text: '#0A2E33', textLight: '#6A9DA5',
      btnPrimary: '#0097A7', btnGroup: ['#4DD0E1','#26C6DA','#0097A7','#006064'],
      tag: 'rgba(0,151,167,0.85)', spinner: '#0097A7', spinnerBg: '#C2E8EE',
      toast: 'rgba(0,96,100,0.85)', leftPanel: 'rgba(194,232,238,0.85)',
      rightPanel: 'rgba(236,249,251,0.92)', catActive: '#D4F1F5',
      catAccent: '#0097A7', modelActive: '#0097A7', modelText: '#4A8A92',
      modelBg: 'rgba(212,241,245,0.92)', shadow: 'rgba(0,151,167,0.08)',
      thumbBg: '#E3F2F5', clothName: '#0A2E33', loadBg: '#B2EBF2'
    }
  },
  {
    id: 'wine',
    name: '酒红',
    desc: '复古酒红风',
    colors: {
      primary: '#AD1457', primaryDark: '#880E4F', secondary: '#D81B60',
      accent: '#FFB300', bg: '#FCF0F4', panel: '#FDF5F8', panelActive: '#F5E2EA',
      card: '#FFFAFC', cardSelected: '#F3CDD8', border: '#F0D0DA',
      inputBorder: '#E4B8C4', text: '#3E0E20', textLight: '#B07888',
      btnPrimary: '#AD1457', btnGroup: ['#D81B60','#C2185B','#AD1457','#880E4F'],
      tag: 'rgba(173,20,87,0.85)', spinner: '#AD1457', spinnerBg: '#F0D0DA',
      toast: 'rgba(136,14,79,0.85)', leftPanel: 'rgba(240,208,218,0.85)',
      rightPanel: 'rgba(253,245,248,0.92)', catActive: '#F5E2EA',
      catAccent: '#AD1457', modelActive: '#AD1457', modelText: '#8A4060',
      modelBg: 'rgba(245,226,234,0.92)', shadow: 'rgba(173,20,87,0.08)',
      thumbBg: '#F8EAF0', clothName: '#3E0E20', loadBg: '#F3CDD8'
    }
  }
];

/**
 * 根据存储的主题ID获取颜色方案
 * @returns {{ themeId: string, colors: object }}
 */
function getStoredThemeColors() {
  const savedId = wx.getStorageSync(STORAGE_KEY_THEME) || 'default';
  const theme = THEME_SCHEMES.find(t => t.id === savedId) || THEME_SCHEMES[0];
  return { themeId: theme.id, colors: theme.colors };
}

module.exports = {
  THEME_SCHEMES,
  STORAGE_KEY_THEME,
  getStoredThemeColors
};
