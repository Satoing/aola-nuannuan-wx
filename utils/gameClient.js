/**
 * 游戏客户端 - 从 aola-go/game/client.go + auth/login.go 翻译
 * 在微信小程序中通过 wx.connectSocket 连接游戏服务器
 * 通过 wx.request 进行 HTTP 登录
 */

const { AMF3Reader, AMF3Writer } = require('./amf3')
const {
  BinaryWriter, BinaryReader, MsgSeq, ExtSeq,
  encryptByteArray, buildLoginMessage, md5,
  DownCmdLogKO, DownCmdJoinOK, DownCmdJoinKO, DownCmdKickOut, UpCmdXtReq
} = require('./protocol')

// ====================== HTTP 登录相关常量 ======================

const LOGIN_URL = 'https://login-aola.100bt.com/newLogin.jsp'
const REGISTER_URL = 'https://login-aola.100bt.com/newRegister.jsp'
const PLATFORM = 'CN_H5'

// ====================== GameClient ======================

class GameClient {
  constructor() {
    this.conn = null
    this.userId = 0
    this.userName = ''
    this.xingbi = 0
    this.onXingBiChange = null // 星币变更回调
    this.sessionId = ''
    this.msgSeq = null
    this.extSeq = new ExtSeq()
    this.packetNum = -1
    this.activeRoomId = -1
    this.connected = false

    // 回调
    this.onLog = null        // (msg) => void  日志回调
    this.onLoginOK = null    // () => void
    this.onLoginFail = null  // (err) => void
    this.onResponse = null   // (data) => void  收到扩展消息响应
    this.onDisconnect = null // () => void
    this.onKickOut = null    // () => void

    // 内部缓冲区（处理粘包）
    this._recvBuf = new Uint8Array(0)
  }

  log(msg) {
    if (this.onLog) this.onLog(msg)
    console.log(msg)
  }

  // ====================== HTTP 登录流程 ======================

  /**
   * 完整登录流程
   * @param {Object} account - { account, password, role_index, login_type }
   * @returns {Promise<{success, error, nickName}>}
   */
  async login(account) {
    try {
      const useNickname = (account.login_type || '').toLowerCase() === 'nickname'
      let pwd = account.password
      if (pwd.length <= 16) {
        pwd = md5(pwd)
      }

      // 第一步：BTLogin
      this.log(`[${account.account}] 第一步: BTLogin...`)
      const loginResult = await this.btLogin(account.account, pwd, useNickname)
      if (!loginResult.zones.length) throw new Error('没有可用的区服')

      // 第二步：查询角色列表
      this.log(`[${account.account}] 第二步: 查询角色列表...`)
      const roles = await this.queryRoleList(loginResult.duoduoId)
      if (!roles.length) throw new Error('该账号下没有角色')

      const roleIndex = Math.min(account.role_index || 0, roles.length - 1)
      const role = roles[roleIndex]
      this.userName = role.nickName
      this.log(`[${account.account}] 选择角色: ${role.nickName} (userId=${role.userId})`)

      // 第三步：QuickStart
      this.log(`[${account.account}] 第三步: QuickStart...`)
      const sessionId = await this.quickStart(loginResult.duoduoId, pwd, role.charId)
      this.sessionId = sessionId
      this.msgSeq = new MsgSeq(sessionId)

      // 选择区服（随机前10个）
      const maxIdx = Math.min(loginResult.zones.length, 10)
      const zone = loginResult.zones[Math.floor(Math.random() * maxIdx)]
      this.log(`[${account.account}] 选择区服: ${zone.zoneName}`)

      // 第四步：WebSocket 连接
      this.log(`[${account.account}] 第四步: 连接游戏服务器...`)
      await this.connectWS(zone)

      // 第五步：Socket 登录
      this.log(`[${account.account}] 第五步: Socket登录...`)
      const zoneName = `${zone.zoneIndex} ${zone.zoneName}`
      const loginMsg = buildLoginMessage(zoneName, String(role.userId), sessionId)
      this.sendMessage(loginMsg)

      // 第六步：等待登录结果
      this.log(`[${account.account}] 第六步: 等待登录结果...`)
      await this.waitForLogin(15000)

      this.log(`[${account.account}] ★ 登录成功! userId=${this.userId}`)

      // 第七步：发送初始化命令
      this.log(`[${account.account}] 第七步: 发送初始化命令...`)
      await this.sendInitCommands(role.lastLoginTime)

      return { success: true, nickName: role.nickName }
    } catch (e) {
      this.log(`[${account.account}] 登录失败: ${e.message}`)
      return { success: false, error: e.message, nickName: this.userName }
    }
  }

