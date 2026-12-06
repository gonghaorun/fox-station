/**
 * 全站文案与数据集中管理。
 * 运营修改文字时只需要改这个文件，App.tsx 只负责布局与交互。
 */

/** 站点基本信息：主播名、抖音号、开播时间、粉丝数 */
// 注意：开播时间与粉丝数的唯一来源是后台「站点数据」（数据库），这里只是接口不可用时的兜底值
export const site = {
  name: '小狸狸子',
  channel: '小狸狸子',
  nextLive: '20:30',
  fans: 10000,
}

/**
 * 备案模式开关。
 * 个人备案期间保持 true：隐藏打卡、二创投稿、我的等需要用户互动/上传的入口，只保留展示型内容。
 * 备案号下发后改成 false，重新构建发布即可恢复全部功能。
 */
export const filing = {
  enabled: false,
  heroTag: '个人兴趣分享 · 非营利',
  heroDesc: '一个个人兴趣小站，记录喜欢的主播的日常美照与直播预告，内容仅供欣赏。',
  heroNote: '本站内容整理中，互动功能稍后开放。',
  zoneDesc: '日常美照、惊喜美照、夸夸榜与通知由管理组整理发布，仅供浏览。',
  zoneDescs: {
    praise_board: '这里收集大家对主播的喜爱与鼓励，留存每一份真诚。',
  } as Record<string, string>,
  emptyFan: '这个分区还在整理中。',
  creationDesc: '粉丝创作作品展示，仅供欣赏。',
  brandSuffix: ' · 个人主页',
  footerDesc: '个人兴趣小站，非官方。肖像与素材版权归主播及原作者所有，站内内容仅供欣赏。',
  copyright: '© 2026 小狸狸子 · 个人主页',
  footnote: '本站内容仅供欣赏',
  disclaimerIntro: '本站是个人兴趣分享站点，与主播本人及所属团队无任何关联，不属于官方网站。',
  disclaimerCopyright:
    '站内图片、视频素材版权归原拍摄者及主播本人所有，仅作个人欣赏使用，严禁任何商业用途与二次倒卖。',
  disclaimerRanking: '站内榜单仅为个人记录，不涉及任何款项往来，仅供参考。',
}

/** 首页顶部导航栏：品牌副标题、导航文字、开播提示、右上角按钮 */
export const header = {
  brandSub: 'FAN STATION',
  nav: {
    archive: '存档',
    feed: '图文',
    moments: '瞬间',
    gifts: '礼物榜',
    checkin: '打卡',
    projects: '项目',
    data: '数据',
    poster: '物料',
  },
  liveNote: `今晚 ${site.nextLive}`,
  cta: '二创投稿',
}

/** 外观设置：标题字体。default 为默认宋体，其余为艺术字体 */
export const appearance = {
  titleFont: 'default',
}

/** 首屏（页面最上方）：标签、主播信息、主标题、描述、按钮与三项数据 */
export const hero = {
  tag: '粉丝自发 · 非官方应援站',
  role: '抖音 · 音乐区主播',
  nameSuffix: '🦊',
  titleLead: `今晚 ${site.nextLive}，`,
  titleAccent: '灯亮起',
  titleTail: '，我们在。',
  desc: `${site.name}的粉丝安利站。日常美照、惊喜美照、夸夸榜与通知分区展示，记录每一次心动瞬间。`,
  primaryCta: '我要投稿二创',
  secondaryCta: '看看礼物榜',
  stats: [
    { label: '本周开播', value: '—' },
    { label: '累计场次', value: '—' },
    { label: '粉丝', value: '—' },
  ],
}

/** 首屏右侧「STAGE PASS」倒计时卡片 */
export const stagePass = {
  passNo: 'STAGE PASS · NO.0412',
  status: '未开播',
  countdownLabel: 'COUNTDOWN',
  nextLiveNote: `距离下次开播（${site.nextLive}）`,
  stats: [
    { label: '粉丝', value: '—' },
    { label: '本周场次', value: '—' },
  ],
}

