const GameClient = require('../../utils/gameClient')
const { getStoredThemeColors } = require('../../utils/themes')
const { getPetName, getRaceIdByName, getPetIconURL } = require('../../utils/configLoader')

// 本地存储 key
const STORAGE_KEY_ACCOUNTS = 'aola_accounts'
const STORAGE_KEY_CMD = 'aola_last_cmd'

Page({
  data: {
    // 自定义导航栏
    statusBarHeight: 0,
    navBarHeight: 0,
    // 主题颜色
    themeColors: {},
    // 发包命令文本
    cmdText: '',
    // 账号列表 [{account, password, role_index, login_type, selected, status, nickName, errorMsg}]
    accounts: [],
    // 全选状态
    allSelected: false,
    // 执行状态
    executing: false,
    currentIndex: 0,
    runningCount: 0,
    totalCount: 0,
    // 预查询状态
    preQuerying: false,
    preQueryDone: 0,
    preQueryTotal: 0,
    // 日志
    logs: [],
    logScrollId: '',
    // 日志展开/收起
    logExpanded: true,
    // 添加账号弹窗
    showAddModal: false,
    newAccount: {
      account: '',
      password: '',
      login_type: 'account',
      role_index: 'ALL'
    },
    // 侧边栏
    sidebarOpen: false,
    // 当前 tab: packet / accounts
    currentTab: 'packet',
    // 角色选择弹窗
    showRoleModal: false,
    roleListLoading: false,
    roleList: [],
    // 角色登录状态
    roleLoggedIn: false,
    roleNickName: '',
    roleAccountName: '',
    // 亚比查看
    petViewTab: '',  // bag / egg / house
    petLoading: false,
    petList: [],
    // 仓库分页
    housePetPage: 1,
    housePetPageSize: 50,
    housePetTotal: 0,
    housePetTotalPages: 0,
    houseLoadingMore: false,
    houseNoMore: false,
    // 亚比详情弹窗
    showPetDetail: false,
    petDetailName: '',
    petDetailRaceId: 0,
    petDetailIconURL: '',
    petDetailIconError: false,
    // 星币
    roleXingbi: 0
  },

  onBackTap() {
    wx.navigateBack({ delta: 1 })
  },

  // ====================== 侧边栏 ======================

  onToggleSidebar() {
    this.setData({ sidebarOpen: !this.data.sidebarOpen })
  },

  onCloseSidebar() {
    this.setData({ sidebarOpen: false })
  },

  onSwitchTab(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ currentTab: tab, sidebarOpen: false })
  },

  onExitHelper() {
    this.setData({ sidebarOpen: false })
    wx.navigateBack({ delta: 1 })
  },

  /**
   * 分享给好友
   */
  onShareAppMessage() {
    return {
      title: '奥拉星小助手 - 发包/账号管理工具',
      path: '/pages/index/index',
      imageUrl: ''
    }
  },

  /**
   * 分享到朋友圈
   */
  onShareTimeline() {
    return {
      title: '奥拉暖暖 - 奥拉星换装搭配 & 小助手工具',
      query: ''
    }
  },

  onUnload() {
    // 离开页面时中断执行，关闭所有活跃连接
    this._aborted = true
    if (this._activeClients) {
      this._activeClients.forEach(c => c.close())
      this._activeClients.clear()
    }
    // 关闭角色查看的连接
    if (this._roleClient) {
      this._roleClient.close()
      this._roleClient = null
    }
  },

  onLoad() {
    // 加载主题颜色
    this.loadTheme()

    // 计算自定义导航栏高度
    const sysInfo = wx.getSystemInfoSync()
    const statusBarHeight = sysInfo.statusBarHeight || 20
    let navBarHeight = 44 // 默认导航栏内容高度
    try {
      const menuBtn = wx.getMenuButtonBoundingClientRect()
      navBarHeight = (menuBtn.top - statusBarHeight) * 2 + menuBtn.height
    } catch (e) {}
    this.setData({ statusBarHeight, navBarHeight })

    // 从本地存储恢复数据
    try {
      const accounts = wx.getStorageSync(STORAGE_KEY_ACCOUNTS)
      if (accounts && accounts.length) {
        // 恢复时默认全选，清除状态
        const restored = accounts.map(a => ({
          ...a,
          selected: true,
          status: '',
          nickName: '',
          errorMsg: ''
        }))
        this.setData({ accounts: restored, allSelected: true })
      }
      const cmd = wx.getStorageSync(STORAGE_KEY_CMD)
      if (cmd) this.setData({ cmdText: cmd })
    } catch (e) {}
  },

  onShow() {
    // 每次显示时刷新主题（用户可能在主页面切换了主题）
    this.loadTheme()
    // 刷新账号数据（执行中不刷新，避免丢失状态）
    if (!this.data.executing) {
      this._reloadAccounts()
    }
  },

  _reloadAccounts() {
    try {
      const accounts = wx.getStorageSync(STORAGE_KEY_ACCOUNTS)
      if (accounts && accounts.length) {
        const restored = accounts.map(a => ({
          ...a,
          selected: true,
          status: '',
          nickName: '',
          errorMsg: ''
        }))
        this.setData({ accounts: restored })
      } else {
        this.setData({ accounts: [] })
      }
      this.updateAllSelected()
    } catch (e) {}
  },

  loadTheme() {
    const { colors } = getStoredThemeColors()
    this.setData({ themeColors: colors })
  },

  // ====================== 命令输入 ======================

  onCmdInput(e) {
    this.setData({ cmdText: e.detail.value })
    wx.setStorageSync(STORAGE_KEY_CMD, e.detail.value)
  },

  onPasteCmd() {
    wx.getClipboardData({
      success: (res) => {
        if (res.data) {
          this.setData({ cmdText: res.data })
          wx.setStorageSync(STORAGE_KEY_CMD, res.data)
        }
      }
    })
  },

  onClearCmd() {
    this.setData({ cmdText: '' })
    wx.setStorageSync(STORAGE_KEY_CMD, '')
  },

  // ====================== 账号管理 ======================

  onAddAccount() {
    this.setData({
      showAddModal: true,
      newAccount: { account: '', password: '', login_type: 'account', role_index: 'ALL' }
    })
  },

  onCloseModal() {
    this.setData({ showAddModal: false })
  },

  // 阻止弹窗内点击冒泡
  onModalTap() {},

  onNewAccountInput(e) {
    const field = e.currentTarget.dataset.field
    const value = e.detail.value
    if (field === 'role_index') {
      const upper = value.trim().toUpperCase()
      this.setData({ [`newAccount.${field}`]: upper === 'ALL' ? 'ALL' : (parseInt(value) || 0) })
    } else {
      this.setData({ [`newAccount.${field}`]: value })
    }
  },

  onNewAccountType(e) {
    this.setData({ 'newAccount.login_type': e.currentTarget.dataset.type })
  },

  onRoleIndexType(e) {
    const type = e.currentTarget.dataset.type
    if (type === 'ALL') {
      this.setData({ 'newAccount.role_index': 'ALL' })
    } else {
      this.setData({ 'newAccount.role_index': 0 })
    }
  },

  onConfirmAdd() {
    const { newAccount, accounts } = this.data
    if (!newAccount.account || !newAccount.password) {
      wx.showToast({ title: '请填写账号和密码', icon: 'none' })
      return
    }
    const acc = {
      account: newAccount.account,
      password: newAccount.password,
      login_type: newAccount.login_type || 'nickname',
      role_index: newAccount.role_index === 'ALL' ? 'ALL' : (parseInt(newAccount.role_index) || 0),
      selected: true,
      status: '',
      nickName: '',
      errorMsg: ''
    }
    const newAccounts = [...accounts, acc]
    this.setData({ accounts: newAccounts, showAddModal: false })
    this.saveAccounts(newAccounts)
    this.updateAllSelected()
  },

  onDeleteAccount(e) {
    const index = e.currentTarget.dataset.index
    wx.showModal({
      title: '确认删除',
      content: `确定删除账号 ${this.data.accounts[index].account}？`,
      success: (res) => {
        if (res.confirm) {
          const accounts = [...this.data.accounts]
          accounts.splice(index, 1)
          this.setData({ accounts })
          this.saveAccounts(accounts)
          this.updateAllSelected()
        }
      }
    })
  },

  onToggleAccount(e) {
    const index = e.currentTarget.dataset.index
    const key = `accounts[${index}].selected`
    this.setData({ [key]: !this.data.accounts[index].selected })
    this.updateAllSelected()
  },

  onSelectAll() {
    const newVal = !this.data.allSelected
    const accounts = this.data.accounts.map(a => ({ ...a, selected: newVal }))
    this.setData({ accounts, allSelected: newVal })
  },

  updateAllSelected() {
    const all = this.data.accounts.length > 0 && this.data.accounts.every(a => a.selected)
    this.setData({ allSelected: all })
  },

  // 导入 config.json 格式的文件
  onImportConfig() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json', 'txt', 'csv'],
      success: (res) => {
        const filePath = res.tempFiles[0].path
        const fileName = res.tempFiles[0].name || filePath
        const fs = wx.getFileSystemManager()
        fs.readFile({
          filePath: filePath,
          encoding: 'utf-8',
          success: (fileRes) => {
            const lowerName = fileName.toLowerCase()
            const isTxt = lowerName.endsWith('.txt')
            const isCsv = lowerName.endsWith('.csv')
            let imported = []

            if (isCsv) {
              // CSV 格式：逗号分隔，首行可能是表头
              imported = this._parseCsvAccounts(fileRes.data)
            } else if (isTxt) {
              // 纯文本格式：每行一条记录
              // 格式：账号 密码 [0/1]  （0=多多号，1=玩家名，默认ALL角色索引）
              imported = this._parseTxtAccounts(fileRes.data)
            } else {
              // JSON 格式
              imported = this._parseJsonAccounts(fileRes.data)
            }

            if (!imported || imported.length === 0) {
              wx.showToast({ title: '文件中没有有效账号数据', icon: 'none' })
              return
            }

            const newAccounts = [...this.data.accounts, ...imported]
            this.setData({ accounts: newAccounts })
            this.saveAccounts(newAccounts)
            this.updateAllSelected()
            wx.showToast({ title: `导入 ${imported.length} 个账号`, icon: 'success' })
          },
          fail: () => {
            wx.showToast({ title: '读取文件失败', icon: 'none' })
          }
        })
      }
    })
  },

  /**
   * 解析 JSON 格式的账号文件
   */
  _parseJsonAccounts(data) {
    try {
      const config = JSON.parse(data)
      if (!config.accounts || !config.accounts.length) return []
      return config.accounts.map(a => {
        let roleIndex = a.role_index
        if (typeof roleIndex === 'string' && roleIndex.toUpperCase() === 'ALL') {
          roleIndex = 'ALL'
        } else {
          roleIndex = parseInt(roleIndex) || 0
        }
        return {
          account: a.account || '',
          password: a.password || '',
          login_type: a.login_type || 'nickname',
          role_index: roleIndex,
          selected: true,
          status: '',
          nickName: '',
          errorMsg: ''
        }
      })
    } catch (e) {
      wx.showToast({ title: '文件格式错误', icon: 'none' })
      return []
    }
  },

  /**
   * 解析 CSV 格式的账号文件
   * 支持格式：duoduo,pword,used 或 account,password,...
   */
  _parseCsvAccounts(data) {
    const lines = data.split('\n')
    const imported = []
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim()
      if (!line || line.startsWith('#') || line.startsWith('//')) continue
      const parts = line.split(',')
      if (parts.length < 2) continue
      const col0 = parts[0].trim()
      const col1 = parts[1].trim()
      // 跳过表头行（第一列不是纯数字且看起来像字段名）
      if (i === 0 && isNaN(col0)) continue
      if (!col0 || !col1) continue
      imported.push({
        account: col0,
        password: col1,
        login_type: 'account',
        role_index: 'ALL',
        selected: true,
        status: '',
        nickName: '',
        errorMsg: ''
      })
    }
    return imported
  },

  /**
   * 解析纯文本格式的账号文件
   * 每行格式：账号 密码 [0/1]
   * 0=多多号(account)，1=玩家名(nickname)，不填默认多多号
   * 角色索引默认 ALL
   */
  _parseTxtAccounts(data) {
    const lines = data.split('\n')
    const imported = []
    for (let line of lines) {
      line = line.trim()
      if (!line || line.startsWith('#') || line.startsWith('//')) continue
      // 支持空格或制表符分隔
      const parts = line.split(/\s+/)
      if (parts.length < 2) continue
      const account = parts[0]
      const password = parts[1]
      // 第三个字段：0=多多号，1=玩家名，默认0（多多号）
      const typeFlag = parts.length >= 3 ? parts[2] : '0'
      const loginType = typeFlag === '1' ? 'nickname' : 'account'
      imported.push({
        account,
        password,
        login_type: loginType,
        role_index: 'ALL',
        selected: true,
        status: '',
        nickName: '',
        errorMsg: ''
      })
    }
    return imported
  },

  saveAccounts(accounts) {
    const toSave = accounts.map(a => ({
      account: a.account,
      password: a.password,
      login_type: a.login_type,
      role_index: a.role_index === 'ALL' ? 'ALL' : (parseInt(a.role_index) || 0)
    }))
    wx.setStorageSync(STORAGE_KEY_ACCOUNTS, toSave)
  },

  onClearAllAccounts() {
    if (!this.data.accounts.length) return
    wx.showModal({
      title: '确认清空',
      content: '确定清空所有账号？此操作不可恢复。',
      success: (res) => {
        if (res.confirm) {
          this.setData({ accounts: [], allSelected: false })
          this.saveAccounts([])
          wx.showToast({ title: '已清空', icon: 'success' })
        }
      }
    })
  },

  // ====================== 角色选择与亚比查看 ======================

  /**
   * 点击账号，查询角色列表
   */
  async onAccountTap(e) {
    const index = e.currentTarget.dataset.index
    const account = this.data.accounts[index]
    this._selectedAccount = account

    this.setData({
      showRoleModal: true,
      roleListLoading: true,
      roleList: []
    })

    try {
      const useNickname = (account.login_type || '').toLowerCase() === 'nickname'
      let pwd = account.password
      const { md5 } = require('../../utils/protocol')
      if (pwd.length <= 16) pwd = md5(pwd)

      const tempClient = new GameClient()
      const loginResult = await tempClient.btLogin(account.account, pwd, useNickname)
      const roles = await tempClient.queryRoleList(loginResult.duoduoId)

      this._btLoginResult = loginResult
      this._hashedPwd = pwd

      this.setData({
        roleListLoading: false,
        roleList: roles
      })
    } catch (e) {
      this.setData({ roleListLoading: false, roleList: [] })
      wx.showToast({ title: '查询角色失败: ' + e.message, icon: 'none' })
    }
  },

  onCloseRoleModal() {
    this.setData({ showRoleModal: false })
  },

  /**
   * 选择角色登录
   */
  async onSelectRole(e) {
    const index = e.currentTarget.dataset.index
    const role = this.data.roleList[index]
    const account = this._selectedAccount

    this.setData({ showRoleModal: false })
    wx.showLoading({ title: '正在登录...' })

    try {
      const client = new GameClient()
      const singleAccount = {
        ...account,
        role_index: index
      }
      const loginResult = await client.login(singleAccount)

      if (!loginResult.success) {
        wx.hideLoading()
        wx.showToast({ title: '登录失败: ' + loginResult.error, icon: 'none' })
        return
      }

      // 保存当前客户端
      this._roleClient = client

      // 注册星币变更回调，实时更新UI
      client.onXingBiChange = (newXingbi) => {
        this.setData({ roleXingbi: newXingbi })
      }

      // 直接读取星币（登录过程中服务器已推送）
      const xingbi = client.xingbi || 0

      this.setData({
        roleLoggedIn: true,
        roleNickName: role.nickName,
        roleAccountName: account.account,
        roleXingbi: xingbi,
        petViewTab: '',
        petList: [],
        petLoading: false
      })

      wx.hideLoading()
      wx.showToast({ title: '登录成功', icon: 'success' })
    } catch (e) {
      wx.hideLoading()
      wx.showToast({ title: '登录异常: ' + e.message, icon: 'none' })
    }
  },

  /**
   * 断开角色连接
   */
  onRoleLogout() {
    if (this._roleClient) {
      this._roleClient.onXingBiChange = null
      this._roleClient.close()
      this._roleClient = null
    }
    this.setData({
      roleLoggedIn: false,
      roleNickName: '',
      roleAccountName: '',
      roleXingbi: 0,
      petViewTab: '',
      petList: [],
      petLoading: false
    })
  },

  /**
   * 查看背包亚比
   */
  async onQueryBagPets() {
    if (!this._roleClient || !this._roleClient.connected) {
      wx.showToast({ title: '连接已断开，请重新登录', icon: 'none' })
      this.onRoleLogout()
      return
    }
    this.setData({ petViewTab: 'bag', petLoading: true, petList: [] })

    try {
      const pets = await this._roleClient.queryBagPets()
      // 背包亚比数据中没有 raceId 字段，通过名称反查
      const petList = pets.map(p => {
        const raceId = p.raceId || getRaceIdByName(p.name)
        return {
          name: p.name || getPetName(raceId) || '未知亚比',
          raceId
        }
      })
      this.setData({ petLoading: false, petList })
    } catch (e) {
      this.setData({ petLoading: false })
      wx.showToast({ title: '查询失败: ' + e.message, icon: 'none' })
    }
  },

  /**
   * 查看亚比蛋
   */
  async onQueryEggs() {
    if (!this._roleClient || !this._roleClient.connected) {
      wx.showToast({ title: '连接已断开，请重新登录', icon: 'none' })
      this.onRoleLogout()
      return
    }
    this.setData({ petViewTab: 'egg', petLoading: true, petList: [] })

    try {
      const eggs = await this._roleClient.queryEggs()
      const petList = eggs.map(e => ({
        name: getPetName(e.raceId) || `未知(${e.raceId})`,
        raceId: e.raceId
      }))
      this.setData({ petLoading: false, petList })
    } catch (e) {
      this.setData({ petLoading: false })
      wx.showToast({ title: '查询失败: ' + e.message, icon: 'none' })
    }
  },

  /**
   * 查看仓库亚比（首次加载或点击按钮时调用）
   */
  async onQueryHousePets() {
    if (!this._roleClient || !this._roleClient.connected) {
      wx.showToast({ title: '连接已断开，请重新登录', icon: 'none' })
      this.onRoleLogout()
      return
    }
    // 首次加载，重置状态
    this.setData({
      petViewTab: 'house',
      petLoading: true,
      petList: [],
      housePetPage: 1,
      housePetTotal: 0,
      housePetTotalPages: 0,
      houseLoadingMore: false,
      houseNoMore: false
    })

    try {
      const { pets, totalPage, curPage, totalNum } = await this._roleClient.queryHousePets(1, this.data.housePetPageSize)
      const petList = pets.map(pet => {
        const raceId = pet.raceId || getRaceIdByName(pet.name)
        return {
          name: pet.name || getPetName(raceId) || '未知亚比',
          raceId
        }
      })
      const noMore = curPage >= totalPage || pets.length === 0
      this.setData({
        petLoading: false,
        petList,
        housePetPage: curPage,
        housePetTotal: totalNum || (totalPage * this.data.housePetPageSize),
        housePetTotalPages: totalPage,
        houseNoMore: noMore
      })

      // 首次加载后检查内容是否填满滚动区域，不够则自动加载更多
      if (!noMore) {
        setTimeout(() => this._checkNeedLoadMore(), 200)
      }
    } catch (e) {
      this.setData({ petLoading: false })
      wx.showToast({ title: '查询失败: ' + e.message, icon: 'none' })
    }
  },

  /**
   * 仓库亚比滚动到底部，加载下一页
   */
  async onHouseScrollToLower() {
    await this._loadMoreHousePets()
  },

  /**
   * 加载更多仓库亚比（内部方法，支持自动续加载）
   */
  async _loadMoreHousePets() {
    // 防止重复加载、没有更多数据、连接断开
    if (this.data.houseLoadingMore || this.data.houseNoMore) return
    if (this.data.housePetPage >= this.data.housePetTotalPages) {
      this.setData({ houseNoMore: true })
      return
    }
    if (!this._roleClient || !this._roleClient.connected) return

    const nextPage = this.data.housePetPage + 1
    this.setData({ houseLoadingMore: true })

    try {
      const { pets, totalPage, curPage, totalNum } = await this._roleClient.queryHousePets(nextPage, this.data.housePetPageSize)
      const newPets = pets.map(pet => {
        const raceId = pet.raceId || getRaceIdByName(pet.name)
        return {
          name: pet.name || getPetName(raceId) || '未知亚比',
          raceId
        }
      })
      const allPets = [...this.data.petList, ...newPets]
      const noMore = curPage >= totalPage || newPets.length === 0
      this.setData({
        petList: allPets,
        housePetPage: curPage,
        housePetTotal: totalNum || (noMore ? allPets.length : this.data.housePetTotal),
        housePetTotalPages: totalPage,
        houseLoadingMore: false,
        houseNoMore: noMore
      })

      // 如果还有更多数据，延迟检查内容是否填满滚动区域
      if (!noMore) {
        setTimeout(() => this._checkNeedLoadMore(), 100)
      }
    } catch (e) {
      this.setData({ houseLoadingMore: false })
      wx.showToast({ title: '加载失败: ' + e.message, icon: 'none' })
    }
  },

  /**
   * 检查亚比列表内容是否填满滚动区域，不够则自动加载下一页
   */
  _checkNeedLoadMore() {
    if (this.data.houseNoMore || this.data.houseLoadingMore) return
    if (this.data.petViewTab !== 'house') return

    const query = wx.createSelectorQuery().in(this)
    query.select('.pet-list-scroll').boundingClientRect()
    query.select('.pet-grid').boundingClientRect()
    query.exec(res => {
      if (!res || !res[0] || !res[1]) return
      const scrollHeight = res[0].height
      const contentHeight = res[1].height
      // 如果内容高度不足以填满滚动区域（无法触发scrolltolower），自动加载更多
      if (contentHeight <= scrollHeight + 10) {
        this._loadMoreHousePets()
      }
    })
  },

  /**
   * 点击亚比卡片，查看头像
   */
  onPetCardTap(e) {
    const { name, raceid } = e.currentTarget.dataset;
    const raceId = parseInt(raceid) || 0;
    const iconURL = getPetIconURL(raceId);
    this.setData({
      showPetDetail: true,
      petDetailName: name || '未知亚比',
      petDetailRaceId: raceId,
      petDetailIconURL: iconURL,
      petDetailIconError: false
    });
  },

  /**
   * 关闭亚比详情弹窗
   */
  onClosePetDetail() {
    // 先清空图片URL，避免image组件在父节点销毁后仍在加载
    this.setData({
      showPetDetail: false,
      petDetailIconURL: '',
      petDetailIconError: false
    });
  },

  /**
   * 亚比头像加载失败
   */
  onPetIconError() {
    // 弹窗已关闭时不再更新，避免对已销毁节点操作
    if (!this.data.showPetDetail) return;
    this.setData({ petDetailIconError: true });
  },

  // ====================== 解析命令 ======================

  parseCommands(text) {
    const commands = []
    const lines = text.split('\n')
    for (let line of lines) {
      line = line.trim()
      if (!line || (line.startsWith('#') && !line.startsWith('#send='))) continue

      line = line.replace(/^\|+|\|+$/g, '').trim()
      if (!line) continue

      const parts = line.split('|')
      for (let part of parts) {
        part = part.trim()
        if (!part) continue
        if (part.startsWith('#') && !part.startsWith('#send=')) continue

        let jsonStr = part
        if (part.startsWith('#send=')) {
          jsonStr = part.substring(6)
        }
        if (jsonStr === 'Send') continue

        try {
          const cmd = JSON.parse(jsonStr)
          if (cmd.cmd) commands.push(cmd)
        } catch (e) {
          this.addLog(`⚠️ 跳过无效命令: ${jsonStr}`)
        }
      }
    }
    return commands
  },

  // ====================== 执行发包 ======================

  async onExecute() {
    if (this.data.executing) return

    const { cmdText, accounts } = this.data
    if (!cmdText.trim()) {
      wx.showToast({ title: '请输入发包命令', icon: 'none' })
      return
    }

    const selectedAccounts = accounts.filter(a => a.selected)
    if (!selectedAccounts.length) {
      wx.showToast({ title: '请选择要执行的账号', icon: 'none' })
      return
    }

    const commands = this.parseCommands(cmdText)
    if (!commands.length) {
      wx.showToast({ title: '未解析到有效命令', icon: 'none' })
      return
    }

    this.setData({
      executing: true,
      currentIndex: 0,
      runningCount: 0,
      totalCount: 0,
      preQuerying: true,
      preQueryDone: 0,
      preQueryTotal: selectedAccounts.length,
      logs: []
    })

    const updatedAccounts = accounts.map(a => ({
      ...a,
      status: a.selected ? 'waiting' : '',
      nickName: '',
      errorMsg: ''
    }))
    this.setData({ accounts: updatedAccounts })

    this.addLog(`🚀 开始执行，共 ${selectedAccounts.length} 个账号，${commands.length} 条命令`)

    this._aborted = false

    // ========== 第一阶段：预查询，构建角色级任务列表 ==========
    // 任务结构：{ account, accountIdx, preAuth?, roleName }
    const roleTasks = []
    const { md5 } = require('../../utils/protocol')
    let preQueryDone = 0

    for (let i = 0; i < accounts.length; i++) {
      if (!accounts[i].selected) continue
      const account = accounts[i]
      const accountIdx = i
      const isAllRoles = account.role_index === 'ALL'

      if (isAllRoles) {
        // ALL 模式：先查询角色列表，拆成多个角色任务
        this.setData({ [`accounts[${accountIdx}].status`]: 'running' })
        this.addLog(`[预查询] ${account.account} 查询角色列表...`)
        try {
          const useNickname = (account.login_type || '').toLowerCase() === 'nickname'
          let pwd = account.password
          if (pwd.length <= 16) pwd = md5(pwd)

          const tempClient = new GameClient()
          tempClient.onLog = (msg) => this.addLog(msg)
          const loginResult = await tempClient.btLogin(account.account, pwd, useNickname)
          const roles = await tempClient.queryRoleList(loginResult.duoduoId)
          this.addLog(`[预查询] ${account.account} 找到 ${roles.length} 个角色`)

          if (!roles.length) {
            preQueryDone++
            this.setData({
              [`accounts[${accountIdx}].status`]: 'fail',
              [`accounts[${accountIdx}].errorMsg`]: '没有角色',
              preQueryDone
            })
            continue
          }
          if (!loginResult.zones.length) {
            preQueryDone++
            this.setData({
              [`accounts[${accountIdx}].status`]: 'fail',
              [`accounts[${accountIdx}].errorMsg`]: '没有可用的区服',
              preQueryDone
            })
            continue
          }

          for (const role of roles) {
            roleTasks.push({
              account, accountIdx,
              preAuth: { duoduoId: loginResult.duoduoId, password: pwd, zones: loginResult.zones, role },
              roleName: role.nickName
            })
          }
          preQueryDone++
          this.setData({
            [`accounts[${accountIdx}].status`]: 'waiting',
            totalCount: roleTasks.length,
            preQueryDone
          })
        } catch (e) {
          this.addLog(`❌ [预查询] ${account.account} 失败: ${e.message}`)
          preQueryDone++
          this.setData({
            [`accounts[${accountIdx}].status`]: 'fail',
            [`accounts[${accountIdx}].errorMsg`]: e.message,
            preQueryDone
          })
        }
      } else {
        // 单角色模式：直接作为一个任务
        roleTasks.push({ account, accountIdx, preAuth: null, roleName: '' })
        preQueryDone++
        this.setData({ totalCount: roleTasks.length, preQueryDone })
      }

      if (this._aborted) break
    }

    if (!roleTasks.length) {
      this.addLog('❌ 没有可执行的角色任务')
      this.setData({ executing: false, preQuerying: false })
      return
    }

    // ========== 第二阶段：并发池执行所有角色任务 ==========
    const totalRoles = roleTasks.length
    let doneRoles = 0
    let runningRoles = 0
    this.setData({ totalCount: totalRoles, preQuerying: false })
    this.addLog(`📋 共 ${totalRoles} 个角色任务，开始并发执行...`)

    // 记录每个账号的角色结果，用于汇总状态
    const accountRoleResults = {}  // accountIdx -> [{ success, nickName, error }]

    const MAX_CONCURRENCY = 3
    let taskIndex = 0
    let doneTaskCount = 0

    // 进度更新节流：合并高频的进度setData
    let _progressTimer = null
    const flushProgress = (force) => {
      if (_progressTimer && !force) return
      if (_progressTimer) { clearTimeout(_progressTimer); _progressTimer = null }
      if (force) {
        this.setData({ currentIndex: doneRoles, runningCount: runningRoles })
        return
      }
      _progressTimer = setTimeout(() => {
        _progressTimer = null
        this.setData({ currentIndex: doneRoles, runningCount: runningRoles })
      }, 150)
    }

    const executeRoleTask = async (task, taskSeq) => {
      const { account, accountIdx, preAuth, roleName } = task
      runningRoles++
      this.setData({ [`accounts[${accountIdx}].status`]: 'running' })
      flushProgress()

      if (!accountRoleResults[accountIdx]) accountRoleResults[accountIdx] = []

      try {
        if (preAuth) {
          // ALL 模式：使用预认证登录
          this.addLog(`\n── [${taskSeq}/${totalRoles}] ${account.account} / ${roleName} ──`)
          await this._executeRoleWithPreAuth(account, commands, accountIdx, preAuth, roleName)
          accountRoleResults[accountIdx].push({ success: true, nickName: roleName })
        } else {
          // 单角色模式
          this.addLog(`\n── [${taskSeq}/${totalRoles}] ${account.account} ──`)
          await this._executeSingleAccount(account, commands, accountIdx)
          accountRoleResults[accountIdx].push({ success: true, nickName: '' })
        }
      } catch (e) {
        accountRoleResults[accountIdx].push({ success: false, nickName: roleName, error: e.message })
        this.addLog(`❌ 执行异常: ${e.message}`)
      }

      doneRoles++
      runningRoles--
      flushProgress()

      // 检查该账号的所有角色是否都已完成，更新账号状态
      this._updateAccountStatus(accountIdx, accountRoleResults[accountIdx], roleTasks)

      doneTaskCount++
    }

    // 并发池执行器
    const runPool = () => {
      return new Promise((resolve) => {
        let running = 0

        const next = () => {
          if (doneTaskCount >= roleTasks.length) {
            if (running === 0) resolve()
            return
          }

          while (running < MAX_CONCURRENCY && taskIndex < roleTasks.length && !this._aborted) {
            const task = roleTasks[taskIndex]
            const seq = taskIndex + 1
            taskIndex++
            running++
            executeRoleTask(task, seq).then(() => {
              running--
              next()
            })
          }

          if (this._aborted && running === 0) {
            this.addLog('⛔ 已中断执行')
            resolve()
          }
        }

        next()
      })
    }

    await runPool()

    // 强制刷新最终进度
    flushProgress(true)
    this.addLog(`\n✅ 全部完成！共 ${doneRoles}/${totalRoles} 个角色`)
    this.setData({ executing: false })
  },

  // ====================== 更新账号汇总状态 ======================

  _updateAccountStatus(accountIdx, results, roleTasks) {
    // 检查该账号是否所有角色都已完成
    const totalForAccount = roleTasks.filter(t => t.accountIdx === accountIdx).length
    if (results.length < totalForAccount) return  // 还有角色未完成

    const hasError = results.some(r => !r.success)
    const nickNames = results.filter(r => r.nickName).map(r => r.nickName).join(', ')
    this.setData({
      [`accounts[${accountIdx}].status`]: hasError ? 'fail' : 'success',
      [`accounts[${accountIdx}].nickName`]: nickNames || '',
      [`accounts[${accountIdx}].errorMsg`]: hasError ? '部分角色失败' : ''
    })
  },

  // ====================== 单角色预认证执行 ======================

  async _executeRoleWithPreAuth(account, commands, accountIdx, preAuth, roleName) {
    const client = new GameClient()
    if (!this._activeClients) this._activeClients = new Set()
    this._activeClients.add(client)
    client.onLog = (msg) => this.addLog(msg)

    try {
      const loginResult = await client.loginWithPreAuth(preAuth, account.account)
      if (!loginResult.success) {
        this.addLog(`❌ 角色 ${roleName} 登录失败: ${loginResult.error}`)
        throw new Error(loginResult.error)
      }

      this.addLog(`📦 开始执行 ${commands.length} 条命令...`)
      const cmdResults = await client.executeCommands(commands)

      let hasError = false
      for (const cr of cmdResults) {
        if (!cr.success) {
          this.addLog(`[${cr.index}] ${cr.cmd} ❌ ${cr.error}`)
          hasError = true
          continue
        }
        if (cr.responses.length === 0) {
          this.addLog(`[${cr.index}] ${cr.cmd} → 无响应(超时)`)
        } else {
          for (let j = 0; j < cr.responses.length; j++) {
            const resp = cr.responses[j]
            const respCmd = resp['_cmd'] || ''
            this.addLog(`[${cr.index}-${j + 1}] ${cr.cmd} → ${respCmd}: ${JSON.stringify(resp).substring(0, 200)}`)
          }
        }
      }

      if (hasError) throw new Error('部分命令失败')
    } finally {
      client.close()
      if (this._activeClients) this._activeClients.delete(client)
    }
  },

  // ====================== 单账号执行（单角色） ======================

  async _executeSingleAccount(account, commands, accountIdx) {
    const client = new GameClient()
    if (!this._activeClients) this._activeClients = new Set()
    this._activeClients.add(client)
    client.onLog = (msg) => this.addLog(msg)

    try {
      const loginResult = await client.login(account)
      if (!loginResult.success) {
        this.setData({
          [`accounts[${accountIdx}].status`]: 'fail',
          [`accounts[${accountIdx}].errorMsg`]: loginResult.error
        })
        this.addLog(`❌ 登录失败: ${loginResult.error}`)
        return
      }

      this.setData({ [`accounts[${accountIdx}].nickName`]: loginResult.nickName })

      this.addLog(`📦 开始执行 ${commands.length} 条命令...`)
      const results = await client.executeCommands(commands)

      let hasError = false
      for (const r of results) {
        if (!r.success) {
          this.addLog(`[${r.index}] ${r.cmd} ❌ ${r.error}`)
          hasError = true
          continue
        }
        if (r.responses.length === 0) {
          this.addLog(`[${r.index}] ${r.cmd} → 无响应(超时)`)
        } else {
          for (let j = 0; j < r.responses.length; j++) {
            const resp = r.responses[j]
            const respCmd = resp['_cmd'] || ''
            this.addLog(`[${r.index}-${j + 1}] ${r.cmd} → ${respCmd}: ${JSON.stringify(resp).substring(0, 200)}`)
          }
        }
      }

      this.setData({
        [`accounts[${accountIdx}].status`]: hasError ? 'fail' : 'success',
        [`accounts[${accountIdx}].errorMsg`]: hasError ? '部分命令失败' : ''
      })
    } finally {
      client.close()
      if (this._activeClients) this._activeClients.delete(client)
    }
  },



  // ====================== 日志 ======================

  onToggleLog() {
    this.setData({ logExpanded: !this.data.logExpanded })
  },

  addLog(msg) {
    // 使用节流机制，合并高频日志更新为一次setData，避免并发时渲染队列堆积
    if (!this._pendingLogs) this._pendingLogs = []
    this._pendingLogs.push(msg)

    if (this._logFlushTimer) return  // 已有定时器在等待，直接返回

    this._logFlushTimer = setTimeout(() => {
      this._logFlushTimer = null
      if (!this._pendingLogs || !this._pendingLogs.length) return

      const logs = [...this.data.logs, ...this._pendingLogs]
      this._pendingLogs = []
      if (logs.length > 200) logs.splice(0, logs.length - 200)
      this.setData({
        logs,
        logScrollId: `log-${logs.length - 1}`
      })
    }, 100)  // 100ms 内的日志合并为一次更新
  }
})