  /**
   * 使用预认证信息登录（跳过 BTLogin 和角色查询，避免同账号多角色冲突）
   * @param {Object} preAuth - { duoduoId, password, zones, role }
   *   role: { charId, userId, nickName, lastLoginTime }
   * @param {string} accountName - 账号名（仅用于日志）
   * @returns {Promise<{success, error, nickName}>}
   */
  async loginWithPreAuth(preAuth, accountName) {
    try {
      const { duoduoId, password, zones, role } = preAuth
      this.userName = role.nickName

      // 第一步：QuickStart（跳过 BTLogin 和角色查询）
      this.log(`[${accountName}] QuickStart (角色: ${role.nickName})...`)
      const sessionId = await this.quickStart(duoduoId, password, role.charId)
      this.sessionId = sessionId
      this.msgSeq = new MsgSeq(sessionId)

      // 选择区服（随机前10个）
      const maxIdx = Math.min(zones.length, 10)
      const zone = zones[Math.floor(Math.random() * maxIdx)]
      this.log(`[${accountName}] 选择区服: ${zone.zoneName}`)

      // 第二步：WebSocket 连接
      this.log(`[${accountName}] 连接游戏服务器...`)
      await this.connectWS(zone)

      // 第三步：Socket 登录
      const zoneName = `${zone.zoneIndex} ${zone.zoneName}`
      const loginMsg = buildLoginMessage(zoneName, String(role.userId), sessionId)
      this.sendMessage(loginMsg)

      // 第四步：等待登录结果
      this.log(`[${accountName}] 等待登录结果...`)
      await this.waitForLogin(15000)

      this.log(`[${accountName}] ★ 登录成功! userId=${this.userId}`)

      // 第五步：发送初始化命令
      await this.sendInitCommands(role.lastLoginTime)

      return { success: true, nickName: role.nickName }
    } catch (e) {
      this.log(`[${accountName}] 登录失败: ${e.message}`)
      return { success: false, error: e.message, nickName: this.userName }
    }
  }

  // BTLogin - HTTP 登录第一步
  btLogin(account, password, useNickname) {
    return new Promise((resolve, reject) => {
      const data = {
        isnickname: 'normallogin',
        account: account,
        password: password,
        platform: PLATFORM,
        forceLogin: '0',
        wyToken: ''
      }
      if (useNickname) data.usenickname = '1'

      // 将对象转为 URL 编码的表单数据
      const formData = Object.keys(data).map(k => `${encodeURIComponent(k)}=${encodeURIComponent(data[k])}`).join('&')

      wx.request({
        url: LOGIN_URL,
        method: 'POST',
        header: { 'Content-Type': 'application/x-www-form-urlencoded' },
        dataType: 'text',
        data: formData,
        success: (res) => {
          try {
            const xml = res.data
            this.log(`[BTLogin] HTTP状态: ${res.statusCode}`)
            const code = this.xmlTag(xml, 'c')
            if (code !== 'ok') {
              reject(new Error(`BTLogin失败: ${code}`))
              return
            }
            const duoduoId = this.xmlTag(xml, 'ddid')
            const svr = this.xmlTag(xml, 'svr')
            const zn = this.xmlTag(xml, 'zn')
            this.log(`[BTLogin] 多多号: ${duoduoId}`)
            const zones = this.parseZoneList(svr, zn)
            this.log(`[BTLogin] 解析到可用区服数: ${zones.length}`)
            resolve({ duoduoId, zones })
          } catch (e) {
            reject(new Error(`解析BTLogin响应失败: ${e.message}`))
          }
        },
        fail: (err) => {
          this.log(`[BTLogin] 请求失败详情: ${JSON.stringify(err)}`)
          reject(new Error(`BTLogin请求失败: ${err.errMsg}`))
        }
      })
    })
  }