/** 照片存档板块：标题、英文小标、年份、数量文案、空位提示 */
export const photoArchive = {
  title: '小狸照片存档',
  subtitle: 'XIAOLI PHOTO ARCHIVE',
  year: '2026',
  totalPrefix: '共 ',
  totalSuffix: ' 张',
  pendingLabel: '待上传',
}

/** 今日打卡板块：所有文字、示例数据、按钮状态、热度图说明 */
export const checkin = {
  tag: '今日打卡',
  titleLead: '每天来报个到，',
  titleTail: '灯牌就亮一盏。',
  desc: '连续打卡会累积「灯牌」徽章。断签不清零，只重新计算连续天数。',
  card: {
    checkinDate: 'CHECK-IN · 11 / 09',
    rankLabel: 'RANK',
    rankEmpty: '—',
    rankValue: '3,205',
    streakPrefix: '连续打卡 ',
    streakSuffix: ' 天',
    streakDays: 17,
    streakDaysAfter: 18,
    messagePending: '再坚持 3 天，解锁「满月灯牌」。',
    messageDone: '今晚的灯牌已点亮，明晚见。',
    weekProgress: '本周 5 / 7',
    badgeOwnerSuffix: '的小灯牌',
    deviceNote: '设备已记住你 · 无需登录',
    ctaIdle: '点亮今日灯牌',
    ctaDone: '今天已点亮 ✓',
    todayBase: 3204,
    todayAfter: 3205,
  },
  heat: {
    title: '打卡热度',
    tag: 'TODAY',
    unitNote: '人今天已经亮起灯牌',
    todayRowLabel: '今日已打卡',
  },
}

/** 打卡周历：周一至周日 */
export const weekDays = ['一', '二', '三', '四', '五', '六', '日']

/** 打卡热度右侧三条进度数据（第一条会跟随打卡状态更新） */
export const heatRows = [
  { label: checkin.heat.todayRowLabel, value: 3204, width: '80%' },
  { label: '昨日', value: 3418, width: '85%' },
  { label: '本周峰值', value: 4002, width: '100%' },
]

/** 打卡/贡献榜行数据类型 */
export type BoardRow = { name: string; points: string; streak: string }

/** 本周打卡榜数据 */
export const weeklyBoard: BoardRow[] = [
  { name: '星河不入梦', points: '1,286', streak: '连续 63 天' },
  { name: '晚八点见', points: '1,142', streak: '连续 41 天' },
  { name: '阿柚', points: '986', streak: '连续 88 天' },
  { name: '小满', points: '874', streak: '连续 27 天' },
  { name: '灯下听雨', points: '812', streak: '连续 35 天' },
]

/** 累计打卡榜数据 */
export const allTimeBoard: BoardRow[] = [
  { name: '晚八点见', points: '12,408', streak: '连续 41 天' },
  { name: '星河不入梦', points: '11,932', streak: '连续 63 天' },
  { name: '阿柚', points: '10,876', streak: '连续 88 天' },
  { name: '灯下听雨', points: '9,204', streak: '连续 35 天' },
  { name: '小满', points: '8,731', streak: '连续 27 天' },
]

/** 打卡与贡献榜板块：标题、说明、按钮、切换标签、表头文字 */
export const board = {
  tag: '打卡与贡献榜',
  titleLead: '谁在一直',
  titleTail: '亮着灯。',
  desc: '积分 = 打卡 1 分 + 项目贡献每 10 元 1 分。榜单只做记录，平台不代收任何款项。',
  cta: '查看完整榜单',
  tabs: [
    { key: 'week' as const, label: '本周榜' },
    { key: 'all' as const, label: '累计榜' },
  ],
  topLabel: 'TOP 5',
  pointsLabel: '积分',
}