  // 查询角色列表
  queryRoleList(duoduoId) {
    return new Promise((resolve, reject) => {
      const formData = `type=query_role_info&platform=${PLATFORM}&duoduoId=${encodeURIComponent(duoduoId)}`
      wx.request({
        url: REGISTER_URL,
        method: 'POST',
        header: { 'Content-Type': 'application/x-www-form-urlencoded' },
        dataType: 'text',
        data: formData,
        success: (res) => {
          try {
            let data = (res.data || '').trim().replace(/%$/, '')
            if (!data) { reject(new Error('该账号下没有角色')); return }
            const roles = data.split('|').filter(s => s).map(s => {
              const f = s.split(',')
              return {
                charId: parseInt(f[0]) || 0,
                userId: parseInt(f[1]) || 0,
                nickName: f[2] || '',
                lastLoginTime: parseInt(f[3]) || 0,
                battlePower: parseInt(f[5]) || 0
              }
            })
            this.log(`[查询角色] 找到 ${roles.length} 个角色`)
            resolve(roles)
          } catch (e) {
            reject(new Error(`解析角色列表失败: ${e.message}`))
          }
        },
        fail: (err) => reject(new Error(`查询角色请求失败: ${err.errMsg}`))
      })
    })
  }

  // QuickStart - HTTP 登录第二步
  quickStart(duoduoId, password, charId) {
    return new Promise((resolve, reject) => {
      const formData = `isnickname=0&account=${encodeURIComponent(duoduoId)}&password=${encodeURIComponent(password)}&platform=${PLATFORM}&forceLogin=0&charId=${charId}&wyToken=`
      wx.request({
        url: LOGIN_URL,
        method: 'POST',
        header: { 'Content-Type': 'application/x-www-form-urlencoded' },
        dataType: 'text',
        data: formData,
        success: (res) => {
          try {
            const xml = res.data
            const code = this.xmlTag(xml, 'c')
            if (code !== 'ok') { reject(new Error(`QuickStart失败: ${code}`)); return }
            const sid = this.xmlTag(xml, 'sid')
            if (!sid) { reject(new Error('QuickStart未返回sessionId')); return }
            this.log(`[QuickStart] SessionId: ${sid}`)
            resolve(sid)
          } catch (e) {
            reject(new Error(`解析QuickStart响应失败: ${e.message}`))
          }
        },
        fail: (err) => reject(new Error(`QuickStart请求失败: ${err.errMsg}`))
      })
    })
  }

  // ====================== WebSocket 连接 ======================

  connectWS(zone) {
    return new Promise((resolve, reject) => {
      let wsURL
      if (zone.domain) {
        wsURL = `wss://${zone.domain}:${zone.port}`
      } else {
        wsURL = `ws://${zone.host}:${zone.port}`
      }
      this.log(`[WebSocket] 连接: ${wsURL}`)

      let settled = false
      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true
          reject(new Error('WebSocket连接超时'))
        }
      }, 10000)

      this.conn = wx.connectSocket({
        url: wsURL,
        header: {
          'Origin': 'https://aola.100bt.com'
        },
        success: () => {},
        fail: (err) => {
          if (!settled) {
            settled = true
            clearTimeout(timeoutId)
            reject(new Error(`WebSocket连接失败: ${err.errMsg}`))
          }
        }
      })

      this.conn.onOpen(() => {
        if (!settled) {
          settled = true
          clearTimeout(timeoutId)
          this.log('[WebSocket] 连接成功!')
          this.connected = true
          resolve()
        }
      })

      this.conn.onMessage((res) => {
        const data = res.data
        if (data instanceof ArrayBuffer) {
          this.handleRawData(new Uint8Array(data))
        }
      })

      this.conn.onClose(() => {
        this.connected = false
        this.log('[WebSocket] 连接已关闭')
        // 如果还在等待响应中，提前唤醒
        if (this._sleepResolve) {
          this._sleepResolve()
          this._sleepResolve = null
        }
        if (this.onDisconnect) this.onDisconnect()
      })