/** 应援项目公示板块：主项目、账目、动态、其他项目卡片 */
export const projects = {
  tag: '应援项目公示',
  titleLead: '每一笔去向，',
  titleTail: '都摆在明面上。',
  cta: '全部项目与公示',
  main: {
    status: '进行中',
    deadline: 'DEADLINE 12.24',
    title: '十二月 · 城市大屏应援',
    desc: '在三座城市的地铁灯箱投放生日应援。所有款项由粉丝自行支付并回填记录，站点不代收、不沉淀资金。',
    raised: '¥8,642',
    goal: '/ ¥12,000',
    progress: '72%',
    note: '距截止还有 45 天 · 目标达成后停止登记',
    stats: {
      spent: { label: '已公示支出', value: '¥6,180' },
      receipts: { label: '票据', value: '12 张' },
      participants: { label: '参与', value: '486 人' },
    },
    updatesLabel: 'LATEST UPDATE',
    updates: [
      { title: '三城灯箱点位确认', meta: '11.06 · 附点位图 3 张' },
      { title: '首笔款项支出明细', meta: '11.02 · 附发票 4 张' },
    ],
    link: '查看账目与票据',
  },
  others: [
    {
      title: '「小狸狸子」乡村图书角',
      status: '进行中',
      meta: '已募集 ¥4,500 / ¥10,000',
      progress: '45%',
      note: '公示 6 条 · 参与 218 人',
    },
    {
      title: '开播三周年纪念册',
      status: '已结项',
      meta: '已募集 ¥15,000 / ¥15,000',
      progress: '100%',
      note: '公示 9 条 · 结余 ¥312 已退回',
    },
  ],
}

/** 直播数据看板板块：标题、说明、图表文案、三项汇总数据 */
export const dataSection = {
  tag: '直播数据看板',
  titleLead: '她播了多久，',
  titleTail: '我们就在多久。',
  desc: '每场直播的时长、涨粉和弹幕密度都会汇总到这里。数据来自公开页面，仅作回顾。',
  cta: '进入数据看板',
  chartTitle: '近 7 天直播时长',
  durationValue: '18.5',
  durationUnit: '小时',
  trend: '+2.4h 对比上周',
  stats: [
    { label: '新增粉丝', value: '+1,284' },
    { label: '平均在线', value: '2,317' },
    { label: '弹幕总数', value: '42,610' },
  ],
}

/** 应援物料生成器板块：标题、说明、按钮，以及右侧两张示例小卡片 */
export const posterStrip = {
  tag: '应援物料生成器',
  titleLead: '做一张今晚的',
  titleTail: '应援海报。',
  desc: '选模板、换头像、写一句话，全部在浏览器里生成。图片不经过服务器，也更省钱。',
  cta: '打开物料生成器',
  mini: {
    nightLabel: 'NIGHT 01',
    nightTitle: '今晚见',
    nightTime: site.nextLive,
    nightFooter: `${site.name} · 第 412 场`,
    stageLabel: 'STAGE PASS',
    stageLines: ['灯亮', '起时'],
    stageFooter: 'FAN STATION 001',
  },
}

/** 页脚：品牌、简介、导航、免责声明、版权 */
export const footer = {
  brandSuffix: ' · 应援站',
  enTitle: 'FAN STATION 001',
  desc: '粉丝自发建设，非官方站点。肖像与素材版权归主播及原作者所有，站内内容仅作粉丝内部欣赏使用。',
  nav: {
    feed: '图文',
    moments: '高光瞬间',
    gifts: '礼物榜',
    checkin: '今日打卡',
    projects: '应援项目',
    data: '数据看板',
    poster: '物料生成器',
    top: '回到顶部 ↑',
  },
  disclaimer: {
    label: 'DISCLAIMER · 免责声明',
    intro: '本站是SK小狸狸子粉丝自发搭建的非官方应援站点，与主播本人、所属经纪团队无任何关联，不属于官方网站。',
    copyright:
      '网站内所有图片、视频素材均由粉丝自愿投稿，版权归原拍摄者以及SK小狸狸子本人所有，仅作粉丝内部欣赏安利使用，严禁任何商业用途、二次剪辑倒卖。',
    ranking:
      '站内礼物贡献排行榜仅为粉丝圈内趣味数据统计，不鼓励、不诱导任何打赏消费行为，榜单数据仅供粉丝娱乐参考，不具备任何法律效力。',
    takedown: '如素材版权方、主播本人或经纪方认为本站内容存在侵权，请联系站长，我们会第一时间删除对应内容。',
    agreement: '访问本站即代表同意本声明。',
  },
  copyright: '© 2026 小狸狸子应援站 · 由粉丝维护',
  footnote: '瞬间与照片为示例 · 投稿已接入真实审核',
  /** ICP 备案号：域名备案通过后填写，如「沪ICP备2026000000号-1」；留空则不显示 */
  icp: '鲁ICP备2026075230号-1',
}