      this.conn.onError((err) => {
        this.log(`[WebSocket] 错误: ${err.errMsg || '未知错误'}`)
      })
    })
  }

  // ====================== 消息收发 ======================

  sendMessage(payload) {
    const seq = this.genPacketNum()
    const msg = new Uint8Array(4 + 4 + payload.length)
    const view = new DataView(msg.buffer)
    view.setUint32(0, payload.length + 4, false)
    view.setUint32(4, seq >>> 0, false)

    // 异或加密
    const key = [
      (seq >> 24) & 0xFF,
      (seq >> 16) & 0xFF,
      (seq >> 8) & 0xFF,
      seq & 0xFF
    ]
    for (let i = 0; i < payload.length; i++) {
      msg[8 + i] = payload[i] ^ key[i % 4]
    }

    this.conn.send({ data: msg.buffer })
  }

  sendXtMessage(extId, cmd, params, roomId) {
    if (roomId === undefined || roomId === -1) roomId = this.activeRoomId
    if (!params) params = {}

    // 生成扩展消息序列号
    const seq = this.extSeq.nextSeq(extId, this.userId)
    params[':ext_seq;'] = seq

    // AMF3 序列化参数
    const amfWriter = new AMF3Writer()
    amfWriter.writeObject(params)
    const amfData = new Uint8Array(amfWriter.getBytes())

    // 加密 AMF3 数据
    encryptByteArray(seq, amfData)

    // 构建消息 payload
    const w = new BinaryWriter()
    w.writeByte(1) // 消息类型：1=扩展消息
    w.writeInt16(UpCmdXtReq)
    w.writeInt32(roomId)
    w.writeInt16(extId)
    w.writeUTFString(cmd)

    // 写入加密后的数据作为 AMF3 对象 {"data": ByteArray}
    const encObj = new AMF3Writer()
    encObj.writeObject({ data: amfData })
    w.writeRawBytes(encObj.getBytes())

    this.sendMessage(w.getBytes())
  }

  genPacketNum() {
    if (this.packetNum === -1) {
      this.packetNum = 0
    } else {
      const uid = this.userId > 0 ? this.userId : 0
      this.packetNum = this.msgSeq.next(this.packetNum, uid)
    }
    return this.packetNum
  }

  // ====================== 消息处理 ======================

  handleRawData(data) {
    // 拼接缓冲区（处理粘包/拆包）
    if (this._recvBuf.length > 0) {
      const newBuf = new Uint8Array(this._recvBuf.length + data.length)
      newBuf.set(this._recvBuf)
      newBuf.set(data, this._recvBuf.length)
      data = newBuf
    }

    let offset = 0
    while (offset < data.length) {
      if (offset + 4 > data.length) break
      const view = new DataView(data.buffer, data.byteOffset + offset, 4)
      const msgLen = view.getUint32(0, false)
      offset += 4

      if (offset + msgLen > data.length || msgLen < 1) {
        offset -= 4 // 回退，等待更多数据
        break
      }

      const msgType = data[offset]
      const reader = new BinaryReader(data.slice(offset, offset + msgLen))
      reader.readByte() // 跳过 msgType
      offset += msgLen

      switch (msgType) {
        case 0:
          this.handleSysMessage(reader)
          break
        case 1:
          this.handleExtMessage(reader)
          break
        case 2:
          // 二进制扩展消息，暂不处理
          break
      }
    }

    // 保存未处理的数据
    if (offset < data.length) {
      this._recvBuf = data.slice(offset)
    } else {
      this._recvBuf = new Uint8Array(0)
    }
  }

  handleSysMessage(reader) {
    const actionId = reader.readInt16()
    const roomId = reader.readInt32()

    switch (actionId) {
      case DownCmdLogKO: {
        const errMsg = reader.readUTFString()
        this.log(`[系统] 登录失败: ${errMsg}`)
        if (this._loginReject) this._loginReject(new Error(errMsg))
        break
      }
      case DownCmdJoinOK: {
        const joinRoomId = reader.readInt32()
        const roomName = reader.readUTFString()
        this.activeRoomId = joinRoomId
        this.log(`[系统] 加入房间: roomId=${joinRoomId}`)
        break
      }
      case DownCmdKickOut: {
        this.log('[系统] ⚠️ 被顶号!')
        if (this.onKickOut) this.onKickOut()
        this.close()
        break
      }
    }
  }

  handleExtMessage(reader) {
    const remaining = reader.readRemainingBytes()
    const amfReader = new AMF3Reader(remaining)
    let dataMap
    try {
      dataMap = amfReader.readObject()
    } catch (e) {
      this.log(`[扩展消息] AMF3解析错误: ${e.message}`)
      return
    }

    if (!dataMap || typeof dataMap !== 'object') return

    const cmd = dataMap['_cmd']

    if (cmd === 'logOK') {
      const id = dataMap['id']
      this.userId = typeof id === 'number' ? id : parseInt(id) || 0
      if (!this.userName && dataMap['n']) this.userName = dataMap['n']
      this.log(`[扩展消息] ★ 登录成功! userId=${this.userId}`)
      if (this._loginResolve) this._loginResolve()
      return
    }

    if (cmd === 'logKO') {
      const errMsg = dataMap['err'] || '未知错误'
      this.log(`[扩展消息] ★ 登录失败: ${errMsg}`)
      if (this._loginReject) this._loginReject(new Error(errMsg))
      return
    }

    // 捕获星币更新
    if (cmd === 'onXingBiUpdate') {
      const xb = dataMap['xingbi']
      this.xingbi = (xb > 0) ? xb : 0
      this.log(`[扩展消息] 星币更新: ${this.xingbi}`)
      if (typeof this.onXingBiChange === 'function') {
        this.onXingBiChange(this.xingbi)
      }
      return
    }

    // 过滤高频无用消息
    if (cmd === 'honorMsgDispatch' || cmd === 'onCommonTalk' || cmd === 'RedPoint_Update' || cmd === 'informWorldTalk') {
      return
    }

    // 通知响应回调
    if (this.onResponse) this.onResponse(dataMap)
  }

  // ====================== 等待登录 ======================

  waitForLogin(timeout) {
    return new Promise((resolve, reject) => {
      let settled = false
      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true
          this._loginResolve = null
          this._loginReject = null
          reject(new Error('登录超时'))
        }
      }, timeout)

      this._loginResolve = () => {
        if (!settled) {
          settled = true
          clearTimeout(timeoutId)
          this._loginResolve = null
          this._loginReject = null
          resolve()
        }
      }
      this._loginReject = (err) => {
        if (!settled) {
          settled = true
          clearTimeout(timeoutId)
          this._loginResolve = null
          this._loginReject = null
          reject(err)
        }
      }
    })
  }

  // ====================== 初始化命令 ======================

  async sendInitCommands(lastLoginTime) {
    // 先发送基础初始化命令
    this.sendXtMessage(1, 'getCurrentTime', {}, -1)
    this.sendXtMessage(9, '11_1', {}, -1)
    this.sendXtMessage(1, 'getStartInfo', { firstLogin: false, lastLoginTime: lastLoginTime }, -1)

    // 加入默认房间（后续命令依赖 activeRoomId）
    this.sendXtMessage(1, 'cmdCreateAndJoinRoom', { room: '__default' }, -1)

    // 等待房间加入完成
    await this.sleep(500)

    // 加载亚比数据和好友列表
    this.sendXtMessage(13, '1101', {}, -1)
    this.sendXtMessage(1000, '1000_3', {}, -1)
    this.sendXtMessage(1000, '1000_4', {}, -1)

    // 等待亚比数据加载完成（避免1101的pmList响应干扰后续仓库查询）
    await this.sleep(500)

    this.log('[初始化] 初始化命令已发送完毕')
  }

  // ====================== 执行命令 ======================

  /**
   * 执行命令列表
   * @param {Array} commands - [{id, cmd, param}]
   * @param {number} responseTimeout - 每条命令等待响应的超时时间(ms)
   * @returns {Promise<Array>} 每条命令的结果
   */
  async executeCommands(commands, responseTimeout = 3000) {
    const results = []

    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i]
      if (!this.connected) {
        results.push({ index: i + 1, cmd: cmd.cmd, success: false, error: '连接已断开', responses: [] })
        break
      }

      // 解析参数
      let params = {}
      if (cmd.param && typeof cmd.param === 'object') {
        params = { ...cmd.param }
      }

      this.log(`[执行] [${i + 1}/${commands.length}] extId=${cmd.id}, cmd=${cmd.cmd}`)
      this.sendXtMessage(cmd.id, cmd.cmd, params, -1)

      // 使用 waitForResponse 等待响应，收到即返回，不必固定等待
      const resp = await this.waitForResponse(
        data => data['_cmd'] !== undefined,
        responseTimeout
      )

      const responses = resp ? [resp] : []
      results.push({
        index: i + 1,
        cmd: cmd.cmd,
        extId: cmd.id,
        success: true,
        responses: responses
      })
    }

    this.onResponse = null

    // 所有命令执行完毕，主动关闭连接（避免服务器断开时产生框架层timeout错误）
    this.close()
    return results
  }

  // ====================== 查询亚比数据 ======================

  /**
   * 收集指定时间内的所有响应
   * @param {number} timeout - 等待时间(ms)
   * @returns {Promise<Array>} 响应数组
   */
  collectResponses(timeout = 3000) {
    return new Promise(resolve => {
      const responses = []
      const oldHandler = this.onResponse
      this.onResponse = (data) => responses.push(data)
      setTimeout(() => {
        this.onResponse = oldHandler
        resolve(responses)
      }, timeout)
    })
  }

  /**
   * 等待匹配的响应（收到后立即返回，不必等到超时）
   * @param {Function} matcher - 判断响应是否匹配的函数 (data) => boolean
   * @param {number} timeout - 超时时间(ms)
   * @returns {Promise<Object|null>} 匹配的响应，超时返回null
   */
  waitForResponse(matcher, timeout = 3000) {
    return new Promise(resolve => {
      const oldHandler = this.onResponse
      let timer = null
      let resolved = false

      const cleanup = () => {
        if (resolved) return
        resolved = true
        if (timer) clearTimeout(timer)
        this.onResponse = oldHandler
      }

      this.onResponse = (data) => {
        // 也把数据传给原来的handler（如果有的话）
        if (oldHandler) oldHandler(data)
        if (!resolved && matcher(data)) {
          cleanup()
          resolve(data)
        }
      }

      timer = setTimeout(() => {
        cleanup()
        resolve(null)
      }, timeout)
    })
  }

  /**
   * 查看背包亚比
   * @returns {Promise<Array>} 亚比列表 [{name, raceId, ...}]
   */
  async queryBagPets() {
    // 发送 viewAllPM(1212) 查询背包亚比（登录时已发过1101，无需重复）
    this.sendXtMessage(13, '1212', {}, -1)
    const resp = await this.waitForResponse(
      data => data.pmList && Array.isArray(data.pmList),
      3000
    )

    const pets = []
    if (resp && resp.pmList) {
      for (const item of resp.pmList) {
        const sview = item.pmSView || {}
        const name = sview.nm || item.nm || ''
        // 背包亚比数据中没有 raceId 字段，由调用方通过名称反查
        pets.push({ name, raceId: 0 })
      }
    }
    return pets
  }

  /**
   * 查看仓库亚比（分页）- 参考 aola-h5 PetClient.onGetPetWareHousePetInfoNew
   * 使用协议号 1215（新版仓库查询），loc=10，响应返回 totalPage 和 page
   * @param {number} page - 页码，从1开始
   * @param {number} pageSize - 每页数量（aola-h5 默认24）
   * @returns {Promise<{pets: Array, totalPage: number, curPage: number, totalNum: number}>}
   */
  async queryHousePets(page = 1, pageSize = 24) {
    // 参考 aola-h5: PetClient.onGetPetWareHousePetInfoNew(pmTypes, elitePM, page, loc, order, asc, race, stars, kw, pageSize)
    // PetWareHouseTabIds.NORMAL = 0, loc = 10
    const params = {
      pmTypes: [],       // 属性筛选，空数组=全部
      elitePM: 0,        // 0=普通仓库(NORMAL), 1=精英(ELITE), 2=光启(LED)
      page: page,
      loc: 10,           // 仓库位置固定为10
      order: 1,          // 排序方式
      asc: false,        // 降序
      race: null,        // 亚比种族筛选，null=全部
      stars: [],         // 星级筛选，空数组=全部
      kw: '',            // 搜索关键字
      pageSize: pageSize
    }
    this.sendXtMessage(13, '1215', params, -1)
    const resp = await this.waitForResponse(
      data => data.pmList && Array.isArray(data.pmList) && data.totalPage !== undefined,
      5000
    )

    const pets = []
    let totalPage = 0
    let curPage = 0
    let totalNum = 0
    if (resp && resp.pmList) {
      totalPage = resp.totalPage || 0
      curPage = resp.page || page
      totalNum = resp.totalNum || resp.total || 0
      for (const item of resp.pmList) {
        let name = item.nm || ''
        const sview = item.pmSView || {}
        if (!name) name = sview.nm || ''
        // 仓库亚比数据中没有 raceId 字段，由调用方通过名称反查
        pets.push({ name, raceId: 0 })
      }
    }
    return { pets, totalPage, curPage, totalNum }
  }

  /**
   * 查看亚比蛋
   * @returns {Promise<Array>} 蛋列表 [{raceId, ...}]
   */
  async queryEggs() {
    // PetEggExtension=17, cmdGetEggs="1=1"
    this.sendXtMessage(17, '1=1', {}, -1)
    const resp = await this.waitForResponse(
      data => data.es && Array.isArray(data.es),
      3000
    )

    const eggs = []
    if (resp && resp.es) {
      for (const item of resp.es) {
        const raceId = item.ri || 0
        eggs.push({ raceId })
      }
    }
    return eggs
  }

  // ====================== 工具方法 ======================

  /**
   * 从亚比数据中尝试提取 raceId
   * 遍历对象的所有字段，查找可能的 raceId 字段
   */
  _extractRaceId(item) {
    if (!item || typeof item !== 'object') return 0
    // 深度搜索：遍历 item 和 pmSView 的所有字段，查找可能的 raceId
    const targets = [item]
    if (item.pmSView && typeof item.pmSView === 'object') {
      targets.push(item.pmSView)
    }
    // 优先检查已知字段名
    const knownKeys = ['ri', 'raceId', 'race_id', 'rId', 'pmRaceId', 'raceID', 'RaceId']
    for (const obj of targets) {
      for (const key of knownKeys) {
        if (obj[key] !== undefined && obj[key] !== null && obj[key] !== 0) return obj[key]
      }
    }
    // 兜底：在所有字段中查找包含 'race' 或 'ri' 的数值型字段
    for (const obj of targets) {
      for (const key of Object.keys(obj)) {
        const lk = key.toLowerCase()
        if ((lk.includes('race') || lk === 'ri') && typeof obj[key] === 'number' && obj[key] > 0) {
          return obj[key]
        }
      }
    }
    return 0
  }

  close() {
    this.connected = false
    if (this.conn) {
      try { this.conn.close() } catch (e) {}
      this.conn = null
    }
  }

  sleep(ms) {
    return new Promise(resolve => {
      this._sleepResolve = resolve
      setTimeout(() => {
        this._sleepResolve = null
        resolve()
      }, ms)
    })
  }

  // 简单的 XML 标签提取
  xmlTag(xml, tag) {
    const re = new RegExp(`<${tag}>([^<]*)</${tag}>`)
    const m = (xml || '').match(re)
    return m ? m[1] : ''
  }

  // HTML实体解码
  decodeHtmlEntities(str) {
    if (!str) return str
    return str.replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec))
             .replace(/&amp;/g, '&')
             .replace(/&lt;/g, '<')
             .replace(/&gt;/g, '>')
             .replace(/&quot;/g, '"')
  }

  // 解析区服列表
  parseZoneList(svrStr, znStr) {
    // 只允许这些域名（微信小程序后台已配置的）
    const ALLOWED_DOMAINS = ['aola-h5-1.100bt.com', 'aola-h5-2.100bt.com']

    const zones = []
    // 先解码HTML实体，再按分号分割（实体编码如 &#40614; 中包含分号，必须先解码）
    const decodedSvr = this.decodeHtmlEntities(svrStr || '')
    const decodedZn = this.decodeHtmlEntities(znStr || '')

    const serverList = decodedSvr.split(';').filter(s => s)
    const zoneInfoList = decodedZn.split(';').filter(s => s)

    for (const zoneInfo of zoneInfoList) {
      if (!zoneInfo) continue
      const zoneItem = zoneInfo.split('/')
      if (zoneItem.length < 7) continue
      const zoneNames = zoneItem[0].split(' ')
      if (zoneNames.length < 2) continue
      const zoneIndex = parseInt(zoneNames[0]) || 0
      const serverIdx = parseInt(zoneItem[1]) || 0
      if (serverIdx >= serverList.length) continue
      const server = serverList[serverIdx]
      const serverParts = server.split(':')
      if (serverParts.length < 3) continue

      const host = serverParts[0]
      const port = parseInt(serverParts[2]) || 0
      const domain = serverParts.length > 3 ? serverParts[3] : ''
      const userNum = parseInt(zoneItem[6]) || 0

      // 只保留端口>0、区服索引<100000、且域名在白名单中的区服
      if (port > 0 && zoneIndex < 100000 && ALLOWED_DOMAINS.includes(domain)) {
        zones.push({ zoneIndex, zoneName: zoneNames.slice(1).join(' '), host, port, userNum, domain })
      }
    }
    return zones
  }
}

module.exports = GameClient