/** 移动端底部导航：首页 / 瞬间 */
export const bottomNav = [
  { href: '#top', label: '首页', icon: 'home' },
  { href: '#moments', label: '瞬间', icon: 'chart' },
]

/** 投稿页下拉选项：所属活动 */
export const uploadEvents = ['日常直播', '生日会 2026', '三周年纪念', '新歌首发', '线下活动', '其他']

/** 投稿页下拉选项：年份 */
export const uploadYears = ['2026', '2025', '2024']

/** 投稿页：页头、标题、步骤、表单标签与提示、投稿须知、校验提示 */
export const uploadPage = {
  tag: '上传 · 仅限管理组',
  titleLead: '管理组上传通道，',
  titleTail: '上传后立即展示。',
  desc: '这里按内容分区上传日常美照、惊喜美照、日常夸夸榜、通知和 16 级升级记录。上传即公开，请确认素材已获授权。',
  steps: ['选择分区', '上传素材', '立即展示'],
  categoryLabel: '内容分区',
  titleLabel: '标题（通知必填）',
  titlePlaceholder: '例如：今晚团播注意事项',
  publishNote: '上传后立即展示在首页对应分区，请确认无误。',
  /** 投稿通道维护开关：true 时只显示维护提示，false 时显示投稿表单 */
  maintenance: {
    enabled: false,
    badge: 'MAINTENANCE',
    title: '投稿通道维护中',
    desc: '素材上传服务正在维护，暂时无法提交照片和视频。恢复后会第一时间在粉丝群通知，感谢等待。',
    contactLabel: '急事请联系站长：',
    contact: '@福克斯狸务所',
  },
  backHome: '← 返回首页',
  doneTitle: '已进入审核队列',
  doneDesc: (nickname: string) =>
    `机器初审 + 管理员复核，通常 24 小时内完成。通过后你的投稿会出现在首页内容分区，署名 @${nickname}。`,
  anonymous: '匿名',
  again: '再投一条',
  backHomeButton: '回到首页',
  kindLabel: '投稿类型',
  kindOptions: [
    { key: 'photo' as const, label: '照片直传', hint: '≤ 10MB' },
    { key: 'video' as const, label: '视频', hint: '链接 / ≤60s' },
  ],
  nicknameLabel: '你的昵称',
  nicknamePlaceholder: '展示在投稿署名处，如：晚八点见',
  photoLabel: '照片',
  choosePhoto: '点击选择照片',
  photoHint: '支持 JPG / PNG / WebP，单张不超过 10MB',
  remove: '移除',
  videoSourceLabel: '视频来源',
  videoOptions: [
    { key: 'link' as const, label: '贴链接', hint: '推荐' },
    { key: 'file' as const, label: '直传小视频', hint: '≤60s · ≤30MB' },
  ],
  videoUrlPlaceholder: 'https://www.bilibili.com/video/BV… 或抖音分享链接',
  videoUrlHint: 'B站 / 抖音链接会嵌入播放，不占本站存储',
  compressLoading: '超过 30MB，首次压缩需加载组件（约 31MB）…',
  compressWorking: '超过 30MB，正在浏览器内自动压缩…',
  cancel: '取消',
  chooseVideo: '点击选择视频',
  videoHint: 'MP4 / WebM / MOV · 60 秒以内 · 超 30MB 自动压缩',
  longVideoHint: '长视频建议发 B站后用「贴链接」，不占免费存储额度',
  eventLabel: '所属活动',
  yearLabel: '年份',
  noteLabel: '一句话说明',
  noteOptional: '（选填，审核员可见）',
  notePlaceholder: '比如拍摄场次、想对她说的话…',
  submit: '提交审核',
  submitting: '提交中…',
  compressing: '压缩中…',
  autoCompressed: (from: string, to: string) => `已自动压缩 ${from}MB → ${to}MB`,
  consentPrefix: '上传即代表同意',
  consentLink: '本站免责声明',
  consentSuffix: '（见首页底部）：素材仅作粉丝安利，禁止商用与二次倒卖。',
  asideTitle: '投稿须知',
  asideItems: [
    '先审后发：机器初审 + 管理员复核，通过后才会公开展示。',
    '照片直传本站（≤10MB）；视频推荐贴 B站 / 抖音链接，也可直传 60 秒内小视频（≤30MB）。',
    '仅作粉丝安利，禁止商用、二改倒卖；请勿投稿他人未授权的素材。',
    '涉及隐私或侵权的内容会被驳回并删除。',
  ],
  asideCopyright: `所有素材版权归原拍摄者与${site.name}本人所有。如素材版权方、主播本人或经纪方认为内容侵权，请联系站长，我们会第一时间删除。`,
  errors: {
    photoType: '只支持图片文件（JPG / PNG / WebP 等）',
    photoSize: '图片不能超过 10MB，请先压缩再上传',
    videoTooLarge: (sizeMB: string) => `自动压缩后仍有 ${sizeMB}MB，建议用剪映导出 720p，或改用「贴链接」`,
    videoCompressFailed: '自动压缩失败，可以试试用剪映导出 720p 再上传，或改用「贴链接」',
    videoType: '只支持视频文件（MP4 / WebM / MOV 等）',
    videoTooLong: (seconds: number) => `视频时长约 ${seconds} 秒，超过 60 秒上限，请剪辑后再传`,
    videoUnreadable: '无法读取该视频，请换成 MP4 / WebM 格式',
    nicknameRequired: '请填写你的昵称',
    photoRequired: '请选择要上传的照片',
    videoUrlRequired: '请粘贴视频链接',
    videoUrlInvalid: '目前只支持 B站 / 抖音的视频链接',
    videoFileRequired: '请选择要上传的视频（60 秒以内）',
    submitFailed: '提交失败，请检查网络后重试。若多次失败，请联系站长。',
  },
}

/** 管理组专属上传分区：只有管理组能上传，上传即公开 */
export const adminZones = [
  {
    key: 'notice',
    index: '01',
    label: '最新动向',
    en: 'NOTICE',
    desc: '这里发布各类重要消息与活动安排，及时同步信息，不要错过啦。',
    media: 'image' as const,
    hasText: true,
  },
  {
    key: 'daily_photo',
    index: '02',
    label: '留住美好',
    en: 'DAILY PHOTO',
    desc: '分享小狸的美照小天地，记录日常、定格美🦊瞬间，随心留存美好画面。',
    media: 'image' as const,
  },
  {
    key: 'surprise_photo',
    index: '03',
    label: '邂逅惊喜',
    en: 'SURPRISE PHOTO',
    desc: '这里收藏小狸的惊喜画面，捕捉不期而遇的惊喜时刻，珍藏每一份亮眼瞬间。',
    media: 'image' as const,
  },
  {
    key: 'praise_board',
    index: '04',
    label: '爱的榜单',
    en: 'PRAISE BOARD',
    desc: '这里收集大家在周赛月考给小狸满满的爱，留存每一份真诚喜爱，夸夸每一个为狸献出爱的宝宝。',
    media: 'image' as const,
    hasText: true,
  },
  {
    key: 'level16_video',
    index: '05',
    label: '成长高光',
    en: 'LEVEL 16',
    desc: '这里保存升级的精彩片段，记录一路成长，见证每一个伴狸成长的画面。',
    media: 'video' as const,
  },
]

/** 粉丝参与分区：不需要口令 */
export const fanZones = [
  {
    key: 'checkin',
    index: '06',
    label: '相伴同行',
    en: 'CHECK-IN',
    desc: '这里是粉丝签到小角落，每日留下足迹，长久陪伴，岁岁相依。',
  },
  {
    key: 'creation',
    index: '07',
    label: '二创活动',
    en: 'FAN CREATION',
    desc: '作品提交后台审核，通过后展出；需同步发布小红书、抖音，可积攒积分兑换香饭饭。',
  },
]

/** 内容分区板块标题 */
export const zoneSection = {
  tag: '内容分区',
  titleLead: '她的每个侧面，',
  titleTail: '都有自己的展柜。',
  desc: '日常美照、惊喜美照、夸夸榜、通知与 16 级升级记录由管理组维护；打卡和二创投稿对所有粉丝开放。',
  empty: '这个分区还在等第一份内容。',
  emptyFan: '还没有公开的二创作品，来投第一份吧。',
  adminOnly: '管理组维护',
  creationCta: '我要投稿二创',
  checkinCta: '去打卡',
  pointsCta: '查看我的积分',
  pendingNote: '审核通过后展示',
  videoNote: '视频记录',
}

/** 管理组上传口令门 */
export const uploadGate = {
  badge: 'MANAGEMENT ONLY',
  title: '管理组上传通道',
  desc: '这个入口只提供给管理组，用来上传日常美照、惊喜美照、夸夸榜、通知和 16 级升级记录。粉丝请走「二创投稿」。',
  passwordLabel: '管理口令',
  passwordPlaceholder: '请输入管理口令',
  submit: '进入上传',
  error: '口令不正确，请找站务确认。',
  hint: '口令等同于后台管理权限，请勿外传。',
  back: '← 返回首页',
  toCreation: '我是粉丝，去二创投稿 →',
}

/** 二创投稿页文案 */
export const creationPage = {
  tag: '二创 · 先审后发',
  titleLead: '把你的二创，',
  titleTail: '放进她的展柜。',
  desc: '二创作品发布在小红书、抖音或其他平台都可以，至少提交一条能正常打开的作品链接即可。管理组审核通过后，作品会展示在「二创投稿」分区，并给你发放积分，积分可以兑换应援饭和周边。',
  steps: ['提交作品链接', '管理组审核', '展示 + 发放积分'],
  backHome: '← 返回首页',
  pointsHint: '审核通过 +20 积分 · 每日打卡 +1 积分',
  form: {
    nicknameLabel: '你的昵称',
    nicknamePlaceholder: '展示在作品署名处，也用于积分累计',
    platformHint: '至少填写一个平台链接，小红书、抖音或其他平台都可以。',
    xhsLabel: '小红书作品链接',
    xhsPlaceholder: 'https://www.xiaohongshu.com/…',
    douyinLabel: '抖音作品链接',
    douyinPlaceholder: 'https://www.douyin.com/…',
    otherLabel: '其他平台链接',
    otherPlaceholder: 'https://…（微博 / B站 / 快手等）',
    noteLabel: '作品说明',
    noteOptional: '（选填）',
    notePlaceholder: '简单介绍一下你的二创思路，或想对她说的话…',
    fileLabel: '作品文件',
    fileOptional: '（选填，可传封面图或视频）',
    chooseFile: '点击选择图片 / 视频',
    fileHint: '图片 ≤ 10MB，视频 ≤ 100MB；不传也可以，审核会看平台链接',
    remove: '移除',
    submit: '提交审核',
    submitting: '提交中…',
    consent: '提交即代表作品为本人原创或已获授权，并同意本站公开展示。',
  },
  rules: {
    title: '投稿须知',
    items: [
      '二创发布在小红书、抖音或其他平台都可以，至少提交一条能正常打开的链接。',
      '仅接受本人原创或已获得授权的二创作品，盗图、搬运会被驳回。',
      '审核通过后展示在「二创投稿」分区，并自动发放 20 积分。',
      '积分可在站内兑换应援饭与周边，兑换后由管理组联系你安排发放。',
    ],
    copyright: '所有作品版权归原作者所有，本站仅作粉丝内部展示，禁止商用。',
  },
  doneTitle: '已提交，等待审核',
  doneDesc: (nickname: string) =>
    `管理组会尽快审核 @${nickname} 的作品。通过后会展示在「二创投稿」分区，并给你的账号发放 20 积分。`,
  again: '再投一份',
  backHomeButton: '回到首页',
  errors: {
    nickname: '请填写你的昵称',
    platform: '请至少填写一个作品链接（小红书 / 抖音 / 其他平台）',
    xhs: '小红书链接格式不正确',
    douyin: '抖音链接格式不正确',
    other: '其他平台链接格式不正确',
    fileSize: '文件太大了，图片 ≤ 10MB、视频 ≤ 100MB',
    submit: '提交失败，请检查网络后重试。',
  },
}

/** 积分规则与兑换档位 */
export const pointsRules = {
  checkin: 1,
  creation: 20,
  title: '我的积分',
  empty: '还没有积分，去打卡或投二创吧。',
  checkinGot: '今日打卡 +1 积分',
  checkinDone: '今天已经打过卡了',
  streakPrefix: '连续打卡 ',
  streakSuffix: ' 天',
  todaySuffix: ' 人今天已打卡',
  redeemTitle: '积分兑换',
  redeemHint: '兑换后由管理组联系你安排发放，请留意站内通知或粉丝群。',
  redeem: '申请兑换',
  redeemNeed: '还差 ',
  redeemNeedSuffix: ' 分',
  redeemDone: '已提交兑换申请',
  redeemError: '兑换失败，请稍后重试',
  recordsTitle: '我的兑换记录',
  status: {
    pending: '待发放',
    done: '已发放',
    rejected: '已取消',
  } as Record<string, string>,
}

/** 可兑换的应援饭 / 周边 */
export const rewards = [
  { key: 'meal_1', label: '应援饭 · 1 份', cost: 50, hint: '单份尝鲜', badge: '' },
  { key: 'meal_5', label: '应援饭 · 5 份', cost: 220, hint: '单份约 44 分，立省 30 分', badge: '最划算' },
  { key: 'sticker', label: '小狸贴纸包', cost: 400, hint: '官方表情贴纸包', badge: '' },
  { key: 'keychain', label: '小狸钥匙扣', cost: 600, hint: '限量实体周边', badge: '' },
]

/** 管理后台配置。口令需与云函数环境变量 ADMIN_PASSWORD 保持一致。 */
export const admin = {
  title: '小狸应援站 · 管理后台',
  subtitle: 'ADMIN CONSOLE',
  passwordHint: '口令由运营保管，请勿外传',
}

/**
 * 站点照片列表（可选）。留空时自动探测 /photos/1.jpg ~ 12.webp。
 * 后台上传照片后会写入这里，例如 ['/photos/1712345678-fox.jpg']。
 */
export const photoList: string[] = []

/** 后台可编辑的所有内容分组（高级 JSON 编辑器按这个列表展示） */
export const contentGroups = {
  site,
  header,
  hero,
  stagePass,
  appearance,
  photoArchive,
  checkin,
  weekDays,
  heatRows,
  weeklyBoard,
  allTimeBoard,
  board,
  projects,
  dataSection,
  posterStrip,
  footer,
  bottomNav,
  uploadEvents,
  uploadYears,
  uploadPage,
  adminZones,
  fanZones,
  zoneSection,
  uploadGate,
  creationPage,
  pointsRules,
  rewards,
  admin,
}

/** 后台「预览改动」写入的本地键：只影响当前浏览器，不影响线上访客 */
export const PREVIEW_KEY = 'xl-content-preview'

/**
 * 把 content.json / 后台草稿合并进默认文案。
 * 对象逐键合并，数组整体替换；函数字段保持默认，不会被 JSON 覆盖。
 */
function mergeContent(target: unknown, source: unknown): void {
  if (Array.isArray(target)) {
    if (Array.isArray(source)) target.splice(0, target.length, ...(source as unknown[]))
    return
  }
  if (!target || typeof target !== 'object' || !source || typeof source !== 'object') return
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    const current = (target as Record<string, unknown>)[key]
    if (current && typeof current === 'object' && value && typeof value === 'object') {
      mergeContent(current, value)
    } else {
      ;(target as Record<string, unknown>)[key] = value
    }
  }
}

function readPreview(): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(PREVIEW_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

async function readDeployedContent(): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}content.json`, { cache: 'no-store' })
    if (!response.ok) return null
    const parsed: unknown = await response.json()
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const CONTENT_API =
  'https://fox-station-d9gzkxmycd5dabe06-1531629085.ap-shanghai.app.tcloudbase.com/api/upload'

/** 后台「一键发布」写入云端的文案；接口不可用或超时则回退到 content.json */
async function readPublishedContent(): Promise<Record<string, unknown> | null> {
  try {
    const request = fetch(CONTENT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get_content' }),
      cache: 'no-store',
    })
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500))
    const response = await Promise.race([request, timeout])
    if (!response || !response.ok) return null
    const data: unknown = await response.json()
    const content = (data as { content?: unknown })?.content
    return content && typeof content === 'object' && !Array.isArray(content)
      ? (content as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

// 优先级：本机预览 > 后台一键发布 > 站点 content.json > 源码默认文案
const runtimeContent = readPreview() ?? (await readPublishedContent()) ?? (await readDeployedContent())

// 分区文案以源码为准，避免旧草稿或旧发布把标题、说明和「可发文字」的开关带回去
const defaultAdminZones = adminZones.map((zone) => ({ ...zone }))
const defaultFanZones = fanZones.map((zone) => ({ ...zone }))
// 首屏三项数据与卡片数据的兜底值同样以源码为准，避免旧发布把假的粉丝数带回来
const defaultHeroStats = hero.stats.map((item) => ({ ...item }))
const defaultStageStats = stagePass.stats.map((item) => ({ ...item }))

if (runtimeContent) {
  for (const [key, value] of Object.entries(runtimeContent)) {
    if (key === 'photos') continue
    const group = (contentGroups as Record<string, unknown>)[key]
    if (group === undefined) continue
    if (key === 'site' && value && typeof value === 'object') {
      // 开播时间与粉丝数只认后台「站点数据」，旧草稿/旧发布里的这两个字段直接丢弃
      const rest: Record<string, unknown> = {}
      for (const [field, fieldValue] of Object.entries(value as Record<string, unknown>)) {
        if (field === 'fans' || field === 'nextLive') continue
        rest[field] = fieldValue
      }
      mergeContent(site, rest)
      continue
    }
    mergeContent(group, value)
  }
  // 首屏三项数据与卡片数据是粉丝数的旧副本，统一回到源码兜底值
  hero.stats.splice(0, hero.stats.length, ...defaultHeroStats)
  stagePass.stats.splice(0, stagePass.stats.length, ...defaultStageStats)
  if (Array.isArray(runtimeContent.photos)) {
    photoList.splice(
      0,
      photoList.length,
      ...(runtimeContent.photos as unknown[]).filter((item): item is string => typeof item === 'string'),
    )
  }
  adminZones.splice(0, adminZones.length, ...defaultAdminZones)
  fanZones.splice(0, fanZones.length, ...defaultFanZones)
}

// 通知固定排在最前并按顺序重排编号，避免旧草稿或旧发布把顺序带回去
{
  const notice = adminZones.find((zone) => zone.key === 'notice')
  if (notice) {
    const rest = adminZones.filter((zone) => zone.key !== 'notice')
    adminZones.splice(0, adminZones.length, notice, ...rest)
    adminZones.forEach((zone, i) => {
      zone.index = String(i + 1).padStart(2, '0')
    })
  }
}
